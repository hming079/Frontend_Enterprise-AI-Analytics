import { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, RefreshCw, Save } from 'lucide-react';
import { useFeedback } from '../../components/Feedback';
import { Badge, Button, card, errorText, LoadState, page, th } from '../../components/ui';
import { useLoad } from '../../hooks/useLoad';
import { metadataApi, type MetadataColumn, type MetadataTable } from '../../lib/adminApi';
import { formatDateTime } from '../../lib/format';

const cell = 'w-full min-w-36 px-2 py-1.5 text-xs border border-slate-200 rounded-md bg-white';

export default function SchemaMetadata() {
  const { toast, confirm } = useFeedback();
  const { data, error, loading, reload } = useLoad(metadataApi.get);
  const [tables, setTables] = useState<MetadataTable[]>([]);
  const [changed, setChanged] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<'save' | 'sync' | null>(null);

  useEffect(() => {
    if (data) { setTables(data.tables); setChanged(new Set()); }
  }, [data]);

  const edit = (name: string, change: (table: MetadataTable) => MetadataTable) => {
    setTables(list => list.map(t => (t.name === name ? change(t) : t)));
    setChanged(names => new Set(names).add(name));
  };
  const editColumn = (table: string, column: string, change: Partial<MetadataColumn>) =>
    edit(table, t => ({ ...t, columns: t.columns.map(c => (c.name === column ? { ...c, ...change } : c)) }));

  const run = async (kind: 'save' | 'sync', action: () => Promise<string>) => {
    setBusy(kind);
    try {
      toast('success', await action());
      await reload();
    } catch (err) {
      toast('error', errorText(err));
    } finally {
      setBusy(null);
    }
  };
  const save = () => run('save', async () => {
    await metadataApi.save(tables.filter(t => changed.has(t.name)));
    return 'The metadata was saved. It applies to the next question.';
  });
  const sync = async () => {
    if (changed.size && !await confirm({ title: 'Discard unsaved changes?', message: 'Reading the schema again reloads this page.', confirmLabel: 'Discard and sync', danger: true })) return;
    await run('sync', async () => {
      const r = await metadataApi.sync();
      return `${r.tables} tables read. ${r.added} new, ${r.missing} no longer there.`;
    });
  };

  return (
    <div className={page}>
      <div className="flex flex-wrap items-center gap-2">
        <p className="flex-1 min-w-72 text-sm text-slate-500">
          Tables and columns that questions may use, and what they mean.
          {data && <span className="block text-xs mt-0.5">{data.source}, schema {data.schema}. {data.last_synced_at && `Read ${formatDateTime(data.last_synced_at)}.`}</span>}
        </p>
        <Button disabled={!!busy || !data} onClick={() => void sync()}><RefreshCw size={14} />{busy === 'sync' ? 'Reading...' : 'Sync Schema'}</Button>
        <Button variant="primary" disabled={!!busy || !changed.size} onClick={() => void save()}><Save size={14} />{busy === 'save' ? 'Saving...' : `Save Metadata${changed.size ? ` (${changed.size})` : ''}`}</Button>
      </div>
      <LoadState loading={loading} error={error} hasData={!!data} onRetry={() => void reload()} />
      <div className="space-y-2">
        {tables.map(table => {
          const expanded = open === table.name;
          return (
            <section key={table.name} aria-label={table.name} className={`${card} overflow-hidden`}>
              <div className="flex flex-wrap items-center gap-3 px-4 py-3">
                <button type="button" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : table.name)} className="flex items-center gap-2 flex-1 min-w-52 text-left">
                  {expanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                  <span className="text-sm font-600 text-slate-900">{table.name}</span>
                  <span className="text-xs text-slate-500">{table.columns.filter(c => c.is_active && c.is_present).length}/{table.columns.length} columns</span>
                </button>
                {!table.is_present && <Badge tone="red">Not in the database</Badge>}
                {table.is_active && table.is_present && (table.scope_column ? <Badge tone="blue">Limited by store</Badge> : <Badge>Same for every store</Badge>)}
                {changed.has(table.name) && <Badge tone="amber">Unsaved</Badge>}
                <label className="flex items-center gap-1.5 text-xs text-slate-700">
                  <input type="checkbox" checked={table.is_active} disabled={!table.is_present} onChange={e => edit(table.name, t => ({ ...t, is_active: e.target.checked }))} />Allow questions
                </label>
              </div>
              {expanded && (
                <div className="border-t border-slate-100 px-4 py-3 space-y-3">
                  <div className="grid sm:grid-cols-[1fr_2fr] gap-3">
                    <input aria-label={`Display name of ${table.name}`} placeholder="Display name" maxLength={255} className={cell} value={table.display_name ?? ''} onChange={e => edit(table.name, t => ({ ...t, display_name: e.target.value || null }))} />
                    <input aria-label={`Description of ${table.name}`} placeholder="What one row means" maxLength={500} className={cell} value={table.description ?? ''} onChange={e => edit(table.name, t => ({ ...t, description: e.target.value || null }))} />
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead><tr>{['Allowed', 'Column', 'Type', 'Display name', 'Description', 'Sensitive'].map(h => <th key={h} scope="col" className={`${th} px-2`}>{h}</th>)}</tr></thead>
                      <tbody>
                        {table.columns.map(c => (
                          <tr key={c.name} className="border-t border-slate-100">
                            <td className="px-2 py-1.5"><input type="checkbox" aria-label={`Allow ${c.name}`} checked={c.is_active} disabled={!c.is_present} onChange={e => editColumn(table.name, c.name, { is_active: e.target.checked })} /></td>
                            <td className="px-2 py-1.5 text-xs font-500 text-slate-900 whitespace-nowrap">{c.name}{c.is_primary_key && <span className="ml-1.5 text-slate-500 font-400">key</span>}{!c.is_present && <span className="ml-1.5 text-red-700 font-400">gone</span>}</td>
                            <td className="px-2 py-1.5 text-xs text-slate-500 whitespace-nowrap">{c.data_type?.toLowerCase()}</td>
                            <td className="px-2 py-1.5"><input aria-label={`Display name of ${c.name}`} maxLength={255} className={cell} value={c.display_name ?? ''} onChange={e => editColumn(table.name, c.name, { display_name: e.target.value || null })} /></td>
                            <td className="px-2 py-1.5"><input aria-label={`Description of ${c.name}`} maxLength={500} className={`${cell} min-w-56`} value={c.description ?? ''} onChange={e => editColumn(table.name, c.name, { description: e.target.value || null })} /></td>
                            <td className="px-2 py-1.5"><input type="checkbox" aria-label={`${c.name} is sensitive`} checked={c.is_sensitive} onChange={e => editColumn(table.name, c.name, { is_sensitive: e.target.checked })} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </section>
          );
        })}
        {data && !tables.length && <p className="text-sm text-slate-500">The data source has no readable table.</p>}
      </div>
      <p className="text-xs text-slate-500">Sensitive columns are readable only by roles with that right (Users &amp; Roles). A switched-off table or column is refused for every account, administrators included.</p>
    </div>
  );
}
