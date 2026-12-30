import { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2, Upload } from 'lucide-react';
import { Field, FormError, inputClass } from '../../components/AuthForm';
import { useFeedback } from '../../components/Feedback';
import Modal from '../../components/Modal';
import { Badge, Button, card, errorText, LoadState, page, td, th } from '../../components/ui';
import { useLoad } from '../../hooks/useLoad';
import { useSubmit } from '../../hooks/useSubmit';
import { glossaryApi, type ImportResult, type Term, type TermInput } from '../../lib/adminApi';

const empty: TermInput = { term: '', canonical_name: '', aliases: [], description: '', table_name: null, column_name: null, expression: null, is_active: true };
const TEMPLATE = '\uFEFFterm,canonical_name,aliases,description,table,column,expression\n'
  + 'average price,,giá trung bình;unit value,Average selling price,,,"SUM(fact_sales.units * dim_product.product_price) / NULLIF(SUM(fact_sales.units), 0)"\n';
const load = async () => {
  const [terms, columns] = await Promise.all([glossaryApi.list(), glossaryApi.columns()]);
  return { terms, columns };
};

function TermDialog({ term, columns, onClose, onSaved }: { term: Term | null; columns: Record<string, string[]>; onClose: () => void; onSaved: () => void }) {
  const { busy, error, onSubmit } = useSubmit();
  const [form, setForm] = useState<TermInput>(term ?? empty);
  const [aliases, setAliases] = useState((term?.aliases ?? []).join(', '));
  const [kind, setKind] = useState<'column' | 'expression'>(term?.expression ? 'expression' : 'column');
  const set = (change: Partial<TermInput>) => setForm(f => ({ ...f, ...change }));

  const save = async () => {
    await glossaryApi.save({
      ...form,
      aliases: aliases.split(/[,;\n]/).map(a => a.trim()).filter(Boolean),
      expression: kind === 'expression' ? form.expression : null,
      column_name: kind === 'column' ? form.column_name : null,
    }, term?.id);
    onSaved();
  };

  return (
    <Modal labelledBy="term-title" className="max-w-lg" busy={busy} onClose={onClose}>
      <form onSubmit={onSubmit(save)} className="p-5 space-y-4">
        <h2 id="term-title" className="text-base font-600 text-slate-900">{term ? 'Edit term' : 'Add term'}</h2>
        <Field id="term" label="Term" required minLength={2} maxLength={255} value={form.term} onChange={e => set({ term: e.target.value })} />
        <Field id="canonical" label="Canonical name (optional)" maxLength={255} value={form.canonical_name ?? ''} onChange={e => set({ canonical_name: e.target.value })} />
        <Field id="aliases" label="Synonyms" value={aliases} onChange={e => setAliases(e.target.value)} hint='Separated by commas, in any language. Example: doanh thu, turnover' />
        <div>
          <label htmlFor="term-description" className="block text-xs font-500 text-slate-700 mb-1.5">Description</label>
          <textarea id="term-description" rows={2} maxLength={2000} className={inputClass} value={form.description ?? ''} onChange={e => set({ description: e.target.value })} />
        </div>
        <fieldset>
          <legend className="text-xs font-500 text-slate-700 mb-1.5">Meaning in the data</legend>
          <div className="flex gap-4 mb-2 text-sm text-slate-700">
            {([['column', 'Table or column'], ['expression', 'SQL expression']] as const).map(([value, name]) => (
              <label key={value} className="flex items-center gap-1.5"><input type="radio" name="kind" checked={kind === value} onChange={() => setKind(value)} />{name}</label>
            ))}
          </div>
          {kind === 'column' ? (
            <div className="grid sm:grid-cols-2 gap-3">
              <select aria-label="Table" required className={inputClass} value={form.table_name ?? ''} onChange={e => set({ table_name: e.target.value || null, column_name: null })}>
                <option value="">Choose a table</option>
                {Object.keys(columns).map(name => <option key={name}>{name}</option>)}
              </select>
              <select aria-label="Column" className={inputClass} disabled={!form.table_name} value={form.column_name ?? ''} onChange={e => set({ column_name: e.target.value || null })}>
                <option value="">The whole table</option>
                {(columns[form.table_name ?? ''] ?? []).map(name => <option key={name}>{name}</option>)}
              </select>
            </div>
          ) : (
            <>
              <textarea aria-label="SQL expression" required rows={3} maxLength={2000} spellCheck={false} className={`${inputClass} font-mono text-xs`} value={form.expression ?? ''} onChange={e => set({ expression: e.target.value })} placeholder="SUM(fact_sales.units * dim_product.product_price)" />
              <p className="mt-1 text-xs text-slate-500">Write columns as table.column. The expression is checked against the database before saving.</p>
            </>
          )}
        </fieldset>
        <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={form.is_active} onChange={e => set({ is_active: e.target.checked })} />Use this term when answering questions</label>
        <FormError message={error} />
        <div className="flex justify-end gap-2">
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={busy}>{busy ? 'Checking...' : 'Save'}</Button>
        </div>
      </form>
    </Modal>
  );
}

function ImportDialog({ onClose, onImported }: { onClose: () => void; onImported: () => void }) {
  const { busy, error, onSubmit } = useSubmit();
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const upload = async () => {
    const imported = await glossaryApi.import(file!);
    setResult(imported);
    if (imported.created) onImported();
  };
  const template = () => {
    const url = URL.createObjectURL(new Blob([TEMPLATE], { type: 'text/csv' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'glossary-template.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Modal labelledBy="import-title" className="max-w-lg" busy={busy} onClose={onClose}>
      <form onSubmit={onSubmit(upload)} className="p-5 space-y-4">
        <h2 id="import-title" className="text-base font-600 text-slate-900">Import terms</h2>
        <p className="text-sm text-slate-600">CSV (UTF-8) or Excel, up to 500 rows. Columns: term, canonical_name, aliases (separated by ;), description, table, column, expression. <button type="button" onClick={template} className="text-primary-600 underline">Download a template</button></p>
        <input type="file" aria-label="File" accept=".csv,.xlsx" required onChange={e => { setFile(e.target.files?.[0] ?? null); setResult(null); }} className="block w-full text-sm" />
        <FormError message={error} />
        {result && (
          <div role="status" className="text-sm space-y-2">
            <p className="font-500 text-slate-900">{result.created} added, {result.errors.length} refused.</p>
            {result.errors.length > 0 && (
              <ul className="max-h-48 overflow-y-auto text-xs text-red-700 space-y-1">
                {result.errors.map(e => <li key={e.line}>Line {e.line}{e.term && ` (${e.term})`}: {e.message}</li>)}
              </ul>
            )}
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose} disabled={busy}>{result ? 'Close' : 'Cancel'}</Button>
          <Button type="submit" variant="primary" disabled={busy || !file}>{busy ? 'Uploading...' : 'Upload'}</Button>
        </div>
      </form>
    </Modal>
  );
}

export default function BusinessGlossary() {
  const { toast, confirm } = useFeedback();
  const { data, error, loading, reload } = useLoad(load);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Term | 'new' | null>(null);
  const [importing, setImporting] = useState(false);
  
  const terms = useMemo(() => {
    const words = search.trim().toLowerCase();
    return (data?.terms ?? []).filter(t => !words || [t.term, t.canonical_name, t.description, t.table_name, t.column_name, t.expression, ...t.aliases].some(v => v?.toLowerCase().includes(words)));
  }, [data, search]);

  const remove = async (term: Term) => {
    if (!await confirm({ title: `Delete "${term.term}"?`, message: 'Questions will no longer use this definition.', confirmLabel: 'Delete', danger: true })) return;
    try {
      await glossaryApi.remove(term.id);
      toast('success', 'The term was deleted.');
      void reload();
    } catch (err) {
      toast('error', errorText(err));
    }
  };

  return (
    <div className={page}>
      <div className="flex flex-wrap items-center gap-2">
        <p className="flex-1 min-w-72 text-sm text-slate-500">Words your teams use, and what they mean in the data. Changes apply to the next question.</p>
        <Button onClick={() => setImporting(true)}><Upload size={14} />Import</Button>
        <Button variant="primary" disabled={!data} onClick={() => setEditing('new')}><Plus size={14} />Add Term</Button>
      </div>
      <div className="relative max-w-sm">
        <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
        <input aria-label="Search terms" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search terms..." className={`${inputClass} pl-9 py-2`} />
      </div>
      <LoadState loading={loading} error={error} hasData={!!data} onRetry={() => void reload()} />
      {data && (
        <div className={`${card} overflow-x-auto`}>
          <table className="w-full">
            <thead className="bg-slate-50"><tr>{['Term', 'Synonyms', 'Meaning in the data', 'Status', ''].map(h => <th key={h} scope="col" className={th}>{h || <span className="sr-only">Actions</span>}</th>)}</tr></thead>
            <tbody>
              {terms.map(term => (
                <tr key={term.id} className="border-t border-slate-100">
                  <td className={td}><p className="font-500 text-slate-900">{term.term}</p>{term.description && <p className="text-xs text-slate-500 max-w-xs">{term.description}</p>}</td>
                  <td className={`${td} text-xs max-w-xs`}>{term.aliases.join(', ') || <span className="text-slate-400">None</span>}</td>
                  <td className={td}><code className="text-xs break-all">{term.expression ?? [term.table_name, term.column_name].filter(Boolean).join('.')}</code></td>
                  <td className={td}><Badge tone={term.is_active ? 'green' : 'gray'}>{term.is_active ? 'In use' : 'Off'}</Badge></td>
                  <td className={`${td} whitespace-nowrap text-right`}>
                    <button type="button" aria-label={`Edit ${term.term}`} onClick={() => setEditing(term)} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"><Pencil size={14} /></button>
                    <button type="button" aria-label={`Delete ${term.term}`} onClick={() => void remove(term)} className="p-1.5 rounded-lg hover:bg-red-50 text-slate-600 hover:text-red-600"><Trash2 size={14} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!terms.length && <p className="p-10 text-center text-sm text-slate-500">{search ? 'No term matches this search.' : 'No terms yet.'}</p>}
        </div>
      )}
      {editing && data && <TermDialog term={editing === 'new' ? null : editing} columns={data.columns} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); toast('success', 'The glossary was updated.'); void reload(); }} />}
      {importing && <ImportDialog onClose={() => setImporting(false)} onImported={() => void reload()} />}
    </div>
  );
}
