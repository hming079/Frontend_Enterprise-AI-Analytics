import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle, Info, X, XCircle } from 'lucide-react';
import Modal from './Modal';

type ToastKind = 'success' | 'error' | 'info';
type ToastItem = { id: number; kind: ToastKind; message: string };

type ConfirmOptions = {
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  /** Red button and warning icon, for actions that cannot be undone. */
  danger?: boolean;
};

type Feedback = {
  toast: (kind: ToastKind, message: string) => void;
  /** Resolves to true when the user confirms, false when they cancel or press Escape. */
  confirm: (options: ConfirmOptions) => Promise<boolean>;
};

const FeedbackContext = createContext<Feedback | null>(null);

export function useFeedback(): Feedback {
  const feedback = useContext(FeedbackContext);
  if (!feedback) throw new Error('useFeedback needs a FeedbackProvider above it.');
  return feedback;
}

const toastStyles: Record<ToastKind, { icon: typeof Info; color: string; duration: number }> = {
  success: { icon: CheckCircle, color: 'text-emerald-600', duration: 4000 },
  info: { icon: Info, color: 'text-primary-600', duration: 6000 },
  // Errors stay longer: they need reading.
  error: { icon: XCircle, color: 'text-red-600', duration: 9000 },
};

function Toast({ item, onClose }: { item: ToastItem; onClose: (id: number) => void }) {
  const { icon: Icon, color, duration } = toastStyles[item.kind];
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const timer = setTimeout(() => onClose(item.id), duration);
    return () => clearTimeout(timer);
  }, [paused, duration, item.id, onClose]);

  return (
    <div
      role={item.kind === 'error' ? 'alert' : 'status'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="pointer-events-auto flex items-start gap-2.5 p-3 bg-white border border-slate-200 rounded-xl shadow-lg animate-slide-down"
    >
      <Icon size={16} className={`mt-0.5 flex-shrink-0 ${color}`} />
      <p className="flex-1 min-w-0 text-sm text-slate-800 break-words">{item.message}</p>
      <button type="button" aria-label="Dismiss" onClick={() => onClose(item.id)} className="p-0.5 rounded hover:bg-slate-100 text-slate-500"><X size={14} /></button>
    </div>
  );
}

/** Toasts and confirmation dialogs for the whole app, in place of window.alert and window.confirm. */
export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [request, setRequest] = useState<(ConfirmOptions & { resolve: (ok: boolean) => void }) | null>(null);
  const nextId = useRef(0);

  const closeToast = useCallback((id: number) => setToasts(prev => prev.filter(t => t.id !== id)), []);
  const feedback = useMemo<Feedback>(() => ({
    toast: (kind, message) => {
      const id = nextId.current++;
      setToasts(prev => [...prev.slice(-3), { id, kind, message }]);
    },
    confirm: options => new Promise(resolve => setRequest({ ...options, resolve })),
  }), []);

  const answer = (ok: boolean) => {
    request?.resolve(ok);
    setRequest(null);
  };

  return (
    <FeedbackContext.Provider value={feedback}>
      {children}
      {request && (
        <Modal labelledBy="confirm-title" className="max-w-sm" onClose={() => answer(false)}>
          <div className="p-5">
            <div className="flex items-start gap-3">
              {request.danger && (
                <div className="w-9 h-9 rounded-full bg-red-50 flex items-center justify-center flex-shrink-0"><AlertTriangle size={18} className="text-red-600" /></div>
              )}
              <div className="min-w-0">
                <h3 id="confirm-title" className="text-base font-600 text-slate-900">{request.title}</h3>
                <div className="mt-1 text-sm text-slate-600 break-words">{request.message}</div>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              {/* First in the dialog, so it has the focus: Enter alone never confirms. */}
              <button type="button" onClick={() => answer(false)} className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-600 rounded-lg">Cancel</button>
              <button type="button" onClick={() => answer(true)} className={`px-4 py-2 text-white text-xs font-600 rounded-lg ${request.danger ? 'bg-red-600 hover:bg-red-700' : 'bg-primary-600 hover:bg-primary-700'}`}>{request.confirmLabel ?? 'Confirm'}</button>
            </div>
          </div>
        </Modal>
      )}
      <div className="fixed z-50 top-4 right-4 w-[calc(100%-2rem)] max-w-sm space-y-2 pointer-events-none">
        {toasts.map(item => <Toast key={item.id} item={item} onClose={closeToast} />)}
      </div>
    </FeedbackContext.Provider>
  );
}
