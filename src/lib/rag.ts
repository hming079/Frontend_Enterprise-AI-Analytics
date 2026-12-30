import { apiFetch } from './api'

export type Feedback = 'HELPFUL' | 'UNHELPFUL'

export type Citation = {
  citation_id: number
  document_id: number | null
  document_name: string
  page_number: number
  chunk_id: string
  matched_text: string
}

export type AnswerDetails = {
  rag_mode: string
  graph_nodes_traversed: number
  citations: Citation[]
  max_similarity: number
  is_fallback: boolean
  model: string
  latency_ms: number
  /** The same question was answered a few minutes ago. */
  cached?: boolean
}

export type RagAnswer = AnswerDetails & {
  answer: string
  history_id: number | null
  conversation_id: string | null
  /** For example: the answer could not be saved. */
  warnings: string[]
}

export type KnowledgeBase = {
  kb_id: number
  kb_name: string
  description: string | null
  access_roles: string[] | null
  document_count: number
}

export type RagDocument = {
  document_id: number
  kb_name: string
  file_name: string
  file_size_bytes: number
  security_level: number
  store_scope: string
  uploaded_by: number | null
  uploaded_by_name: string | null
  status: string
  created_at: string
  total_chunks: number
  embedded_chunks: number
  /** Relations read by the model that nobody has approved or rejected yet. */
  pending_relations: number
}

export type DocumentQuery = {
  kbName?: string
  search?: string
  status?: string
  page?: number
  pageSize?: number
}

export type DocumentPage = {
  items: RagDocument[]
  /** Documents matching the filters, on all pages. */
  total: number
  page: number
  page_size: number
  /** All documents in the user's scope, whatever the filters. */
  summary: { documents: number; active: number; pending: number; chunks: number }
}

export type Conversation = {
  id: string
  title: string
  kb_name: string | null
  status: 'ACTIVE' | 'ARCHIVED'
  turn_count: number
  created_at: string
  updated_at: string
}

export type ConversationDetail = Conversation & {
  messages: {
    id: string
    role: 'user' | 'assistant'
    content: string
    history_id: number | null
    feedback: string | null
    metadata: Partial<AnswerDetails>
  }[]
}

export type UploadResult = {
  status: 'success' | 'already_exists' | 'waiting_quota' | 'failed'
  file_name: string
  chunks_created?: number
  message?: string
}

async function request(path: string, init?: RequestInit): Promise<Response> {
  const response = await apiFetch(`/api/v1${path}`, init)
  if (!response.ok) {
    const payload = await response.json().catch(() => null)
    throw new Error(payload?.error?.message || `Request failed with status ${response.status}.`)
  }
  return response
}

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  return (await request(path, init)).json() as Promise<T>
}

function withBody(method: string, body: unknown): RequestInit {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
}

export const listKnowledgeBases = () => json<KnowledgeBase[]>('/kb')

/** Store codes in use; administrators only. */
export const listStores = () => json<string[]>('/stores')

export const createKnowledgeBase = (kbName: string, description: string, accessRoles: string[]) =>
  json<KnowledgeBase>('/kb', withBody('POST', {
    kb_name: kbName,
    description: description || null,
    access_roles: accessRoles,
  }))

export const updateKnowledgeBase = (id: number, description: string, accessRoles: string[]) =>
  json<KnowledgeBase>(`/kb/${id}`, withBody('PUT', { description: description || null, access_roles: accessRoles }))

export const deleteKnowledgeBase = (id: number) => request(`/kb/${id}`, { method: 'DELETE' })

export function listDocuments({ kbName, search, status, page = 1, pageSize = 10 }: DocumentQuery = {}) {
  const params = new URLSearchParams({ page: String(page), page_size: String(pageSize) })
  if (kbName) params.set('kb_name', kbName)
  if (search) params.set('search', search)
  if (status) params.set('status', status)
  return json<DocumentPage>(`/documents?${params}`)
}

export function uploadDocument(file: File, kbName: string, securityLevel: number, storeScope: string) {
  const form = new FormData()
  form.set('file', file)
  form.set('kb_name', kbName)
  form.set('security_level', String(securityLevel))
  form.set('store_scope', storeScope)
  return json<UploadResult>('/documents/upload', { method: 'POST', body: form })
}

export const retryDocument = (id: number) =>
  json<{ status: 'success' | 'waiting_quota' }>(`/documents/${id}/retry`, { method: 'POST' })

export const deleteDocument = (id: number) => request(`/documents/${id}`, { method: 'DELETE' })

/** A line of a passage, as shares of the page size. */
export type PassageBox = { page: number; x: number; y: number; width: number; height: number }

export const getPassage = (documentId: number, chunkId: string) =>
  json<{ page: number; boxes: PassageBox[] }>(`/documents/${documentId}/passages/${encodeURIComponent(chunkId)}`)

export const readDocument = async (id: number) => (await request(`/documents/${id}/file`)).blob()

export type RelationStatus = 'PENDING' | 'APPROVED' | 'REJECTED'
export type GraphRelation = {
  relation_id: number
  policy_name: string
  policy_summary: string
  keywords: string[]
  relation: 'REQUIRES' | 'MANDATES' | 'APPLIES_TO' | 'REGULATES'
  target_name: string
  detail: string
  step_order: number | null
  page_number: number
  quote: string
  status: RelationStatus
}

export const listRelations = (documentId: number) => json<GraphRelation[]>(`/documents/${documentId}/relations`)

export const extractRelations = (documentId: number) =>
  json<{ added: number; dropped: number; last_page_read: number; complete: boolean }>(`/documents/${documentId}/relations/extract`, { method: 'POST' })

export const reviewRelations = (documentId: number, relationIds: number[], status: RelationStatus) =>
  json<{ warnings: string[] }>(`/documents/${documentId}/relations/review`, withBody('POST', { relation_ids: relationIds, status }))

/** Which other page fits the question better; null when this one is fine. A failure only hides the hint. */
export const moduleHint = (question: string, current: 'analytics' | 'knowledge') =>
  json<{ suggestion: 'analytics' | 'knowledge' | null }>('/module-hint', withBody('POST', { question, current }))
    .then(result => result.suggestion, () => null)

/** Example questions this account can get answered; a failure only hides them. */
export const loadSuggestions = (module: 'analytics' | 'knowledge') =>
  json<string[]>(`/suggestions/${module}`).catch(() => [])

/** Open the PDF in a new tab. It needs the Bearer token, so a plain link would be rejected. */
export async function openDocument(id: number, page?: number): Promise<void> {
  // Opened before the request: browsers block pop-ups that do not follow a click directly.
  const tab = window.open('', '_blank')
  try {
    const blob = await (await request(`/documents/${id}/file`)).blob()
    const url = URL.createObjectURL(blob)
    if (tab) tab.location.href = page ? `${url}#page=${page}` : url
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  } catch (err) {
    tab?.close()
    throw err
  }
}

// The retrieval mode is not sent: the server uses its default. Comparing modes is a backend experiment.
export const askQuestion = (question: string, kbName: string, conversationId: string | null) =>
  json<RagAnswer>('/query/rag', withBody('POST', {
    question,
    kb_name: kbName || null,
    conversation_id: conversationId,
  }))

export const sendFeedback = (historyId: number, feedback: Feedback) =>
  request(`/rag/history/${historyId}/feedback`, withBody('POST', { feedback }))

export const listConversations = () => json<Conversation[]>('/rag/conversations')

export const getConversation = (id: string) => json<ConversationDetail>(`/rag/conversations/${id}`)

export const deleteConversation = (id: string) => request(`/rag/conversations/${id}`, { method: 'DELETE' })
