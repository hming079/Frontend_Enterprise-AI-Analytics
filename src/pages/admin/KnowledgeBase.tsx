import { lazy, Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { BookMarked, Upload, RefreshCw, Trash2, Eye, CheckCircle, XCircle, Clock, FileText, X, Plus, Search, Pencil, RotateCw, Share2 } from 'lucide-react';
import { useFeedback } from '../../components/Feedback';
import Modal from '../../components/Modal';
import Pagination from '../../components/Pagination';
import type { CurrentUser } from '../../lib/api';
import {
  createKnowledgeBase, deleteDocument, deleteKnowledgeBase, updateKnowledgeBase, retryDocument, listDocuments, listKnowledgeBases, listStores, uploadDocument,
  type KnowledgeBase as KnowledgeBaseItem, type DocumentPage, type RagDocument, type UploadResult,
} from '../../lib/rag';

const DocumentViewer = lazy(() => import('../../components/DocumentViewer'));
const RelationsModal = lazy(() => import('./RelationsModal'));

const statusConfig: Record<string, { label: string; color: string; icon: typeof CheckCircle }> = {
  ACTIVE: { label: 'Indexed', color: 'bg-emerald-100 text-emerald-700', icon: CheckCircle },
  PROCESSING: { label: 'Indexing...', color: 'bg-amber-100 text-amber-700', icon: Clock },
  WAITING_QUOTA: { label: 'Waiting for quota', color: 'bg-amber-100 text-amber-700', icon: Clock },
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
const NEW_STORE = 'NEW_STORE';
const STORE_CODE = /^STORE_\d{3}$/;
const errorText = (err: unknown) => (err instanceof Error ? err.message : 'Unknown error');

const MAX_FILE_BYTES = 50 * 1024 * 1024;
const fileSize = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

function UploadModal({ user, knowledgeBases, onClose, onUploaded }: {
  user: CurrentUser;
  knowledgeBases: KnowledgeBaseItem[];
  onClose: () => void;
  onUploaded: () => void;
}) {
  // Only administrators may publish company-wide documents.
  const [stores, setStores] = useState<string[]>([]);
  const scopes = [...new Set([
    ...(user.is_admin ? ['ALL', ...stores] : []),
    ...user.manage_store_scopes,
  ])].filter(s => user.is_admin || s !== 'ALL');

  const [file, setFile] = useState<File | null>(null);
  const [kbName, setKbName] = useState(knowledgeBases[0]?.kb_name ?? '');
  const [level, setLevel] = useState(1);
  const [scope, setScope] = useState(scopes[0] ?? '');
  const [newStore, setNewStore] = useState('');
  const storeScope = scope === NEW_STORE ? newStore.trim().toUpperCase() : scope;
  const validScope = scope === NEW_STORE ? STORE_CODE.test(storeScope) : !!scope;
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<UploadResult | null>(null);

  useEffect(() => {
    if (!user.is_admin) return;
    // Without the list an administrator can still type a store code.
    listStores().then(setStores).catch(() => undefined);
  }, [user.is_admin]);

  const chooseFile = (chosen: File | undefined) => {
    if (!chosen) return;
    const problem = !chosen.name.toLowerCase().endsWith('.pdf') ? 'Only PDF files are supported.'
      : chosen.size > MAX_FILE_BYTES ? 'The file exceeds the 50 MB size limit.'
      : null;
    setFile(problem ? null : chosen);
    setError(problem);
  };

  const fileInput = (
    <input
      type="file"
      accept="application/pdf,.pdf"
      className="sr-only"
      // Cleared so that choosing the same file again still fires a change.
      onChange={e => { chooseFile(e.target.files?.[0]); e.target.value = ''; }}
    />
  );

  const submit = async () => {
    if (!file || !validScope) return;
    setUploading(true);
    setError(null);
    try {
      const res = await uploadDocument(file, kbName, level, storeScope);
      if (res.status === 'failed') setError(res.message ?? 'The document could not be indexed.');
      else setResult(res);
    } catch (err) {
      setError(errorText(err));
    } finally {
      // Also after an error: the server keeps the failed document in the list.
      onUploaded();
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
              <div className={`p-3 border rounded-lg text-xs font-500 ${result.status === 'waiting_quota' ? 'bg-amber-50 border-amber-200 text-amber-800' : 'bg-emerald-50 border-emerald-200 text-emerald-700'}`}>
                {result.status === 'waiting_quota'
                  ? 'The file is saved, but the daily AI quota is used up. Indexing continues automatically when the quota is available again. You can close this window; do not upload the file again.'
                  : result.status === 'already_exists'
                  ? `This document is already indexed as "${result.file_name}".`
                  : `Document indexed successfully (${result.chunks_created ?? 0} chunks). It is now available for AI knowledge search.`}
              </div>
              <button onClick={onClose} className="w-full py-2 bg-primary-600 hover:bg-primary-700 text-white text-xs font-600 rounded-lg">Done</button>
            </>
          ) : (
            <>
              <div
                onDragOver={e => { e.preventDefault(); if (!uploading) setIsDragging(true); }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={e => { e.preventDefault(); setIsDragging(false); if (!uploading) chooseFile(e.dataTransfer.files[0]); }}
              >
                {file ? (
                  <div className={`border rounded-xl p-4 transition-colors ${isDragging ? 'border-primary-400 bg-primary-100' : error ? 'border-red-200 bg-red-50' : 'border-primary-200 bg-primary-50'}`}>
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-white border border-slate-200 flex items-center justify-center flex-shrink-0">
                        {uploading
                          ? <RefreshCw size={18} className="text-primary-600 animate-spin" />
                          : <FileText size={18} className={error ? 'text-red-600' : 'text-primary-600'} />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p title={file.name} className="text-sm font-600 text-slate-900 truncate">{file.name}</p>
                        <p className="text-xs text-slate-600">
                          {fileSize(file.size)} · {uploading ? 'Uploading and indexing...' : error ? 'Upload failed' : 'Ready to upload'}
                        </p>
                      </div>
                      {!uploading && (
                        <button type="button" onClick={() => { setFile(null); setError(null); }} aria-label="Remove file" title="Remove file" className="p-1.5 rounded-lg hover:bg-white text-slate-500 hover:text-red-600"><X size={16} /></button>
                      )}
                    </div>
                    {!uploading && (
                      <label className="inline-block mt-3 text-xs font-600 text-primary-700 hover:underline cursor-pointer rounded has-focus-visible:outline-2 has-focus-visible:outline-primary-600">
                        {fileInput}
                        Choose another file
                      </label>
                    )}
                  </div>
                ) : (
                  <label className={`block border-2 border-dashed rounded-xl p-8 text-center transition-colors cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-primary-600 ${isDragging ? 'border-primary-400 bg-primary-50' : 'border-slate-300 hover:border-primary-300 hover:bg-primary-50/50'}`}>
                    {fileInput}
                    <Upload size={28} className={`mx-auto mb-3 ${isDragging ? 'text-primary-500' : 'text-slate-500'}`} />
                    <p className="text-sm font-500 text-slate-700">{isDragging ? 'Drop the file to select it' : 'Drop a file here or click to browse'}</p>
                    <p className="text-xs text-slate-500 mt-1">PDF only, up to 50 MB</p>
                  </label>
                )}
              </div>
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
                    {user.is_admin && <option value={NEW_STORE}>Other store...</option>}
                  </select>
                </div>
              </div>
              {scope === NEW_STORE && (
                <div>
                  <label htmlFor="upload-new-store" className="block text-xs font-500 text-slate-700 mb-1.5">Store Code</label>
                  <input id="upload-new-store" value={newStore} disabled={uploading} onChange={e => setNewStore(e.target.value)} placeholder="STORE_003" className={selectClass} />
                  <p className={`mt-1 text-xs ${newStore && !validScope ? 'text-red-600' : 'text-slate-500'}`}>Use the format STORE_ followed by 3 digits, for example STORE_003.</p>
                </div>
              )}
              {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
              <button
                onClick={submit}
                disabled={!file || !kbName || !validScope || uploading}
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

const roles = [
  { code: 'STAFF', label: 'Staff' },
  { code: 'MANAGER', label: 'Manager' },
  { code: 'ADMIN', label: 'Admin' },
];

/** Creates a knowledge base, or edits `kb` when it is given. */
function KbModal({ kb, onClose, onSaved }: { kb?: KnowledgeBaseItem; onClose: () => void; onSaved: () => void }) {
  const { toast, confirm } = useFeedback();
  const [name, setName] = useState(kb?.kb_name ?? '');
  const [description, setDescription] = useState(kb?.description ?? '');
  const [access, setAccess] = useState(kb?.access_roles ? [...new Set([...kb.access_roles, 'ADMIN'])] : roles.map(r => r.code));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const validName = !!kb || /^[A-Z][A-Z0-9_]{2,99}$/.test(name);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (kb) {
      const removed = roles.filter(r => r.code !== 'ADMIN' && (kb.access_roles ?? roles.map(x => x.code)).includes(r.code) && !access.includes(r.code));
      const ok = await confirm({
        title: 'Save changes?',
        message: removed.length
          ? `${removed.map(r => r.label).join(' and ')} will no longer be able to use the documents in "${kb.kb_name}".`
          : `The changes to "${kb.kb_name}" apply immediately.`,
        confirmLabel: 'Save changes',
        danger: removed.length > 0,
      });
      if (!ok) return;
    }
    setSaving(true);
    setError(null);
    try {
      if (kb) await updateKnowledgeBase(kb.kb_id, description.trim(), access);
      else await createKnowledgeBase(name, description.trim(), access);
      toast('success', kb ? `"${name}" was updated.` : `"${name}" was created.`);
      onSaved();
      onClose();
    } catch (err) {
      setError(errorText(err));
      setSaving(false);
    }
  };

  const inputClass = 'w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-2 focus:outline-primary-600';

  return (
    <Modal labelledBy="kb-modal-title" className="max-w-md" busy={saving} onClose={onClose}>
      <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
        <h3 id="kb-modal-title" className="text-base font-600 text-slate-900">{kb ? 'Edit Knowledge Base' : 'New Knowledge Base'}</h3>
        <button onClick={onClose} disabled={saving} aria-label="Close" className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"><X size={16} /></button>
      </div>
      <form onSubmit={submit} className="p-4 md:p-6 space-y-5">
        <div>
          <label htmlFor="kb-name" className="block text-xs font-500 text-slate-700 mb-1.5">Name</label>
          <input id="kb-name" value={name} maxLength={100} disabled={saving || !!kb} placeholder="STORE_SOP" className={inputClass}
            onChange={e => setName(e.target.value.toUpperCase().replace(/[\s-]+/g, '_'))} />
          <p className="text-xs text-slate-500 mt-1">{kb ? 'The name cannot be changed.' : 'At least 3 characters: A-Z, 0-9 and _, starting with a letter.'}</p>
        </div>
        <div>
          <label htmlFor="kb-description" className="block text-xs font-500 text-slate-700 mb-1.5">Description</label>
          <textarea id="kb-description" value={description} maxLength={1000} rows={3} disabled={saving} onChange={e => setDescription(e.target.value)} className={inputClass} />
        </div>
        <fieldset disabled={saving}>
          <legend className="text-xs font-500 text-slate-700 mb-1.5">Roles with access</legend>
          <div className="flex gap-4">
            {roles.map(r => (
              <label key={r.code} className="flex items-center gap-1.5 text-sm text-slate-700">
                {/* Administrators always have access on the server. */}
                <input type="checkbox" checked={access.includes(r.code)} disabled={r.code === 'ADMIN'}
                  onChange={e => setAccess(e.target.checked ? [...access, r.code] : access.filter(c => c !== r.code))} />
                {r.label}
              </label>
            ))}
          </div>
        </fieldset>
        {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
        <button type="submit" disabled={!validName || saving} className="w-full py-2 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white text-xs font-600 rounded-lg">
          {saving ? 'Saving...' : kb ? 'Save' : 'Create'}
        </button>
      </form>
    </Modal>
  );
}

export default function KnowledgeBase({ user }: { user: CurrentUser | null }) {
  const [knowledgeBases, setKnowledgeBases] = useState<KnowledgeBaseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showUpload, setShowUpload] = useState(false);
  const [showCreateKb, setShowCreateKb] = useState(false);
  const [editingKb, setEditingKb] = useState<KnowledgeBaseItem | null>(null);
  const [deletingKbId, setDeletingKbId] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [kbFilter, setKbFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const [retryingId, setRetryingId] = useState<number | null>(null);
  const { toast, confirm } = useFeedback();

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [documentPage, setDocumentPage] = useState<DocumentPage | null>(null);

  // Wait for a pause in typing before asking the server.
  const [searchTerm, setSearchTerm] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => { setSearchTerm(search.trim()); }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  // A new filter starts at its first page.
  const filterKey = JSON.stringify([searchTerm, kbFilter, statusFilter, pageSize]);
  const [pagedFilter, setPagedFilter] = useState(filterKey);
  if (pagedFilter !== filterKey) {
    setPagedFilter(filterKey);
    setPage(1);
  }

  const latestRequest = useRef(0);
  const loadDocuments = useCallback(async () => {
    const request = ++latestRequest.current;
    const next = await listDocuments({ search: searchTerm, kbName: kbFilter, status: statusFilter, page, pageSize });
    if (request !== latestRequest.current) return; // a newer page or filter was requested meanwhile
    setDocumentPage(next);
    // The last row of the last page was deleted: go back to the page that is last now.
    const lastPage = Math.max(1, Math.ceil(next.total / pageSize));
    if (page > lastPage) setPage(lastPage);
  }, [searchTerm, kbFilter, statusFilter, page, pageSize]);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [, kbs] = await Promise.all([loadDocuments(), listKnowledgeBases()]);
      setKnowledgeBases(kbs);
      setError(null);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
    }
  }, [loadDocuments]);

  useEffect(() => { void refresh(); }, [refresh]);

  const documents = documentPage?.items ?? [];
  const summary = documentPage?.summary;
  const hasPending = !!summary?.pending;
  useEffect(() => {
    if (!hasPending) return;
    // Silent: a failed poll must not replace the list with an error.
    const timer = setInterval(() => { loadDocuments().catch(() => {}); }, 15_000);
    return () => clearInterval(timer);
  }, [hasPending, loadDocuments]);

  const canUpload = !!user && (user.is_admin || user.permissions.includes('rag.document.upload'));

  // Mirrors the server rules, which still make the final decision.
  const canDelete = (doc: RagDocument) => !!user && (user.is_admin || (
    user.permissions.includes('rag.document.delete')
    && doc.store_scope !== 'ALL'
    && user.manage_store_scopes.includes(doc.store_scope)
    && (doc.uploaded_by === null || doc.uploaded_by === user.user_id)
  ));

  const [viewing, setViewing] = useState<RagDocument | null>(null);
  const [reviewing, setReviewing] = useState<RagDocument | null>(null);

  const handleDelete = async (doc: RagDocument) => {
    const ok = await confirm({
      title: 'Delete document?',
      message: `"${doc.file_name}" and its ${doc.total_chunks} chunks will be deleted. This cannot be undone. Uploading it again uses AI quota again.`,
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    setDeletingId(doc.document_id);
    try {
      await deleteDocument(doc.document_id);
      toast('success', `"${doc.file_name}" was deleted.`);
      await refresh();
    } catch (err) {
      toast('error', `Could not delete "${doc.file_name}": ${errorText(err)}`);
    } finally {
      setDeletingId(null);
    }
  };

  const handleRetry = async (doc: RagDocument) => {
    setRetryingId(doc.document_id);
    try {
      const { status } = await retryDocument(doc.document_id);
      if (status === 'success') toast('success', `"${doc.file_name}" is now indexed.`);
      else toast('info', 'The AI quota is still used up. Indexing will continue automatically later.');
    } catch (err) {
      toast('error', errorText(err));
    } finally {
      await refresh();
      setRetryingId(null);
    }
  };

  const handleDeleteKb = async (kb: KnowledgeBaseItem) => {
    const ok = await confirm({
      title: 'Delete knowledge base?',
      message: `The empty knowledge base "${kb.kb_name}" will be deleted. This cannot be undone.`,
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    setDeletingKbId(kb.kb_id);
    try {
      await deleteKnowledgeBase(kb.kb_id);
      toast('success', `"${kb.kb_name}" was deleted.`);
      if (kbFilter === kb.kb_name) setKbFilter('');
      await refresh();
    } catch (err) {
      toast('error', `Could not delete "${kb.kb_name}": ${errorText(err)}`);
    } finally {
      setDeletingKbId(null);
    }
  };

  const filterClass = 'px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-700';

  const stats = [
    { label: 'Total Documents', value: summary?.documents ?? 0, sub: 'in your access scope' },
    { label: 'Indexed Documents', value: summary?.active ?? 0, sub: 'ready for AI search' },
    { label: 'Total Chunks', value: summary?.chunks ?? 0, sub: 'vector embeddings' },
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
          {user?.is_admin && (
            <button
              onClick={() => setShowCreateKb(true)}
              className="flex items-center gap-2 px-3 py-2 border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-600 rounded-lg transition-colors"
            >
              <Plus size={14} />New Knowledge Base
            </button>
          )}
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

      {user?.is_admin && knowledgeBases.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <h3 className="px-5 py-4 border-b border-slate-100 text-sm font-600 text-slate-900">Knowledge Bases</h3>
          <ul>
            {knowledgeBases.map(kb => {
              const count = kb.document_count;
              return (
                <li key={kb.kb_id} className="px-5 py-3 border-t border-slate-50 first:border-t-0 flex items-center gap-3 text-xs">
                  <div className="flex-1 min-w-0">
                    <div className="font-600 text-slate-900 break-all">{kb.kb_name}</div>
                    {kb.description && <div className="text-slate-500">{kb.description}</div>}
                    <div className="text-slate-500">{count} {count === 1 ? 'document' : 'documents'} · {roles.filter(r => r.code === 'ADMIN' || !kb.access_roles || kb.access_roles.includes(r.code)).map(r => r.label).join(', ')}</div>
                  </div>
                  <button aria-label={`Edit ${kb.kb_name}`} title="Edit" onClick={() => setEditingKb(kb)} className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500"><Pencil size={12} /></button>
                  <button aria-label={`Delete ${kb.kb_name}`} title={count ? 'Delete its documents first' : 'Delete'} disabled={count > 0 || deletingKbId !== null} onClick={() => void handleDeleteKb(kb)} className="p-1.5 rounded-lg hover:bg-red-100 disabled:opacity-50 text-slate-500 hover:text-red-600"><Trash2 size={12} /></button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Documents Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap gap-3 items-center justify-between">
          <div className="flex items-baseline gap-2">
            <h3 className="text-sm font-600 text-slate-900">Documents</h3>
            <span className="text-xs text-slate-500">{documentPage?.total ?? 0} of {summary?.documents ?? 0}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input type="search" aria-label="Search documents" placeholder="Search by file name" value={search} onChange={e => setSearch(e.target.value)} className={`${filterClass} pl-7 w-48`} />
            </div>
            <select aria-label="Filter by knowledge base" value={kbFilter} onChange={e => setKbFilter(e.target.value)} className={filterClass}>
              <option value="">All knowledge bases</option>
              {knowledgeBases.map(kb => <option key={kb.kb_id} value={kb.kb_name}>{kb.kb_name}</option>)}
            </select>
            <select aria-label="Filter by status" value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className={filterClass}>
              <option value="">All statuses</option>
              {Object.entries(statusConfig).map(([status, cfg]) => <option key={status} value={status}>{cfg.label}</option>)}
            </select>
          </div>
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
                      {doc.status === 'WAITING_QUOTA' && (
                        <div className="text-xs text-slate-500 mt-1">{doc.embedded_chunks}/{doc.total_chunks} chunks · continues automatically</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{doc.uploaded_by_name ?? 'System'}</td>
                    <td className="px-4 py-3 text-right font-mono text-slate-700">{doc.total_chunks}</td>
                    <td className="px-4 py-3 text-slate-500">{new Date(doc.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</td>
                    <td className="px-4 py-3 text-slate-500 text-xs">{levelLabel(doc.security_level)}+ · {scopeLabel(doc.store_scope)}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        <button aria-label="Open PDF" onClick={() => setViewing(doc)} disabled={doc.status === 'FAILED'} title={doc.status === 'FAILED' ? 'The file was not kept. Upload it again.' : 'Open PDF'} className="p-1.5 rounded-lg hover:bg-slate-200 disabled:opacity-50 text-slate-500 hover:text-slate-600"><Eye size={12} /></button>
                        {doc.status === 'WAITING_QUOTA' && canUpload && canDelete(doc) && (
                          <button aria-label="Retry now" title="Retry now" onClick={() => void handleRetry(doc)} disabled={retryingId !== null} className="p-1.5 rounded-lg hover:bg-slate-200 disabled:opacity-50 text-slate-500"><RotateCw size={12} className={retryingId === doc.document_id ? 'animate-spin' : ''} /></button>
                        )}
                        {user?.is_admin && doc.status === 'ACTIVE' && (
                          <button aria-label={doc.pending_relations ? `Graph relations, ${doc.pending_relations} waiting` : 'Graph relations'} title="Knowledge graph relations" onClick={() => setReviewing(doc)} className="flex items-center gap-1 p-1.5 rounded-lg hover:bg-slate-200 text-slate-500 hover:text-slate-600">
                            <Share2 size={12} />{doc.pending_relations > 0 && <span className="px-1 rounded bg-amber-100 text-amber-800 text-xs">{doc.pending_relations}</span>}
                          </button>
                        )}
                        {canDelete(doc) && (
                          <button aria-label="Delete" onClick={() => void handleDelete(doc)} disabled={deletingId !== null} title="Delete" className="p-1.5 rounded-lg hover:bg-red-100 disabled:opacity-50 text-slate-500 hover:text-red-600"><Trash2 size={12} /></button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {documents.length === 0 && (
                <tr><td colSpan={8} className="px-5 py-10 text-center text-slate-500">{loading ? 'Loading documents...' : summary?.documents ? 'No documents match your filters.' : 'No documents available.'}</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <Pagination page={page} pageSize={pageSize} total={documentPage?.total ?? 0} disabled={loading} onPageChange={setPage} onPageSizeChange={setPageSize} />
      </div>

      <Suspense fallback={null}>
        {viewing && <DocumentViewer documentId={viewing.document_id} name={viewing.file_name} onClose={() => setViewing(null)} />}
        {reviewing && <RelationsModal document={reviewing} onClose={() => setReviewing(null)} onChanged={() => void loadDocuments().catch(() => {})} />}
      </Suspense>
      {showCreateKb && <KbModal onClose={() => setShowCreateKb(false)} onSaved={() => void refresh()} />}
      {editingKb && <KbModal kb={editingKb} onClose={() => setEditingKb(null)} onSaved={() => void refresh()} />}
      {showUpload && user && (
        <UploadModal user={user} knowledgeBases={knowledgeBases} onClose={() => setShowUpload(false)} onUploaded={() => void refresh()} />
      )}
    </div>
  );
}
