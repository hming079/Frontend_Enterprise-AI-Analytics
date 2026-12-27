import { getStoredToken } from './api';

const API_BASE =
    (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_BASE_URL ??
    'http://localhost:8443';

export interface ConversationSummary {
    id: string;
    title: string;
    status: 'ACTIVE' | 'ARCHIVED';
    kb_name?: string | null;
    created_at: string;
    updated_at: string;
}

export interface ConversationTurn {
    id: string;
    role: 'user' | 'assistant';
    content: string;
    created_at: string;
    query_execution_id?: string | null;
    rag_history_id?: number | null;
    metadata?: Record<string, unknown>;
}

export interface ConversationDetail extends ConversationSummary {
    messages: ConversationTurn[];
}

async function convFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token =
        getStoredToken?.() ||
        localStorage.getItem('access_token') ||
        localStorage.getItem('token') ||
        sessionStorage.getItem('access_token');

    const headers = new Headers(init.headers);
    if (token && !headers.has('Authorization')) {
        headers.set('Authorization', `Bearer ${token}`);
    }
    if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
    }

    const res = await fetch(`${API_BASE}${path}`, { ...init, headers });
    if (res.status === 204) return undefined as T;
    if (!res.ok) {
        const errText = await res.text().catch(() => `HTTP ${res.status}`);
        throw new Error(errText || `HTTP ${res.status}`);
    }
    return res.json() as Promise<T>;
}

export const sqlConversationsApi = {
    list: (status: 'ACTIVE' | 'ARCHIVED' = 'ACTIVE', limit = 100) =>
        convFetch<ConversationSummary[]>(`/api/conversations?status=${status}&limit=${limit}`),
    get: (id: string) => convFetch<ConversationDetail>(`/api/conversations/${encodeURIComponent(id)}`),
    patch: (id: string, body: { title?: string; status?: 'ACTIVE' | 'ARCHIVED' }) =>
        convFetch<ConversationSummary>(`/api/conversations/${encodeURIComponent(id)}`, {
            method: 'PATCH',
            body: JSON.stringify(body),
        }),
    remove: (id: string) =>
        convFetch<void>(`/api/conversations/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};

export const ragConversationsApi = {
    list: (status: 'ACTIVE' | 'ARCHIVED' = 'ACTIVE', limit = 100) =>
        convFetch<ConversationSummary[]>(`/api/v1/rag/conversations?status=${status}&limit=${limit}`),
    get: (id: string) =>
        convFetch<ConversationDetail>(`/api/v1/rag/conversations/${encodeURIComponent(id)}`),
    patch: (id: string, body: { title?: string; status?: 'ACTIVE' | 'ARCHIVED' }) =>
        convFetch<ConversationSummary>(`/api/v1/rag/conversations/${encodeURIComponent(id)}`, {
            method: 'PATCH',
            body: JSON.stringify(body),
        }),
    remove: (id: string) =>
        convFetch<void>(`/api/v1/rag/conversations/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};

export async function openProtectedSourcePdf(chunkId: string): Promise<void> {
    const token =
        getStoredToken?.() ||
        localStorage.getItem('access_token') ||
        localStorage.getItem('token') ||
        sessionStorage.getItem('access_token');

    const res = await fetch(`${API_BASE}/api/v1/sources/${encodeURIComponent(chunkId)}/file`, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
    if (!res.ok) throw new Error(`Không thể mở tài liệu (${res.status})`);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
}