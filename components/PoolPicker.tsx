"use client";

import { useEffect, useId, useRef, useState } from "react";
import { TokenIcon } from "./TokenIcon";

export interface PoolOption {
  id: string;
  /** Market name as stored: "main pool", "PT-AUSD isolated market". */
  name: string;
}

/** "Main pool" / "PT-AUSD market" from "main pool" / "PT-AUSD isolated market". */
export function poolLabel(name: string): string {
  return name === "main pool" ? "Main pool" : name.replace(" isolated", "");
}

/** An isolated market is named after its token ("PT-AUSD isolated market"), so it wears that token's icon. */
function PoolIcon({ name, size }: { name: string; size: number }) {
  const token = name.match(/^(.+) isolated market$/)?.[1];
  if (token) return <TokenIcon symbol={token} size={size} />;
  // The main pool holds many tokens: a neutral stack of layers in a token-sized circle.
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-violet/25 text-lavender ring-1 ring-violet/40"
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 24 24" className="size-[62%]" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
        <path d="m12 3 9 5-9 5-9-5 9-5Z" />
        <path d="m3 13 9 5 9-5" />
      </svg>
    </span>
  );
}

/**
 * Pool dropdown, built like Benny's Stick's token picker: a pill with the pool's icon, name and a chevron that
 * opens a small listbox. Arrow keys move, Enter or Space picks, Escape or a click outside closes. The list opens
 * over the page, so nothing below moves.
 */
export function PoolPicker({
  value,
  options,
  onChange,
  label,
  className = "",
  boxClassName = "flex-1 sm:flex-none",
}: {
  value: string;
  options: PoolOption[];
  onChange: (id: string) => void;
  label: string;
  /** Classes for the trigger, so it can sit inside the wallet / Neverland toggle. */
  className?: string;
  /** Sizing for the box around the trigger and its menu, when it sits in a flex row. */
  boxClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const id = useId();
  const current = options.find((o) => o.id === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    setActive(Math.max(0, options.findIndex((o) => o.id === value)));
    const onDoc = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    requestAnimationFrame(() => list.current?.focus());
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open, options, value]);

  useEffect(() => {
    if (open) list.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  const pick = (v: string) => {
    onChange(v);
    setOpen(false);
    root.current?.querySelector("button")?.focus();
  };

  return (
    <div ref={root} className={`relative flex min-w-0 ${boxClassName}`}>
      <button
        type="button"
        aria-label={`${label}: ${poolLabel(current.name)}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className={`${className} gap-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-strong`}
      >
        {/* The icon only from `sm` up: on phones the half-width toggle has room for the name alone. */}
        <span className="hidden sm:inline-flex">
          <PoolIcon name={current.name} size={18} />
        </span>
        <span className="truncate">{poolLabel(current.name)}</span>
        <svg
          viewBox="0 0 24 24"
          className={`size-4 shrink-0 text-ink-muted transition-transform ${open ? "rotate-180" : ""}`}
          fill="none"
          stroke="currentColor"
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {open && (
        <ul
          ref={list}
          id={id}
          role="listbox"
          aria-label={label}
          tabIndex={-1}
          aria-activedescendant={`${id}-${active}`}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => Math.min(options.length - 1, a + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(0, a - 1));
            } else if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              pick(options[active].id);
            } else if (e.key === "Escape" || e.key === "Tab") {
              setOpen(false);
            }
          }}
          className="absolute right-0 top-full z-20 mt-2 max-h-72 min-w-full overflow-y-auto rounded-panel bg-surface p-1.5 text-base shadow-panel ring-1 ring-white/15 focus:outline-none"
        >
          {options.map((o, i) => (
            <li
              key={o.id}
              id={`${id}-${i}`}
              role="option"
              aria-selected={o.id === current.id}
              onMouseEnter={() => setActive(i)}
              onClick={() => pick(o.id)}
              className={`flex cursor-pointer items-center gap-2.5 whitespace-nowrap rounded-xl px-2.5 py-2 font-semibold leading-normal ${
                i === active ? "bg-white/10" : ""
              } ${o.id === current.id ? "text-lavender" : "text-ink"}`}
            >
              <PoolIcon name={o.name} size={24} />
              {poolLabel(o.name)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
