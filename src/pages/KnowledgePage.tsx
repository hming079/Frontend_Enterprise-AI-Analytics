import { useState, useRef, useEffect, useCallback } from 'react';
import {
  BookOpen, Send, FileText, X, ExternalLink, CheckCircle, Sparkles, User,
  Clock, Search, Plus, MoreHorizontal, MessageSquare, ThumbsUp, ThumbsDown, AlertCircle
} from 'lucide-react';
import {
  askQuestion, deleteConversation, getConversation, listConversations, listDocuments, listKnowledgeBases,
  openDocument, sendFeedback, type AnswerDetails, type Citation, type Conversation, type Feedback, type RagMode,
} from '../lib/rag';

// ─── Types ────────────────────────────────────────────────────────────────────

interface Source {
  id: string;
  documentId: number | null;
  title: string;
  file: string;
  page: number;
  excerpt: string;
  score?: number;
}

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: Source[];
  loading?: boolean;
  error?: boolean;
  historyId?: number | null;
  feedback?: Feedback | null;
  meta?: {
    ragMode: string;
    graphNodes: number;
    latencyMs: number;
    model: string;
    isFallback: boolean;
  };
}

function mapCitationsToSources(citations: Citation[] = [], maxSimilarity?: number): Source[] {
  return citations.map((c, idx) => ({
    id: c.chunk_id || `cite-${c.citation_id}-${idx}`,
    documentId: c.document_id ?? null,
    title: `${c.document_name} (Page ${c.page_number})`,
    file: c.document_name,
    page: c.page_number,
    excerpt: c.matched_text,
    score: typeof maxSimilarity === 'number' ? Math.round(maxSimilarity * 100) : undefined,
  }));
}

/** Details shown with an answer; the same data comes from a new answer and from a saved one. */
function answerFields(details: Partial<AnswerDetails>): Pick<Message, 'sources' | 'meta'> {
  return {
    sources: mapCitationsToSources(details.citations, details.max_similarity),
    meta: {
      ragMode: details.rag_mode ?? '',
      graphNodes: details.graph_nodes_traversed ?? 0,
      latencyMs: details.latency_ms ?? 0,
      model: details.model ?? '',
      isFallback: details.is_fallback ?? false,
    },
  };
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : 'Unknown error';
}

const suggestions = [
  'What is the process for handling expired goods?',
  'What is the customer return and exchange policy?',
  'What is the leave approval process for 2026?',
  'What is the sales bonus policy for sales staff?',
  'What is the procedure for reporting a store incident?',
];

const INITIAL_MESSAGES: Message[] = [
  {
    id: '0',
    role: 'assistant',
    content: 'Hello! I am the Knowledge Assistant. I can help you find information in internal documents such as SOPs, operating policies and work guidelines. Ask me a question.',
  },
];

// ─── History Drawer ───────────────────────────────────────────────────────────

interface KnowledgeHistoryDrawerProps {
  open: boolean;
  onClose: () => void;
  onSelectConv: (id: string) => void;
  onDeleteConv: (id: string) => void;
  activeId: string | null;
  items: Conversation[];
  error: string | null;
}

function KnowledgeHistoryDrawer({
  open, onClose, onSelectConv, onDeleteConv, activeId, items, error,
}: KnowledgeHistoryDrawerProps) {
  const [search, setSearch] = useState('');
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  const filtered = items.filter(i => i.title.toLowerCase().includes(search.toLowerCase()));

  useEffect(() => {
    if (!menuOpenId) return;
    const h = () => setMenuOpenId(null);
    document.addEventListener('click', h);
    return () => document.removeEventListener('click', h);
  }, [menuOpenId]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape' && open) onClose(); };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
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
            <p className="text-xs font-semibold text-slate-900">Chat History</p>
            <p className="text-xs text-slate-500">Your saved conversations</p>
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
          {error && <p className="mx-3 mb-2 text-xs text-red-600">{error}</p>}
          {filtered.length > 0 ? (
            <div className="space-y-0.5 px-1">
              {filtered.map(item => (
                <div key={item.id} className="relative group">
                  <button
                    onClick={() => onSelectConv(item.id)}
                    className={`w-full flex flex-col items-start gap-1 px-3 py-2.5 rounded-lg text-left transition-colors ${activeId === item.id ? 'bg-primary-50' : 'hover:bg-slate-50'
                      }`}
                  >
                    <p className={`text-xs leading-snug line-clamp-2 ${activeId === item.id ? 'text-primary-700 font-medium' : 'text-slate-700'
                      }`}>
                      {item.title}
                    </p>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-slate-500">{formatTime(item.updated_at)}</span>
                      <span className="text-xs px-1.5 py-0.5 bg-primary-100 text-primary-700 rounded font-medium">
                        {item.turn_count} question{item.turn_count === 1 ? '' : 's'}
                      </span>
                      {item.kb_name && (
                        <span className="text-xs px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded font-medium">
                          {item.kb_name}
                        </span>
                      )}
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
                        onClick={() => { onSelectConv(item.id); setMenuOpenId(null); }}
                        className="w-full px-3 py-2 text-xs hover:bg-slate-50 text-left text-slate-700"
                      >
                        Open
                      </button>
                      <button
                        onClick={() => { setDeleteTarget(item.id); setMenuOpenId(null); }}
                        className="w-full px-3 py-2 text-xs hover:bg-red-50 text-left text-red-600"
                      >
                        Delete
                      </button>
                    </div>
                  )}

                  {deleteTarget === item.id && (
                    <div className="mx-2 mb-1 p-3 bg-red-50 border border-red-200 rounded-xl">
                      <p className="text-xs text-red-700 font-medium mb-2">Delete this conversation?</p>
                      <div className="flex gap-2">
                        <button
                          onClick={() => setDeleteTarget(null)}
                          className="flex-1 py-1 text-xs border border-slate-200 rounded-lg bg-white text-slate-600"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={() => { onDeleteConv(item.id); setDeleteTarget(null); }}
                          className="flex-1 py-1 text-xs bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-10 text-center px-4">
              <MessageSquare size={24} className="text-slate-400 mb-2" />
              <p className="text-xs text-slate-500">
                {search ? 'No results found.' : 'No conversations yet.'}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Source Preview Panel ─────────────────────────────────────────────────────

function SourcePanel({ source, onClose }: { source: Source; onClose: () => void }) {
  const score = source.score ?? 0;
  const [openError, setOpenError] = useState<string | null>(null);

  useEffect(() => setOpenError(null), [source.id]);

  const handleOpen = async () => {
    if (source.documentId === null) return;
    setOpenError(null);
    try {
      await openDocument(source.documentId, source.page);
    } catch (err) {
      setOpenError(errorText(err));
    }
  };

  return (
    <div className="w-72 border-l border-slate-200 bg-white flex flex-col flex-shrink-0 max-lg:absolute max-lg:inset-y-0 max-lg:right-0 max-lg:z-20 max-lg:shadow-xl">
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
        <div className="flex items-center gap-2">
          <FileText size={14} className="text-primary-600" />
          <span className="text-xs font-semibold text-slate-900">Source Preview</span>
        </div>
        <button aria-label="Close" onClick={onClose} className="p-1 rounded-lg hover:bg-slate-100 text-slate-500">
          <X size={14} />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-4">
        <h4 className="text-sm font-semibold text-slate-900 mb-1">{source.title}</h4>
        <div className="flex items-center gap-3 text-xs text-slate-500 mb-4">
          <span className="flex items-center gap-1 truncate"><FileText size={11} />{source.file}</span>
          <span className="flex-shrink-0">Page {source.page}</span>
        </div>
        <div className="bg-primary-50 border border-primary-200 rounded-xl p-4 mb-4">
          <span className="text-xs font-semibold text-primary-600 uppercase tracking-wide block mb-2">
            Relevant Excerpt
          </span>
          <p className="text-xs text-slate-700 leading-relaxed italic">"{source.excerpt}"</p>
        </div>
        {score > 0 && (
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500">Max Similarity</span>
            <div className="flex items-center gap-2">
              <div className="w-20 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div className="h-full bg-primary-500 rounded-full" style={{ width: `${Math.min(100, score)}%` }} />
              </div>
              <span className="font-medium text-slate-700">{score}%</span>
            </div>
          </div>
        )}
        <button
          onClick={handleOpen}
          disabled={source.documentId === null}
          className="w-full mt-4 flex items-center justify-center gap-1.5 py-2 px-4 border border-primary-200 rounded-lg text-xs font-medium text-primary-600 hover:bg-primary-50 disabled:opacity-50 transition-colors"
        >
          <ExternalLink size={12} />Open Document
        </button>
        {openError && <p className="mt-2 text-xs text-red-600">{openError}</p>}
      </div>
    </div>
  );
}

// ─── Message Renderer ─────────────────────────────────────────────────────────

function MessageBubble({
  msg, onSourceClick, onFeedback,
}: {
  msg: Message;
  onSourceClick: (s: Source) => void;
  onFeedback: (msgId: string, historyId: number, rating: Feedback) => void;
}) {
  if (msg.role === 'user') {
    return (
      <div className="flex justify-end gap-2.5">
        <div className="max-w-lg bg-primary-600 text-white text-sm px-4 py-3 rounded-2xl rounded-tr-sm leading-relaxed">
          {msg.content}
        </div>
        <div className="w-7 h-7 rounded-full bg-primary-100 flex items-center justify-center flex-shrink-0 mt-0.5">
          <User size={13} className="text-primary-600" />
        </div>
      </div>
    );
  }

  if (msg.loading) {
    return (
      <div className="flex gap-2.5">
        <div className="w-7 h-7 rounded-full bg-primary-600 flex items-center justify-center flex-shrink-0">
          <Sparkles size={12} className="text-white" />
        </div>
        <div className="bg-white border border-slate-200 rounded-xl rounded-tl-sm px-4 py-3">
          <div className="flex items-center gap-2">
            <div className="flex gap-1">
              {[0, 1, 2].map(i => (
                <div
                  key={i}
                  className="w-1.5 h-1.5 rounded-full bg-primary-400 animate-pulse"
                  style={{ animationDelay: `${i * 0.2}s` }}
                />
              ))}
            </div>
            <span className="text-xs text-slate-500">Querying RAG & Knowledge Graph...</span>
          </div>
        </div>
      </div>
    );
  }

  const formatContent = (text: string) =>
    text.split('\n').map((line, i) => {
      const parts = line.split(/(\*\*[^*]+\*\*)/g);
      const rendered = parts.map((p, j) =>
        p.startsWith('**') && p.endsWith('**')
          ? <strong key={j} className="text-slate-900 font-semibold">{p.slice(2, -2)}</strong>
          : p
      );
      if (!line.trim()) return <div key={i} className="h-1.5" />;
      return <p key={i} className="text-sm text-slate-700 leading-relaxed">{rendered}</p>;
    });

  return (
    <div className="flex gap-2.5">
      <div className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 ${msg.error ? 'bg-red-100' : 'bg-primary-600'
        }`}>
        {msg.error ? <AlertCircle size={14} className="text-red-600" /> : <Sparkles size={12} className="text-white" />}
      </div>
      <div className="max-w-2xl flex-1">
        <div className={`bg-white border rounded-xl rounded-tl-sm px-4 py-4 shadow-sm ${msg.error ? 'border-red-200 bg-red-50/40' : 'border-slate-200'
          }`}>
          <div className="space-y-0.5 mb-3">{formatContent(msg.content)}</div>

          {msg.sources && msg.sources.length > 0 && (
            <div className="mt-4 pt-4 border-t border-slate-100">
              <div className="flex items-center gap-2 mb-2">
                <CheckCircle size={12} className="text-emerald-500" />
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Sources Verified</span>
                <span className="text-xs text-slate-500">— {msg.sources.length} documents</span>
              </div>
              <div className="space-y-1">
                {msg.sources.map((src, i) => (
                  <button
                    key={src.id}
                    onClick={() => onSourceClick(src)}
                    className="w-full flex items-start gap-2 p-2.5 rounded-lg border border-slate-100 hover:border-primary-200 hover:bg-primary-50 text-left transition-all group"
                  >
                    <div className="w-5 h-5 rounded bg-slate-100 group-hover:bg-primary-100 flex items-center justify-center flex-shrink-0">
                      <span className="text-xs font-bold text-slate-500 group-hover:text-primary-600">{i + 1}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-slate-700 group-hover:text-primary-700 truncate">{src.file}</p>
                      <p className="text-xs text-slate-500">Page {src.page}</p>
                    </div>
                    <ExternalLink size={11} className="text-slate-400 group-hover:text-primary-400 flex-shrink-0 mt-0.5" />
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 text-xs text-slate-500">
            <div className="flex items-center gap-2 flex-wrap">
              {msg.meta && (
                <>
                  <span>{msg.meta.ragMode}</span>
                  <span>· {msg.meta.latencyMs}ms</span>
                  {msg.meta.graphNodes > 0 && <span>· {msg.meta.graphNodes} nodes</span>}
                  {msg.meta.model && <span>· {msg.meta.model}</span>}
                </>
              )}
            </div>
            {typeof msg.historyId === 'number' && (
              <div className="flex items-center gap-1">
                <button aria-label="Helpful"
                  onClick={() => onFeedback(msg.id, msg.historyId!, 'HELPFUL')}
                  className={`p-1 rounded hover:bg-slate-100 ${msg.feedback === 'HELPFUL' ? 'text-emerald-700' : 'text-slate-500'}`}
                  aria-pressed={msg.feedback === 'HELPFUL'}
                  title="Helpful"
                >
                  <ThumbsUp size={12} />
                </button>
                <button aria-label="Unhelpful"
                  onClick={() => onFeedback(msg.id, msg.historyId!, 'UNHELPFUL')}
                  className={`p-1 rounded hover:bg-slate-100 ${msg.feedback === 'UNHELPFUL' ? 'text-red-600' : 'text-slate-500'}`}
                  aria-pressed={msg.feedback === 'UNHELPFUL'}
                  title="Unhelpful"
                >
                  <ThumbsDown size={12} />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function KnowledgePage() {
  const [historyOpen, setHistoryOpen] = useState(() => window.innerWidth >= 1024);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>(INITIAL_MESSAGES);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [selectedSource, setSelectedSource] = useState<Source | null>(null);

  const [kbList, setKbList] = useState<string[]>([]);
  const [selectedKb, setSelectedKb] = useState<string>('');
  const [ragMode, setRagMode] = useState<RagMode>('graph_rag');
  const [docCount, setDocCount] = useState<number | null>(null);

  const [historyItems, setHistoryItems] = useState<Conversation[]>([]);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (messages.length > 1) bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const refreshHistory = useCallback(async () => {
    try {
      setHistoryItems(await listConversations());
      setHistoryError(null);
    } catch (err) {
      setHistoryError(errorText(err));
    }
  }, []);

  useEffect(() => {
    void refreshHistory();
    listKnowledgeBases()
      .then(kbs => setKbList(kbs.map(k => k.kb_name)))
      .catch(() => setKbList([]));
  }, [refreshHistory]);

  useEffect(() => {
    let cancelled = false;
    listDocuments(selectedKb)
      .then(docs => { if (!cancelled) setDocCount(docs.length); })
      .catch(() => { if (!cancelled) setDocCount(null); });
    return () => { cancelled = true; };
  }, [selectedKb]);

  const sendMessage = useCallback(async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    setInput('');
    setLoading(true);
    setSelectedSource(null);

    const userMsg: Message = { id: `${Date.now()}-u`, role: 'user', content: trimmed };
    const loadMsg: Message = { id: `${Date.now()}-l`, role: 'assistant', content: '', loading: true };
    const nextWithLoading = [...messages, userMsg, loadMsg];
    setMessages(nextWithLoading);

    try {
      const data = await askQuestion(trimmed, selectedKb, ragMode, activeConvId);
      const aiMsg: Message = {
        id: `${Date.now()}-a`,
        role: 'assistant',
        content: data.answer,
        historyId: data.history_id,
        feedback: null,
        ...answerFields(data),
      };
      setMessages([...messages, userMsg, aiMsg]);
      setActiveConvId(data.conversation_id);
      void refreshHistory();
    } catch (err) {
      const errMsg: Message = {
        id: `${Date.now()}-e`,
        role: 'assistant',
        error: true,
        content: `RAG query failed: ${errorText(err)}`,
      };
      setMessages([...messages, userMsg, errMsg]);
    } finally {
      setLoading(false);
    }
  }, [activeConvId, loading, messages, ragMode, refreshHistory, selectedKb]);

  const handleFeedback = useCallback(async (msgId: string, historyId: number, rating: Feedback) => {
    try {
      await sendFeedback(historyId, rating);
      setMessages(prev => prev.map(m => (m.id === msgId ? { ...m, feedback: rating } : m)));
    } catch (err) {
      console.error('Feedback failed:', err);
    }
  }, []);

  // While an answer is pending the open conversation must not change under it.
  const handleSelectConv = async (id: string) => {
    if (loading) return;
    setLoading(true);
    try {
      const conv = await getConversation(id);
      setActiveConvId(id);
      setSelectedSource(null);
      setHistoryError(null);
      setMessages([...INITIAL_MESSAGES, ...conv.messages.map((m): Message => ({
        id: m.id,
        role: m.role,
        content: m.content,
        ...(m.role === 'assistant' && {
          historyId: m.history_id,
          feedback: m.feedback === 'HELPFUL' || m.feedback === 'UNHELPFUL' ? m.feedback : null,
          ...answerFields(m.metadata),
        }),
      }))]);
    } catch (err) {
      setHistoryError(errorText(err));
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteConv = async (id: string) => {
    if (loading) return;
    try {
      await deleteConversation(id);
      if (activeConvId === id) handleNewConversation();
      await refreshHistory();
    } catch (err) {
      setHistoryError(errorText(err));
    }
  };

  const handleNewConversation = () => {
    if (loading) return;
    setMessages(INITIAL_MESSAGES);
    setActiveConvId(null);
    setSelectedSource(null);
    setInput('');
  };

  const isDefaultState = messages.length <= 1;

  return (
    <div className="relative flex h-full min-h-0">
      <KnowledgeHistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        onSelectConv={handleSelectConv}
        onDeleteConv={handleDeleteConv}
        activeId={activeConvId}
        items={historyItems}
        error={historyError}
      />

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <div className="flex items-center gap-3 px-5 py-2.5 border-b border-slate-100 bg-white flex-shrink-0 flex-wrap">
          <div className="flex items-center gap-1.5 text-xs text-primary-600">
            <span className="w-1.5 h-1.5 rounded-full bg-primary-500" />
            <span className="font-medium">Enterprise RAG</span>
            <span className="text-slate-500">
              {docCount !== null ? `· ${docCount} documents indexed` : '· live API'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 md:ml-2">
            <select aria-label="Knowledge base"
              value={selectedKb}
              onChange={e => setSelectedKb(e.target.value)}
              className="text-xs border border-slate-200 rounded-lg px-2 py-1 bg-slate-50 text-slate-700"
            >
              <option value="">All KBs</option>
              {kbList.map(kb => <option key={kb} value={kb}>{kb}</option>)}
            </select>

            <select aria-label="Retrieval mode"
              value={ragMode}
              onChange={e => setRagMode(e.target.value as RagMode)}
              className="text-xs border border-slate-200 rounded-lg px-2 py-1 bg-slate-50 text-slate-700"
            >
              <option value="graph_rag">graph_rag</option>
              <option value="hybrid_rag">hybrid_rag</option>
            </select>
          </div>

          <div className="ml-auto flex items-center gap-2">
            <button
              aria-expanded={historyOpen}
              onClick={() => setHistoryOpen(o => !o)}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${historyOpen
                  ? 'bg-primary-50 border-primary-200 text-primary-700'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
            >
              <Clock size={13} />History
            </button>
            <button
              onClick={handleNewConversation}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-primary-600 hover:bg-primary-700 text-white transition-colors"
            >
              <Plus size={13} />New Conversation
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5">
          {isDefaultState ? (
            <div className="max-w-2xl mx-auto">
              <div className="text-center mb-6">
                <div className="w-10 h-10 rounded-2xl bg-primary-50 flex items-center justify-center mx-auto mb-3">
                  <BookOpen size={20} className="text-primary-600" />
                </div>
                <h3 className="text-base font-semibold text-slate-900 mb-1">Knowledge Assistant</h3>
                <p className="text-sm text-slate-500">Search internal documents, SOPs, policies and business processes.</p>
              </div>
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-widest mb-2">Frequently asked questions</p>
                {suggestions.map(s => (
                  <button
                    key={s}
                    onClick={() => sendMessage(s)}
                    className="w-full flex items-center gap-2 px-4 py-3 bg-white border border-slate-200 rounded-xl hover:border-primary-300 hover:bg-primary-50/50 text-left transition-all group"
                  >
                    <div className="w-1.5 h-1.5 rounded-full bg-slate-300 group-hover:bg-primary-400 flex-shrink-0" />
                    <span className="text-sm text-slate-700 group-hover:text-primary-700">{s}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div role="log" aria-label="Conversation" className="max-w-2xl mx-auto space-y-5">
              {messages.map(msg => (
                <MessageBubble
                  key={msg.id}
                  msg={msg}
                  onSourceClick={setSelectedSource}
                  onFeedback={handleFeedback}
                />
              ))}
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <div className="border-t border-slate-200 bg-white px-5 py-4 flex-shrink-0">
          <div className="max-w-2xl mx-auto flex gap-3">
            <textarea aria-label="Your question"
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(input); } }}
              placeholder="Ask about policies, processes or operations..."
              rows={2}
              className="flex-1 px-4 py-3 text-sm border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/40 focus:border-primary-400 resize-none placeholder-slate-500 text-slate-900 leading-relaxed"
            />
            <button
              aria-label="Send question"
              onClick={() => sendMessage(input)}
              disabled={!input.trim() || loading}
              className="px-4 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white rounded-xl transition-colors flex items-center justify-center"
            >
              {loading
                ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                : <Send size={16} />
              }
            </button>
          </div>
          <p className="text-xs text-slate-500 mt-2 max-w-2xl mx-auto">
            Answers are generated from approved internal documents. Click a citation to view its source.
          </p>
        </div>
      </div>

      {selectedSource && (
        <SourcePanel source={selectedSource} onClose={() => setSelectedSource(null)} />
      )}
    </div>
  );
}