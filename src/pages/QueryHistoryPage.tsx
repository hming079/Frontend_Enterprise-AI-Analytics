import { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, Pin, Search } from 'lucide-react';
import Pagination from '../components/Pagination';
import PinDialog from '../components/PinDialog';
import { dashboardApi, type HistoryEntry, type Paged } from '../lib/dashboard';
import { formatDateTime } from '../lib/format';

const statuses = {
  success: ['Success', 'bg-emerald-50 text-emerald-700'],
  corrected: ['Self-corrected', 'bg-amber-50 text-amber-800'],
  failed: ['Failed', 'bg-red-50 text-red-700'],
  denied: ['Access denied', 'bg-slate-100 text-slate-700'],
} as const;

export default function QueryHistoryPage({ canPinGlobally }: { canPinGlobally: boolean }) {
  const [text, setText] = useState('');
  const [filters, setFilters] = useState({ search: '', status: '', page: 1, page_size: 25 });
  const [data, setData] = useState<Paged<HistoryEntry> | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [pinning, setPinning] = useState<HistoryEntry | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => setFilters(f => (f.search === text ? f : { ...f, search: text, page: 1 })), 300);
    return () => clearTimeout(timer);
  }, [text]);

  useEffect(() => {
    let active = true;
    dashboardApi.history(filters)
      .then(result => { if (active) { setData(result); setError(''); } })
      .catch(err => { if (active) setError(err instanceof Error ? err.message : 'Your history could not be loaded.'); });
    return () => { active = false; };
  }, [filters, version]);

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-6xl mx-auto">
      <p className="text-sm text-slate-500">Questions you asked in AI Data Query. Only you can see this list.</p>
      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-56 max-w-sm">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input aria-label="Search questions" value={text} onChange={e => setText(e.target.value)} placeholder="Search questions..." className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg bg-white" />
        </div>
        <select aria-label="Status" value={filters.status} onChange={e => setFilters(f => ({ ...f, status: e.target.value, page: 1 }))} className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
          <option value="">All statuses</option>
          {Object.entries(statuses).map(([value, [name]]) => <option key={value} value={value}>{name}</option>)}
        </select>
      </div>
      {error && <p role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{error}</p>}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {!data && !error && <p role="status" className="p-6 text-sm text-slate-500">Loading history...</p>}
        {data?.items.length === 0 && <p className="p-10 text-center text-sm text-slate-500">{filters.search || filters.status ? 'No question matches these filters.' : 'You have not asked a question yet.'}</p>}
        <ul className="divide-y divide-slate-100">
          {data?.items.map(item => {
            const [name, color] = statuses[item.status];
            const expanded = open === item.query_id;
            return (
              <li key={item.query_id}>
                <button type="button" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : item.query_id)} className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-slate-50">
                  {expanded ? <ChevronDown size={14} className="flex-shrink-0 text-slate-500" /> : <ChevronRight size={14} className="flex-shrink-0 text-slate-500" />}
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm text-slate-900 break-words">{item.question}</span>
                    <span className="block text-xs text-slate-500 mt-0.5">
                      {formatDateTime(item.created_at)}
                      {item.row_count !== null && item.status !== 'failed' && ` · ${item.row_count} rows`}
                      {item.duration_ms !== null && ` · ${(item.duration_ms / 1000).toFixed(2)}s`}
                    </span>
                  </span>
                  {item.pinned && <span className="flex items-center gap-1 text-xs text-primary-700"><Pin size={11} />Pinned</span>}
                  <span className={`px-2 py-0.5 rounded-full text-xs font-500 whitespace-nowrap ${color}`}>{name}</span>
                </button>
                {expanded && (
                  <div className="px-4 pb-4 pl-11 space-y-3">
                    {item.error_message && <p className="text-xs text-red-700">{item.error_message}</p>}
                    {item.sql_query && <pre tabIndex={0} aria-label="SQL" className="p-3 rounded-lg bg-slate-900 text-slate-100 text-xs overflow-x-auto whitespace-pre-wrap">{item.sql_query}</pre>}
                    {item.sql_query && (item.status === 'success' || item.status === 'corrected') && !item.pinned && (
                      <button type="button" onClick={() => setPinning(item)} className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-500 rounded-lg bg-primary-600 hover:bg-primary-700 text-white"><Pin size={12} />Pin to dashboard</button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        {data && data.total > 0 && (
          <Pagination page={filters.page} pageSize={filters.page_size} total={data.total}
            onPageChange={page => setFilters(f => ({ ...f, page }))} onPageSizeChange={page_size => setFilters(f => ({ ...f, page_size, page: 1 }))} />
        )}
      </div>
      {pinning && (
        <PinDialog queryId={pinning.query_id} question={pinning.question} chartType={pinning.chart_type ?? 'table'} canPinGlobally={canPinGlobally}
          onClose={() => setPinning(null)} onPinned={() => { setPinning(null); setVersion(v => v + 1); }} />
      )}
    </div>
  );
}
