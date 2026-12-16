"use client";

import { useEffect } from "react";
import type { AssetFilter, HeldAsset } from "@/lib/sortFilter";
import { PoolPicker } from "./PoolPicker";
import { TokenIcon } from "./TokenIcon";
import { useScrollFade } from "./useScrollFade";

const chip = (on: boolean) =>
  `flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold whitespace-nowrap transition-colors ${
    on ? "border border-white/30 bg-white/10 text-ink" : "border border-white/10 text-ink-muted hover:text-ink"
  }`;

/** One half of the wallet / Neverland toggle. Fixed width from `sm` up, so changing its text never moves the row. */
const segment = (on: boolean, pad = "px-4") =>
  `flex h-9 min-w-0 flex-1 items-center justify-center rounded-full ${pad} text-[13px] font-semibold whitespace-nowrap transition-colors sm:w-48 sm:flex-none ${
    on ? "bg-white/10 text-ink" : "text-ink-muted hover:text-ink"
  }`;


/**
 * "What do you have?": pick the token you hold to see only strategies that start with it, and say whether it's
 * in your wallet or already deposited in Neverland (and in which market, when the token is in more than one).
 */
export function AssetPicker({
  assets,
  value,
  onChange,
  supplied,
  onSupplied,
  markets,
  market,
  onMarket,
}: {
  assets: HeldAsset[];
  value: AssetFilter;
  onChange: (v: AssetFilter) => void;
  supplied: boolean;
  onSupplied: (v: boolean) => void;
  /** Markets the picked token is in; the toggle offers a choice only when there's more than one. */
  markets: { id: string; name: string }[];
  market: string | undefined;
  onMarket: (id: string) => void;
}) {
  // Everyday tokens first, then ones that earn on their own (staked MON, PTs, yield stablecoins).
  const shown = [...assets.filter((a) => a.plain), ...assets.filter((a) => !a.plain)];
  const { ref: row, props: fade } = useScrollFade<HTMLDivElement>();
  const pickMarket = value !== "all" && markets.length > 1;
  const current = markets.find((m) => m.id === market) ?? markets[0];

  // On phones the row scrolls sideways; keep the picked token in view, clear of the edge fade.
  useEffect(() => {
    const el = row.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (el && row.current) row.current.scrollLeft = el.offsetLeft - row.current.offsetLeft - 56;
  }, [value, row]);

  return (
    // relative z-10: the panel's blur makes it a layer of its own, so without this the pool menu would open
    // underneath the amount panel below.
    <div className="panel relative z-10 p-5 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-lg font-semibold text-ink">What do you have?</h2>
        {/* On phones a fixed two-column grid, the Neverland half wider so "PT-AUSD market" fits; the halves keep their
            size whatever they say. From `sm` up each half has a fixed width instead. */}
        <div
          role="group"
          aria-label="Where your tokens are"
          className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] rounded-full bg-white/[0.04] p-1 ring-1 ring-white/10 sm:flex"
        >
          <button onClick={() => onSupplied(false)} aria-pressed={!supplied} className={segment(!supplied)}>
            In my wallet
          </button>
          {supplied && pickMarket ? (
            // Already in Neverland, in one of several pools: this half of the toggle picks the pool.
            <PoolPicker
              value={current.id}
              options={markets}
              onChange={onMarket}
              label={`Pool your ${value} is in`}
              className={`${segment(true, "px-3")} w-full`}
              boxClassName="sm:flex-none"
            />
          ) : (
            <button onClick={() => onSupplied(true)} aria-pressed={supplied} className={segment(supplied)}>
              Already in Neverland
            </button>
          )}
        </div>
      </div>
      <div
        {...fade}
        role="group"
        aria-label="Filter by the token you have"
        // Vertical padding leaves room for the focus outline, which the scroll container would clip.
        className="scroll-fade -mx-5 mt-1.5 flex scroll-px-14 gap-2 overflow-x-auto px-5 py-1.5 [scrollbar-width:none] sm:mx-0 sm:mt-3 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pt-0 sm:pb-1"
      >
        <button onClick={() => onChange("all")} aria-pressed={value === "all"} className={chip(value === "all")}>
          All tokens
        </button>
        {shown.map((a) => (
          <button key={a.name} onClick={() => onChange(a.name)} aria-pressed={value === a.name} className={chip(value === a.name)}>
            <TokenIcon symbol={a.symbol} size={20} />
            {a.name}
          </button>
        ))}
      </div>
    </div>
  );
}
