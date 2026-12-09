import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';

export type ToastVariant = 'success' | 'error' | 'warning' | 'info';

export interface ConfirmOptions {
  title?: string;
  message: string;
  details?: string[];
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

interface ToastEntry {
  id: number;
  message: string;
  variant: ToastVariant;
}

interface PendingConfirm {
  options: ConfirmOptions;
  resolve: (confirmed: boolean) => void;
}

interface FeedbackContextValue {
  toast: (message: string, variant?: ToastVariant, durationMs?: number) => void;
  confirm: (options: string | ConfirmOptions) => Promise<boolean>;
}

const FeedbackContext = createContext<FeedbackContextValue | null>(null);

export const FeedbackProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastEntry[]>([]);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);
  const nextIdRef = useRef(1);
  const timersRef = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());

  const dismissToast = useCallback((id: number) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const toast = useCallback((message: string, variant?: ToastVariant, durationMs: number = 3600) => {
    const resolvedVariant: ToastVariant = variant ?? (
      message.includes('❌') || message.includes('失敗') || message.includes('錯誤') ? 'error'
        : message.includes('⚠') || message.includes('警告') ? 'warning'
        : message.includes('✅') || message.includes('🎉') || message.includes('成功') ? 'success'
        : 'info'
    );
    const id = nextIdRef.current++;
    setToasts(prev => [...prev.slice(-4), { id, message, variant: resolvedVariant }]);
    const timer = setTimeout(() => dismissToast(id), durationMs);
    timersRef.current.set(id, timer);
  }, [dismissToast]);

  const confirm = useCallback((input: string | ConfirmOptions): Promise<boolean> => {
    const options: ConfirmOptions = typeof input === 'string'
      ? { title: '確認操作', message: input }
      : { title: '確認操作', ...input };
    return new Promise<boolean>(resolve => {
      setPendingConfirm({ options, resolve });
    });
  }, []);

  const resolveConfirm = useCallback((result: boolean) => {
    setPendingConfirm(prev => {
      if (prev) prev.resolve(result);
      return null;
    });
  }, []);

  useEffect(() => {
    if (!pendingConfirm) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        resolveConfirm(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingConfirm, resolveConfirm]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach(t => clearTimeout(t));
      timersRef.current.clear();
    };
  }, []);

  return (
    <FeedbackContext.Provider value={{ toast, confirm }}>
      {children}

      {/* 右下角非阻斷 Toast 通知堆疊 */}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-[70] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0"
      >
        {toasts.map(entry => {
          const styleMap: Record<ToastVariant, string> = {
            success: 'bg-emerald-950/95 border-emerald-500/50 text-emerald-100',
            error: 'bg-rose-950/95 border-rose-500/50 text-rose-100',
            warning: 'bg-amber-950/95 border-amber-500/50 text-amber-100',
            info: 'bg-slate-900/95 border-cyan-500/40 text-slate-100',
          };
          const IconComp = entry.variant === 'success' ? CheckCircle2
            : entry.variant === 'error' ? XCircle
            : entry.variant === 'warning' ? AlertTriangle
            : Info;
          const iconColor = entry.variant === 'success' ? 'text-emerald-400'
            : entry.variant === 'error' ? 'text-rose-400'
            : entry.variant === 'warning' ? 'text-amber-400'
            : 'text-cyan-400';

          return (
            <div
              key={entry.id}
              role="status"
              className={`pointer-events-auto flex items-start justify-between gap-2.5 px-3.5 py-2.5 rounded-2xl border shadow-2xl backdrop-blur-md text-xs leading-relaxed ${styleMap[entry.variant]}`}
            >
              <div className="flex items-start space-x-2 min-w-0">
                <IconComp className={`w-4 h-4 shrink-0 mt-0.5 ${iconColor}`} />
                <span className="whitespace-pre-line break-words">{entry.message}</span>
              </div>
              <button
                type="button"
                onClick={() => dismissToast(entry.id)}
                className="text-slate-400 hover:text-white shrink-0 p-0.5"
                aria-label="關閉提示"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>

      {/* 無障礙確認對話框（支援 Esc 取消） */}
      {pendingConfirm && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
          onClick={() => resolveConfirm(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-dialog-title"
            className="w-full max-w-md bg-[#0c141a] border border-slate-700 rounded-2xl shadow-2xl overflow-hidden text-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-[#101c24] border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <AlertTriangle className={`w-4 h-4 ${pendingConfirm.options.danger ? 'text-rose-400' : 'text-amber-400'}`} />
                <h3 id="confirm-dialog-title" className="text-sm font-bold text-slate-100">
                  {pendingConfirm.options.title || '確認操作'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => resolveConfirm(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800"
                aria-label="關閉確認視窗"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs leading-relaxed">
              <p className="text-slate-200 whitespace-pre-line">{pendingConfirm.options.message}</p>
              {pendingConfirm.options.details && pendingConfirm.options.details.length > 0 && (
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 max-h-44 overflow-y-auto space-y-1 text-[11px] text-amber-200/90">
                  {pendingConfirm.options.details.map((line, i) => (
                    <div key={i}>• {line}</div>
                  ))}
                </div>
              )}
            </div>

            <div className="px-5 py-3 bg-[#080e12] border-t border-slate-800 flex justify-end space-x-2.5 text-xs">
              <button
                type="button"
                onClick={() => resolveConfirm(false)}
                className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium transition-colors"
              >
                {pendingConfirm.options.cancelLabel || '取消'}
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => resolveConfirm(true)}
                className={`px-4 py-1.5 rounded-xl font-bold transition-colors ${
                  pendingConfirm.options.danger
                    ? 'bg-rose-600 hover:bg-rose-500 text-white'
                    : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                }`}
              >
                {pendingConfirm.options.confirmLabel || '確定'}
              </button>
            </div>
          </div>
        </div>
      )}
    </FeedbackContext.Provider>
  );
};

export function useFeedback(): FeedbackContextValue {
  const ctx = useContext(FeedbackContext);
  if (!ctx) {
    throw new Error('useFeedback must be used within FeedbackProvider');
  }
  return ctx;
}
