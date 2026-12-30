import { useState } from 'react';
import { CheckCircle } from 'lucide-react';
import { AuthLayout, CodeField, Field, FormError, PASSWORD_HINT, SubmitButton } from '../components/AuthForm';
import { useSubmit } from '../hooks/useSubmit';
import { accountApi } from '../lib/api';

type Step = 'email' | 'code' | 'profile' | 'done';
const steps: Step[] = ['email', 'code', 'profile'];

export default function RegisterPage({ onBack }: { onBack: () => void }) {
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState({ full_name: '', username: '', department: '', requested_store: '', password: '', confirm: '' });
  const { busy, error, setError, run, onSubmit } = useSubmit();
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm(f => ({ ...f, [key]: e.target.value }));

  const sendCode = async () => {
    setNotice((await accountApi.requestRegistrationCode(email)).message);
    setStep('code');
  };

  const register = async () => {
    if (form.password !== form.confirm) throw new Error('The two passwords do not match.');
    await accountApi.register({
      email, code, username: form.username, password: form.password, full_name: form.full_name,
      department: form.department || null, requested_store: form.requested_store || null,
    });
    setStep('done');
  };

  if (step === 'done') return (
    <AuthLayout title="Registration received" description="An administrator will review your request and assign your store. You will get an email with the result." onBack={onBack}>
      <div className="flex justify-center py-4"><CheckCircle size={40} className="text-emerald-600" /></div>
    </AuthLayout>
  );

  return (
    <AuthLayout
      title="Create an account"
      description={`Step ${steps.indexOf(step) + 1} of 3: ${step === 'email' ? 'verify your work email' : step === 'code' ? `enter the code sent to ${email}` : 'your details'}`}
      onBack={onBack}
    >
      {step === 'email' && (
        <form onSubmit={onSubmit(sendCode)} className="space-y-4">
          <Field id="register-email" label="Work email" type="email" autoComplete="email" required autoFocus placeholder="you@company.com" value={email} onChange={e => setEmail(e.target.value)} />
          <FormError message={error} />
          <SubmitButton busy={busy}>Send code</SubmitButton>
        </form>
      )}
      {step === 'code' && (
        <form onSubmit={onSubmit(async () => { await accountApi.verifyRegistrationCode(email, code); setStep('profile'); })} className="space-y-4">
          <p role="status" className="text-xs text-slate-600">{notice}</p>
          <CodeField id="register-code" value={code} onChange={setCode} />
          <FormError message={error} />
          <SubmitButton busy={busy}>Verify</SubmitButton>
          <div className="flex justify-between text-xs">
            <button type="button" onClick={() => { setError(''); setCode(''); setStep('email'); }} className="text-primary-600 hover:text-primary-700">Change email</button>
            <button type="button" disabled={busy} onClick={() => void run(sendCode)} className="text-primary-600 hover:text-primary-700">Send again</button>
          </div>
        </form>
      )}
      {step === 'profile' && (
        <form onSubmit={onSubmit(register)} className="space-y-4">
          <Field id="register-name" label="Full name" autoComplete="name" required autoFocus maxLength={150} value={form.full_name} onChange={set('full_name')} />
          <Field id="register-username" label="Username" autoComplete="username" required minLength={3} maxLength={50} value={form.username} onChange={set('username')} hint="Letters, digits, dots, dashes and underscores." />
          <Field id="register-department" label="Department" maxLength={150} placeholder="Sales, Operations, HR..." value={form.department} onChange={set('department')} />
          <Field id="register-store" label="Store you work at" maxLength={150} placeholder="Store name or number" value={form.requested_store} onChange={set('requested_store')} hint="The administrator confirms your data access." />
          <Field id="register-password" label="Password" type="password" autoComplete="new-password" required minLength={8} value={form.password} onChange={set('password')} hint={PASSWORD_HINT} />
          <Field id="register-confirm" label="Confirm password" type="password" autoComplete="new-password" required value={form.confirm} onChange={set('confirm')} />
          <FormError message={error} />
          <SubmitButton busy={busy}>Create account</SubmitButton>
        </form>
      )}
    </AuthLayout>
  );
}
