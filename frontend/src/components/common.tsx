"use client";

import { AlertCircle, ArrowLeft, ArrowRight, CircleHelp, LoaderCircle } from "lucide-react";
import Image from "next/image";
import { useId, type ComponentProps, type ReactNode } from "react";

import { messageOf } from "@/lib/api";
import { dateLabel, labels } from "@/lib/display";
import { cn } from "@/lib/utils";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";

export function Brand({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <div className="brand">
      {collapsed ? <span className="brand-monogram" aria-hidden="true">S</span> :
        <span className="brand-wordmark">
          <Image src="/brand/salarite-wordmark.png" alt="Salarite"
            width={462} height={111} loading="eager" unoptimized />
          <svg className="brand-wordmark-ink" viewBox="0 0 462 111" aria-hidden="true">
            <rect width={462} height={90} fill="currentColor" />
          </svg>
        </span>}
    </div>
  );
}

export function PrototypeLabel({ compact = false }: { compact?: boolean }) {
  return (
    <span className={cn("prototype-label", compact && "prototype-compact")}>
      <span className="prototype-full">Internship assignment prototype</span>
      <span className="prototype-short"><span className="sr-only">Internship assignment </span>Prototype</span>
    </span>
  );
}

export function PageHeading({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return (
    <div className="page-heading">
      <div><h1>{title}</h1><p>{description}</p></div>
      {action && <div className="page-actions">{action}</div>}
    </div>
  );
}

export function Panel({ title, description, action, children, className }: {
  title?: string; description?: string; action?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <section className={cn("panel", className)}>
      {title && <div className="panel-header"><div><h2>{title}</h2>{description && <p>{description}</p>}</div>{action}</div>}
      {children}
    </section>
  );
}

export function Empty({ title, description, icon = <CircleHelp size={20} />, action }: {
  title: string; description: string; icon?: ReactNode; action?: ReactNode;
}) {
  return <div className="empty"><div className="empty-icon" aria-hidden="true">{icon}</div>
    <h3>{title}</h3><p>{description}</p>{action}
  </div>;
}

export function ErrorNotice({ error, retry, background = false }: {
  error: unknown; retry?: () => void; background?: boolean;
}) {
  return (
    <div className={cn("error-notice", background && "refresh-notice")} role="alert">
      <AlertCircle size={18} aria-hidden="true" />
      <div>{background && <strong>Couldn’t refresh. Showing the last available data.</strong>}
        <span>{messageOf(error)}</span>
      </div>
      {retry && <Button variant="outline" size="small" onClick={retry}>Retry</Button>}
    </div>
  );
}

export function Skeleton({ rows = 4, label = "Loading workspace" }: { rows?: number; label?: string }) {
  return <div className="skeleton-group" role="status" aria-label={label}>
    {Array.from({ length: rows }, (_, index) => <div className="skeleton-line" key={index} />)}
  </div>;
}

export function Status({ value }: { value: string }) {
  return <Badge className={"status status-" + value}><span aria-hidden="true" />{labels[value] ?? value}</Badge>;
}

export function PriorityBadge({ value }: { value: string }) {
  return <span className={"priority priority-" + value}><span aria-hidden="true" />{labels[value]}</span>;
}

export function Progress({ value }: { value: number }) {
  return (
    <div className="progress-wrap">
      <span className="progress-track" role="progressbar" aria-label="Task progress" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ width: value + "%" }} />
      </span>
      <span>{value}%</span>
    </div>
  );
}

export function Pagination({ total, limit, offset, onChange, busy }: {
  total: number; limit: number; offset: number; onChange: (offset: number) => void; busy?: boolean;
}) {
  if (total === 0 && offset === 0) return null;
  return (
    <div className="pagination" aria-label="Pagination">
      <span>{total ? Math.min(offset + 1, total) + "–" + Math.min(offset + limit, total) + " of " + total : "No results"}</span>
      <div>
        <Button variant="outline" size="small" onClick={() => onChange(Math.max(0, offset - limit))} disabled={busy || offset === 0} aria-label="Previous page"><ArrowLeft size={15} /></Button>
        <Button variant="outline" size="small" onClick={() => onChange(offset + limit)} disabled={busy || offset + limit >= total} aria-label="Next page"><ArrowRight size={15} /></Button>
      </div>
    </div>
  );
}

export function Field({ label, error, hint, children }: {
  label: string; error?: string; hint?: string;
  children: (props: { id: string; "aria-invalid": boolean; "aria-describedby"?: string }) => ReactNode;
}) {
  const id = useId();
  return <div className="field">
    <label htmlFor={id}>{label}</label>
    {children({ id, "aria-invalid": !!error, "aria-describedby": error || hint ? id + "-description" : undefined })}
    {(error || hint) && <p id={id + "-description"} className={error ? "field-error" : "field-hint"}>{error ?? hint}</p>}
  </div>;
}

export function TextInput(props: ComponentProps<"input">) {
  return <input {...props} className={cn("input", props.className)} />;
}

export function Submit({ pending, children, ...props }: ComponentProps<typeof Button> & { pending: boolean }) {
  return <Button {...props} disabled={pending || props.disabled}>
    {pending && <LoaderCircle className="animate-spin" size={16} aria-hidden="true" />}{children}
  </Button>;
}

export function Time({ value, mode = "dateTime" }: { value: string; mode?: "date" | "dateTime" | "time" }) {
  return <time dateTime={value} suppressHydrationWarning>{dateLabel(value, mode)}</time>;
}
