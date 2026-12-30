import { useCallback, useEffect, useState } from 'react';
import { Check, Sparkles, X } from 'lucide-react';
import DocumentViewer from '../../components/DocumentViewer';
import { useFeedback } from '../../components/Feedback';
import Modal from '../../components/Modal';
import { Badge, Button, LoadState, type Tone } from '../../components/ui';
import { extractRelations, listRelations, reviewRelations, type GraphRelation, type RagDocument, type RelationStatus } from '../../lib/rag';

const errorText = (err: unknown) => (err instanceof Error ? err.message : 'Unknown error');
const kinds: Record<GraphRelation['relation'], string> = { REQUIRES: 'Requires', MANDATES: 'Step', APPLIES_TO: 'Applies to', REGULATES: 'Covers' };
const states: Record<RelationStatus, { label: string; tone: Tone }> = {
  PENDING: { label: 'Waiting', tone: 'amber' }, APPROVED: { label: 'In use', tone: 'green' }, REJECTED: { label: 'Rejected', tone: 'gray' },
};

/** Relations the model read from one document. None is used in answers before it is approved here. */
export default function RelationsModal({ document, onClose, onChanged }: { document: RagDocument; onClose: () => void; onChanged: () => void }) {
  const { toast, confirm } = useFeedback();
  const [relations, setRelations] = useState<GraphRelation[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      setRelations(await listRelations(document.document_id));
      setError('');
    } catch (err) {
      setError(errorText(err));
    }
  }, [document.document_id]);
  useEffect(() => { void load(); }, [load]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
      await load();
      onChanged();
    } catch (err) {
      toast('error', errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const extract = async () => {
    const ok = await confirm({
      title: 'Read relations with AI?',
      message: 'The text of this document is sent to the configured AI provider and uses token quota. Relations still waiting are replaced; your earlier decisions are kept.',
      confirmLabel: 'Read relations',
    });
    if (!ok) return;
    await run(async () => {
      const result = await extractRelations(document.document_id);
      const extra = [
        result.dropped ? `${result.dropped} without a matching quote were left out.` : '',
        result.complete ? '' : `Only pages up to ${result.last_page_read} were read.`,
      ].filter(Boolean).join(' ');
      toast(result.added ? 'success' : 'info', `${result.added} new relations wait for your review. ${extra}`.trim());
    });
  };

  const decide = (ids: number[], status: RelationStatus) => run(async () => {
    const { warnings } = await reviewRelations(document.document_id, ids, status);
    warnings.forEach(warning => toast('info', warning));
  });

  const policies = [...new Set(relations?.map(r => r.policy_name))];
  const waiting = relations?.filter(r => r.status === 'PENDING').map(r => r.relation_id) ?? [];

  return (
    <Modal labelledBy="relations-title" className="max-w-3xl" busy={busy} onClose={onClose}>
      <div className="p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex-1 min-w-0">
            <h3 id="relations-title" className="text-base font-700 text-slate-900">Knowledge graph relations</h3>
            <p className="text-xs text-slate-500 mt-0.5 break-words">{document.file_name}. Check each rule against its quote. Only approved relations are used in answers.</p>
          </div>
          <button aria-label="Close" onClick={onClose} disabled={busy} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"><X size={16} /></button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void extract()} disabled={busy}><Sparkles size={14} />{busy ? 'Working...' : 'Read relations with AI'}</Button>
          {waiting.length > 1 && <Button onClick={() => void decide(waiting, 'APPROVED')} disabled={busy}><Check size={14} />Approve all waiting ({waiting.length})</Button>}
          {waiting.length > 1 && <Button variant="danger" onClick={() => void decide(waiting, 'REJECTED')} disabled={busy}>Reject all waiting</Button>}
        </div>
        <LoadState loading={!relations} error={error} hasData={!!relations} onRetry={() => void load()} />
        {relations?.length === 0 && <p className="py-6 text-center text-sm text-slate-500">No relations have been read from this document yet.</p>}
        {policies.map(name => {
          const rows = relations!.filter(r => r.policy_name === name);
          return (
            <section key={name} className="border border-slate-200 rounded-xl">
              <div className="px-4 py-3 border-b border-slate-100">
                <h4 className="text-sm font-600 text-slate-900">{name}</h4>
                <p className="text-xs text-slate-500">{rows[0].policy_summary}</p>
                {rows[0].keywords.length > 0 && <p className="text-xs text-slate-500 mt-1">Used for questions with: {rows[0].keywords.join(', ')}</p>}
              </div>
              <ul className="divide-y divide-slate-100">
                {rows.map(row => (
                  <li key={row.relation_id} className="px-4 py-3 flex flex-wrap gap-3">
                    <div className="flex-1 min-w-60 space-y-1">
                      <p className="flex flex-wrap items-center gap-2 text-xs"><Badge>{kinds[row.relation]}{row.step_order ? ` ${row.step_order}` : ''}</Badge><Badge tone={states[row.status].tone}>{states[row.status].label}</Badge></p>
                      <p className="text-sm text-slate-800"><span className="font-600">{row.target_name}</span>{row.detail && `: ${row.detail}`}</p>
                      <blockquote className="text-xs text-slate-500 border-l-2 border-slate-200 pl-2">“{row.quote}” <button type="button" onClick={() => setPage(row.page_number)} className="text-primary-700 hover:underline whitespace-nowrap">Page {row.page_number}</button></blockquote>
                    </div>
                    <div className="flex items-start gap-1.5">
                      {row.status !== 'APPROVED' && <Button className="!px-2.5 !py-1 !text-xs" disabled={busy} aria-label={`Approve ${row.target_name}`} onClick={() => void decide([row.relation_id], 'APPROVED')}>Approve</Button>}
                      {row.status !== 'REJECTED' && <Button className="!px-2.5 !py-1 !text-xs" variant="danger" disabled={busy} aria-label={`Reject ${row.target_name}`} onClick={() => void decide([row.relation_id], 'REJECTED')}>{row.status === 'APPROVED' ? 'Remove' : 'Reject'}</Button>}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
      {page !== null && <DocumentViewer documentId={document.document_id} name={document.file_name} page={page} onClose={() => setPage(null)} />}
    </Modal>
  );
}
