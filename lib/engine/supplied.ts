/**
 * Strategies for tokens that are already deposited in Neverland. The token is assumed to sit in one market
 * (the main pool, its only market, or the one the user picked), with nothing borrowed against it yet.
 * Leaving it there is the baseline: a plain deposit in that same market is not a strategy, and every
 * strategy has to beat it. Strategies whose deposit is in another market first move the money there.
 */
import { baseName } from "@/config/assets";
import type { EngineConfig } from "@/config/engine";
import type { Market, MarketSnapshot } from "@/lib/data/types";
import { makeLeg } from "./helpers";
import { positionEarnings } from "./math";
import type { Candidate, MarketReserve } from "./types";

/** Markets that list this token (by display name, e.g. "AUSD" or "PT-AUSD"). */
export function marketsWith(snapshot: MarketSnapshot, name: string): Market[] {
  return snapshot.markets.filter((m) => m.reserves.some((r) => baseName(r.symbol) === name));
}

/** The market a supplied token sits in: the user's pick, else the main pool, else its only market. */
export function suppliedMarket(snapshot: MarketSnapshot, name: string, config: EngineConfig): Market | undefined {
  const options = marketsWith(snapshot, name);
  const chosen = config.supplied?.markets?.[name];
  return options.find((m) => m.id === chosen) ?? options.find((m) => m.kind === "main") ?? options[0];
}

/** The reserve the token is deposited in: the exact symbol if listed there, else the same token by display name. */
function suppliedReserve(market: Market, symbol: string): MarketReserve | undefined {
  const reserve =
    market.reserves.find((r) => r.symbol === symbol) ?? market.reserves.find((r) => baseName(r.symbol) === baseName(symbol));
  return reserve && { market, reserve };
}

export interface Baseline {
  market: Market;
  reserve: MarketReserve["reserve"];
  /** Yearly liquid earnings from leaving the user's amount where it is (USD). */
  net: number;
}

/** What the token earns if left where it is. Today's rates already include it, so nothing is re-priced. */
export function baselineFor(snapshot: MarketSnapshot, name: string, config: EngineConfig, symbol?: string): Baseline | null {
  const market = suppliedMarket(snapshot, name, config);
  const mr = market && suppliedReserve(market, symbol ?? name);
  if (!mr) return null;
  const leg = makeLeg("deposit", mr, config.principalUsd, snapshot.builtInYields);
  return { market: mr.market, reserve: mr.reserve, net: positionEarnings([leg], config.rewardValuation, config.heldRewards).net };
}

/**
 * Marks where a candidate's deposit starts. Returns null for the plain deposit in the market the token is
 * already in, since that is what the user is doing now.
 */
export function withSuppliedStart(c: Candidate, snapshot: MarketSnapshot, config: EngineConfig): Candidate | null {
  const deposit = c.legs.find((l) => l.role === "deposit")!;
  const base = baselineFor(snapshot, baseName(deposit.symbol), config, deposit.symbol);
  if (!base) return c;
  const moved = base.market.id !== deposit.marketId || base.reserve.symbol !== deposit.symbol;
  if (c.type === "simpleDeposit" && !moved) return null;
  return {
    ...c,
    start: {
      marketId: base.market.id,
      marketName: base.market.name,
      moved,
      amountUsd: config.principalUsd,
      baselineNet: base.net,
    },
  };
}
