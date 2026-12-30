import { useEffect, useRef, type ReactNode } from 'react';

/**
 * Native modal dialog: the browser keeps focus inside, and Escape closes it.
 * Focus returns to the control that opened it.
 */
export default function Modal({ labelledBy, className = '', busy = false, onClose, children }: {
  labelledBy: string;
  className?: string;
  /** Blocks Escape while an operation is running. */
  busy?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current!;
    const opener = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      // React also hands the event of a dialog opened from this one to its parent.
      onCancel={e => { if (e.target !== e.currentTarget) return; e.preventDefault(); if (!busy) onClose(); }}
      className={`m-auto w-[calc(100%-2rem)] max-h-[calc(100dvh-2rem)] overflow-y-auto bg-white rounded-2xl border border-slate-200 shadow-2xl backdrop:bg-slate-900/50 animate-slide-down ${className}`}
    >
      {children}
    </dialog>
  );
}
