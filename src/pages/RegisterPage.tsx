import { useState } from 'react';
import { Brain, ArrowLeft } from 'lucide-react';

interface RegisterPageProps {
  onBack: () => void;
}

export default function RegisterPage({ onBack }: RegisterPageProps) {
  const [form, setForm] = useState({ name: '', email: '', department: '', password: '', confirm: '' });

  return (
    <div className="min-h-dvh bg-slate-50 flex items-center justify-center p-8">
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-3 mb-8">
          <div className="w-10 h-10 rounded-xl bg-primary-600 flex items-center justify-center">
            <Brain size={20} className="text-white" />
          </div>
          <div>
            <div className="text-lg font-700 text-slate-900">Enterprise AI</div>
            <div className="text-xs text-slate-500">Analytics Platform</div>
          </div>
        </div>

        <h1 className="text-2xl font-700 text-slate-900 mb-1">Create an account</h1>
        <p className="text-sm text-slate-500 mb-6">Create a new account to access the system</p>

        <div className="space-y-4">
          {[
            { key: 'name', label: 'Full name', placeholder: 'Jane Doe', autoComplete: 'name' },
            { key: 'email', label: 'Work email', placeholder: 'you@company.com', type: 'email', autoComplete: 'email' },
            { key: 'department', label: 'Department', placeholder: 'Sales, Operations, HR...' },
            { key: 'password', label: 'Password', placeholder: '••••••••', type: 'password', autoComplete: 'new-password' },
            { key: 'confirm', label: 'Confirm password', placeholder: '••••••••', type: 'password', autoComplete: 'new-password' },
          ].map(field => (
            <div key={field.key}>
              <label htmlFor={`register-${field.key}`} className="block text-xs font-500 text-slate-700 mb-1.5">{field.label}</label>
              <input id={`register-${field.key}`}
                type={field.type || 'text'}
                autoComplete={field.autoComplete}
                value={form[field.key as keyof typeof form]}
                onChange={e => setForm(f => ({ ...f, [field.key]: e.target.value }))}
                placeholder={field.placeholder}
                className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/40 focus:border-primary-400 placeholder-slate-500"
              />
            </div>
          ))}

          <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
            Registration is not available yet. Accounts must be created in the user management system.
          </p>

          <button disabled className="w-full flex items-center justify-center gap-2 py-2.5 bg-slate-200 text-slate-600 text-sm font-500 rounded-lg cursor-not-allowed">
            Registration unavailable
          </button>

          <button onClick={onBack} className="w-full flex items-center justify-center gap-1.5 text-xs text-slate-500 hover:text-slate-700 transition-colors">
            <ArrowLeft size={13} />Back to sign in
          </button>
        </div>
      </div>
    </div>
  );
}
