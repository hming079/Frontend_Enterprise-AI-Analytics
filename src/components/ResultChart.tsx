import {
  Bar, BarChart, CartesianGrid, Cell, LabelList, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import type { ChartConfig, ChartType, Row } from '../lib/dashboard';
import { columnTitle, compact, formatValue, toNumber } from '../lib/format';

// Fixed order, checked for contrast and color-blind separation on white. Never cycled:
// a chart with more groups than colors is drawn as bars.
export const SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const TEXT = { fontSize: 12, fill: '#475569' };
const GRID = '#e2e8f0';
const MAX_BARS = 50;

const isTime = (column: string) => /date|day|month|year|quarter|week|period/i.test(column);

/** Axes for a result whose question gave no chart, so that every chart type can still be tried. */
function guessChart(columns: string[], rows: Row[]): ChartConfig | null {
  const numeric = columns.filter(c => !/(^|_)id$/i.test(c) && !isTime(c) && rows.some(r => toNumber(r[c]) !== null));
  const labels = columns.filter(c => !numeric.includes(c));
  return numeric.length && labels.length ? { type: 'bar', x_axis: labels[0], x_labels: [labels[0]], y_axis: numeric.slice(0, 1) } : null;
}

function label(row: Row, columns: string[]): string {
  const text = columns.map(c => formatValue(row[c], c)).map((v, i) => (i > 0 && /^\d$/.test(v) ? `0${v}` : v)).join('-');
  return text || '(empty)';
}

function ChartTooltip({ active, payload, label: name }: { active?: boolean; payload?: { dataKey?: string; name?: string; value?: number; color?: string; payload?: Row }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white border border-slate-200 rounded-lg shadow px-3 py-2 text-xs">
      <p className="font-500 text-slate-700 mb-1">{name ?? String(payload[0].payload?.__label ?? '')}</p>
      {payload.map(entry => (
        <p key={entry.dataKey} className="flex items-center gap-1.5 text-slate-900">
          <span className="w-2 h-2 rounded-full" style={{ background: entry.color }} />
          {columnTitle(String(entry.dataKey))}: <strong className="font-600">{formatValue(entry.value, String(entry.dataKey))}</strong>
        </p>
      ))}
    </div>
  );
}

export function ResultTable({ columns, rows, maxHeight = 420 }: { columns: string[]; rows: Row[]; maxHeight?: number }) {
  if (!rows.length) return <p className="py-10 text-center text-xs text-slate-500">The query returned 0 rows.</p>;
  return (
    <div className="overflow-auto" style={{ maxHeight }} tabIndex={0} role="region" aria-label="Result table">
      <table className="w-full text-xs">
        <thead className="sticky top-0 bg-slate-50">
          <tr>{columns.map(c => <th key={c} scope="col" className="px-3 py-2 text-left font-600 text-slate-600 whitespace-nowrap">{columnTitle(c)}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-t border-slate-100">
              {columns.map(c => (
                <td key={c} className={`px-3 py-2 text-slate-800 whitespace-nowrap ${toNumber(row[c]) !== null ? 'tabular-nums' : ''}`}>{formatValue(row[c], c)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** One query result as a number, chart or table. Shared by AI Data Query, the Dashboard and Saved Analytics. */
export default function ResultChart({ type, columns, rows, chart, height = 240 }: {
  type: ChartType;
  columns: string[];
  rows: Row[];
  chart?: ChartConfig | null;
  height?: number;
}) {
  if (!rows.length || !columns.length) return <p className="py-10 text-center text-xs text-slate-500">No data for this selection.</p>;

  if (type === 'kpi_card') {
    const column = columns.find(c => toNumber(rows[0][c]) !== null) ?? columns[0];
    return (
      <div className="py-6 text-center">
        <p className="text-xs text-slate-500 mb-1">{columnTitle(column)}</p>
        <p className="text-3xl font-600 text-slate-900 break-words">{formatValue(rows[0][column], column) || 'No value'}</p>
      </div>
    );
  }

  const config = chart ?? guessChart(columns, rows);
  if (type === 'table' || !config) return <ResultTable columns={columns} rows={rows} maxHeight={Math.max(height, 240)} />;

  const labelColumns = config.x_labels?.length ? config.x_labels : [config.x_axis];
  const all = rows.map(row => ({
    __label: label(row, labelColumns),
    ...Object.fromEntries(config.y_axis.map(y => [y, toNumber(row[y])])),
  }) as { __label: string } & Record<string, number | null | string>);
  if (config.descending_time) all.reverse();
  // Months stored as their first day read better without the day.
  if (all.length > 1 && all.every(row => /^\d{4}-\d{2}-01$/.test(row.__label))) all.forEach(row => { row.__label = row.__label.slice(0, 7); });
  const [first] = config.y_axis;

  if (type === 'line') {
    return (
      <ResponsiveContainer width="100%" height={height}>
        <LineChart data={all} margin={{ top: 12, right: 24, left: 4, bottom: 4 }}>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey="__label" tick={TEXT} tickLine={false} axisLine={{ stroke: GRID }} minTickGap={24} />
          <YAxis tick={TEXT} tickLine={false} axisLine={false} tickFormatter={compact} width={56} />
          <Tooltip content={<ChartTooltip />} />
          {config.y_axis.length > 1 && <Legend formatter={value => <span className="text-xs text-slate-700">{columnTitle(String(value))}</span>} />}
          {config.y_axis.map((y, i) => (
            <Line key={y} dataKey={y} stroke={SERIES[i % SERIES.length]} strokeWidth={2} dot={all.length <= 12 ? { r: 4, strokeWidth: 2, stroke: '#fff', fill: SERIES[i % SERIES.length] } : false} activeDot={{ r: 5 }} isAnimationActive={false} />
          ))}
        </LineChart>
      </ResponsiveContainer>
    );
  }

  if (type === 'pie' && all.length <= SERIES.length && all.every(row => Number(row[first]) >= 0)) {
    const total = all.reduce((sum, row) => sum + Number(row[first] ?? 0), 0);
    return (
      <ResponsiveContainer width="100%" height={height}>
        <PieChart>
          <Pie data={all} dataKey={first} nameKey="__label" outerRadius="75%" stroke="#fff" strokeWidth={2} isAnimationActive={false}>
            {all.map((row, i) => <Cell key={row.__label} fill={SERIES[i]} />)}
          </Pie>
          <Tooltip content={<ChartTooltip />} />
          <Legend layout="vertical" align="right" verticalAlign="middle" formatter={(value, entry) => (
            <span className="text-xs text-slate-700">{value} ({((Number((entry.payload as unknown as Row)?.[first] ?? 0) / (total || 1)) * 100).toFixed(1)}%)</span>
          )} />
        </PieChart>
      </ResponsiveContainer>
    );
  }

  const shown = all.slice(0, MAX_BARS);
  const longest = Math.max(...shown.map(row => row.__label.length));
  return (
    <div>
      {all.length > MAX_BARS && <p className="text-xs text-slate-500 mb-2">First {MAX_BARS} of {all.length} groups. The table has all of them.</p>}
      <div className="overflow-y-auto" style={{ maxHeight: Math.max(height, 420) }}>
        <ResponsiveContainer width="100%" height={Math.max(120, shown.length * 30 + 36)}>
          <BarChart data={shown} layout="vertical" margin={{ top: 4, right: 64, left: 4, bottom: 4 }}>
            <CartesianGrid stroke={GRID} horizontal={false} />
            <XAxis type="number" tick={TEXT} tickLine={false} axisLine={false} tickFormatter={compact} />
            <YAxis type="category" dataKey="__label" tick={TEXT} tickLine={false} axisLine={{ stroke: GRID }} width={Math.min(170, longest * 7 + 12)} interval={0}
              tickFormatter={(value: string) => (value.length > 24 ? `${value.slice(0, 23)}…` : value)} />
            <Tooltip content={<ChartTooltip />} cursor={{ fill: '#f1f5f9' }} />
            <Bar dataKey={first} fill={SERIES[0]} radius={[0, 4, 4, 0]} maxBarSize={20} isAnimationActive={false}>
              <LabelList dataKey={first} position="right" formatter={(value: unknown) => compact(Number(value))} style={{ fontSize: 11, fill: '#334155' }} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
