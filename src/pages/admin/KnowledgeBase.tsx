import { useCallback, useEffect, useState } from 'react';
import { BookMarked, Upload, RefreshCw, Trash2, Eye, CheckCircle, XCircle, Clock, FileText, X } from 'lucide-react';
import Modal from '../../components/Modal';
import type { CurrentUser } from '../../lib/api';
import {
  deleteDocument, listDocuments, listKnowledgeBases, openDocument, uploadDocument,
  type KnowledgeBase as KnowledgeBaseItem, type RagDocument, type UploadResult,
} from '../../lib/rag';

const statusConfig: Record<string, { label: string; color: string; icon: typeof CheckCircle }> = {
  ACTIVE: { label: 'Indexed', color: 'bg-emerald-100 text-emerald-700', icon: CheckCircle },
  PROCESSING: { label: 'Indexing...', color: 'bg-amber-100 text-amber-700', icon: Clock },
  ARCHIVED: { label: 'Archived', color: 'bg-slate-100 text-slate-600', icon: Clock },
  FAILED: { label: 'Error', color: 'bg-red-100 text-red-700', icon: XCircle },
};

const securityLevels = [
  { value: 1, label: 'Staff' },
  { value: 2, label: 'Manager' },
  { value: 3, label: 'Admin' },
];

const levelLabel = (level: number) => securityLevels.find(l => l.value === level)?.label ?? `Level ${level}`;
const scopeLabel = (scope: string) => (scope === 'ALL' ? 'All stores' : scope);
const errorText = (err: unknown) => (err instanceof Error ? err.message : 'Unknown error');

function UploadModal({ user, knowledgeBases, onClose, onUploaded }: {
  user: CurrentUser;
  knowledgeBases: KnowledgeBaseItem[];
  onClose: () => void;
  onUploaded: () => void;
}) {
  // Only administrators may publish company-wide documents.
  const scopes = [...new Set([
    ...(user.is_admin ? ['ALL', ...user.read_store_scopes] : []),
    ...user.manage_store_scopes,
  ])].filter(s => user.is_admin || s !== 'ALL');

  const [file, setFile] = useState<File | null>(null);
  const [kbName, setKbName] = useState(knowledgeBases[0]?.kb_name ?? '');
  const [level, setLevel] = useState(1);
  const [scope, setScope] = useState(scopes[0] ?? '');
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<UploadResult | null>(null);

  const chooseFile = (chosen: File | undefined) => {
    if (!chosen) return;
    const isPdf = chosen.name.toLowerCase().endsWith('.pdf');
    setFile(isPdf ? chosen : null);
    setError(isPdf ? null : 'Only PDF files are supported.');
  };

  const submit = async () => {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const res = await uploadDocument(file, kbName, level, scope);
      if (res.status === 'failed') setError(res.message ?? 'The document could not be indexed.');
      else setResult(res);
      onUploaded();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setUploading(false);
    }
  };

  const selectClass = 'w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none';

  return (
    <Modal labelledBy="upload-title" className="max-w-md" busy={uploading} onClose={onClose}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h3 id="upload-title" className="text-base font-600 text-slate-900">Upload Document</h3>
          {!uploading && (
            <button onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"><X size={16} /></button>
          )}
        </div>
        <div className="p-4 md:p-6 space-y-5">
          {result ? (
            <>
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-700 font-500">
                {result.status === 'already_exists'
                  ? `This document is already indexed as "${result.file_name}".`
                  : `Document indexed successfully (${result.chunks_created ?? 0} chunks). It is now available for AI knowledge search.`}
              </div>
              <button onClick={onClose} className="w-full py-2 bg-primary-600 hover:bg-primary-700 text-white text-xs font-600 rounded-lg">Done</button>
            </>
          ) : (
            <>
              <label
                onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={e => { e.preventDefault(); setIsDragging(false); if (!uploading) chooseFile(e.dataTransfer.files[0]); }}
                className={`block border-2 border-dashed rounded-xl p-8 text-center transition-colors cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-primary-600 ${isDragging ? 'border-primary-400 bg-primary-50' : 'border-slate-300 hover:border-primary-300 hover:bg-primary-50/50'}`}
              >
                <input type="file" accept="application/pdf,.pdf" className="sr-only" disabled={uploading} onChange={e => chooseFile(e.target.files?.[0])} />
                <Upload size={28} className={`mx-auto mb-3 ${isDragging ? 'text-primary-500' : 'text-slate-500'}`} />
                <p className="text-sm font-500 text-slate-700 break-all">{file ? file.name : 'Drop a file here or click to browse'}</p>
                <p className="text-xs text-slate-500 mt-1">PDF only, up to 50 MB</p>
              </label>
              <div>
                <label htmlFor="upload-kb" className="block text-xs font-500 text-slate-700 mb-1.5">Knowledge Base</label>
                <select id="upload-kb" value={kbName} disabled={uploading} onChange={e => setKbName(e.target.value)} className={selectClass}>
                  {knowledgeBases.map(kb => <option key={kb.kb_id} value={kb.kb_name}>{kb.kb_name}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="upload-level" className="block text-xs font-500 text-slate-700 mb-1.5">Minimum Role</label>
                  <select id="upload-level" value={level} disabled={uploading} onChange={e => setLevel(Number(e.target.value))} className={selectClass}>
                    {securityLevels.filter(l => l.value <= user.security_level).map(l => <option key={l.value} value={l.value}>{l.label}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="upload-scope" className="block text-xs font-500 text-slate-700 mb-1.5">Store Scope</label>
                  <select id="upload-scope" value={scope} disabled={uploading} onChange={e => setScope(e.target.value)} className={selectClass}>
                    {scopes.map(s => <option key={s} value={s}>{scopeLabel(s)}</option>)}
                  </select>
                </div>
              </div>
              {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
              <button
                onClick={submit}
                disabled={!file || !kbName || !scope || uploading}
                className="w-full py-2 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white text-xs font-600 rounded-lg"
              >
                {uploading ? 'Extracting, embedding and indexing...' : 'Upload and Index'}
              </button>
              {uploading && <p className="text-xs text-slate-500 text-center">Scanned documents need OCR and can take several minutes.</p>}
            </>
          )}
        </div>
    </Modal>
  );
}

export default function KnowledgeBase({ user }: { user: CurrentUser | null }) {
  const [documents, setDocuments] = useState<RagDocument[]>([]);
  const [knowledgeBases, setKnowledgeBases] = useState<KnowledgeBaseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showUpload, setShowUpload] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [docs, kbs] = await Promise.all([listDocuments(), listKnowledgeBases()]);
      setDocuments(docs);
      setKnowledgeBases(kbs);
      setError(null);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const canUpload = !!user && (user.is_admin || user.permissions.includes('rag.document.upload'));

  // Mirrors the server rules, which still make the final decision.
  const canDelete = (doc: RagDocument) => !!user && (user.is_admin || (
    user.permissions.includes('rag.document.delete')
    && doc.store_scope !== 'ALL'
    && user.manage_store_scopes.includes(doc.store_scope)
    && (doc.uploaded_by === null || doc.uploaded_by === user.user_id)
  ));

  const handleOpen = async (doc: RagDocument) => {
    try {
      await openDocument(doc.document_id);
      setError(null);
    } catch (err) {
      setError(errorText(err));
    }
  };

  const handleDelete = async (doc: RagDocument) => {
    if (!window.confirm(`Delete "${doc.file_name}" and its ${doc.total_chunks} chunks? This cannot be undone.`)) return;
    setDeletingId(doc.document_id);
    try {
      await deleteDocument(doc.document_id);
      await refresh();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setDeletingId(null);
    }
  };

  const stats = [
    { label: 'Total Documents', value: documents.length, sub: 'in your access scope' },
    { label: 'Indexed Documents', value: documents.filter(d => d.status === 'ACTIVE').length, sub: 'ready for AI search' },
    { label: 'Total Chunks', value: documents.reduce((sum, d) => sum + d.total_chunks, 0), sub: 'vector embeddings' },
    { label: 'Knowledge Bases', value: knowledgeBases.length, sub: 'available to you' },
  ];

  return (
    <div className="p-4 md:p-6 animate-fade-in space-y-6">
      <div className="flex flex-wrap gap-3 items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <BookMarked size={20} className="text-primary-600" />
            <h2 className="text-xl font-700 text-slate-900">Knowledge Base</h2>
          </div>
          <p className="text-sm text-slate-500 mt-0.5">Manage enterprise documents for AI knowledge retrieval (RAG).</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => void refresh()}
            disabled={loading}
            className="flex items-center gap-2 px-3 py-2 border border-slate-200 hover:bg-slate-50 disabled:opacity-50 text-slate-600 text-xs font-600 rounded-lg transition-colors"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />Refresh
          </button>
          {canUpload && (
            <button
              onClick={() => setShowUpload(true)}
              className="flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white text-xs font-600 rounded-lg transition-colors"
            >
              <Upload size={14} />Upload Document
            </button>
          )}
        </div>
      </div>

      {error && <div role="alert" className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">{error}</div>}

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map(s => (
          <div key={s.label} className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xl font-700 text-slate-900">{s.value}</div>
            <div className="text-xs font-500 text-slate-600 mt-0.5">{s.label}</div>
            <div className="text-xs text-slate-500">{s.sub}</div>
          </div>
        ))}
      </div>

      {/* Documents Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-sm font-600 text-slate-900">Documents</h3>
          <span className="text-xs text-slate-500">{documents.length} documents</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100 text-left text-xs text-slate-500 uppercase tracking-wide">
                <th className="px-5 py-3 font-600">Document</th>
                <th className="px-4 py-3 font-600">Knowledge Base</th>
                <th className="px-4 py-3 font-600 text-center">Status</th>
                <th className="px-4 py-3 font-600">Uploaded By</th>
                <th className="px-4 py-3 font-600 text-right">Chunks</th>
                <th className="px-4 py-3 font-600">Added</th>
                <th className="px-4 py-3 font-600">Access</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {documents.map(doc => {
                const cfg = statusConfig[doc.status] ?? { ...statusConfig.ARCHIVED, label: doc.status };
                const Icon = cfg.icon;
                return (
                  <tr key={doc.document_id} className="border-t border-slate-50 hover:bg-slate-50 transition-colors">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-primary-50 flex items-center justify-center flex-shrink-0">
                          <FileText size={14} className="text-primary-600" />
                        </div>
                        <span title={doc.file_name} className="font-500 text-slate-900 max-w-[200px] truncate">{doc.file_name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-1.5 py-0.5 bg-slate-100 rounded text-xs font-500 text-slate-600">{doc.kb_name}</span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-600 ${cfg.color}`}>
                        <Icon size={10} />{cfg.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{doc.uploaded_by_name ?? 'System'}</td>
                    <td className="px-4 py-3 text-right font-mono text-slate-700">{doc.total_chunks}</td>
                    <td className="px-4 py-3 text-slate-500">{new Date(doc.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</td>
                    <td className="px-4 py-3 text-slate-500 text-xs">{levelLabel(doc.security_level)}+ · {scopeLabel(doc.store_scope)}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        <button aria-label="Open PDF" onClick={() => void handleOpen(doc)} title="Open PDF" className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500 hover:text-slate-600"><Eye size={12} /></button>
                        {canDelete(doc) && (
                          <button aria-label="Delete" onClick={() => void handleDelete(doc)} disabled={deletingId !== null} title="Delete" className="p-1.5 rounded-lg hover:bg-red-100 disabled:opacity-50 text-slate-500 hover:text-red-600"><Trash2 size={12} /></button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {documents.length === 0 && (
                <tr><td colSpan={8} className="px-5 py-10 text-center text-slate-500">{loading ? 'Loading documents...' : 'No documents available.'}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showUpload && user && (
        <UploadModal user={user} knowledgeBases={knowledgeBases} onClose={() => setShowUpload(false)} onUploaded={() => void refresh()} />
      )}
    </div>
  );
}
