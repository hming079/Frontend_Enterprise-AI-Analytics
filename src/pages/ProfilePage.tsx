import { useState } from 'react';
import { Field, FormError, PASSWORD_HINT, SubmitButton } from '../components/AuthForm';
import { useFeedback } from '../components/Feedback';
import { useSubmit } from '../hooks/useSubmit';
import { accountApi, storeToken, type CurrentUser } from '../lib/api';

const roleNames: Record<string, string> = { ADMIN: 'System Administrator', MANAGER: 'Business Manager', STAFF: 'Business User' };
const date = (value: string | null) => (value ? new Date(value).toLocaleString() : 'Never');
const stores = (codes: string[]) => (codes.includes('ALL') ? 'All stores' : codes.join(', ') || 'None assigned');

export default function ProfilePage({ user, onUpdated }: { user: CurrentUser; onUpdated: (user: CurrentUser) => void }) {
  const { toast } = useFeedback();
  const [fullName, setFullName] = useState(user.full_name);
  const [department, setDepartment] = useState(user.department ?? '');
  const [passwords, setPasswords] = useState({ current: '', next: '', confirm: '' });
  const profile = useSubmit();
  const password = useSubmit();
  const setPassword = (key: keyof typeof passwords) => (e: React.ChangeEvent<HTMLInputElement>) => setPasswords(p => ({ ...p, [key]: e.target.value }));

  const saveProfile = async () => {
    onUpdated(await accountApi.updateProfile(fullName, department));
    toast('success', 'Profile saved.');
  };

  const changePassword = async () => {
    if (passwords.next !== passwords.confirm) throw new Error('The two passwords do not match.');
    const result = await accountApi.changePassword(passwords.current, passwords.next);
    storeToken(result.access_token);
    setPasswords({ current: '', next: '', confirm: '' });
    toast('success', result.message);
  };

  return (
    <div className="p-4 md:p-6 max-w-5xl mx-auto grid gap-6 lg:grid-cols-2 items-start">
      <section aria-labelledby="account-heading" className="bg-white rounded-xl border border-slate-200 p-5 lg:col-span-2">
        <h2 id="account-heading" className="text-sm font-600 text-slate-900 mb-4">Account</h2>
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 text-sm">
          {[
            ['Username', user.username],
            ['Email', user.email ?? 'Not set'],
            ['Role', roleNames[user.role] ?? user.role],
            ['Stores you can view', stores(user.read_store_scopes)],
            ['Document security level', String(user.security_level)],
            ['Last sign-in', date(user.last_login_at)],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-slate-500">{label}</dt>
              <dd className="mt-0.5 text-slate-900 break-words">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-xs text-slate-500">Email, role and stores are managed by an administrator.</p>
      </section>

      <section aria-labelledby="profile-heading" className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 id="profile-heading" className="text-sm font-600 text-slate-900 mb-4">Personal details</h2>
        <form onSubmit={profile.onSubmit(saveProfile)} className="space-y-4">
          <Field id="profile-name" label="Full name" required maxLength={150} autoComplete="name" value={fullName} onChange={e => setFullName(e.target.value)} />
          <Field id="profile-department" label="Department" maxLength={150} value={department} onChange={e => setDepartment(e.target.value)} />
          <FormError message={profile.error} />
          <SubmitButton busy={profile.busy}>Save</SubmitButton>
        </form>
      </section>

      <section aria-labelledby="password-heading" className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 id="password-heading" className="text-sm font-600 text-slate-900 mb-4">Change password</h2>
        <form onSubmit={password.onSubmit(changePassword)} className="space-y-4">
          <input type="text" hidden readOnly autoComplete="username" value={user.username} />
          <Field id="password-current" label="Current password" type="password" required autoComplete="current-password" value={passwords.current} onChange={setPassword('current')} />
          <Field id="password-new" label="New password" type="password" required minLength={8} autoComplete="new-password" value={passwords.next} onChange={setPassword('next')} hint={PASSWORD_HINT} />
          <Field id="password-confirm" label="Confirm new password" type="password" required autoComplete="new-password" value={passwords.confirm} onChange={setPassword('confirm')} />
          <FormError message={password.error} />
          <SubmitButton busy={password.busy}>Change password</SubmitButton>
        </form>
      </section>
    </div>
  );
}
