import type { ButtonHTMLAttributes, ReactNode } from "react";
import { type ScriptItem, hrefOf } from "../lib/api.ts";

const BUTTONS = {
  plain: "border-line bg-panel hover:border-accent",
  primary: "border-accent bg-accent text-on-accent hover:opacity-90",
  danger: "border-line bg-panel text-danger hover:border-danger",
};

export function Button({ variant = "plain", className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof BUTTONS }) {
  return <button type="button" className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-3 font-medium ${BUTTONS[variant]} ${className}`} {...props} />;
}

export function PageHeader({ title, children, above }: { title: ReactNode; children?: ReactNode; above?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-panel px-6 py-3">
      <div className="min-w-0">
        {above}
        <h1 className="text-lg font-semibold tracking-tight break-words">{title}</h1>
      </div>
      {children}
    </header>
  );
}

export function Panel({ title, action, className = "", children }: { title?: string; action?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={`flex min-w-0 flex-col rounded-lg border border-line bg-panel ${className}`}>
      {title && (
        <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
          <h2 className="font-semibold">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

// Script data is rendered as text by React: names, descriptions and code are untrusted.
export function ScriptLink({ script, className = "" }: { script: ScriptItem; className?: string }) {
  return (
    <a href={hrefOf(script)} translate="no" className={`font-mono break-all hover:text-accent hover:underline ${className}`}>
      {script.name}
    </a>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => <p className="px-4 py-8 text-center text-mute">{children}</p>;
