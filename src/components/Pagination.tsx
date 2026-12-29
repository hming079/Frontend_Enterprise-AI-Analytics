import { ChevronLeft, ChevronRight } from 'lucide-react';

const PAGE_SIZES = [10, 25, 50];

/** Footer of a table whose rows are paged by the server. Pages count from 1. */
export default function Pagination({ page, pageSize, total, disabled = false, onPageChange, onPageSizeChange }: {
  page: number;
  pageSize: number;
  total: number;
  disabled?: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const buttonClass = 'p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 text-slate-600';

  return (
    <nav aria-label="Pagination" className="px-5 py-3 border-t border-slate-100 flex flex-wrap gap-3 items-center justify-between text-xs text-slate-600">
      <span>{total === 0 ? '0 results' : `${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, total)} of ${total}`}</span>
      <div className="flex items-center gap-3">
        <label className="flex items-center gap-1.5">
          Rows per page
          <select value={pageSize} onChange={e => onPageSizeChange(Number(e.target.value))} className="px-2 py-1 border border-slate-200 rounded-lg bg-white">
            {PAGE_SIZES.map(size => <option key={size} value={size}>{size}</option>)}
          </select>
        </label>
        <button type="button" aria-label="Previous page" disabled={disabled || page <= 1} onClick={() => onPageChange(page - 1)} className={buttonClass}><ChevronLeft size={14} /></button>
        <span>Page {page} of {pages}</span>
        <button type="button" aria-label="Next page" disabled={disabled || page >= pages} onClick={() => onPageChange(page + 1)} className={buttonClass}><ChevronRight size={14} /></button>
      </div>
    </nav>
  );
}
