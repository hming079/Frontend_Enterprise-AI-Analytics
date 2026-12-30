// src/hooks/useTextToSqlQuery.ts
import { useCallback, useRef, useState } from 'react';
import { apiFetch } from '../lib/api';

export type SuggestedChartType = 'table' | 'bar' | 'line' | 'pie' | 'kpi_card';
export type ReportChartType = 'bar' | 'line' | 'pie';

export interface TableReportConfig {
    columns: string[];
    page_size?: number;
    sortable?: boolean;
}

export interface ChartReportConfig {
    type: ReportChartType;
    x_axis: string;
    y_axis: string[];
    x_labels?: string[];
    descending_time?: boolean;
}

export interface ReportTemplate {
    table: TableReportConfig;
    chart: ChartReportConfig | null;
}

export interface QueryResultData {
    columns: string[];
    rows: Record<string, unknown>[];
    row_count: number;
}

export interface QueryResponse {
    query_id: string | null;
    conversation_id?: string | null;
    question: string;
    sql: string | null;
    data: QueryResultData;
    status: string;
    suggested_chart_type: SuggestedChartType;
    chart_reason?: string | null;
    warnings?: string[];
    /** The same question was answered a few minutes ago. */
    cached?: boolean;
    report_template: ReportTemplate;
    selected_model?: string | null;
    confidence?: number | null;
    review_reason?: string | null;
    requires_review?: boolean;
    candidates?: Record<string, unknown>[];
    correction_history?: Record<string, unknown>[];
}

export type QueryErrorKind = 'unauthorized' | 'forbidden' | 'validation' | 'upstream' | 'network' | 'aborted';

export interface QueryApiError {
    status: number | null;
    kind: QueryErrorKind;
    code?: string;
    message: string;
}

export type QueryStage =
    | 'idle'
    | 'submitting'
    | 'executing'
    | 'visualizing'
    | 'done'
    | 'error';

export interface UseTextToSqlQueryOptions {
    getToken: () => string | null | undefined;
    onUnauthorized?: () => void;
}

function parseErrorDetail(detail: unknown): { code?: string; message?: string } {
    if (typeof detail === 'string') {
        return { message: detail };
    }
    if (detail && typeof detail === 'object') {
        const obj = detail as Record<string, unknown>;
        const code = typeof obj.code === 'string' ? obj.code : undefined;
        const message =
            typeof obj.message === 'string'
                ? obj.message
                : typeof obj.detail === 'string'
                    ? obj.detail
                    : undefined;
        return { code, message };
    }
    return {};
}

function classifyHttpError(status: number, rawBody: unknown): QueryApiError {
    const body = rawBody && typeof rawBody === 'object' ? (rawBody as Record<string, unknown>) : {};
    const detailObj = body.error ?? body.detail ?? rawBody;
    const { code, message } = parseErrorDetail(detailObj);

    if (status === 401) {
        return {
            status,
            kind: 'unauthorized',
            code: code ?? 'UNAUTHORIZED',
            message: message || 'Your session has expired or the Bearer token is missing (401).',
        };
    }
    if (status === 403) {
        return {
            status,
            kind: 'forbidden',
            code: code ?? 'FORBIDDEN',
            message: message || 'You do not have permission to access this data or store scope (403).',
        };
    }
    if (status === 422) {
        return {
            status,
            kind: 'validation',
            code: code ?? 'UNPROCESSABLE_ENTITY',
            message: message || 'The question or query parameters are invalid (422).',
        };
    }
    if (status === 502 || status === 503 || status === 504) {
        return {
            status,
            kind: 'upstream',
            code: code ?? `HTTP_${status}`,
            message:
                message ||
                `The query, LLM or database service is having a problem (${status}). Please try again.`,
        };
    }
    return {
        status,
        kind: 'upstream',
        code: code ?? `HTTP_${status}`,
        message: message || `Request failed with status ${status}.`,
    };
}

export function useTextToSqlQuery(options: UseTextToSqlQueryOptions) {
    const { getToken, onUnauthorized } = options;

    const [stage, setStage] = useState<QueryStage>('idle');
    const [data, setData] = useState<QueryResponse | null>(null);
    const [error, setError] = useState<QueryApiError | null>(null);
    const [lastQuestion, setLastQuestion] = useState<string>('');
    const [elapsedMs, setElapsedMs] = useState<number | null>(null);

    const abortRef = useRef<AbortController | null>(null);

    const cancel = useCallback(() => {
        abortRef.current?.abort();
        abortRef.current = null;
    }, []);

    const reset = useCallback(() => {
        cancel();
        setStage('idle');
        setData(null);
        setError(null);
        setLastQuestion('');
        setElapsedMs(null);
    }, [cancel]);

    const execute = useCallback(
        async (question: string, mode: 'single' = 'single', conversationId?: string | null): Promise<QueryResponse | null> => {
            const trimmed = question.trim();
            if (!trimmed) {
                const validationErr: QueryApiError = {
                    status: 422,
                    kind: 'validation',
                    code: 'EMPTY_QUESTION',
                    message: 'Please enter a question before analyzing.',
                };
                setError(validationErr);
                setStage('error');
                return null;
            }

            cancel();
            const controller = new AbortController();
            abortRef.current = controller;

            const startedAt = performance.now();
            setLastQuestion(trimmed);
            setError(null);
            setStage('submitting');

            const token = getToken();
            const headers: Record<string, string> = {
                'Content-Type': 'application/json',
            };
            if (token) {
                headers.Authorization = `Bearer ${token}`;
            }

            const stageTimer = window.setTimeout(() => {
                if (!controller.signal.aborted) {
                    setStage((prev) => (prev === 'submitting' ? 'executing' : prev));
                }
            }, 350);

            try {
                const response = await apiFetch('/api/query', {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({ question: trimmed, mode, conversation_id: conversationId ?? null }),
                    signal: controller.signal,
                });

                window.clearTimeout(stageTimer);

                let parsedBody: unknown = null;
                const contentType = response.headers.get('content-type') || '';
                if (contentType.includes('application/json')) {
                    parsedBody = await response.json().catch(() => null);
                } else {
                    const textBody = await response.text().catch(() => '');
                    parsedBody = textBody ? { detail: textBody } : null;
                }

                if (!response.ok) {
                    const apiErr = classifyHttpError(response.status, parsedBody);
                    setError(apiErr);
                    setStage('error');
                    setElapsedMs(Math.round(performance.now() - startedAt));
                    if (response.status === 401) {
                        onUnauthorized?.();
                    }
                    return null;
                }

                setStage('visualizing');
                const payload = parsedBody as QueryResponse;
                if (payload.status === 'error') {
                    const failedCandidate = payload.candidates?.find(candidate => typeof candidate.error === 'string');
                    const backendError: QueryApiError = {
                        status: 502,
                        kind: 'upstream',
                        code: 'QUERY_GENERATION_FAILED',
                        message: (failedCandidate?.error as string | undefined) || payload.review_reason || 'The backend could not generate or execute this query.',
                    };
                    setError(backendError);
                    setStage('error');
                    setElapsedMs(Math.round(performance.now() - startedAt));
                    setData(payload);
                    return payload;
                }
                setData(payload);
                setStage('done');
                setElapsedMs(Math.round(performance.now() - startedAt));
                return payload;
            } catch (err) {
                window.clearTimeout(stageTimer);
                if (err instanceof DOMException && err.name === 'AbortError') {
                    const abortedErr: QueryApiError = {
                        status: null,
                        kind: 'aborted',
                        message: 'The query was cancelled.',
                    };
                    setError(abortedErr);
                    setStage('idle');
                    return null;
                }
                const netErr: QueryApiError = {
                    status: null,
                    kind: 'network',
                    message: 'Could not connect to the Text-to-SQL server. Check your network or the CORS/proxy settings.',
                };
                setError(netErr);
                setStage('error');
                setElapsedMs(Math.round(performance.now() - startedAt));
                return null;
            }
        },
        [cancel, getToken, onUnauthorized],
    );

    return {
        stage,
        isLoading: stage === 'submitting' || stage === 'executing' || stage === 'visualizing',
        data,
        error,
        lastQuestion,
        elapsedMs,
        execute,
        cancel,
        reset,
        hydrate: useCallback((resp: QueryResponse, question?: string) => {
            cancel();
            setError(null);
            setData(resp);
            if (question) setLastQuestion(question);
            setStage('done');
        }, [cancel]),
    };
}
