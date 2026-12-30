import { Globe, PinOff } from 'lucide-react';
import type { ReactNode } from 'react';
import ResultChart from './ResultChart';
import { useFeedback } from './Feedback';
import { dashboardApi, type Pin } from '../lib/dashboard';

export default function PinCard({ pin, actions, onRemoved }: { pin: Pin; actions?: ReactNode; onRemoved: () => void }) {
  const { toast, confirm } = useFeedback();

  const unpin = async () => {
    const ok = await confirm({
      title: 'Remove this pinned chart?',
      message: pin.is_global ? 'It is pinned for everyone and will disappear from every dashboard.' : 'The question stays in your query history.',
      confirmLabel: 'Remove', danger: true,
    });
    if (!ok) return;
    try {
      await dashboardApi.unpin(pin.pin_id);
      toast('success', 'The pinned chart was removed.');
      onRemoved();
    } catch (error) {
      toast('error', error instanceof Error ? error.message : 'The chart could not be removed.');
    }
  };

  return (
    <section aria-label={pin.title} className="bg-white rounded-xl border border-slate-200 p-5 min-w-0">
      <div className="flex items-start gap-2 mb-3">
        <div className="flex-1 min-w-0">
          <h3 className="text-sm font-600 text-slate-900 break-words">{pin.title}</h3>
          <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5 min-w-0">
            {pin.is_global && <span className="flex items-center gap-1 text-primary-700 flex-shrink-0"><Globe size={11} />Everyone</span>}
            {pin.question !== pin.title && <span className="truncate" title={pin.question}>{pin.question}</span>}
          </p>
        </div>
        {actions}
        {pin.can_unpin && (
          <button type="button" onClick={() => void unpin()} aria-label={`Remove ${pin.title}`} title="Remove" className="p-1.5 rounded-lg hover:bg-red-50 text-slate-500 hover:text-red-600"><PinOff size={14} /></button>
        )}
      </div>
      {pin.error_message
        ? <p role="status" className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">{pin.error_message}</p>
        : <ResultChart type={pin.chart_type} columns={pin.columns} rows={pin.rows} chart={pin.chart} />}
    </section>
  );
}
