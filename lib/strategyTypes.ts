import type { Candidate, StrategyType } from "@/lib/engine/types";

/** Beginner-friendly name for each strategy type, shared by cards and filters. */
export const TYPE_LABEL: Record<StrategyType, string> = {
  simpleDeposit: "Just deposit",
  yieldLoop: "Yield loop",
  marketGap: "Rate gap between markets",
  stableCarry: "Stablecoin swap",
  collateralCarry: "Borrow against your assets",
};

/** Shorter names for filter chips, in display order. */
export const TYPE_FILTERS: [StrategyType, string][] = [
  ["simpleDeposit", "Just deposit"],
  ["yieldLoop", "Loops"],
  ["marketGap", "Rate gaps"],
  ["stableCarry", "Stablecoin swaps"],
  ["collateralCarry", "Borrow against assets"],
];

/** Label for plain deposits when the money is already in Neverland: the only plain deposits left are moves. */
export const MOVE_LABEL = "Move it";

/** The card's type label: "Move it" for a plain deposit that moves money already in Neverland. */
export function typeLabel(s: Candidate): string {
  return s.type === "simpleDeposit" && s.start?.moved ? MOVE_LABEL : TYPE_LABEL[s.type];
}

/** Verb for the first step: "Deposit" from the wallet, "Your" when already there, "Move" when it changes market. */
export function depositVerb(s: Candidate): string {
  return !s.start ? "Deposit" : s.start.moved ? "Move" : "Your";
}
