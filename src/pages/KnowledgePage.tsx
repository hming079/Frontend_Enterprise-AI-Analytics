import { useState, useRef, useEffect, useCallback } from 'react';
import {
  BookOpen, Send, FileText, X, ExternalLink, CheckCircle, Sparkles, User,
  Clock, Search, Plus, MoreHorizontal, MessageSquare, ThumbsUp, ThumbsDown, AlertCircle
} from 'lucide-react';
import { ragApi, ragConversationsApi } from '../lib/api';

// ─── Config & Auth Helper ─────────────────────────────────────────────────────

interface ApiCitation {
  citation_id: number;
  document_name: string;
  page_number: number;
  chunk_id: string;
  matched_text: string;
}

interface RagQueryResponse {
  question: string;
  answer: string;
  rag_mode: string;
  graph_nodes_traversed: number;
  citations: ApiCitation[];
  max_similarity: number;
  is_fallback: boolean;
  provider: string;
  model: string;
  latency_ms: number;
  tokens: { prompt: number; completion: number; total: number };
  history_id: number | null;
  conversation_id?: string | null;
}

interface KnowledgeBaseItem {
  kb_name?: string;
  name?: string;
  description?: string;
}

interface DocumentItem {
  document_id?: number | string;
  id?: number | string;
  file_name?: string;
  name?: string;
  kb_name?: string;
  chunk_count?: number;
  status?: string;
}

interface Source {
  id: string;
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
  feedback?: 'HELPFUL' | 'UNHELPFUL' | null;
  meta?: {
    ragMode: string;
    graphNodes: number;
    latencyMs: number;
    model: string;
    isFallback: boolean;
  };
}

interface ConvHistory {
  id: string;
  question: string;
  time: string;
  citations: number;
  category?: string;
}

function mapCitationsToSources(citations: ApiCitation[] = [], maxSimilarity?: number): Source[] {
  return citations.map((c, idx) => ({
    id: c.chunk_id || `cite-${c.citation_id}-${idx}`,
    title: `${c.document_name} (Trang ${c.page_number})`,
    file: c.document_name,
    page: c.page_number,
    excerpt: c.matched_text,
    score: typeof maxSimilarity === 'number' ? Math.round(maxSimilarity * 100) : undefined,
  }));
}

function formatTimeLabel(iso?: string): string {
  if (!iso) return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

const suggestions = [
  'Quy trình xử lý hàng hóa hết hạn như thế nào?',
  'Chính sách đổi trả hàng của khách hàng?',
  'Quy trình duyệt nghỉ phép năm 2026?',
  'Chính sách thưởng doanh số cho nhân viên bán hàng?',
  'Thủ tục báo cáo sự cố cửa hàng?',
];

const INITIAL_MESSAGES: Message[] = [
  {
    id: '0',
    role: 'assistant',
    content: 'Xin chào! Tôi là Knowledge Assistant. Tôi có thể giúp bạn tra cứu thông tin từ các tài liệu nội bộ như SOP, chính sách vận hành, hướng dẫn nghiệp vụ. Hãy đặt câu hỏi.',
  },
];

// ─── History Drawer ───────────────────────────────────────────────────────────

interface KnowledgeHistoryDrawerProps {
  open: boolean;
  onClose: () => void;
  onSelectConv: (id: string) => void;
  onDeleteConv: (id: string) => void;
  activeId: string | null;
  items: ConvHistory[];
}

function KnowledgeHistoryDrawer({
  open, onClose, onSelectConv, onDeleteConv, activeId, items,
}: KnowledgeHistoryDrawerProps) {
  const [search, setSearch] = useState('');
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  const filtered = items.filter(i => i.question.toLowerCase().includes(search.toLowerCase()));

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
      className="flex-shrink-0 border-r border-slate-200 bg-white flex flex-col overflow-hidden transition-all duration-200 ease-in-out"
      style={{ width: open ? 280 : 0 }}
    >
      <div className="w-[280px] flex flex-col h-full">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 flex-shrink-0">
          <div>
            <p className="text-xs font-semibold text-slate-900">Chat History</p>
            <p className="text-[10px] text-slate-400">Đồng bộ PostgreSQL (RAG)</p>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600">
            <X size={14} />
          </button>
        </div>

        <div className="px-3 py-2.5 border-b border-slate-100 flex-shrink-0">
          <div className="relative">
            <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Tìm trong lịch sử..."
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-violet-500/20 placeholder-slate-400"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto py-2">
          {filtered.length > 0 ? (
            <div className="space-y-0.5 px-1">
              {filtered.map(item => (
                <div key={item.id} className="relative group">
                  <button
                    onClick={() => onSelectConv(item.id)}
                    className={`w-full flex flex-col items-start gap-1 px-3 py-2.5 rounded-lg text-left transition-colors ${activeId === item.id ? 'bg-violet-50' : 'hover:bg-slate-50'
                      }`}
                  >
                    <p className={`text-xs leading-snug line-clamp-2 ${activeId === item.id ? 'text-violet-700 font-medium' : 'text-slate-700'
                      }`}>
                      {item.question}
                    </p>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-slate-400">{item.time}</span>
                      {item.citations > 0 && (
                        <span className="text-[10px] px-1.5 py-0.5 bg-violet-100 text-violet-700 rounded font-medium">
                          {item.citations} source{item.citations > 1 ? 's' : ''}
                        </span>
                      )}
                      {item.category && (
                        <span className="text-[10px] px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded font-medium">
                          {item.category}
                        </span>
                      )}
                    </div>
                  </button>

                  <button
                    onClick={e => { e.stopPropagation(); setMenuOpenId(menuOpenId === item.id ? null : item.id); }}
                    className="absolute right-2 top-2.5 p-0.5 rounded opacity-0 group-hover:opacity-100 hover:bg-slate-200 text-slate-400 hover:text-slate-600 transition-opacity"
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
                          className="flex-1 py-1 text-[11px] border border-slate-200 rounded-lg bg-white text-slate-600"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={() => { onDeleteConv(item.id); setDeleteTarget(null); }}
                          className="flex-1 py-1 text-[11px] bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium"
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
              <MessageSquare size={24} className="text-slate-300 mb-2" />
              <p className="text-xs text-slate-400">
                {search ? 'Không tìm thấy kết quả.' : 'Chưa có cuộc hội thoại nào.'}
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
  const [opening, setOpening] = useState(false);
  const [openError, setOpenError] = useState<string | null>(null);
  const score = source.score ?? 0;

  const handleOpenDocument = async () => {
    setOpening(true);
    setOpenError(null);
    try {
      const blob = await ragApi.source(source.id);
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      setOpenError(err instanceof Error ? err.message : 'Không thể mở tài liệu');
    } finally {
      setOpening(false);
    }
  };

  return (
    <div className="w-72 border-l border-slate-200 bg-white flex flex-col flex-shrink-0">
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
        <div className="flex items-center gap-2">
          <FileText size={14} className="text-violet-600" />
          <span className="text-xs font-semibold text-slate-900">Source Preview</span>
        </div>
        <button onClick={onClose} className="p-1 rounded-lg hover:bg-slate-100 text-slate-400">
          <X size={14} />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-4">
        <h4 className="text-sm font-semibold text-slate-900 mb-1">{source.title}</h4>
        <div className="flex items-center gap-3 text-xs text-slate-500 mb-4">
          <span className="flex items-center gap-1 truncate"><FileText size={11} />{source.file}</span>
          <span className="flex-shrink-0">Page {source.page}</span>
        </div>
        <div className="bg-violet-50 border border-violet-200 rounded-xl p-4 mb-4">
          <span className="text-[10px] font-semibold text-violet-600 uppercase tracking-wide block mb-2">
            Relevant Excerpt
          </span>
          <p className="text-xs text-slate-700 leading-relaxed italic">"{source.excerpt}"</p>
        </div>
        {score > 0 && (
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500">Max Similarity</span>
            <div className="flex items-center gap-2">
              <div className="w-20 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div className="h-full bg-violet-500 rounded-full" style={{ width: `${Math.min(100, score)}%` }} />
              </div>
              <span className="font-medium text-slate-700">{score}%</span>
            </div>
          </div>
        )}
        <button
          onClick={() => { void handleOpenDocument(); }}
          disabled={opening}
          className="w-full mt-4 flex items-center justify-center gap-1.5 py-2 px-4 border border-violet-200 rounded-lg text-xs font-medium text-violet-600 hover:bg-violet-50 disabled:opacity-50 transition-colors"
        >
          <ExternalLink size={12} />{opening ? 'Opening...' : 'Open Document'}
        </button>
        {openError && (
          <p className="mt-2 text-[11px] text-red-600">Không mở được file: {openError}</p>
        )}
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
  onFeedback: (msgId: string, historyId: number, rating: 'HELPFUL' | 'UNHELPFUL') => void;
}) {
  if (msg.role === 'user') {
    return (
      <div className="flex justify-end gap-2.5">
        <div className="max-w-lg bg-indigo-600 text-white text-sm px-4 py-3 rounded-2xl rounded-tr-sm leading-relaxed">
          {msg.content}
        </div>
        <div className="w-7 h-7 rounded-full bg-indigo-100 flex items-center justify-center flex-shrink-0 mt-0.5">
          <User size={13} className="text-indigo-600" />
        </div>
      </div>
    );
  }

  if (msg.loading) {
    return (
      <div className="flex gap-2.5">
        <div className="w-7 h-7 rounded-full bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center flex-shrink-0">
          <Sparkles size={12} className="text-white" />
        </div>
        <div className="bg-white border border-slate-200 rounded-xl rounded-tl-sm px-4 py-3">
          <div className="flex items-center gap-2">
            <div className="flex gap-1">
              {[0, 1, 2].map(i => (
                <div
                  key={i}
                  className="w-1.5 h-1.5 rounded-full bg-violet-400 animate-pulse"
                  style={{ animationDelay: `${i * 0.2}s` }}
                />
              ))}
            </div>
            <span className="text-xs text-slate-400">Đang truy vấn RAG & Knowledge Graph...</span>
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
      <div className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 ${msg.error ? 'bg-red-100' : 'bg-gradient-to-br from-violet-500 to-indigo-600'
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
                <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">Sources Verified</span>
                <span className="text-[10px] text-slate-400">— {msg.sources.length} documents</span>
              </div>
              <div className="space-y-1">
                {msg.sources.map((src, i) => (
                  <button
                    key={src.id}
                    onClick={() => onSourceClick(src)}
                    className="w-full flex items-start gap-2 p-2.5 rounded-lg border border-slate-100 hover:border-violet-200 hover:bg-violet-50 text-left transition-all group"
                  >
                    <div className="w-5 h-5 rounded bg-slate-100 group-hover:bg-violet-100 flex items-center justify-center flex-shrink-0">
                      <span className="text-[10px] font-bold text-slate-500 group-hover:text-violet-600">{i + 1}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-slate-700 group-hover:text-violet-700 truncate">{src.file}</p>
                      <p className="text-[10px] text-slate-400">Page {src.page}</p>
                    </div>
                    <ExternalLink size={11} className="text-slate-300 group-hover:text-violet-400 flex-shrink-0 mt-0.5" />
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 text-[10px] text-slate-400">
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
                <button
                  onClick={() => onFeedback(msg.id, msg.historyId!, 'HELPFUL')}
                  className={`p-1 rounded hover:bg-slate-100 ${msg.feedback === 'HELPFUL' ? 'text-emerald-600' : 'text-slate-400'}`}
                  title="Helpful"
                >
                  <ThumbsUp size={12} />
                </button>
                <button
                  onClick={() => onFeedback(msg.id, msg.historyId!, 'UNHELPFUL')}
                  className={`p-1 rounded hover:bg-slate-100 ${msg.feedback === 'UNHELPFUL' ? 'text-red-600' : 'text-slate-400'}`}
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
  const [historyOpen, setHistoryOpen] = useState(true);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>(INITIAL_MESSAGES);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [selectedSource, setSelectedSource] = useState<Source | null>(null);

  const [kbList, setKbList] = useState<string[]>([]);
  const [selectedKb, setSelectedKb] = useState<string>('');
  const [ragMode, setRagMode] = useState<'graph_rag' | 'hybrid_rag'>('graph_rag');
  const [docCount, setDocCount] = useState<number | null>(null);
  const [historyItems, setHistoryItems] = useState<ConvHistory[]>([]);

  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const refreshConversations = useCallback(async () => {
    try {
      const list = await ragConversationsApi.list();
      setHistoryItems(
        list.map(conv => ({
          id: conv.id,
          question: conv.title,
          time: formatTimeLabel(conv.updated_at),
          citations: 0,
          category: conv.kb_name || undefined,
        })),
      );
    } catch {
      // Giữ rỗng nếu chưa đăng nhập hoặc DB chưa migrate
    }
  }, []);

  useEffect(() => {
    void refreshConversations();
  }, [refreshConversations]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const kbs = await ragApi.knowledgeBases();
        if (cancelled) return;
        const names = kbs.map(k => k.kb_name || k.name || '').filter(Boolean);
        setKbList(names);
      } catch {
        // Giữ rỗng nếu chưa có token hoặc KB chưa khởi tạo
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const docs = await ragApi.documents(selectedKb) as DocumentItem[];
        if (!cancelled) setDocCount(Array.isArray(docs) ? docs.length : 0);
      } catch {
        if (!cancelled) setDocCount(null);
      }
    })();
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
    setMessages(prev => [...prev, userMsg, loadMsg]);

    try {
      const data = await ragApi.query<RagQueryResponse>({
        question: trimmed,
        kb_name: selectedKb || null,
        rag_mode: ragMode,
        conversation_id: activeConvId,
      });

      const resolvedConvId = data.conversation_id || activeConvId;
      if (resolvedConvId) setActiveConvId(resolvedConvId);

      const sources = mapCitationsToSources(data.citations, data.max_similarity);
      const aiMsg: Message = {
        id: `${Date.now()}-a`,
        role: 'assistant',
        content: data.answer,
        sources,
        historyId: data.history_id,
        feedback: null,
        meta: {
          ragMode: data.rag_mode,
          graphNodes: data.graph_nodes_traversed,
          latencyMs: data.latency_ms,
          model: data.model,
          isFallback: data.is_fallback,
        },
      };

      setMessages(prev => [...prev.filter(m => !m.loading), aiMsg]);

      if (resolvedConvId) {
        setHistoryItems(prev => [
          {
            id: resolvedConvId,
            question: prev.find(i => i.id === resolvedConvId)?.question || trimmed,
            time: formatTimeLabel(),
            citations: sources.length,
            category: selectedKb || undefined,
          },
          ...prev.filter(i => i.id !== resolvedConvId),
        ]);
        void refreshConversations();
      }
    } catch (err) {
      const errMsg: Message = {
        id: `${Date.now()}-e`,
        role: 'assistant',
        error: true,
        content: `Không thể truy vấn RAG: ${err instanceof Error ? err.message : 'Lỗi không xác định'}`,
      };
      setMessages(prev => [...prev.filter(m => !m.loading), errMsg]);
    } finally {
      setLoading(false);
    }
  }, [activeConvId, loading, ragMode, refreshConversations, selectedKb]);

  const handleFeedback = useCallback(async (msgId: string, historyId: number, rating: 'HELPFUL' | 'UNHELPFUL') => {
    try {
      await ragApi.feedback(historyId, rating);
      setMessages(prev => prev.map(m => (m.id === msgId ? { ...m, feedback: rating } : m)));
    } catch (err) {
      console.error('Feedback failed:', err);
    }
  }, []);

  const handleSelectConv = async (id: string) => {
    setActiveConvId(id);
    setSelectedSource(null);
    setLoading(true);
    try {
      const detail = await ragConversationsApi.get(id);
      if (detail.conversation.kb_name) setSelectedKb(detail.conversation.kb_name);
      const mapped: Message[] = (detail.messages || []).map(m => {
        const citations = Array.isArray(m.metadata?.citations) ? m.metadata.citations : [];
        return {
          id: m.id,
          role: m.role,
          content: m.content,
          historyId: m.rag_history_id ?? null,
          feedback: m.feedback === 'HELPFUL' || m.feedback === 'UNHELPFUL' ? m.feedback : null,
          sources: m.role === 'assistant' ? mapCitationsToSources(citations) : undefined,
          meta: m.role === 'assistant' && m.metadata?.rag_mode
            ? {
              ragMode: String(m.metadata.rag_mode),
              graphNodes: 0,
              latencyMs: 0,
              model: '',
              isFallback: false,
            }
            : undefined,
        };
      });
      setMessages(mapped.length ? mapped : INITIAL_MESSAGES);
    } catch (err) {
      setMessages([
        ...INITIAL_MESSAGES,
        {
          id: `${Date.now()}-err`,
          role: 'assistant',
          error: true,
          content: `Không thể tải hội thoại: ${err instanceof Error ? err.message : 'Lỗi không xác định'}`,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleNewConversation = () => {
    setMessages(INITIAL_MESSAGES);
    setActiveConvId(null);
    setSelectedSource(null);
    setInput('');
  };

  const handleDeleteConv = async (id: string) => {
    try {
      await ragConversationsApi.delete(id);
    } catch (err) {
      console.error('Delete RAG conversation failed:', err);
    }
    setHistoryItems(prev => prev.filter(i => i.id !== id));
    if (activeConvId === id) handleNewConversation();
  };

  const isDefaultState = messages.length <= 1;

  return (
    <div className="flex h-full min-h-0">
      <KnowledgeHistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        onSelectConv={id => { void handleSelectConv(id); }}
        onDeleteConv={id => { void handleDeleteConv(id); }}
        activeId={activeConvId}
        items={historyItems}
      />

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <div className="flex items-center gap-3 px-5 py-2.5 border-b border-slate-100 bg-white flex-shrink-0 flex-wrap">
          <div className="flex items-center gap-1.5 text-xs text-violet-600">
            <span className="w-1.5 h-1.5 rounded-full bg-violet-500" />
            <span className="font-medium">Enterprise RAG</span>
            <span className="text-slate-400">
              {docCount !== null ? `· ${docCount} documents indexed` : '· live API'}
            </span>
          </div>

          <div className="flex items-center gap-2 ml-2">
            <select
              value={selectedKb}
              onChange={e => setSelectedKb(e.target.value)}
              className="text-xs border border-slate-200 rounded-lg px-2 py-1 bg-slate-50 text-slate-700"
            >
              <option value="">All KBs</option>
              {kbList.map(kb => <option key={kb} value={kb}>{kb}</option>)}
            </select>

            <select
              value={ragMode}
              onChange={e => setRagMode(e.target.value as 'graph_rag' | 'hybrid_rag')}
              className="text-xs border border-slate-200 rounded-lg px-2 py-1 bg-slate-50 text-slate-700"
            >
              <option value="graph_rag">graph_rag</option>
              <option value="hybrid_rag">hybrid_rag</option>
            </select>
          </div>

          <div className="ml-auto flex items-center gap-2">
            <button
              onClick={() => setHistoryOpen(o => !o)}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${historyOpen
                  ? 'bg-violet-50 border-violet-200 text-violet-700'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
            >
              <Clock size={13} />History
            </button>
            <button
              onClick={handleNewConversation}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-violet-600 hover:bg-violet-700 text-white transition-colors"
            >
              <Plus size={13} />New Conversation
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5">
          {isDefaultState ? (
            <div className="max-w-2xl mx-auto">
              <div className="text-center mb-6">
                <div className="w-10 h-10 rounded-2xl bg-violet-50 flex items-center justify-center mx-auto mb-3">
                  <BookOpen size={20} className="text-violet-600" />
                </div>
                <h3 className="text-base font-semibold text-slate-900 mb-1">Knowledge Assistant</h3>
                <p className="text-sm text-slate-500">Tra cứu tài liệu nội bộ, SOP, chính sách và quy trình nghiệp vụ.</p>
              </div>
              <div className="space-y-2">
                <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-2">Câu hỏi thường gặp</p>
                {suggestions.map(s => (
                  <button
                    key={s}
                    onClick={() => { void sendMessage(s); }}
                    className="w-full flex items-center gap-2 px-4 py-3 bg-white border border-slate-200 rounded-xl hover:border-violet-300 hover:bg-violet-50/50 text-left transition-all group"
                  >
                    <div className="w-1.5 h-1.5 rounded-full bg-slate-300 group-hover:bg-violet-400 flex-shrink-0" />
                    <span className="text-sm text-slate-700 group-hover:text-violet-700">{s}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="max-w-2xl mx-auto space-y-5">
              {messages.map(msg => (
                <MessageBubble
                  key={msg.id}
                  msg={msg}
                  onSourceClick={setSelectedSource}
                  onFeedback={(msgId, historyId, rating) => { void handleFeedback(msgId, historyId, rating); }}
                />
              ))}
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <div className="border-t border-slate-200 bg-white px-5 py-4 flex-shrink-0">
          <div className="max-w-2xl mx-auto flex gap-3">
            <textarea
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void sendMessage(input); } }}
              placeholder="Đặt câu hỏi về chính sách, quy trình hoặc nghiệp vụ..."
              rows={2}
              className="flex-1 px-4 py-3 text-sm border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-400 resize-none placeholder-slate-400 text-slate-900 leading-relaxed"
            />
            <button
              onClick={() => { void sendMessage(input); }}
              disabled={!input.trim() || loading}
              className="px-4 bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white rounded-xl transition-colors flex items-center justify-center"
            >
              {loading
                ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                : <Send size={16} />
              }
            </button>
          </div>
          <p className="text-[10px] text-slate-400 mt-2 max-w-2xl mx-auto">
            Câu trả lời được tạo từ tài liệu nội bộ đã được kiểm duyệt. Nhấn vào citation để xem nguồn gốc.
          </p>
        </div>
      </div>

      {selectedSource && (
        <SourcePanel source={selectedSource} onClose={() => setSelectedSource(null)} />
      )}
    </div>
  );
}
