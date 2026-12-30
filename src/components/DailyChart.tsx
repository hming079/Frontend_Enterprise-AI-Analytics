import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { columnTitle, compact } from '../lib/format';
import { SERIES } from './ResultChart';

const text = { fontSize: 12, fill: '#475569' };

/** Daily counts as stacked bars, with the same numbers in a table for screen readers and copying. */
export default function DailyChart({ title, rows, series, names }: {
  title: string;
  rows: ({ date: string } & Record<string, number | string>)[];
  series: string[];
  names?: Record<string, string>;
}) {
  const name = (key: string) => names?.[key] ?? columnTitle(key);
  const empty = rows.every(row => series.every(key => !row[key]));
  return (
    <section className="bg-white rounded-xl border border-slate-200 p-4 min-w-0">
      <h3 className="text-sm font-600 text-slate-900 mb-3">{title}</h3>
      {empty ? <p className="py-16 text-center text-xs text-slate-500">Nothing in this period.</p> : (
        <>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={rows} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="date" tick={text} tickLine={false} axisLine={{ stroke: '#e2e8f0' }} minTickGap={16} tickFormatter={(value: string) => value.slice(5)} />
              <YAxis tick={text} tickLine={false} axisLine={false} width={48} allowDecimals={false} tickFormatter={compact} />
              <Tooltip cursor={{ fill: '#f1f5f9' }} formatter={(value, key) => [Number(value).toLocaleString('en-US'), name(String(key))]} contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#e2e8f0' }} />
              {series.length > 1 && <Legend formatter={value => <span className="text-xs text-slate-700">{name(String(value))}</span>} />}
              {series.map((key, i) => <Bar key={key} dataKey={key} stackId="day" fill={SERIES[i]} stroke="#fff" strokeWidth={series.length > 1 ? 1 : 0} maxBarSize={28} radius={i === series.length - 1 ? [4, 4, 0, 0] : 0} isAnimationActive={false} />)}
            </BarChart>
          </ResponsiveContainer>
          <details className="mt-2 text-xs text-slate-600">
            <summary className="cursor-pointer">Show as table</summary>
            <table className="mt-2 w-full">
              <thead><tr><th scope="col" className="text-left font-500 py-1">Date</th>{series.map(key => <th key={key} scope="col" className="text-right font-500">{name(key)}</th>)}</tr></thead>
              <tbody>{rows.map(row => <tr key={row.date} className="border-t border-slate-100"><td className="py-1">{row.date}</td>{series.map(key => <td key={key} className="text-right tabular-nums">{Number(row[key]).toLocaleString('en-US')}</td>)}</tr>)}</tbody>
            </table>
          </details>
        </>
      )}
    </section>
  );
}
