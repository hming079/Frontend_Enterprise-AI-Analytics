// src/pages/AIQueryPage.tsx
import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  Brain, Send, ChevronRight, Copy, Pin, Download, ThumbsUp, ThumbsDown,
  CheckCircle, XCircle, RotateCcw, Play, Clock, Plus, Search, MoreHorizontal,
  Trash2, Star, Code, BarChart3, Table, Sparkles, X, ChevronDown, AlertTriangle
} from 'lucide-react';
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell,
} from 'recharts';
import {
  useTextToSqlQuery,
  type QueryResponse,
  type QueryApiError,
  type SuggestedChartType,
} from '../hooks/useTextToSqlQuery';
import { useFeedback } from '../components/Feedback';
import { getStoredToken, sqlConversationsApi } from '../lib/api';

// ─── Config & Conversations API ──────────────────────────────────────────────

interface HistoryItem {
  id: string;
  question: string;
  time: string;
  status: 'success' | 'corrected' | 'failed';
  pinned: boolean;
  response?: QueryResponse;
}

interface Session {
  conversationId?: string | null;
  queryId: string | null;
  question: string;
  sql: string;
  columns: string[];
  rows: Record<string, unknown>[];
  rowCount: number;
  suggestedChartType: SuggestedChartType;
  reportTemplate: QueryResponse['report_template'];
  status: string;
  selectedModel?: string | null;
  confidence?: number | null;
  reviewReason?: string | null;
  requiresReview?: boolean;
  correctionHistoryCount: number;
  pinned: boolean;
  pinnedDashboard?: string;
}

interface ConversationTurn {
  id: string;
  question: string;
  session: Session | null;
  elapsedMs: number | null;
  error?: QueryApiError | null;
  isLoading?: boolean;
}

type ChartChoice = 'auto' | 'bar' | 'line' | 'pie' | 'kpi_card' | 'table';
type ProcessStep = 'idle' | 'submitting' | 'executing' | 'visualizing' | 'done' | 'error';

const availableDatabases = [
  { id: 'business-db', name: 'Maven Toys Demo', type: 'PostgreSQL' },
];

const suggestions = [
  'Revenue by store this quarter?',
  'Top 10 best-selling products this month?',
  'Compare revenue this month vs last month?',
  'Which product had the largest revenue decline?',
  'Which store performed best in Q4?',
  'Total revenue by product category?',
];

const processSteps: { id: Exclude<ProcessStep, 'idle' | 'done' | 'error'>; label: string; detail: string }[] = [
  { id: 'submitting', label: 'Sending query', detail: 'Authenticating Bearer token & routing request' },
  { id: 'executing', label: 'Generating & executing SQL', detail: 'Validating RBAC scope and running against PostgreSQL' },
  { id: 'visualizing', label: 'Building report template', detail: 'Mapping suggested_chart_type and columns' },
];

const COLORS = ['#1E40AF', '#D97706', '#0284C7', '#059669', '#64748B', '#BE185D'];

function toNumber(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const n = Number(val);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function formatTimeLabel(iso?: string): string {
  if (!iso) return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function responseToSession(
  resp: QueryResponse & { conversation_id?: string | null },
  fallbackQuestion: string,
  pinned = false,
): Session {
  const hasCorrections = Array.isArray(resp.correction_history) && resp.correction_history.length > 0;
  return {
    conversationId: resp.conversation_id ?? null,
    queryId: resp.query_id,
    question: resp.question || fallbackQuestion,
    sql: resp.sql ?? '',
    columns: resp.data?.columns ?? [],
    rows: resp.data?.rows ?? [],
    rowCount: resp.data?.row_count ?? resp.data?.rows?.length ?? 0,
    suggestedChartType: resp.suggested_chart_type ?? 'table',
    reportTemplate: resp.report_template,
    status: resp.status || (hasCorrections ? 'corrected' : 'selected'),
    selectedModel: resp.selected_model,
    confidence: resp.confidence,
    reviewReason: resp.review_reason,
    requiresReview: resp.requires_review,
    correctionHistoryCount: resp.correction_history?.length ?? 0,
    pinned,
  };
}

// ─── Sub-components ──────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: HistoryItem['status'] }) {
  const cfg = {
    success: { label: 'Executed', cls: 'bg-emerald-100 text-emerald-700' },
    corrected: { label: 'Auto-corrected', cls: 'bg-amber-100 text-amber-700' },
    failed: { label: 'Failed', cls: 'bg-red-100 text-red-700' },
  }[status];
  return (
    <span className={`inline-block px-1.5 py-0.5 rounded text-xs font-500 ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
}

function ChartTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white border border-slate-200 rounded-lg shadow px-3 py-2 text-xs">
      <p className="font-500 text-slate-700 mb-1">{String(label ?? '')}</p>
      {payload.map((entry: any, idx: number) => (
        <p key={idx} className="text-primary-600">
          {entry.name}: {typeof entry.value === 'number' ? entry.value.toLocaleString() : String(entry.value)}
        </p>
      ))}
    </div>
  );
}

function ErrorBanner({ error, onRetry }: { error: QueryApiError; onRetry?: () => void }) {
  const badge =
    error.status === 401
      ? '401 Unauthorized'
      : error.status === 403
        ? '403 Forbidden'
        : error.status === 422
          ? '422 Validation Error'
          : error.status
            ? `${error.status} Upstream Error`
            : error.kind.toUpperCase();

  return (
    <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-xs text-red-800 space-y-2">
      <div className="flex items-center gap-2">
        <XCircle size={15} className="text-red-600 flex-shrink-0" />
        <span className="font-600">{badge}</span>
        {error.code && (
          <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-700 font-mono text-xs">
            {error.code}
          </span>
        )}
        {onRetry && error.kind !== 'unauthorized' && (
          <button
            type="button"
            onClick={onRetry}
            className="ml-auto px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white font-500"
          >
            Try again
          </button>
        )}
      </div>
      <p className="leading-relaxed">{error.message}</p>
    </div>
  );
}

// ─── History Drawer ───────────────────────────────────────────────────────────

interface HistoryDrawerProps {
  open: boolean;
  onClose: () => void;
  items: HistoryItem[];
  onSelectItem: (item: HistoryItem) => void;
  onDeleteItem: (id: string) => void;
  activeId: string | null;
}

function HistoryDrawer({ open, onClose, items, onSelectItem, onDeleteItem, activeId }: HistoryDrawerProps) {
  const [search, setSearch] = useState('');
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);

  const filtered = items.filter(i => i.question.toLowerCase().includes(search.toLowerCase()));

  useEffect(() => {
    if (!menuOpenId) return;
    const handler = () => setMenuOpenId(null);
    document.addEventListener('click', handler);
    return () => document.removeEventListener('click', handler);
  }, [menuOpenId]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape' && open) onClose(); };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [open, onClose]);

  return (
    <div
      inert={!open}
      className="flex-shrink-0 border-r border-slate-200 bg-white flex flex-col overflow-hidden transition-all duration-200 ease-in-out max-lg:absolute max-lg:inset-y-0 max-lg:left-0 max-lg:z-20 max-lg:shadow-xl"
      style={{ width: open ? 280 : 0 }}
    >
      <div className="w-[280px] flex flex-col h-full">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 flex-shrink-0">
          <div>
            <p className="text-xs font-600 text-slate-900">Conversation History</p>
            <p className="text-xs text-slate-500">Your saved data queries</p>
          </div>
          <button aria-label="Close" onClick={onClose} className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-600">
            <X size={14} />
          </button>
        </div>

        <div className="px-3 py-2.5 border-b border-slate-100 flex-shrink-0">
          <div className="relative">
            <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
            <input aria-label="Search history"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search history..."
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/40 placeholder-slate-500"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto py-2">
          {filtered.length ? (
            <div className="space-y-0.5 px-1.5">
              {filtered.map(item => (
                <div key={item.id} className="relative group">
                  <button
                    onClick={() => onSelectItem(item)}
                    className={`w-full flex flex-col items-start gap-1 px-3 py-2.5 rounded-lg text-left transition-colors ${activeId === item.id ? 'bg-primary-50' : 'hover:bg-slate-50'
                      }`}
                  >
                    <div className="flex items-start justify-between w-full gap-2">
                      <p className={`text-xs leading-snug line-clamp-2 flex-1 ${activeId === item.id ? 'text-primary-700 font-500' : 'text-slate-700'
                        }`}>
                        {item.question}
                      </p>
                      {item.pinned && (
                        <Star size={10} className="text-amber-400 flex-shrink-0 mt-0.5 fill-current" />
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-slate-500">{item.time}</span>
                      <StatusBadge status={item.status} />
                    </div>
                  </button>

                  <button aria-label="More actions"
                    onClick={e => { e.stopPropagation(); setMenuOpenId(menuOpenId === item.id ? null : item.id); }}
                    className="absolute right-2 top-2.5 p-0.5 rounded hover:bg-slate-200 text-slate-500 hover:text-slate-600 transition-opacity"
                  >
                    <MoreHorizontal size={13} />
                  </button>

                  {menuOpenId === item.id && (
                    <div
                      className="absolute right-2 top-8 z-20 bg-white border border-slate-200 rounded-xl shadow-lg py-1 w-32"
                      onClick={e => e.stopPropagation()}
                    >
                      <button
                        onClick={() => { onSelectItem(item); setMenuOpenId(null); }}
                        className="w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-slate-50 text-left text-slate-700"
                      >
                        <ChevronRight size={12} /> Open
                      </button>
                      <button
                        onClick={() => { onDeleteItem(item.id); setMenuOpenId(null); }}
                        className="w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-red-50 text-left text-red-600"
                      >
                        <Trash2 size={12} /> Delete
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-10 text-center px-4">
              <Clock size={24} className="text-slate-400 mb-2" />
              <p className="text-xs text-slate-500">
                {search ? 'No matching queries.' : 'No conversations yet.'}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Processing Timeline ──────────────────────────────────────────────────────

function ProcessingTimeline({
  step,
  question,
  error,
}: {
  step: ProcessStep;
  question: string;
  error: QueryApiError | null;
}) {
  const currentIdx = processSteps.findIndex(s => s.id === step);

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5">
      <div className="flex items-center gap-2 mb-4">
        {step !== 'error' ? (
          <div className="w-4 h-4 border-2 border-primary-500 border-t-transparent rounded-full animate-spin flex-shrink-0" />
        ) : (
          <XCircle size={16} className="text-red-600 flex-shrink-0" />
        )}
        <span className="text-sm font-500 text-slate-900">
          {step === 'error' ? 'Query failed' : 'Processing query...'}
        </span>
        <span className="ml-auto text-xs text-slate-500 truncate max-w-xs hidden md:block">"{question}"</span>
      </div>

      {error && <div className="mb-3"><ErrorBanner error={error} /></div>}

      <div className="space-y-2">
        {processSteps.map((s, idx) => {
          const st: 'done' | 'active' | 'pending' =
            step === 'error'
              ? idx < Math.max(currentIdx, 0) ? 'done' : 'pending'
              : idx < currentIdx ? 'done' : idx === currentIdx ? 'active' : 'pending';

          return (
            <div key={s.id} className="flex items-start gap-3">
              <div className="flex flex-col items-center flex-shrink-0">
                <div className={`w-5 h-5 rounded-full flex items-center justify-center ${st === 'done' ? 'bg-emerald-100' : st === 'active' ? 'bg-primary-100' : 'bg-slate-100'
                  }`}>
                  {st === 'done' && <CheckCircle size={11} className="text-emerald-700" />}
                  {st === 'active' && <div className="w-2 h-2 rounded-full bg-primary-600 animate-pulse" />}
                  {st === 'pending' && <div className="w-1.5 h-1.5 rounded-full bg-slate-300" />}
                </div>
                {idx < processSteps.length - 1 && (
                  <div className={`w-px h-3 ${st === 'done' ? 'bg-emerald-200' : 'bg-slate-150'}`} />
                )}
              </div>
              <div className="pb-0.5 min-w-0">
                <p className={`text-xs font-500 ${st === 'done' ? 'text-emerald-700' : st === 'active' ? 'text-primary-700' : 'text-slate-500'
                  }`}>{s.label}</p>
                {st !== 'pending' && <p className="text-xs text-slate-500 truncate">{s.detail}</p>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Dynamic Chart Renderer ────────────────────────────────────────────────────

function DynamicChart({ session, choice }: { session: Session; choice: ChartChoice }) {
  const { columns, rows, suggestedChartType, reportTemplate } = session;

  if (!rows.length || !columns.length) {
    return (
      <div className="py-10 text-center text-xs text-slate-500">
        No data to chart.
      </div>
    );
  }

  const effectiveType: ChartChoice = choice === 'auto' ? suggestedChartType : choice;

  if (effectiveType === 'kpi_card') {
    const col = columns[0];
    const val = rows[0]?.[col];
    return (
      <div className="py-8 px-6 bg-slate-50 rounded-xl border border-slate-100 text-center">
        <p className="text-xs uppercase tracking-wider text-slate-500 mb-2">{col}</p>
        <p className="text-3xl font-600 text-primary-700">
          {typeof val === 'number' ? val.toLocaleString() : String(val ?? '')}
        </p>
      </div>
    );
  }

  const templateChart = reportTemplate?.chart;
  const numericCols = columns.filter(c => rows.some(r => toNumber(r[c]) !== null));
  const categoryCols = columns.filter(c => !numericCols.includes(c));

  const xAxis =
    templateChart?.x_axis && columns.includes(templateChart.x_axis)
      ? templateChart.x_axis
      : categoryCols[0] ?? columns[0];

  const yAxes =
    templateChart?.y_axis?.filter(c => columns.includes(c)).length
      ? templateChart.y_axis.filter(c => columns.includes(c))
      : numericCols.slice(0, 1);

  const chartData = rows.map((row, idx) => {
    const item: Record<string, unknown> = {
      __label: String(row[xAxis] ?? `Row ${idx + 1}`),
    };
    for (const y of yAxes) {
      item[y] = toNumber(row[y]) ?? 0;
    }
    return item;
  });

  if (!yAxes.length || effectiveType === 'table') {
    return (
      <div className="py-6 text-center text-xs text-slate-500">
        Tabular result ({rows.length} rows). Switch to the <strong>Table</strong> tab for details.
      </div>
    );
  }

  const primaryY = yAxes[0];

  if (effectiveType === 'line') {
    return (
      <ResponsiveContainer width="100%" height={240}>
        <LineChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 32 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
          <XAxis dataKey="__label" tick={{ fontSize: 12, fill: '#475569' }} angle={-20} textAnchor="end" interval={0} />
          <YAxis tick={{ fontSize: 12, fill: '#475569' }} />
          <Tooltip content={<ChartTooltip />} />
          {yAxes.map((y, idx) => (
            <Line
              key={y}
              type="monotone"
              dataKey={y}
              name={y}
              stroke={COLORS[idx % COLORS.length]}
              strokeWidth={2}
              dot={{ r: 3 }}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    );
  }

  if (effectiveType === 'pie') {
    return (
      <ResponsiveContainer width="100%" height={240}>
        <PieChart>
          <Pie
            data={chartData}
            dataKey={primaryY}
            nameKey="__label"
            cx="50%"
            cy="50%"
            outerRadius={85}
            label={({ name, percent }) => `${name} (${((percent ?? 0) * 100).toFixed(0)}%)`}
          >
            {chartData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
          </Pie>
          <Tooltip content={<ChartTooltip />} />
        </PieChart>
      </ResponsiveContainer>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 32 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
        <XAxis dataKey="__label" tick={{ fontSize: 12, fill: '#475569' }} angle={-20} textAnchor="end" interval={0} />
        <YAxis tick={{ fontSize: 12, fill: '#475569' }} />
        <Tooltip content={<ChartTooltip />} />
        {yAxes.map((y, idx) => (
          <Bar key={y} dataKey={y} name={y} fill={COLORS[idx % COLORS.length]} radius={[4, 4, 0, 0]}>
            {yAxes.length === 1 && chartData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
          </Bar>
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

// ─── Query Result ─────────────────────────────────────────────────────────────

function QueryResult({
  session,
  elapsedMs,
  onRerun,
  onTogglePin,
}: {
  session: Session;
  elapsedMs: number | null;
  onRerun: (q: string) => void;
  onTogglePin: (dashboardName?: string) => void;
}) {
  const [tab, setTab] = useState<'chart' | 'table' | 'sql'>('chart');
  const [chartChoice, setChartChoice] = useState<ChartChoice>('auto');
  const [copied, setCopied] = useState(false);
  const [pinMenuOpen, setPinMenuOpen] = useState(false);
  const pinMenuRef = useRef<HTMLDivElement>(null);

  const dashboards = ['Executive Overview', 'Sales Performance', 'Marketing Analytics'];
  const tableColumns = session.reportTemplate?.table?.columns?.length
    ? session.reportTemplate.table.columns
    : session.columns;

  useEffect(() => {
    setChartChoice('auto');
  }, [session.queryId, session.question]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (pinMenuRef.current && !pinMenuRef.current.contains(e.target as Node)) {
        setPinMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const copySql = () => {
    if (!session.sql) return;
    navigator.clipboard.writeText(session.sql);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const exportCsv = () => {
    if (!session.rows.length || !tableColumns.length) return;
    const escape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [
      tableColumns.map(escape).join(','),
      ...session.rows.map(r => tableColumns.map(c => escape(r[c])).join(',')),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `query_${session.queryId ?? 'result'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-3 animate-fade-in">
      {session.reviewReason === 'Access denied' && (
        <div className="flex items-center gap-2 px-4 py-2.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800">
          <AlertTriangle size={14} className="text-amber-700 flex-shrink-0" />
          <span>Results are filtered by the current account's access scope (RBAC).</span>
        </div>
      )}

      {session.correctionHistoryCount > 0 && (
        <div className="flex items-center gap-2 px-4 py-2.5 bg-amber-50 border border-amber-200 rounded-xl text-xs">
          <RotateCcw size={13} className="text-amber-700 flex-shrink-0" />
          <span className="font-600 text-amber-700">SQL Self-Correction</span>
          <span className="text-amber-700">Self-corrections before execution: {session.correctionHistoryCount}.</span>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="flex items-start gap-3">
          <div className="w-7 h-7 rounded-full bg-primary-600 flex items-center justify-center flex-shrink-0">
            <Sparkles size={13} className="text-white" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <span className="text-xs font-600 text-slate-900">Query Result</span>
              <span className="text-xs px-1.5 py-0.5 bg-emerald-100 text-emerald-700 rounded-full font-500">
                {session.status}
              </span>
              <span className="text-xs text-slate-500">
                {session.rowCount} rows{elapsedMs !== null ? ` · ${(elapsedMs / 1000).toFixed(2)}s` : ''}
                {session.selectedModel ? ` · ${session.selectedModel}` : ''}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Suggested chart: <strong className="text-slate-700">{session.suggestedChartType}</strong>
              {session.reportTemplate?.chart
                ? ` · X: ${session.reportTemplate.chart.x_axis} · Y: ${session.reportTemplate.chart.y_axis.join(', ')}`
                : ''}
            </p>
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="flex items-center border-b border-slate-100 px-4">
          {([
            { id: 'chart', label: 'Chart', icon: BarChart3 },
            { id: 'table', label: 'Table', icon: Table },
            { id: 'sql', label: 'SQL', icon: Code },
          ] as const).map(t => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-1.5 px-4 py-3 text-xs font-500 border-b-2 transition-colors ${tab === t.id ? 'border-primary-600 text-primary-700' : 'border-transparent text-slate-500 hover:text-slate-700'
                  }`}
              >
                <Icon size={13} />
                {t.label}
              </button>
            );
          })}
          <div className="ml-auto py-2">
            <select aria-label="Chart type"
              value={chartChoice}
              onChange={e => setChartChoice(e.target.value as ChartChoice)}
              className="text-xs border border-slate-200 rounded-lg px-2 py-1 bg-white text-slate-600 focus:outline-none focus:ring-2 focus:ring-primary-500/40"
            >
              <option value="auto">Auto ({session.suggestedChartType})</option>
              <option value="bar">Bar Chart</option>
              <option value="line">Line Chart</option>
              <option value="pie">Pie Chart</option>
              <option value="kpi_card">KPI Card</option>
              <option value="table">Table Only</option>
            </select>
          </div>
        </div>

        <div className="p-5">
          {tab === 'chart' && <DynamicChart session={session} choice={chartChoice} />}

          {tab === 'table' && (
            session.rows.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50">
                      {tableColumns.map(col => (
                        <th key={col} className="px-4 py-2.5 text-left text-xs font-600 text-slate-500 uppercase tracking-wide">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {session.rows.map((row, rIdx) => (
                      <tr key={rIdx} className="border-t border-slate-50">
                        {tableColumns.map(col => {
                          const val = row[col];
                          return (
                            <td key={col} className="px-4 py-2.5 text-slate-800 whitespace-nowrap">
                              {typeof val === 'number' ? val.toLocaleString() : String(val ?? '')}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="py-10 text-center text-xs text-slate-500">
                The query returned 0 rows.
              </div>
            )
          )}

          {tab === 'sql' && (
            <div className="relative bg-slate-900 rounded-xl overflow-hidden">
              <div className="flex items-center justify-between px-4 py-2.5 bg-slate-800 border-b border-slate-700">
                <span className="text-xs font-mono text-slate-400">Generated SQL</span>
                <button onClick={copySql} className="text-xs text-slate-500 hover:text-white flex items-center gap-1">
                  <Copy size={10} />{copied ? 'Copied!' : 'Copy'}
                </button>
              </div>
              <pre className="px-4 py-4 text-xs font-mono text-slate-200 overflow-x-auto leading-relaxed whitespace-pre">
                {session.sql || '-- No SQL was returned'}
              </pre>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 px-5 pb-4 flex-wrap">
          <button onClick={copySql} disabled={!session.sql} className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 text-slate-600 font-500">
            <Copy size={12} />{copied ? 'Copied!' : 'Copy SQL'}
          </button>
          <button onClick={() => onRerun(session.question)} className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-slate-200 rounded-lg hover:bg-slate-50 text-slate-600 font-500">
            <Play size={12} />Re-run
          </button>
          <div className="flex items-center gap-1 ml-1">
            <button aria-label="Helpful" className="p-1.5 rounded-lg border border-slate-200 hover:bg-green-50 text-slate-500 hover:text-green-700">
              <ThumbsUp size={12} />
            </button>
            <button aria-label="Not helpful" className="p-1.5 rounded-lg border border-slate-200 hover:bg-red-50 text-slate-500 hover:text-red-600">
              <ThumbsDown size={12} />
            </button>
          </div>

          <div className="ml-auto flex items-center gap-2">
            <button onClick={exportCsv} disabled={!session.rows.length} className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 text-slate-600 font-500">
              <Download size={12} />Export CSV
            </button>

            <div className="relative" ref={pinMenuRef}>
              <button
                onClick={() => {
                  if (session.pinned) onTogglePin();
                  else setPinMenuOpen(o => !o);
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg font-500 transition-colors ${session.pinned
                  ? 'bg-amber-50 border border-amber-200 text-amber-700 hover:bg-amber-100'
                  : 'bg-primary-600 hover:bg-primary-700 text-white'
                  }`}
              >
                <Pin size={12} />
                {session.pinned ? `✓ Pinned to ${session.pinnedDashboard || 'Dashboard'}` : 'Pin to Dashboard'}
              </button>

              {pinMenuOpen && !session.pinned && (
                <div className="absolute right-0 bottom-full mb-2 w-48 bg-white border border-slate-200 rounded-xl shadow-lg py-1 z-10">
                  {dashboards.map(db => (
                    <button
                      key={db}
                      onClick={() => { onTogglePin(db); setPinMenuOpen(false); }}
                      className="w-full text-left px-3 py-2 text-xs text-slate-700 hover:bg-slate-50 hover:text-primary-600"
                    >
                      {db}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Welcome State ────────────────────────────────────────────────────────────

function WelcomeState({ onSuggestion }: { onSuggestion: (s: string) => void }) {
  return (
    <div className="flex flex-col items-center justify-center h-full text-center py-10 px-6 max-w-lg mx-auto">
      <div className="w-12 h-12 rounded-2xl bg-primary-50 flex items-center justify-center mb-4">
        <Brain size={24} className="text-primary-600" />
      </div>
      <h3 className="text-base font-600 text-slate-900 mb-1">AI Data Analyst</h3>
      <p className="text-sm text-slate-500 mb-6 leading-relaxed">
        Ask a question about your retail data. The system calls <code className="text-xs">POST /api/query</code> directly, generates SQL and builds charts from the actual results.
      </p>
      <div className="w-full grid grid-cols-1 gap-2 text-left">
        <p className="text-xs font-600 text-slate-500 uppercase tracking-widest mb-1">Suggested questions</p>
        {suggestions.map(s => (
          <button
            key={s}
            onClick={() => onSuggestion(s)}
            className="flex items-center gap-2 px-4 py-3 bg-white border border-slate-200 rounded-xl hover:border-primary-300 hover:bg-primary-50/50 text-left transition-all group"
          >
            <ChevronRight size={13} className="text-slate-500 group-hover:text-primary-500 flex-shrink-0" />
            <span className="text-sm text-slate-700 group-hover:text-primary-700">{s}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function AIQueryPage() {
  const { toast, confirm } = useFeedback();
  const [historyOpen, setHistoryOpen] = useState(() => window.innerWidth >= 1024);
  const [historyItems, setHistoryItems] = useState<HistoryItem[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [turns, setTurns] = useState<ConversationTurn[]>([]);
  const [input, setInput] = useState('');
  const [selectedDb, setSelectedDb] = useState(availableDatabases[0].id);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const queryOptions = useMemo(
    () => ({
      getToken: getStoredToken,
    }),
    [],
  );

  const { stage, isLoading, error, elapsedMs, execute, reset, hydrate } =
    useTextToSqlQuery(queryOptions);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [turns.length, isLoading]);

  const refreshConversations = useCallback(async () => {
    try {
      const list = await sqlConversationsApi.list();
      setHistoryItems(prev => {
        const prevMap = new Map(prev.map(i => [i.id, i]));
        return list.map(conv => {
          const existing = prevMap.get(conv.id);
          return {
            id: conv.id,
            question: conv.title,
            time: formatTimeLabel(conv.updated_at),
            status: existing?.status ?? 'success',
            pinned: existing?.pinned ?? false,
            response: existing?.response,
          };
        });
      });
    } catch {
      // Keep the current list if the API is not available
    }
  }, []);

  useEffect(() => {
    void refreshConversations();
  }, [refreshConversations]);

  const runQuery = useCallback(
    async (q: string) => {
      const trimmed = q.trim();
      if (!trimmed) return;

      const tempTurnId = `turn-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setInput('');
      setTurns(prev => [
        ...prev,
        {
          id: tempTurnId,
          question: trimmed,
          session: null,
          elapsedMs: null,
          error: null,
          isLoading: true,
        },
      ]);

      const resp = await execute(trimmed, 'single', activeConversationId);
      const nowLabel = formatTimeLabel();

      if (resp) {
        const convId = resp.conversation_id ?? activeConversationId;
        if (resp.conversation_id) {
          setActiveConversationId(resp.conversation_id);
        }

        if (resp.status === 'error') {
          setTurns(prev =>
            prev.map(t =>
              t.id === tempTurnId
                ? {
                  ...t,
                  isLoading: false,
                  error: {
                    kind: 'upstream',
                    status: 500,
                    message: resp.review_reason || 'The query failed to run.',
                  } as QueryApiError,
                }
                : t,
            ),
          );
          if (resp.conversation_id) void refreshConversations();
          return;
        }

        const nextSession = responseToSession(resp, trimmed, false);
        setTurns(prev =>
          prev.map(t =>
            t.id === tempTurnId
              ? {
                ...t,
                id: resp.query_id || tempTurnId,
                session: nextSession,
                elapsedMs: elapsedMs ?? null,
                isLoading: false,
                error: null,
              }
              : t,
          ),
        );

        if (convId) {
          setHistoryItems(prev => [
            {
              id: convId,
              question: prev.find(i => i.id === convId)?.question || trimmed,
              time: nowLabel,
              status: resp.correction_history?.length ? 'corrected' : 'success',
              pinned: false,
              response: resp,
            },
            ...prev.filter(i => i.id !== convId),
          ]);
        }
        void refreshConversations();
      } else {
        setTurns(prev =>
          prev.map(t =>
            t.id === tempTurnId
              ? { ...t, isLoading: false }
              : t,
          ),
        );
        void refreshConversations();
      }
    },
    [activeConversationId, elapsedMs, execute, refreshConversations],
  );

  // Sync hook error onto the latest pending/failed turn when execute() returns null
  useEffect(() => {
    if (!error) return;
    setTurns(prev => {
      if (!prev.length) return prev;
      const last = prev[prev.length - 1];
      if (last.session || last.error) return prev;
      return [
        ...prev.slice(0, -1),
        { ...last, isLoading: false, error },
      ];
    });
  }, [error]);

  const handleSelectHistory = async (item: HistoryItem) => {
    setActiveConversationId(item.id);
    try {
      const detail = await sqlConversationsApi.get(item.id);
      const messages = detail.messages || [];
      const parsedTurns: ConversationTurn[] = [];
      let pendingUserQuestion: string | null = null;

      for (let i = 0; i < messages.length; i++) {
        const msg = messages[i];
        if (msg.role === 'user') {
          if (pendingUserQuestion !== null) {
            parsedTurns.push({
              id: `msg-${i - 1}`,
              question: pendingUserQuestion,
              session: null,
              elapsedMs: null,
              isLoading: false,
            });
          }
          pendingUserQuestion = msg.content || item.question;
        } else if (msg.role === 'assistant') {
          const savedResp = msg.metadata?.response as QueryResponse | undefined;
          const qText = savedResp?.question || pendingUserQuestion || item.question;
          parsedTurns.push({
            id: msg.id || savedResp?.query_id || `msg-${i}`,
            question: qText,
            // A failed query has no result to show, so it reopens with its error.
            error: savedResp?.status === 'error'
              ? {
                kind: 'upstream',
                status: 500,
                message: savedResp.review_reason || 'The query failed to run.',
              }
              : null,
            session: savedResp && savedResp.status !== 'error'
              ? responseToSession(
                { ...savedResp, conversation_id: detail.conversation.id },
                qText,
                item.pinned,
              )
              : null,
            elapsedMs: null,
            isLoading: false,
          });
          pendingUserQuestion = null;
        }
      }

      if (pendingUserQuestion !== null) {
        parsedTurns.push({
          id: `msg-last-user`,
          question: pendingUserQuestion,
          session: null,
          elapsedMs: null,
          isLoading: false,
        });
      }

      setTurns(parsedTurns);
      const lastWithSession = [...parsedTurns].reverse().find(t => t.session);
      if (lastWithSession?.session) {
        hydrate(
          {
            query_id: lastWithSession.session.queryId,
            question: lastWithSession.session.question,
            sql: lastWithSession.session.sql,
            status: lastWithSession.session.status,
            selected_model: lastWithSession.session.selectedModel ?? null,
            confidence: lastWithSession.session.confidence ?? null,
            review_reason: lastWithSession.session.reviewReason ?? null,
            requires_review: lastWithSession.session.requiresReview ?? false,
            correction_history: [],
            suggested_chart_type: lastWithSession.session.suggestedChartType,
            report_template: lastWithSession.session.reportTemplate,
            data: {
              columns: lastWithSession.session.columns,
              rows: lastWithSession.session.rows,
              row_count: lastWithSession.session.rowCount,
            },
          } as QueryResponse,
          lastWithSession.question,
        );
      } else {
        reset();
      }
    } catch (err) {
      setTurns([]);
      reset();
      toast('error', `Could not load the conversation: ${err instanceof Error ? err.message : 'Unknown error'}`);
    }
  };

  const handleDeleteHistory = async (id: string) => {
    const ok = await confirm({
      title: 'Delete query history?',
      message: 'This conversation and its results will be deleted. This cannot be undone.',
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    try {
      await sqlConversationsApi.delete(id);
      toast('success', 'The conversation was deleted.');
    } catch (err) {
      // It still exists on the server, so it stays in the list.
      toast('error', `Could not delete the conversation: ${err instanceof Error ? err.message : 'Unknown error'}`);
      return;
    }
    setHistoryItems(prev => prev.filter(i => i.id !== id));
    if (activeConversationId === id) {
      setActiveConversationId(null);
      setTurns([]);
      reset();
    }
  };

  const handleNewQuery = () => {
    setActiveConversationId(null);
    setTurns([]);
    reset();
    textareaRef.current?.focus();
  };

  const handleTogglePin = (turnId: string, dashboardName?: string) => {
    setTurns(prev =>
      prev.map(t => {
        if (t.id !== turnId || !t.session) return t;
        const nextPinned = !t.session.pinned;
        const nextDashboard = nextPinned ? dashboardName : undefined;
        if (activeConversationId) {
          setHistoryItems(items =>
            items.map(i => (i.id === activeConversationId ? { ...i, pinned: nextPinned } : i)),
          );
        }
        return {
          ...t,
          session: { ...t.session, pinned: nextPinned, pinnedDashboard: nextDashboard },
        };
      }),
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runQuery(input);
  };

  return (
    <div className="relative flex h-full min-h-0">
      <HistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        items={historyItems}
        onSelectItem={item => { void handleSelectHistory(item); }}
        onDeleteItem={id => { void handleDeleteHistory(id); }}
        activeId={activeConversationId}
      />

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 px-5 py-2.5 border-b border-slate-100 bg-white flex-shrink-0">
          <div className="relative flex items-center gap-1.5 text-xs text-emerald-700">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            <select aria-label="Database"
              value={selectedDb}
              onChange={e => setSelectedDb(e.target.value)}
              className="font-500 bg-transparent outline-none cursor-pointer appearance-none pr-5 py-0.5 text-emerald-700 hover:text-emerald-700"
            >
              {availableDatabases.map(db => (
                <option key={db.id} value={db.id} className="text-slate-700">
                  {db.name} · {db.type}
                </option>
              ))}
            </select>
            <ChevronDown size={12} className="absolute right-0 top-1/2 -translate-y-1/2 pointer-events-none text-emerald-700" />
          </div>

          <div className="ml-auto flex items-center gap-2">
            <button
              aria-expanded={historyOpen}
              onClick={() => setHistoryOpen(o => !o)}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-500 rounded-lg border transition-colors ${historyOpen ? 'bg-primary-50 border-primary-200 text-primary-700' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
            >
              <Clock size={13} />
              History
            </button>
            <button
              onClick={handleNewQuery}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-600 rounded-lg bg-primary-600 hover:bg-primary-700 text-white transition-colors"
            >
              <Plus size={13} />
              New Query
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          <div className="max-w-3xl mx-auto px-5 py-5 space-y-6">
            {turns.length === 0 && (
              <WelcomeState onSuggestion={q => { setInput(q); textareaRef.current?.focus(); }} />
            )}

            {turns.map((turn, idx) => {
              const isLast = idx === turns.length - 1;
              return (
                <div key={turn.id} className="space-y-4 animate-fade-in">
                  <div className="flex justify-end">
                    <div className="bg-primary-600 text-white text-sm px-4 py-3 rounded-2xl rounded-tr-sm max-w-md leading-relaxed">
                      {turn.question}
                    </div>
                  </div>

                  {turn.isLoading && (
                    <ProcessingTimeline
                      step={isLast ? stage : 'executing'}
                      question={turn.question}
                      error={turn.error ?? null}
                    />
                  )}

                  {!turn.isLoading && turn.error && (
                    <ErrorBanner error={turn.error} onRetry={() => void runQuery(turn.question)} />
                  )}

                  {turn.session && (
                    <QueryResult
                      session={turn.session}
                      elapsedMs={turn.elapsedMs}
                      onRerun={q => void runQuery(q)}
                      onTogglePin={dashboardName => handleTogglePin(turn.id, dashboardName)}
                    />
                  )}
                </div>
              );
            })}

            <div ref={bottomRef} />
          </div>
        </div>

        <div className="border-t border-slate-200 bg-white px-5 py-4 flex-shrink-0">
          <form onSubmit={handleSubmit} className="max-w-3xl mx-auto">
            <div className="relative">
              <textarea aria-label="Your question"
                ref={textareaRef}
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void runQuery(input);
                  }
                }}
                placeholder="What data would you like to analyze? Example: Revenue by store this month..."
                rows={2}
                disabled={isLoading}
                className="w-full px-4 py-3 pr-28 text-sm border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/40 focus:border-primary-400 resize-none placeholder-slate-500 disabled:opacity-50 leading-relaxed"
              />
              <button
                type="submit"
                disabled={!input.trim() || isLoading}
                className="absolute right-2.5 bottom-2.5 flex items-center gap-1.5 px-4 py-2 bg-primary-600 hover:bg-primary-700 disabled:opacity-40 text-white text-xs font-600 rounded-lg transition-colors"
              >
                {isLoading ? (
                  <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <><Send size={12} />Analyze</>
                )}
              </button>
            </div>
            <p className="text-xs text-slate-500 mt-2">
              Press Enter to send · Shift+Enter for a new line · SQL is validated and checked against RBAC before execution
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}
