'use client';
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { X } from 'lucide-react';
import type { Sort } from '@/lib/api';

export const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');

export function useDebounced<T>(value: T, ms = 400) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** Keyboard shortcuts: ignored while typing in a field or holding a modifier key. */
export function useShortcuts(keys: Record<string, () => void>) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || e.metaKey || e.ctrlKey || e.altKey) return;
      const fn = keys[e.key];
      if (fn) { e.preventDefault(); fn(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
}

/** Runs an API action and shows a success/error notification; resolves true on success. */
export async function run(action: () => Promise<unknown>, success: string) {
  try {
    await action();
    toast.success(success);
    return true;
  } catch (e) {
    toast.error(e instanceof Error ? e.message : 'Something went wrong');
    return false;
  }
}

export function Field({ label, required, hint, children }: { label: string; required?: boolean; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="input-label">
        {label} {required && <span className="text-aws-error">*</span>}{' '}
        {hint && <span className={hint === 'Info' ? 'info' : 'font-normal text-aws-muted'}>{hint}</span>}
      </label>
      {children}
    </div>
  );
}

const SIZES = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl' };

export function Overlay({ title, size = 'md', onClose, footer, children }: {
  title: string; size?: keyof typeof SIZES; onClose: () => void; footer: React.ReactNode; children: React.ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal-box ${SIZES[size]}`} role="dialog" aria-modal="true">
        <div className="modal-header">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="text-aws-muted hover:text-aws-text"><X size={18} /></button>
        </div>
        {children}
        <div className="modal-footer">{footer}</div>
      </div>
    </div>
  );
}

/** Modal wrapping a form: Cancel + submit footer and a busy state. */
export function FormModal({ title, size, onClose, onSubmit, label, busyLabel = 'Saving…', disabled, children }: {
  title: string; size?: keyof typeof SIZES; onClose: () => void; onSubmit: () => Promise<void>;
  label: string; busyLabel?: string; disabled?: boolean; children: React.ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Overlay title={title} size={size} onClose={onClose} footer={<>
      <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
      <button type="submit" form="modal-form" className="btn-primary" disabled={busy || disabled}>{busy ? busyLabel : label}</button>
    </>}>
      <form id="modal-form" className="modal-body" onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try { await onSubmit(); } finally { setBusy(false); }
      }}>
        {children}
      </form>
    </Overlay>
  );
}

/** Sortable table header cell. */
export function Th({ label, field, sort, onSort }: { label: string; field?: string; sort: Sort; onSort: (f: string) => void }) {
  return (
    <th className={field ? 'cursor-pointer select-none' : ''} onClick={field ? () => onSort(field) : undefined}>
      {label}
      {field && <span className="float-right ml-3 text-[10px] text-aws-muted">{sort.by === field ? (sort.dir === 'asc' ? '▲' : '▼') : '▾'}</span>}
    </th>
  );
}
export const toggleSort = (s: Sort, field: string): Sort => ({ by: field, dir: s.by === field && s.dir === 'asc' ? 'desc' : 'asc' });

export function Pagination({ page, pageSize, total, onPageChange }: { page: number; pageSize: number; total: number; onPageChange: (p: number) => void }) {
  const last = Math.max(1, Math.ceil(total / pageSize));
  const nums = Array.from({ length: last }, (_, i) => i + 1).filter((p) => Math.abs(p - page) <= 2 || p === 1 || p === last);
  return (
    <div className="flex items-center gap-1">
      <button className="page-btn" disabled={page === 1} onClick={() => onPageChange(page - 1)} aria-label="Previous page">‹</button>
      {nums.map((p, i) => (
        <span key={p} className="flex items-center gap-1">
          {i > 0 && p - nums[i - 1] > 1 && <span className="text-aws-muted">…</span>}
          <button className={cx('page-btn', p === page && 'active')} onClick={() => onPageChange(p)}>{p}</button>
        </span>
      ))}
      <button className="page-btn" disabled={page === last} onClick={() => onPageChange(page + 1)} aria-label="Next page">›</button>
    </div>
  );
}

export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <label className={cx('inline-flex items-center gap-2', disabled ? 'opacity-50' : 'cursor-pointer')}>
      <input type="checkbox" className="sr-only peer" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="relative w-9 h-[18px] rounded-full bg-aws-muted peer-checked:bg-aws-link transition-colors after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:w-3.5 after:h-3.5 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-[18px] peer-focus-visible:outline peer-focus-visible:outline-2" />
      {label}
    </label>
  );
}
