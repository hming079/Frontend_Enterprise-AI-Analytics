import { ArrowRight, X } from 'lucide-react';

/** Shown when a question clearly belongs to the other question page. */
export default function ModuleHint({ target, onSwitch, onDismiss }: {
  target: 'query' | 'knowledge';
  onSwitch: () => void;
  onDismiss: () => void;
}) {
  const [about, page] = target === 'query' ? ['sales figures', 'AI Data Query'] : ['policies and documents', 'Knowledge Assistant'];
  return (
    <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-3 px-3 py-2 rounded-lg border border-primary-200 bg-primary-50 text-xs text-slate-700">
      <span className="flex-1 min-w-48">This question seems to be about {about}. {page} can answer it better.</span>
      <button type="button" onClick={onSwitch} className="inline-flex items-center gap-1 font-600 text-primary-700 hover:underline">Ask in {page}<ArrowRight size={12} /></button>
      <button type="button" aria-label="Dismiss the suggestion" onClick={onDismiss} className="p-1 rounded hover:bg-primary-100 text-slate-500"><X size={12} /></button>
    </div>
  );
}
