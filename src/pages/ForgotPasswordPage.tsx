import { useState } from 'react';
import { CheckCircle } from 'lucide-react';
import { AuthLayout, CodeField, Field, FormError, PASSWORD_HINT, SubmitButton } from '../components/AuthForm';
import { useSubmit } from '../hooks/useSubmit';
import { accountApi } from '../lib/api';

export default function ForgotPasswordPage({ onBack }: { onBack: () => void }) {
  const [step, setStep] = useState<'email' | 'reset' | 'done'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [notice, setNotice] = useState('');
  const { busy, error, run, onSubmit } = useSubmit();

  const sendCode = async () => {
    setNotice((await accountApi.forgotPassword(email)).message);
    setStep('reset');
  };

  if (step === 'done') return (
    <AuthLayout title="Password changed" description="Every open session was signed out. Sign in with your new password." onBack={onBack}>
      <div className="flex justify-center py-4"><CheckCircle size={40} className="text-emerald-600" /></div>
    </AuthLayout>
  );

  return (
    <AuthLayout title="Forgot password" description={step === 'email' ? 'Enter your email to receive a reset code.' : notice} onBack={onBack}>
      {step === 'email' ? (
        <form onSubmit={onSubmit(sendCode)} className="space-y-4">
          <Field id="forgot-email" label="Email" type="email" autoComplete="email" required autoFocus placeholder="you@company.com" value={email} onChange={e => setEmail(e.target.value)} />
          <FormError message={error} />
          <SubmitButton busy={busy}>Send code</SubmitButton>
        </form>
      ) : (
        <form
          onSubmit={onSubmit(async () => {
            if (password !== confirm) throw new Error('The two passwords do not match.');
            await accountApi.resetPassword(email, code, password);
            setStep('done');
          })}
          className="space-y-4"
        >
          <CodeField id="forgot-code" value={code} onChange={setCode} />
          <Field id="forgot-password" label="New password" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={e => setPassword(e.target.value)} hint={PASSWORD_HINT} />
          <Field id="forgot-confirm" label="Confirm new password" type="password" autoComplete="new-password" required value={confirm} onChange={e => setConfirm(e.target.value)} />
          <FormError message={error} />
          <SubmitButton busy={busy}>Change password</SubmitButton>
          <button type="button" disabled={busy} onClick={() => void run(sendCode)} className="text-xs text-primary-600 hover:text-primary-700">Send the code again</button>
        </form>
      )}
    </AuthLayout>
  );
}
