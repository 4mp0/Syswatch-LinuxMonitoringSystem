import type { ReactNode } from "react";

interface CardProps {
  title: string;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** Bordered panel with a small uppercase heading. */
export function Card({ title, icon, action, className = "", children }: CardProps) {
  return (
    <section className={`rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-4 ${className}`}>
      <header className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
          {icon}
          {title}
        </h3>
        {action}
      </header>
      <div className="mt-3">{children}</div>
    </section>
  );
}
