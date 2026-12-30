import { useCallback, useEffect, useState } from 'react';
import { Lock, Search, Unlock } from 'lucide-react';
import { Field, FormError, inputClass } from '../../components/AuthForm';
import { useFeedback } from '../../components/Feedback';
import Modal from '../../components/Modal';
import Pagination from '../../components/Pagination';
import { Badge, Button, card, errorText, LoadState, Notice, page, Tabs, td, th, type Tone } from '../../components/ui';
import { useLoad } from '../../hooks/useLoad';
import { useSubmit } from '../../hooks/useSubmit';
import { roleNames, usersApi, type AccessInput, type Account, type AccountStatus, type RoleCode, type RoleMatrix, type StoreOption } from '../../lib/adminApi';
import { formatDateTime } from '../../lib/format';

type Tab = 'list' | 'pending' | 'features' | 'data';
const statusBadge: Record<AccountStatus, [string, Tone]> = {
  ACTIVE: ['Active', 'green'], PENDING: ['Waiting for approval', 'amber'], DISABLED: ['Locked', 'red'], REJECTED: ['Rejected', 'gray'],
};
const roles: RoleCode[] = ['STAFF', 'MANAGER', 'ADMIN'];
const levels: Record<number, string> = { 1: '1 - Internal', 2: '2 - Management', 3: '3 - Restricted' };

const storeText = (user: Account, stores: StoreOption[]) => {
  if (user.all_stores) return 'All stores';
  const names = user.store_ids.map(id => stores.find(s => s.store_id === id)?.store_name ?? `Store ${id}`);
  return names.length > 2 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : names.join(', ') || 'None';
};

function StorePicker({ label, hint, stores, value, onChange }: { label: string; hint?: string; stores: StoreOption[]; value: number[]; onChange: (ids: number[]) => void }) {
  const [search, setSearch] = useState('');
  const shown = stores.filter(s => `${s.store_id} ${s.store_name}`.toLowerCase().includes(search.toLowerCase()));
  return (
    <fieldset>
      <legend className="text-xs font-500 text-slate-700 mb-1.5">{label} ({value.length} selected)</legend>
      {stores.length > 8 && <input aria-label={`Search: ${label}`} value={search} onChange={e => setSearch(e.target.value)} placeholder="Search stores..." className={`${inputClass} mb-2`} />}
      <div className="max-h-40 overflow-y-auto border border-slate-200 rounded-lg p-2 grid sm:grid-cols-2 gap-x-3">
        {shown.map(s => (
          <label key={s.store_id} className="flex items-center gap-2 py-1 text-sm text-slate-800">
            <input type="checkbox" checked={value.includes(s.store_id)} onChange={e => onChange(e.target.checked ? [...value, s.store_id] : value.filter(id => id !== s.store_id))} />
            <span className="truncate" title={s.store_name}>{s.store_id}. {s.store_name}</span>
          </label>
        ))}
        {!shown.length && <p className="text-xs text-slate-500 p-1">No matching store.</p>}
      </div>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </fieldset>
  );
}

/** Role, stores and limits of one account: used to approve a registration and to edit an account. */
function AccessDialog({ user, stores, onClose, onDone }: { user: Account; stores: StoreOption[]; onClose: () => void; onDone: (message: string) => void }) {
  const approving = user.status === 'PENDING' || user.status === 'REJECTED';
  const { busy, error, onSubmit } = useSubmit();
  const [access, setAccess] = useState<AccessInput>({
    role: user.role, security_level: user.security_level, all_stores: user.all_stores, store_ids: user.store_ids, manage_store_ids: user.manage_store_ids,
  });
  const [department, setDepartment] = useState(user.department ?? '');
  const [limit, setLimit] = useState(user.daily_token_limit === null ? '' : String(user.daily_token_limit));
  const set = (change: Partial<AccessInput>) => setAccess(a => ({ ...a, ...change }));

  const setRole = (role: RoleCode) => set({
    role, security_level: { STAFF: 1, MANAGER: 2, ADMIN: 3 }[role], all_stores: role === 'ADMIN' || (role === 'MANAGER' && access.all_stores),
    ...(role === 'MANAGER' ? {} : { manage_store_ids: [] }),
  });
  const save = async () => {
    const body = {
      ...access, store_ids: access.all_stores ? [] : access.store_ids,
      manage_store_ids: access.role !== 'MANAGER' ? [] : access.manage_store_ids.filter(id => access.all_stores || access.store_ids.includes(id)),
    };
    if (approving) {
      const result = await usersApi.approve(user.user_id, body);
      onDone(result.email_sent ? `${user.full_name} was approved and notified by email.` : `${user.full_name} was approved. No email was sent because SMTP is not configured.`);
    } else {
      await usersApi.update(user.user_id, { ...body, department: department || null, daily_token_limit: limit === '' ? null : Number(limit) });
      onDone(`${user.full_name} was updated.`);
    }
  };

  return (
    <Modal labelledBy="access-title" className="max-w-xl" busy={busy} onClose={onClose}>
      <form onSubmit={onSubmit(save)} className="p-5 space-y-4">
        <div>
          <h2 id="access-title" className="text-base font-600 text-slate-900">{approving ? 'Approve registration' : 'Edit account'}</h2>
          <p className="text-sm text-slate-600">{user.full_name} ({user.username}){user.email && `, ${user.email}`}</p>
          {approving && user.requested_store && <p className="text-sm text-slate-600">Requested store: <strong className="font-500">{user.requested_store}</strong></p>}
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="access-role" className="block text-xs font-500 text-slate-700 mb-1.5">Role</label>
            <select id="access-role" className={inputClass} value={access.role} onChange={e => setRole(e.target.value as RoleCode)}>
              {roles.map(role => <option key={role} value={role}>{roleNames[role]}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="access-level" className="block text-xs font-500 text-slate-700 mb-1.5">Document security level</label>
            <select id="access-level" className={inputClass} value={access.security_level} disabled={access.role === 'ADMIN'} onChange={e => set({ security_level: Number(e.target.value) })}>
              {Object.entries(levels).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
            </select>
          </div>
        </div>
        {access.role === 'ADMIN' && <Notice>Administrators can read every store and document, and manage all accounts.</Notice>}
        {access.role === 'MANAGER' && (
          <label className="flex items-center gap-2 text-sm text-slate-800"><input type="checkbox" checked={access.all_stores} onChange={e => set({ all_stores: e.target.checked })} />Can view all stores</label>
        )}
        {access.role !== 'ADMIN' && !access.all_stores && <StorePicker label="Stores this person can view" stores={stores} value={access.store_ids} onChange={store_ids => set({ store_ids })} />}
        {access.role === 'MANAGER' && (
          <StorePicker label="Stores whose documents this person manages" hint="Upload and delete documents of these stores." stores={access.all_stores ? stores : stores.filter(s => access.store_ids.includes(s.store_id))}
            value={access.manage_store_ids.filter(id => access.all_stores || access.store_ids.includes(id))} onChange={manage_store_ids => set({ manage_store_ids })} />
        )}
        {!approving && (
          <div className="grid sm:grid-cols-2 gap-4">
            <Field id="access-department" label="Department" maxLength={100} value={department} onChange={e => setDepartment(e.target.value)} />
            <Field id="access-limit" label="AI tokens per day" type="number" min={0} value={limit} onChange={e => setLimit(e.target.value)} hint="Empty: the limit in System Settings." />
          </div>
        )}
        <FormError message={error} />
        <div className="flex justify-end gap-2">
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={busy}>{busy ? 'Saving...' : approving ? 'Approve' : 'Save changes'}</Button>
        </div>
      </form>
    </Modal>
  );
}

function RejectDialog({ user, onClose, onDone }: { user: Account; onClose: () => void; onDone: (message: string) => void }) {
  const { busy, error, onSubmit } = useSubmit();
  const [reason, setReason] = useState('');
  return (
    <Modal labelledBy="reject-title" className="max-w-md" busy={busy} onClose={onClose}>
      <form className="p-5 space-y-4" onSubmit={onSubmit(async () => {
        const result = await usersApi.reject(user.user_id, reason);
        onDone(result.email_sent ? `The registration of ${user.full_name} was rejected and they were notified by email.` : `The registration of ${user.full_name} was rejected. No email was sent because SMTP is not configured.`);
      })}>
        <h2 id="reject-title" className="text-base font-600 text-slate-900">Reject {user.full_name}</h2>
        <div>
          <label htmlFor="reject-reason" className="block text-xs font-500 text-slate-700 mb-1.5">Reason (sent to the applicant)</label>
          <textarea id="reject-reason" required maxLength={500} rows={3} className={inputClass} value={reason} onChange={e => setReason(e.target.value)} />
        </div>
        <FormError message={error} />
        <div className="flex justify-end gap-2">
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" variant="danger" disabled={busy || !reason.trim()}>{busy ? 'Saving...' : 'Reject registration'}</Button>
        </div>
      </form>
    </Modal>
  );
}

function UserList({ pendingOnly, currentUserId, onPending }: { pendingOnly: boolean; currentUserId: number; onPending: (count: number) => void }) {
  const { toast, confirm } = useFeedback();
  const [text, setText] = useState('');
  const [filters, setFilters] = useState({ search: '', role: '', status: pendingOnly ? 'PENDING' : '', page: 1, page_size: 25 });
  const { data, error, loading, reload } = useLoad(useCallback(() => usersApi.list(filters), [filters]));
  const stores = useLoad(usersApi.stores);
  const [editing, setEditing] = useState<Account | null>(null);
  const [rejecting, setRejecting] = useState<Account | null>(null);
  const [busy, setBusy] = useState<number | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setFilters(f => (f.search === text ? f : { ...f, search: text, page: 1 })), 300);
    return () => clearTimeout(timer);
  }, [text]);
  useEffect(() => { if (data) onPending(data.pending); }, [data, onPending]);

  const done = (message: string) => { setEditing(null); setRejecting(null); toast('success', message); void reload(); };
  const toggleLock = async (user: Account) => {
    const lock = user.status === 'ACTIVE';
    if (lock && !await confirm({ title: `Lock ${user.full_name}?`, message: 'They are signed out at once and cannot sign in until you unlock the account.', confirmLabel: 'Lock account', danger: true })) return;
    setBusy(user.user_id);
    try {
      done((await usersApi.lock(user.user_id, lock)).message);
    } catch (err) {
      toast('error', errorText(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-56 max-w-sm">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input aria-label="Search accounts" value={text} onChange={e => setText(e.target.value)} placeholder="Search by name, username or email..." className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg bg-white" />
        </div>
        {!pendingOnly && (
          <>
            <select aria-label="Role" value={filters.role} onChange={e => setFilters(f => ({ ...f, role: e.target.value, page: 1 }))} className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
              <option value="">All roles</option>
              {roles.map(role => <option key={role} value={role}>{roleNames[role]}</option>)}
            </select>
            <select aria-label="Status" value={filters.status} onChange={e => setFilters(f => ({ ...f, status: e.target.value, page: 1 }))} className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
              <option value="">All statuses</option>
              {Object.entries(statusBadge).map(([value, [name]]) => <option key={value} value={value}>{name}</option>)}
            </select>
          </>
        )}
      </div>
      <LoadState loading={loading} error={error} hasData={!!data} onRetry={() => void reload()} />
      {stores.error && <Notice tone="red">The store list could not be loaded: {stores.error}</Notice>}
      {data && (
        <div className={`${card} overflow-hidden`}>
          {!data.items.length ? (
            <p className="p-10 text-center text-sm text-slate-500">{filters.search || filters.role || (filters.status && !pendingOnly) ? 'No matching users.' : 'No registration is waiting for approval.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-slate-50"><tr>
                  {['User', pendingOnly ? 'Requested store' : 'Role', pendingOnly ? 'Department' : 'Stores', pendingOnly ? 'Registered' : 'Last sign-in', 'Status'].map(h => <th key={h} scope="col" className={th}>{h}</th>)}
                  <th scope="col" className={th} aria-label="Actions" />
                </tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {data.items.map(user => (
                    <tr key={user.user_id}>
                      <td className={td}><span className="font-500 text-slate-900">{user.full_name}</span><span className="block text-xs text-slate-500">{user.username}{user.email && `, ${user.email}`}</span></td>
                      <td className={td}>{pendingOnly ? user.requested_store || 'Not given' : roleNames[user.role]}</td>
                      <td className={td}>
                        {pendingOnly ? user.department || 'Not given' : storeText(user, stores.data ?? [])}
                        {!pendingOnly && user.status === 'ACTIVE' && !user.has_sales_access && <span className="block text-xs text-amber-800">No access to sales data. Edit and save to grant it.</span>}
                      </td>
                      <td className={`${td} whitespace-nowrap`}>{pendingOnly ? formatDateTime(user.created_at) : user.last_login_at ? formatDateTime(user.last_login_at) : 'Never'}</td>
                      <td className={td}><Badge tone={statusBadge[user.status][1]}>{statusBadge[user.status][0]}</Badge>{user.reject_reason && <span className="block mt-1 text-xs text-slate-500 max-w-48">{user.reject_reason}</span>}</td>
                      <td className={td}>
                        <div className="flex justify-end gap-2">
                          {user.status === 'PENDING' && <Button variant="danger" onClick={() => setRejecting(user)}>Reject</Button>}
                          {user.status === 'PENDING' || user.status === 'REJECTED'
                            ? <Button variant="primary" onClick={() => setEditing(user)}>Approve</Button>
                            : <Button onClick={() => setEditing(user)} aria-label={`Edit ${user.username}`}>Edit</Button>}
                          {(user.status === 'ACTIVE' || user.status === 'DISABLED') && user.user_id !== currentUserId && (
                            <Button aria-label={`${user.status === 'ACTIVE' ? 'Lock' : 'Unlock'} ${user.username}`} disabled={busy === user.user_id} onClick={() => void toggleLock(user)}>
                              {user.status === 'ACTIVE' ? <><Lock size={13} />Lock</> : <><Unlock size={13} />Unlock</>}
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {data.total > 0 && <Pagination page={filters.page} pageSize={filters.page_size} total={data.total} disabled={loading}
            onPageChange={number => setFilters(f => ({ ...f, page: number }))} onPageSizeChange={page_size => setFilters(f => ({ ...f, page_size, page: 1 }))} />}
        </div>
      )}
      {editing && <AccessDialog key={editing.user_id} user={editing} stores={stores.data ?? []} onClose={() => setEditing(null)} onDone={done} />}
      {rejecting && <RejectDialog user={rejecting} onClose={() => setRejecting(null)} onDone={done} />}
    </>
  );
}

const editable = ['STAFF', 'MANAGER'] as const;
const roleBody = (matrix: RoleMatrix, role: RoleCode) => ({
  features: Object.fromEntries(matrix.features.map(f => [f.key, f.roles[role]])), ...matrix.data[role],
});

function RoleRights({ view }: { view: 'features' | 'data' }) {
  const { toast } = useFeedback();
  const { data, setData, error, loading, reload } = useLoad(usersApi.roles);
  const [draft, setDraft] = useState<RoleMatrix | null>(null);
  const [saving, setSaving] = useState(false);
  const matrix = draft ?? data;
  const changed = data && draft ? editable.filter(role => JSON.stringify(roleBody(data, role)) !== JSON.stringify(roleBody(draft, role))) : [];

  const setFeature = (key: string, role: RoleCode, on: boolean) => setDraft({
    ...matrix!, features: matrix!.features.map(f => {
      const linked = key === 'dashboard' && !on && ['dashboard_export', 'dashboard_global_pin'].includes(f.key);
      return f.key === key || linked ? { ...f, roles: { ...f.roles, [role]: on } } : f;
    }),
  });
  const setData2 = (field: 'aggregate_only' | 'sensitive_columns', role: RoleCode, name: string, on: boolean) => {
    const current = matrix!.data[role][field];
    setDraft({ ...matrix!, data: { ...matrix!.data, [role]: { ...matrix!.data[role], [field]: on ? [...current, name].sort() : current.filter(n => n !== name) } } });
  };
  const save = async () => {
    setSaving(true);
    try {
      let latest = data!;
      for (const role of changed) latest = await usersApi.saveRole(role, roleBody(draft!, role));
      setData(latest);
      setDraft(null);
      toast('success', 'The rights were saved. They apply from the next request.');
    } catch (err) {
      toast('error', errorText(err));
      void reload();
    } finally {
      setSaving(false);
    }
  };

  const table = (caption: string, rows: { key: string; name: string; isOn: (role: RoleCode) => boolean; blocked?: (role: RoleCode) => boolean; onChange: (role: RoleCode, on: boolean) => void }[]) => (
    <section key={caption} className={`${card} overflow-hidden`}>
      <div className="overflow-x-auto">
        <table className="w-full">
          <caption className="px-4 py-3 text-left text-sm font-600 text-slate-900">{caption}</caption>
          <thead className="bg-slate-50"><tr><th scope="col" className={`${th} w-full`}>Right</th>{roles.map(r => <th key={r} scope="col" className={`${th} text-center`}>{roleNames[r]}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map(row => (
              <tr key={row.key}>
                <th scope="row" className={`${td} text-left font-400`}>{row.name}</th>
                {roles.map(role => (
                  <td key={role} className={`${td} text-center`}>
                    <input type="checkbox" aria-label={`${row.name}: ${roleNames[role]}`} checked={row.isOn(role)} disabled={role === 'ADMIN' || saving || row.blocked?.(role)} onChange={e => row.onChange(role, e.target.checked)} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );

  return (
    <>
      <LoadState loading={loading} error={error} hasData={!!data} onRetry={() => void reload()} />
      {matrix && view === 'features' && (
        <>
          <p className="text-sm text-slate-500">Rights belong to a role and apply to every account with that role. Administrators always have all of them.</p>
          {[...new Set(matrix.features.map(f => f.group))].map(group => table(group, matrix.features.filter(f => f.group === group).map(f => ({
            key: f.key, name: f.name, isOn: role => f.roles[role], onChange: (role, on) => setFeature(f.key, role, on),
            blocked: role => ['dashboard_export', 'dashboard_global_pin'].includes(f.key) && !matrix.features.find(d => d.key === 'dashboard')!.roles[role],
          }))))}
        </>
      )}
      {matrix && view === 'data' && (
        <>
          <p className="text-sm text-slate-500">Stores and the document security level are set per account in the user list. The settings below belong to a role.</p>
          {matrix.sensitive_columns.length
            ? table('May read sensitive columns', matrix.sensitive_columns.map(name => ({ key: name, name, isOn: role => matrix.data[role].sensitive_columns.includes(name), onChange: (role, on) => setData2('sensitive_columns', role, name, on) })))
            : <Notice>No column is marked as sensitive. Mark columns in Schema &amp; Metadata.</Notice>}
          {table('Totals only: single rows are refused', matrix.tables.map(name => ({ key: name, name, isOn: role => matrix.data[role].aggregate_only.includes(name), onChange: (role, on) => setData2('aggregate_only', role, name, on) })))}
        </>
      )}
      {changed.length > 0 && (
        <div className="sticky bottom-0 bg-white border border-slate-200 rounded-xl shadow-lg p-3 flex flex-wrap items-center gap-3">
          <span className="flex-1 text-sm text-slate-700">Unsaved changes for {changed.map(role => roleNames[role]).join(' and ')}</span>
          <Button onClick={() => setDraft(null)} disabled={saving}>Discard</Button>
          <Button variant="primary" onClick={() => void save()} disabled={saving}>{saving ? 'Saving...' : 'Save rights'}</Button>
        </div>
      )}
    </>
  );
}

export default function UserManagement({ currentUserId }: { currentUserId: number }) {
  const [tab, setTab] = useState<Tab>('list');
  const [pending, setPending] = useState(0);
  const tabs = [['list', 'User List'], ['pending', `Pending Approvals${pending ? ` (${pending})` : ''}`], ['features', 'Feature Permissions'], ['data', 'Data Access Control']] as const;
  return (
    <div className={page}>
      <Tabs<Tab> label="User administration" tabs={tabs} value={tab} onChange={setTab} />
      {tab === 'list' || tab === 'pending'
        ? <UserList key={tab} pendingOnly={tab === 'pending'} currentUserId={currentUserId} onPending={setPending} />
        : <RoleRights key={tab} view={tab} />}
    </div>
  );
}
