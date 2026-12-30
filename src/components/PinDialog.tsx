import { useState } from 'react';
import Modal from './Modal';
import { FormError, inputClass } from './AuthForm';
import { useFeedback } from './Feedback';
import { useSubmit } from '../hooks/useSubmit';
import { dashboardApi, type ChartType } from '../lib/dashboard';

const types: [ChartType, string][] = [['bar', 'Bar chart'], ['line', 'Line chart'], ['pie', 'Pie chart'], ['kpi_card', 'Single number'], ['table', 'Table']];

export default function PinDialog({ queryId, question, chartType, canPinGlobally, onClose, onPinned }: {
  queryId: string;
  question: string;
  chartType: ChartType;
  canPinGlobally: boolean;
  onClose: () => void;
  onPinned: (pinId: string) => void;
}) {
  const { toast } = useFeedback();
  const { busy, error, onSubmit } = useSubmit();
  const [title, setTitle] = useState(question.slice(0, 255));
  const [type, setType] = useState<ChartType>(chartType);
  const [global, setGlobal] = useState(false);

  const pin = async () => {
    const result = await dashboardApi.pin({ query_id: queryId, title: title.trim(), chart_type: type, is_global: global });
    toast('success', global ? 'Pinned for everyone.' : 'Pinned to your dashboard.');
    onPinned(result.pin_id);
  };

  return (
    <Modal labelledBy="pin-title" className="max-w-md" busy={busy} onClose={onClose}>
      <form onSubmit={onSubmit(pin)} className="p-5 space-y-4">
        <h2 id="pin-title" className="text-base font-600 text-slate-900">Pin to dashboard</h2>
        <div>
          <label htmlFor="pin-name" className="block text-xs font-500 text-slate-700 mb-1.5">Title</label>
          <input id="pin-name" required maxLength={255} value={title} onChange={e => setTitle(e.target.value)} className={inputClass} />
        </div>
        <div>
          <label htmlFor="pin-type" className="block text-xs font-500 text-slate-700 mb-1.5">Show as</label>
          <select id="pin-type" value={type} onChange={e => setType(e.target.value as ChartType)} className={inputClass}>
            {types.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
          </select>
        </div>
        {canPinGlobally && (
          <label className="flex items-start gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={global} onChange={e => setGlobal(e.target.checked)} className="mt-1" />
            <span>Pin for everyone<span className="block text-xs text-slate-500">Each viewer sees only the data of their own stores.</span></span>
          </label>
        )}
        <FormError message={error} />
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={busy} className="px-4 py-2 text-sm rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50">Cancel</button>
          <button type="submit" disabled={busy} className="px-4 py-2 text-sm font-500 rounded-lg bg-primary-600 hover:bg-primary-700 text-white disabled:opacity-60">{busy ? 'Pinning...' : 'Pin'}</button>
        </div>
      </form>
    </Modal>
  );
}
