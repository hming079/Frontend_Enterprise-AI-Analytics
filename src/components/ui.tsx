import type { ButtonHTMLAttributes, ReactNode } from 'react';

const variants = {
  primary: 'bg-primary-600 hover:bg-primary-700 text-white border border-transparent',
  secondary: 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-200',
  danger: 'bg-white hover:bg-red-50 text-red-700 border border-red-200',
};

export function Button({ variant = 'secondary', className = '', ...props }: { variant?: keyof typeof variants } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...props} className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap px-3.5 py-2 text-sm font-500 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed ${variants[variant]} ${className}`} />;
}

const tones = {
  green: 'bg-emerald-50 text-emerald-700', amber: 'bg-amber-50 text-amber-800', red: 'bg-red-50 text-red-700',
  blue: 'bg-primary-50 text-primary-700', gray: 'bg-slate-100 text-slate-700',
};
export type Tone = keyof typeof tones;
export function Badge({ tone = 'gray', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-500 whitespace-nowrap ${tones[tone]}`}>{children}</span>;
}

export function Notice({ tone = 'amber', children }: { tone?: 'amber' | 'red' | 'green'; children: ReactNode }) {
  const color = { amber: 'bg-amber-50 border-amber-200 text-amber-900', red: 'bg-red-50 border-red-200 text-red-700', green: 'bg-emerald-50 border-emerald-200 text-emerald-800' }[tone];
  return <div role={tone === 'red' ? 'alert' : 'status'} className={`p-3 rounded-lg border text-xs ${color}`}>{children}</div>;
}

/** Shows the loading or error state until there is data; an error after that keeps the old data visible. */
export function LoadState({ loading, error, hasData, onRetry }: { loading: boolean; error: string; hasData: boolean; onRetry: () => void }) {
  if (error) return <Notice tone="red">{error} <button type="button" onClick={onRetry} className="underline font-500">Try again</button></Notice>;
  return loading && !hasData ? <p role="status" className="text-sm text-slate-500">Loading...</p> : null;
}

export function Tabs<T extends string>({ label, tabs, value, onChange }: { label: string; tabs: readonly (readonly [T, string])[]; value: T; onChange: (value: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex gap-1 border-b border-slate-200 overflow-x-auto">
      {tabs.map(([id, name]) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}
          className={`shrink-0 px-4 py-2.5 text-sm whitespace-nowrap border-b-2 -mb-px ${value === id ? 'border-primary-600 text-primary-700 font-500' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>
          {name}
        </button>
      ))}
    </div>
  );
}

export const card = 'bg-white rounded-xl border border-slate-200';
export const page = 'p-4 md:p-6 space-y-4 max-w-[1500px] mx-auto';
// `relative` keeps the hidden heading of an actions column inside the scrolling table.
export const th = 'relative px-4 py-2.5 text-left text-xs font-600 text-slate-600 whitespace-nowrap';
export const td = 'px-4 py-3 text-sm text-slate-800 align-top';
export const errorText = (error: unknown, fallback = 'Something went wrong. Try again.') => (error instanceof Error ? error.message : fallback);

export function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className={`${card} p-4 min-w-0`}>
      <div className="text-xs text-slate-500">{label}</div>
      <div className={`mt-1 font-700 text-slate-900 break-words ${value.length > 12 ? 'text-base' : 'text-2xl'}`}>{value}</div>
      {note && <div className="mt-1 text-xs text-slate-500">{note}</div>}
    </div>
  );
}

export const statusTone = (status: string): Tone => (status === 'SUCCESS' ? 'green' : status === 'DENIED' ? 'amber' : 'red');
