import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, RefreshCw, SlidersHorizontal, TrendingDown, TrendingUp } from 'lucide-react';
import ExportButtons from '../components/ExportButtons';
import PinCard from '../components/PinCard';
import ResultChart, { ResultTable } from '../components/ResultChart';
import { useFeedback } from '../components/Feedback';
import { dashboardApi, type Dashboard, type DashboardFilters, type Kpis, type LayoutItem, type Widget } from '../lib/dashboard';
import { compact, formatValue } from '../lib/format';

type Preset = 'all' | 'month' | 'quarter' | 'year' | 'custom';
const presets: [Preset, string][] = [['all', 'All data'], ['month', 'Last month'], ['quarter', 'Last 3 months'], ['year', 'Last 12 months'], ['custom', 'Custom dates']];
const kpiCards: [keyof Kpis, string, (value: number) => string][] = [
  ['revenue', 'Revenue', v => `$${compact(Math.round(v))}`],
  ['total_units_sold', 'Units sold', v => v.toLocaleString('en-US')],
  ['transactions', 'Transactions', v => v.toLocaleString('en-US')],
  ['average_transaction_value', 'Average transaction', v => formatValue(v, 'price')],
  ['stock_on_hand', 'Units in stock now', v => v.toLocaleString('en-US')],
];

/** The n months ending on the last day with sales, which is in the past. */
function presetRange(preset: Preset, last: string): Pick<DashboardFilters, 'from' | 'to'> {
  const months = { month: 1, quarter: 3, year: 12 }[preset as 'month'] ?? 0;
  if (!months) return { from: '', to: '' };
  const [year, month] = last.split('-').map(Number);
  const start = new Date(Date.UTC(year, month - months, 1));
  return { from: start.toISOString().slice(0, 10), to: last };
}

function KpiCard({ name, value, previous, format }: { name: string; value: number; previous: number | null; format: (value: number) => string }) {
  const change = previous ? ((value - previous) / previous) * 100 : null;
  const Trend = (change ?? 0) < 0 ? TrendingDown : TrendingUp;
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 min-w-0">
      <p className="text-xs text-slate-500">{name}</p>
      <p className="text-2xl font-600 text-slate-900 mt-1 truncate" title={format(value)}>{format(value)}</p>
      {change !== null && (
        <p className={`text-xs mt-1 flex items-center gap-1 ${change < 0 ? 'text-red-700' : 'text-emerald-700'}`}>
          <Trend size={12} />{change > 0 ? '+' : ''}{change.toFixed(1)}% <span className="text-slate-500">vs previous period</span>
        </p>
      )}
    </div>
  );
}

function WidgetCard({ widget }: { widget: Widget }) {
  const [table, setTable] = useState(false);
  const columns = widget.rows.length ? Object.keys(widget.rows[0]) : [];
  return (
    <section aria-label={widget.title} className="bg-white rounded-xl border border-slate-200 p-5 min-w-0">
      <div className="flex items-center gap-2 mb-3">
        <h3 className="flex-1 text-sm font-600 text-slate-900">{widget.title}{!widget.period_applies && <span className="ml-2 text-xs font-400 text-slate-500">not affected by dates</span>}</h3>
        {widget.rows.length > 0 && <button type="button" aria-pressed={table} onClick={() => setTable(t => !t)} className="text-xs text-primary-600 hover:text-primary-700">{table ? 'Show chart' : 'Show table'}</button>}
      </div>
      {widget.error ? <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">{widget.error}</p>
        : table ? <ResultTable columns={columns} rows={widget.rows} />
          : <ResultChart type={widget.chart_type} columns={columns} rows={widget.rows} chart={{ type: widget.chart_type, x_axis: widget.label, y_axis: [widget.value] }} />}
    </section>
  );
}

/** Saved order first, then anything added since. */
function orderedItems(data: Dashboard): LayoutItem[] {
  const ids = [
    ...data.widgets.filter(w => w.id !== 'stores' || w.rows.length !== 1).map(w => w.id),
    ...data.pinned_charts.map(p => p.pin_id),
  ];
  const saved = data.layout.filter(item => ids.includes(item.id));
  return [...saved, ...ids.filter(id => !saved.some(item => item.id === id)).map(id => ({ id, hidden: false }))];
}

export default function DashboardPage({ userName, canExport, onNavigate }: { userName: string; canExport: boolean; onNavigate: (page: string) => void }) {
  const { toast } = useFeedback();
  const [filters, setFilters] = useState<DashboardFilters>({ from: '', to: '', store: '' });
  const [preset, setPreset] = useState<Preset>('all');
  const [data, setData] = useState<Dashboard | null>(null);
  const [items, setItems] = useState<LayoutItem[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [customizing, setCustomizing] = useState(false);
  const request = useRef(0);

  const load = useCallback(async (next: DashboardFilters) => {
    const current = ++request.current;
    setLoading(true);
    setError('');
    try {
      const result = await dashboardApi.get(next);
      if (current !== request.current) return;
      setData(result);
      setItems(orderedItems(result));
    } catch (err) {
      if (current === request.current) setError(err instanceof Error ? err.message : 'The dashboard could not be loaded.');
    } finally {
      if (current === request.current) setLoading(false);
    }
  }, []);

  useEffect(() => { void load(filters); }, [load, filters]);

  const choosePreset = (value: Preset) => {
    setPreset(value);
    if (!data?.period) return;
    if (value === 'custom') setFilters(f => ({ ...f, from: data.period!.from, to: data.period!.to }));
    else setFilters(f => ({ ...f, ...presetRange(value, data.period!.last_date) }));
  };

  const saveLayout = async (next: LayoutItem[]) => {
    const before = items;
    setItems(next);
    try {
      await dashboardApi.saveLayout(next);
    } catch (err) {
      setItems(before);
      toast('error', err instanceof Error ? err.message : 'The layout could not be saved.');
    }
  };

  const move = (index: number, step: number) => {
    const next = [...items];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    void saveLayout(next);
  };

  const title = (id: string) => data?.widgets.find(w => w.id === id)?.title ?? data?.pinned_charts.find(p => p.pin_id === id)?.title ?? id;
  const visible = items.filter(item => !item.hidden);
  const control = 'px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-700';

  if (!data) return (
    <div className="p-6">
      {error
        ? <div role="alert" className="max-w-md mx-auto mt-16 text-center space-y-3"><p className="text-sm text-slate-700">{error}</p><button type="button" onClick={() => void load(filters)} className="px-4 py-2 text-sm rounded-lg bg-primary-600 text-white">Try again</button></div>
        : <p role="status" className="text-sm text-slate-500">Loading dashboard...</p>}
    </div>
  );

  return (
    <div className="p-4 md:p-6 space-y-5 max-w-[1500px] mx-auto">
      <div>
        <h2 className="text-xl font-700 text-slate-900">Hello, {userName}</h2>
        <p className="text-sm text-slate-500 mt-0.5">
          {data.period ? `Sales from ${data.period.from} to ${data.period.to}. The data ends on ${data.period.last_date}.` : 'Your pinned charts'}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {data.period && (
          <>
            <select aria-label="Period" value={preset} onChange={e => choosePreset(e.target.value as Preset)} className={control}>
              {presets.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
            </select>
            {preset === 'custom' && (['from', 'to'] as const).map(key => (
              <input key={key} type="date" aria-label={key === 'from' ? 'From' : 'To'} className={control} value={filters[key]}
                min={key === 'to' && filters.from ? filters.from : data.period!.first_date} max={key === 'from' && filters.to ? filters.to : data.period!.last_date}
                onChange={e => { const value = e.target.value; if (value) setFilters(f => ({ ...f, [key]: value })); }} />
            ))}
          </>
        )}
        {data.stores.length > 1 && (
          <select aria-label="Store" value={filters.store} onChange={e => setFilters(f => ({ ...f, store: e.target.value }))} className={control}>
            <option value="">All my stores ({data.stores.length})</option>
            {data.stores.map(s => <option key={s.store_id} value={s.store_id}>{s.store_name}</option>)}
          </select>
        )}
        {data.stores.length === 1 && <span className="text-xs text-slate-600">{data.stores[0].store_name}</span>}
        {loading && <span role="status" className="text-xs text-slate-500">Updating...</span>}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <button type="button" aria-label="Refresh" title="Refresh" disabled={loading} onClick={() => void load(filters)} className={`${control} hover:bg-slate-50 disabled:opacity-50`}><RefreshCw size={13} className="my-0.5" /></button>
          <button type="button" aria-expanded={customizing} onClick={() => setCustomizing(c => !c)} className={`${control} flex items-center gap-1.5 font-500 hover:bg-slate-50`}><SlidersHorizontal size={13} />Customize</button>
          {canExport && <ExportButtons filters={filters} sections={['kpis', ...visible.map(i => i.id)]} disabled={loading} />}
        </div>
      </div>

      {error && <p role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{error}</p>}
      {data.unavailable_reason && <p role="status" className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">{data.unavailable_reason}</p>}

      {customizing && (
        <section aria-label="Customize layout" className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500 mb-2">Order and hide charts. Changes are saved for your account.</p>
          <ul className="divide-y divide-slate-100">
            {items.map((item, i) => (
              <li key={item.id} className="flex items-center gap-1 py-1.5 text-sm">
                <span className={`flex-1 min-w-0 truncate ${item.hidden ? 'text-slate-400 line-through' : 'text-slate-800'}`}>{title(item.id)}</span>
                <button type="button" aria-label={`Move ${title(item.id)} up`} disabled={i === 0} onClick={() => move(i, -1)} className="p-1.5 rounded hover:bg-slate-100 disabled:opacity-30"><ArrowUp size={14} /></button>
                <button type="button" aria-label={`Move ${title(item.id)} down`} disabled={i === items.length - 1} onClick={() => move(i, 1)} className="p-1.5 rounded hover:bg-slate-100 disabled:opacity-30"><ArrowDown size={14} /></button>
                <button type="button" aria-label={`${item.hidden ? 'Show' : 'Hide'} ${title(item.id)}`} onClick={() => void saveLayout(items.map(x => (x.id === item.id ? { ...x, hidden: !x.hidden } : x)))} className="p-1.5 rounded hover:bg-slate-100">{item.hidden ? <Eye size={14} /> : <EyeOff size={14} />}</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.kpis && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          {kpiCards.map(([key, name, format]) => {
            const value = data.kpis![key];
            return value === null || value === undefined ? null
              : <KpiCard key={key} name={name} value={value} previous={key === 'stock_on_hand' ? null : data.previous?.[key] ?? null} format={format} />;
          })}
        </div>
      )}
      {preset !== 'all' && data.period && !data.previous && <p className="text-xs text-slate-500">There is no earlier period of the same length to compare with.</p>}

      <div className="grid lg:grid-cols-2 gap-4 items-start">
        {visible.map(item => {
          const widget = data.widgets.find(w => w.id === item.id);
          if (widget) return <WidgetCard key={item.id} widget={widget} />;
          const pin = data.pinned_charts.find(p => p.pin_id === item.id);
          return pin ? <PinCard key={item.id} pin={pin} onRemoved={() => void load(filters)} /> : null;
        })}
      </div>

      {!data.pinned_charts.length && (
        <div className="text-center py-8 bg-white rounded-xl border border-dashed border-slate-300">
          <p className="text-sm text-slate-600">You have no pinned charts yet.</p>
          <button type="button" onClick={() => onNavigate('query')} className="mt-2 text-sm font-500 text-primary-600 hover:text-primary-700">Ask a question and pin its result</button>
        </div>
      )}
      {data.pinned_charts.length > 0 && <p className="text-xs text-slate-500">Pinned charts keep the period and stores of their own question.</p>}
    </div>
  );
}
