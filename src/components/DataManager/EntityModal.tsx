import React, { useEffect } from 'react';
import { X, Check } from 'lucide-react';

interface EntityModalProps {
  title: string;
  submitLabel?: string;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  maxWidthClass?: string;
  children: React.ReactNode;
}

/**
 * 資料工作台共用編輯／新增 Modal 外框
 */
export const EntityModal: React.FC<EntityModalProps> = ({
  title,
  submitLabel = '儲存',
  onClose,
  onSubmit,
  maxWidthClass = 'max-w-xl',
  children,
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`bg-slate-900 border border-slate-700 rounded-2xl ${maxWidthClass} w-full shadow-2xl relative flex flex-col max-h-[90vh] my-auto overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 shrink-0">
          <h3 className="text-lg font-bold text-slate-100 flex items-center space-x-2">
            <span>{title}</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-200 p-1 rounded-lg hover:bg-slate-800 transition-colors"
            title="關閉"
            aria-label="關閉彈窗"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden text-sm">
          <div className="p-6 overflow-y-auto space-y-4 flex-1">
            {children}
          </div>

          <div className="px-6 py-3.5 bg-slate-950/90 border-t border-slate-800 flex justify-end space-x-3 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl transition-all text-xs sm:text-sm font-medium"
            >
              取消
            </button>
            <button
              type="submit"
              className="flex items-center space-x-1.5 px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl shadow-md transition-all text-xs sm:text-sm"
            >
              <Check className="w-4 h-4" />
              <span>{submitLabel}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
