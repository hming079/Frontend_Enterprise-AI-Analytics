import { useState } from 'react';
import { Field, FormError, inputClass } from '../../components/AuthForm';
import { useFeedback } from '../../components/Feedback';
import { Badge, Button, card, errorText, LoadState, Notice, page } from '../../components/ui';
import { useLoad } from '../../hooks/useLoad';
import { useSubmit } from '../../hooks/useSubmit';
import { settingsApi, type ModuleName, type Provider, type Settings } from '../../lib/adminApi';

const modules: [ModuleName, string][] = [['text_to_sql', 'Data questions (Text-to-SQL)'], ['rag', 'Document questions (RAG)']];
const sources = { settings: 'chosen here', benchmark: 'best model of the benchmark', environment: 'server configuration' };
const text = (value: number | string | null) => (value === null ? '' : String(Number(value)));
const number = (value: string) => (value.trim() === '' ? null : Number(value));

function ModelForm({ settings, onSaved }: { settings: Settings; onSaved: (settings: Settings) => void }) {
  const { toast } = useFeedback();
  const { busy, error, onSubmit } = useSubmit();
  const initial = (name: ModuleName) => (settings.models[name].source === 'settings' ? { provider: settings.models[name].provider, model: settings.models[name].model } : { provider: '', model: '' });
  const [choice, setChoice] = useState({ text_to_sql: initial('text_to_sql'), rag: initial('rag') });
  const [limit, setLimit] = useState(text(settings.daily_token_limit));
  const save = async () => {
    const body = (name: ModuleName) => (choice[name].provider ? choice[name] : null);
    onSaved(await settingsApi.save({ text_to_sql: body('text_to_sql'), rag: body('rag'), daily_token_limit: number(limit) }));
    toast('success', 'Settings saved. They apply to the next question.');
  };
  return (
    <form onSubmit={onSubmit(save)} className={`${card} p-5 space-y-5`}>
      <h2 className="text-base font-600 text-slate-900">Models and limit</h2>
      {modules.map(([name, label]) => {
        const current = settings.models[name];
        return (
          <fieldset key={name} className="grid sm:grid-cols-2 gap-3">
            <legend className="text-sm font-500 text-slate-900 mb-2">{label}<span className="block text-xs font-400 text-slate-500">Now: {current.provider} / {current.model}, {sources[current.source]}</span></legend>
            <div>
              <label htmlFor={`${name}-provider`} className="block text-xs font-500 text-slate-700 mb-1.5">Provider</label>
              <select id={`${name}-provider`} className={inputClass} value={choice[name].provider}
                onChange={e => setChoice(c => ({ ...c, [name]: { provider: e.target.value, model: settings.providers.find(p => p.name === e.target.value)?.default_model ?? '' } }))}>
                <option value="">Automatic</option>
                {current.options.map(option => <option key={option} value={option}>{settings.providers.find(p => p.name === option)?.label}</option>)}
              </select>
            </div>
            {choice[name].provider && <Field id={`${name}-model`} label="Model" required maxLength={100} value={choice[name].model} onChange={e => setChoice(c => ({ ...c, [name]: { ...c[name], model: e.target.value } }))} hint="Tried with one short request before saving." />}
          </fieldset>
        );
      })}
      <div className="sm:w-1/2 sm:pr-1.5"><Field id="token-limit" label="AI tokens per account and day" type="number" min={0} value={limit} onChange={e => setLimit(e.target.value)} hint="Empty means unlimited. Can be changed per account in Users & Roles." /></div>
      <FormError message={error} />
      <div className="flex justify-end"><Button type="submit" variant="primary" disabled={busy}>{busy ? 'Saving...' : 'Save settings'}</Button></div>
    </form>
  );
}

function ProviderForm({ provider, onSaved }: { provider: Provider; onSaved: (settings: Settings) => void }) {
  const { toast, confirm } = useFeedback();
  const { busy, error, run, onSubmit } = useSubmit();
  const [key, setKey] = useState('');
  const [model, setModel] = useState(provider.default_model);
  const [prices, setPrices] = useState({ input_price: text(provider.input_price), output_price: text(provider.output_price), embedding_price: text(provider.embedding_price) });
  const id = `provider-${provider.name}`;
  const save = async () => {
    onSaved(await settingsApi.saveProvider(provider.name, {
      api_key: key.trim() || null, model: model.trim() || null,
      input_price: number(prices.input_price), output_price: number(prices.output_price), embedding_price: number(prices.embedding_price),
    }));
    setKey('');
    toast('success', key ? 'The new key works and is in use.' : 'Prices saved.');
  };
  const test = () => run(async () => { toast('success', (await settingsApi.test(provider.name, { api_key: key.trim() || null, model: model.trim() || null })).message); });
  const remove = async () => {
    if (!await confirm({ title: `Remove the saved ${provider.label} key?`, message: 'The key of the server configuration is used again, if there is one.', confirmLabel: 'Remove key', danger: true })) return;
    try { onSaved(await settingsApi.removeKey(provider.name)); toast('success', 'The key was removed.'); } catch (err) { toast('error', errorText(err)); }
  };
  return (
    <form onSubmit={onSubmit(save)} aria-label={provider.label} className={`${card} p-5 space-y-4`}>
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="flex-1 text-sm font-600 text-slate-900">{provider.label}</h3>
        {provider.key_source ? <Badge tone="green">Key {provider.masked_key}, {provider.key_source === 'settings' ? 'saved here' : 'from the server'}</Badge> : <Badge>No key</Badge>}
      </div>
      {provider.error && <Notice tone="red">{provider.error}</Notice>}
      <div className="grid sm:grid-cols-2 gap-4">
        <Field id={`${id}-key`} label="New API key" type="password" autoComplete="new-password" minLength={8} maxLength={500} value={key} onChange={e => setKey(e.target.value)} hint="Stored encrypted and never shown again. A key that fails is not saved." />
        <Field id={`${id}-model`} label="Model for the test" maxLength={100} value={model} onChange={e => setModel(e.target.value)} />
      </div>
      <fieldset>
        <legend className="text-xs font-500 text-slate-700 mb-1.5">Price in USD per 1 million tokens. Without it the cost is shown as "No price set".</legend>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {([['input_price', 'Input'], ['output_price', 'Output'], ['embedding_price', 'Embedding']] as const).map(([field, label]) => (
            <Field key={field} id={`${id}-${field}`} label={label} type="number" min={0} step="any" value={prices[field]} onChange={e => setPrices(p => ({ ...p, [field]: e.target.value }))} />
          ))}
        </div>
      </fieldset>
      <FormError message={error} />
      <div className="flex flex-wrap justify-end gap-2">
        {provider.key_source === 'settings' && <Button variant="danger" disabled={busy} onClick={() => void remove()}>Remove key</Button>}
        <Button disabled={busy || (!key && !provider.key_source)} onClick={() => void test()}>{busy ? 'Checking...' : 'Test key'}</Button>
        <Button type="submit" variant="primary" disabled={busy}>Save</Button>
      </div>
    </form>
  );
}

export default function SystemSettings() {
  const { data, setData, error, loading, reload } = useLoad(settingsApi.get);
  const [version, setVersion] = useState(0);
  const saved = (settings: Settings) => { setData(settings); setVersion(v => v + 1); };
  return (
    <div className={`${page} max-w-4xl`}>
      <LoadState loading={loading} error={error} hasData={!!data} onRetry={() => void reload()} />
      {data && !data.email_configured && <Notice>SMTP is not configured, so registration codes and approval messages cannot be sent.</Notice>}
      {data && (
        <>
          <ModelForm key={`models-${version}`} settings={data} onSaved={saved} />
          <h2 className="pt-2 text-base font-600 text-slate-900">LLM providers</h2>
          {data.providers.map(provider => <ProviderForm key={`${provider.name}-${version}`} provider={provider} onSaved={saved} />)}
        </>
      )}
    </div>
  );
}
