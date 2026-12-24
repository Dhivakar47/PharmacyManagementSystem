import { ChevronLeft, ChevronRight, LoaderCircle, PackageOpen, Plus, Search, X } from "lucide-react";
import type { FormEvent, ReactNode } from "react";

export function currency(value: number | string) {
  const amount = typeof value === "number" ? value : Number(value || 0);
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(amount);
}

export function dateLabel(value: string) {
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(new Date(`${value.slice(0, 10)}T12:00:00`));
}

export function Modal({ title, description, onClose, children, size = "" }: { title: string; description?: string; onClose: () => void; children: ReactNode; size?: string }) {
  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className={`modal-card ${size}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head"><div><h2>{title}</h2>{description && <p>{description}</p>}</div><button className="icon-button" onClick={onClose} aria-label="Close dialog"><X size={19} /></button></div>
        {children}
      </section>
    </div>
  );
}

export function PageActions({ search, setSearch, actionLabel, onAction, placeholder = "Search records..." }: { search?: string; setSearch?: (value: string) => void; actionLabel?: string; onAction?: () => void; placeholder?: string }) {
  return (
    <div className="toolbar">
      {setSearch && <label className="search-field"><Search size={17} /><input value={search ?? ""} onChange={(event) => setSearch(event.target.value)} placeholder={placeholder} /><kbd>⌘ K</kbd></label>}
      {actionLabel && onAction && <button className="button button-primary" onClick={onAction}><Plus size={17} />{actionLabel}</button>}
    </div>
  );
}

export function TableFrame({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`table-frame ${className}`}><div className="table-scroll"><table>{children}</table></div></div>;
}

export function EmptyState({ title, message, action }: { title: string; message: string; action?: ReactNode }) {
  return <div className="empty-state"><div className="empty-icon"><PackageOpen size={25} /></div><strong>{title}</strong><span>{message}</span>{action}</div>;
}

export function LoadingState({ label = "Loading your records..." }: { label?: string }) {
  return <div className="loading-state"><LoaderCircle className="spin" size={21} />{label}</div>;
}

export function Pagination({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (page: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const first = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);
  return <div className="table-footer"><span>Showing <strong>{first}–{last}</strong> of <strong>{total}</strong> records</span><div className="pagination-controls"><button className="icon-button" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page"><ChevronLeft size={17} /></button><span>Page <strong>{page}</strong> of {pages}</span><button className="icon-button" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page"><ChevronRight size={17} /></button></div></div>;
}

export function Field({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return <label className={`form-field ${className}`}><span>{label}</span>{children}</label>;
}

export function FormActions({ onCancel, busy, submitLabel = "Save changes" }: { onCancel: () => void; busy: boolean; submitLabel?: string }) {
  return <div className="form-actions"><button type="button" className="button button-quiet" onClick={onCancel}>Cancel</button><button type="submit" className="button button-primary" disabled={busy}>{busy ? "Saving…" : submitLabel}</button></div>;
}

export function Form({ onSubmit, children }: { onSubmit: (event: FormEvent<HTMLFormElement>) => void; children: ReactNode }) {
  return <form className="data-form" onSubmit={onSubmit}>{children}</form>;
}

export function StatusBadge({ status }: { status: "healthy" | "low" | "expired" | "sale" | "purchase" | "active" | "inactive" }) {
  const label = { healthy: "In stock", low: "Low stock", expired: "Expired", sale: "Sale", purchase: "Purchase", active: "Active", inactive: "Inactive" }[status];
  return <span className={`status-badge status-${status}`}><i />{label}</span>;
}
