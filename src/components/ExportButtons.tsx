import { useState } from 'react';
import { FileSpreadsheet, FileText } from 'lucide-react';
import { useFeedback } from './Feedback';
import { dashboardApi, type DashboardFilters } from '../lib/dashboard';

export default function ExportButtons({ filters, sections, disabled = false }: { filters: DashboardFilters | null; sections?: string[]; disabled?: boolean }) {
  const { toast } = useFeedback();
  const [busy, setBusy] = useState<'xlsx' | 'pdf' | null>(null);

  const run = async (format: 'xlsx' | 'pdf') => {
    setBusy(format);
    try {
      await dashboardApi.export(format, filters, sections);
      toast('success', 'The report was downloaded.');
    } catch (error) {
      toast('error', error instanceof Error ? error.message : 'The report could not be created.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex items-center gap-2" role="group" aria-label="Export">
      {([['xlsx', 'Excel', FileSpreadsheet], ['pdf', 'PDF', FileText]] as const).map(([format, name, Icon]) => (
        <button key={format} type="button" disabled={disabled || busy !== null} onClick={() => void run(format)}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-500 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 text-slate-700 disabled:opacity-50">
          <Icon size={13} />{busy === format ? 'Exporting...' : `Export ${name}`}
        </button>
      ))}
    </div>
  );
}
