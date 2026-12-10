import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

export type ToastTone = 'error' | 'info' | 'success';

interface ToastMessage {
  id: number;
  text: string;
  tone: ToastTone;
}

const TOAST_EVENT = 'smart-routine-toast';
let toastCounter = 0;

/**
 * Shows a toast from anywhere — component handlers, effects, or plain helpers such as an import sanitizer.
 * Toasts never block the page: they dismiss themselves and can be closed by hand.
 */
export function notify(text: string, tone: ToastTone = 'info'): void {
  if (typeof window === 'undefined' || !text) return;
  toastCounter += 1;
  const detail: ToastMessage = { id: toastCounter, text, tone };
  window.dispatchEvent(new CustomEvent<ToastMessage>(TOAST_EVENT, { detail }));
}

const TONES: Record<ToastTone, { card: string; icon: React.ReactNode }> = {
  error: {
    card: 'border-red-500/60 bg-slate-900 text-red-100',
    icon: <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />,
  },
  success: {
    card: 'border-emerald-500/50 bg-slate-900 text-emerald-100',
    icon: <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />,
  },
  info: {
    card: 'border-amber-500/50 bg-slate-900 text-amber-100',
    icon: <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />,
  },
};

/** Mounted once in `main.tsx`; renders the app plus one toast slot. */
export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => {
    const handle = (event: Event) => {
      const detail = (event as CustomEvent<ToastMessage>).detail;
      if (!detail || typeof detail.text !== 'string') return;
      setToast({ id: detail.id, text: detail.text, tone: detail.tone ?? 'info' });
    };
    window.addEventListener(TOAST_EVENT, handle);
    return () => window.removeEventListener(TOAST_EVENT, handle);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), toast.tone === 'error' ? 9000 : 6000);
    return () => clearTimeout(timer);
  }, [toast]);

  const tone = TONES[toast?.tone ?? 'info'];

  return (
    <>
      {children}
      {/* Bottom-left so it never covers the Routine Assistant bubble on the bottom-right. */}
      <div className="fixed z-[60] bottom-4 left-4 right-4 sm:left-6 sm:right-auto sm:max-w-sm print:hidden pointer-events-none">
        {toast && (
          <div
            key={toast.id}
            role={toast.tone === 'error' ? 'alert' : 'status'}
            aria-live={toast.tone === 'error' ? 'assertive' : 'polite'}
            className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-xs leading-relaxed shadow-2xl ring-1 ring-black/20 ${tone.card}`}
          >
            {tone.icon}
            <p className="flex-1">{toast.text}</p>
            <button
              onClick={() => setToast(null)}
              className="text-slate-400 hover:text-white p-1.5 rounded transition-colors shrink-0 min-h-8 min-w-8 flex items-center justify-center"
              aria-label="Dismiss notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </>
  );
};
