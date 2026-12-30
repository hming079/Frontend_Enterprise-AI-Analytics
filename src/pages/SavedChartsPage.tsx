import { useCallback, useEffect, useState } from 'react';
import { Pin as PinIcon } from 'lucide-react';
import ExportButtons from '../components/ExportButtons';
import PinCard from '../components/PinCard';
import { dashboardApi, type Pin } from '../lib/dashboard';

export default function SavedChartsPage({ canExport, onNavigate }: { canExport: boolean; onNavigate: (page: string) => void }) {
  const [pins, setPins] = useState<Pin[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      setPins((await dashboardApi.get()).pinned_charts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Your charts could not be loaded.');
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  return (
    <div className="p-4 md:p-6 space-y-5 max-w-[1500px] mx-auto">
      <div className="flex flex-wrap items-center gap-3">
        <p className="flex-1 min-w-60 text-sm text-slate-500">Charts pinned by you, and charts an administrator pinned for everyone. The data is read again each time.</p>
        {canExport && !!pins?.length && <ExportButtons filters={null} sections={pins.map(p => p.pin_id)} />}
      </div>
      {error && <p role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{error} <button type="button" onClick={() => void load()} className="underline">Try again</button></p>}
      {!pins && !error && <p role="status" className="text-sm text-slate-500">Loading charts...</p>}
      {pins?.length === 0 && (
        <div className="flex flex-col items-center py-16 text-center bg-white rounded-xl border border-slate-200">
          <PinIcon size={32} className="text-slate-400 mb-3" />
          <p className="text-sm text-slate-600">No pinned charts yet</p>
          <button type="button" onClick={() => onNavigate('query')} className="mt-2 text-sm font-500 text-primary-600 hover:text-primary-700">Ask a question and pin its result</button>
        </div>
      )}
      <div className="grid lg:grid-cols-2 gap-4 items-start">
        {pins?.map(pin => <PinCard key={pin.pin_id} pin={pin} onRemoved={() => void load()} />)}
      </div>
    </div>
  );
}
