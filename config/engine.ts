/** Strategy engine settings. All tunable knobs live here. */

export interface EngineConfig {
  /** Only show strategies whose net yearly rate beats this (0.01 = 1%). */
  minNetApr: number;
  /**
   * Health Factor each loan is sized to right after borrowing (liquidation is at 1). Deposit and
   * loan in the same price family (dollars against dollars, shMON against MON) move together, so
   * they can borrow more; different families (MON against dollars) keep a wider cushion.
   */
  targetHealthFactor: { sameFamily: number; crossFamily: number };
  /** Amount the card numbers are quoted for, in USD. */
  principalUsd: number;
  /**
   * How much each reward token counted in dollars is worth relative to its market price.
   * MON incentives (paid via Merkl) count at full price.
   */
  rewardValuation: Record<string, number>;
  /**
   * Reward tokens you build up and hold rather than spend: shown as token amounts, never in dollars,
   * and left out of totals and ranking. DUST locks into veDUST for a cut of Neverland's revenue and a vote.
   */
  heldRewards: string[];
  /** Skip borrow markets with less spare cash than this (USD). */
  minLiquidityUsd: number;
  /** Maximum number of cards to show. */
  maxResults: number;
  /**
   * Set when the user's tokens are already deposited in Neverland rather than in their wallet. Each token is
   * assumed to sit in the main pool, or in its only market; `markets` overrides that per token (display name → market id).
   */
  supplied?: { markets?: Record<string, string> };
  /** With `supplied`, only show strategies that beat leaving the money where it is by this much a year (0.0025 = 0.25%). */
  minGainApr: number;
}

export const ENGINE_CONFIG: EngineConfig = {
  minNetApr: 0.01,
  // 1.3 sits above the 1.2 "repay some" warning in the walkthrough; 2.0 is a 50% price drop away.
  targetHealthFactor: { sameFamily: 1.3, crossFamily: 2.0 },
  principalUsd: 10_000,
  rewardValuation: { MON: 1.0 },
  heldRewards: ["DUST"],
  minLiquidityUsd: 10_000,
  maxResults: 20,
  minGainApr: 0.0025,
};

/**
 * E-Mode categories as the Neverland app names them, keyed by the label stored on-chain.
 * Unknown labels are shown as stored.
 */
export const EMODE_APP_NAMES: Record<string, string> = {
  "Liquid Staking Tokens": "MON & LST",
  Stablecoins: "Stables",
};

/**
 * Risk scoring, aimed at the chance of liquidation or losing access to funds.
 * Low ≤ 1 point, Medium = 2, High ≥ 3.
 *
 * Liquidation depends on the deposit's price *relative to the loan*. When both track the same
 * underlying asset (shMON or PT-shMON against MON, stablecoins against stablecoins), a market-wide
 * price move shifts both together, so those pairs add no price points.
 */
export const RISK_POINTS = {
  base: 0,
  /** Deposit and loan are different kinds of asset (e.g. BTC against dollars). */
  priceExposure: 2,
  /** Loops repeat the borrowing, so gains and losses are multiplied. */
  loop: 1,
  /** Lending into an isolated market where others borrow it: cash can be briefly tied up. */
  isolatedLend: 1,
  /** Earnings depend on reward rates staying about where they are. */
  rewardDriven: 1,
};

export const RISK_THRESHOLDS = { low: 1, medium: 2 } as const;

export function getDataMode(): "mock" | "live" {
  return process.env.DATA_MODE === "live" ? "live" : "mock";
}
