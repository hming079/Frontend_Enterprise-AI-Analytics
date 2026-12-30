import type { InputHTMLAttributes, ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import Brand from './Brand';

export const inputClass = 'w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/40 focus:border-primary-400 placeholder-slate-500';
export const PASSWORD_HINT = 'At least 8 characters, with a letter and a digit.';

export function Field({ id, label, hint, ...input }: { id: string; label: string; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-500 text-slate-700 mb-1.5">{label}</label>
      <input id={id} aria-describedby={hint ? `${id}-hint` : undefined} className={inputClass} {...input} />
      {hint && <p id={`${id}-hint`} className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

export function CodeField({ id, value, onChange }: { id: string; value: string; onChange: (code: string) => void }) {
  return (
    <Field id={id} label="6-digit code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required
      placeholder="000000" value={value} onChange={e => onChange(e.target.value.replace(/\D/g, ''))} hint="Sent by email, valid for 10 minutes." />
  );
}

export function FormError({ message }: { message: string }) {
  return message ? <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{message}</div> : null;
}

export function SubmitButton({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <button type="submit" disabled={busy} className="w-full flex items-center justify-center gap-2 py-2.5 bg-primary-600 hover:bg-primary-700 text-white text-sm font-500 rounded-lg disabled:opacity-60">
      {busy ? 'Please wait...' : children}
    </button>
  );
}

/** Centered card used by the pages shown before signing in. */
export function AuthLayout({ title, description, onBack, children }: { title: string; description: ReactNode; onBack: () => void; children: ReactNode }) {
  return (
    <main className="min-h-dvh bg-slate-50 flex items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <div className="mb-8"><Brand size="lg" /></div>
        <h1 className="text-2xl font-700 text-slate-900 mb-1">{title}</h1>
        <p className="text-sm text-slate-500 mb-6">{description}</p>
        {children}
        <button type="button" onClick={onBack} className="mt-4 w-full flex items-center justify-center gap-1.5 text-xs text-slate-500 hover:text-slate-700">
          <ArrowLeft size={13} />Back to sign in
        </button>
      </div>
    </main>
  );
}
