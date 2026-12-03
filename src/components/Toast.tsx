import React from 'react';
import { useAms } from '../context/AmsContext';

export const Toast: React.FC = () => {
  const { toast } = useAms();
  if (!toast) return null;

  const isError = toast.tone === 'error';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-sm font-label text-label-md flex items-center gap-2 shadow-sm max-w-md ${
        isError
          ? 'bg-light-error-container text-light-on-error-container border border-light-error/30'
          : 'bg-light-inverse-surface text-light-inverse-on-surface'
      }`}
    >
      <span
        className={`material-symbols-outlined text-[18px] shrink-0 ${
          isError ? 'text-light-error' : 'text-light-inverse-primary'
        }`}
        aria-hidden="true"
      >
        {isError ? 'error' : 'check_circle'}
      </span>
      <span>{toast.message}</span>
    </div>
  );
};
