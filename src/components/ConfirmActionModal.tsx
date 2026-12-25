import React, { useEffect } from 'react';
import { RotateCcw, Trash2, AlertTriangle, Loader2 } from 'lucide-react';

export interface ConfirmActionModalProps {
  isOpen: boolean;
  title: string;
  subtitle?: string;
  message: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warning';
  dark?: boolean;
  isLoading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmActionModal: React.FC<ConfirmActionModalProps> = ({
  isOpen,
  title,
  subtitle,
  message,
  confirmLabel = 'Ya, Lanjutkan',
  cancelLabel = 'Batal',
  tone = 'warning',
  dark = false,
  isLoading = false,
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isLoading) {
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [isOpen, isLoading, onCancel]);

  if (!isOpen) return null;

  const isDanger = tone === 'danger';
  const Icon = isDanger ? Trash2 : RotateCcw;

  const surfaceClass = dark
    ? 'bg-slate-900 border-slate-700 text-slate-100'
    : 'bg-white border-slate-200 text-slate-900';

  const iconWrapClass = dark
    ? isDanger
      ? 'bg-rose-950/90 border border-rose-700/70 text-rose-400'
      : 'bg-amber-950/90 border border-amber-700/70 text-amber-400'
    : isDanger
      ? 'bg-rose-100 text-rose-600'
      : 'bg-amber-100 text-amber-600';

  const subtitleClass = dark ? 'text-slate-400' : 'text-slate-500';
  const messageClass = dark ? 'text-slate-300' : 'text-slate-700';

  const cancelBtnClass = dark
    ? 'border border-slate-600 bg-slate-800 hover:bg-slate-700 text-slate-200'
    : 'border border-slate-300 bg-white hover:bg-slate-50 text-slate-700';

  const confirmBtnClass = isDanger
    ? 'bg-rose-700 hover:bg-rose-800 text-white'
    : 'bg-amber-600 hover:bg-amber-700 text-white';

  return (
    <div
      className="fixed inset-0 z-[11000] flex items-center justify-center bg-slate-950/70 backdrop-blur-[2px] p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-action-title"
      onClick={(e) => {
        e.stopPropagation();
        if (!isLoading) onCancel();
      }}
    >
      <div
        className={`rounded-2xl shadow-2xl border max-w-md w-full p-5 space-y-4 ${surfaceClass}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${iconWrapClass}`}>
            {isDanger || tone === 'warning' ? (
              <Icon className="w-5 h-5" />
            ) : (
              <AlertTriangle className="w-5 h-5" />
            )}
          </div>
          <div className="min-w-0">
            <h3 id="confirm-action-title" className="font-bold text-base leading-snug">
              {title}
            </h3>
            {subtitle && (
              <p className={`text-xs truncate ${subtitleClass}`}>{subtitle}</p>
            )}
          </div>
        </div>

        <div className={`text-xs leading-relaxed ${messageClass}`}>{message}</div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={isLoading}
            onClick={onCancel}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${cancelBtnClass}`}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={isLoading}
            onClick={onConfirm}
            className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs disabled:opacity-60 ${confirmBtnClass}`}
          >
            {isLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Icon className="w-3.5 h-3.5" />
            )}
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
