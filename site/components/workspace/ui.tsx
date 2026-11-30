"use client";

// Small building blocks shared by the workspace prototype's pages.

import { WORKERS, type Worker } from "./data";

export function cx(...xs: (string | false | undefined)[]) {
  return xs.filter(Boolean).join(" ");
}

/* --------------------------------------------------------------- primitives */

export function RailTab({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cx(
        "flex shrink-0 items-center rounded-md px-2.5 py-1 text-sm",
        active ? "bg-neutral-100 font-medium dark:bg-neutral-800" : "text-neutral-600 hover:bg-neutral-50 dark:text-neutral-400 dark:hover:bg-neutral-900",
      )}
    >
      {children}
    </button>
  );
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="px-2 pb-1 text-[11px] font-medium uppercase tracking-wide text-neutral-400">{title}</div>
      <div className="flex flex-col">{children}</div>
    </div>
  );
}

export function SideItem({ active, flash, indent, onClick, children }: { active?: boolean; flash?: boolean; indent?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={cx(
        "flex items-center gap-2 rounded px-2 py-1 text-left transition-colors",
        indent && "pl-6",
        active ? "bg-neutral-100 font-medium dark:bg-neutral-800" : "hover:bg-neutral-50 dark:hover:bg-neutral-900",
        flash && "ring-2 ring-orange-400",
      )}
    >
      {children}
    </button>
  );
}

export function Menu({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  return (
    <>
      <div className="fixed inset-0 z-[105]" onClick={onClose} />
      <div className="absolute left-0 top-full z-[106] mt-1 min-w-52 rounded-lg border border-neutral-200 bg-white py-1 shadow-lg dark:border-neutral-800 dark:bg-neutral-950">
        {children}
      </div>
    </>
  );
}

export function MenuItem({ active, onClick, children }: { active?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className={cx("flex w-full items-center px-3 py-1.5 text-left text-sm hover:bg-neutral-100 dark:hover:bg-neutral-900", active && "font-medium")}>
      {children}
    </button>
  );
}

const HUES = ["bg-orange-500", "bg-sky-500", "bg-emerald-500", "bg-violet-500", "bg-rose-500", "bg-amber-500", "bg-teal-500", "bg-indigo-500"];

export function Avatar({ w, size = "md" }: { w: Worker; size?: "xs" | "sm" | "md" | "lg" }) {
  const n = WORKERS.indexOf(w);
  const dim = { xs: "size-4 text-[8px]", sm: "size-6 text-[10px]", md: "size-8 text-xs", lg: "size-14 text-lg" }[size];
  const initials = w.kind === "executive" ? w.name : w.name.split(" ").map((s) => s[0]).join("").slice(0, 2).toUpperCase();
  return (
    <span className={cx("grid shrink-0 place-items-center font-semibold text-white", w.kind === "executive" ? "rounded-md" : "rounded-full", HUES[n % HUES.length], dim)}>
      {initials}
    </span>
  );
}

export function Empty({ text }: { text: string }) {
  return <div className="grid flex-1 place-items-center text-sm text-neutral-500">{text}</div>;
}
