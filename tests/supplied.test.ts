import { describe, expect, it } from "vitest";
import { baseName } from "@/config/assets";
import { ENGINE_CONFIG, type EngineConfig } from "@/config/engine";
import { mockSnapshot } from "@/lib/data/mock";
import { baselineFor, marketsWith, runEngine, runEngineDetailed, suppliedMarket } from "@/lib/engine";
import { applyMarketImpact } from "@/lib/engine/impact";
import { simpleDeposits } from "@/lib/engine/generators/simpleDeposit";
import { withSuppliedStart } from "@/lib/engine/supplied";
import { shareText } from "@/lib/share";
import { depositVerb, typeLabel } from "@/lib/strategyTypes";
import { sortAndFilter } from "@/lib/sortFilter";

const snapshot = mockSnapshot(new Date("2026-01-01T00:00:00Z"));
const wallet = runEngine(snapshot, { ...ENGINE_CONFIG, maxResults: 999 });
const config = (markets: Record<string, string> = {}): EngineConfig => ({
  ...ENGINE_CONFIG,
  maxResults: 999,
  supplied: { markets },
});
const supplied = runEngine(snapshot, config());

describe("which market a supplied token is in", () => {
  it("defaults to the main pool, else the token's only market, and honours the user's pick", () => {
    expect(marketsWith(snapshot, "AUSD").map((m) => m.id)).toEqual(["main", "pt-ausd", "syzusd"]);
    expect(suppliedMarket(snapshot, "AUSD", config())?.id).toBe("main");
    expect(suppliedMarket(snapshot, "PT-AUSD", config())?.id).toBe("pt-ausd");
    expect(suppliedMarket(snapshot, "AUSD", config({ AUSD: "pt-ausd" }))?.id).toBe("pt-ausd");
    // A pick for a market the token isn't in falls back to the default.
    expect(suppliedMarket(snapshot, "AUSD", config({ AUSD: "pt-shmon" }))?.id).toBe("main");
  });

  it("prices the baseline at today's rate, since the deposit is already in the pool", () => {
    const b = baselineFor(snapshot, "USDC", { ...config(), principalUsd: 5_000_000 })!;
    const usdc = snapshot.markets[0].reserves.find((r) => r.symbol === "USDC")!;
    expect(b.net).toBeGreaterThanOrEqual(5_000_000 * usdc.supplyRate - 1e-6);
  });
});

describe("runEngine with tokens already in Neverland", () => {
  it("marks every strategy with where its money starts", () => {
    expect(supplied.length).toBeGreaterThan(0);
    for (const s of supplied) {
      expect(s.start).toBeDefined();
      const deposit = s.legs.find((l) => l.role === "deposit")!;
      expect(s.start!.moved).toBe(s.start!.marketId !== deposit.marketId);
    }
  });

  it("leaves out depositing where the token already is, keeping only moves", () => {
    for (const s of supplied.filter((x) => x.type === "simpleDeposit")) expect(s.start!.moved).toBe(true);
  });

  it("suggests moving AUSD from the main pool to the PT-AUSD market, where it pays more", () => {
    const move = supplied.find((s) => s.type === "simpleDeposit" && s.legs[0].symbol === "AUSD")!;
    expect(move.legs[0].marketId).toBe("pt-ausd");
    expect(move.start!.marketId).toBe("main");
    expect(move.text.name).toBe("Move AUSD to the PT-AUSD market");
    expect(move.text.action).toMatch(/^Move your AUSD from the main pool to the PT-AUSD isolated market/);
    expect(move.text.whyNow).toMatch(/where it is now in the main pool/);
    expect(typeLabel(move)).toBe("Move it");
    expect(depositVerb(move)).toBe("Move");
  });

  it("only shows strategies that beat leaving the money where it is", () => {
    for (const s of supplied)
      expect(s.earnings.net - s.start!.baselineNet).toBeGreaterThanOrEqual(ENGINE_CONFIG.minGainApr * ENGINE_CONFIG.principalUsd - 1e-9);
  });

  it("has nothing to move to for a token already in its best market", () => {
    const fromPt = runEngine(snapshot, config({ AUSD: "pt-ausd" }));
    expect(fromPt.some((s) => s.type === "simpleDeposit" && baseName(s.legs[0].symbol) === "AUSD")).toBe(false);
  });

  it("opens borrowing strategies with the token already there, and words them that way", () => {
    const carries = supplied.filter((s) => s.type !== "simpleDeposit" && !s.start!.moved);
    expect(carries.length).toBeGreaterThan(0);
    for (const s of carries) {
      expect(s.text.action).toMatch(/^Use the .+ you already have in the /);
      expect(depositVerb(s)).toBe("Your");
    }
    for (const s of supplied) for (const text of Object.values(s.text)) expect(text).not.toMatch(/[{}]/);
  });

  it("doesn't count the money already in the pool as new supply", () => {
    const principalUsd = 5_000_000;
    const cfg = { ...config(), principalUsd };
    const usdc = simpleDeposits({ snapshot, config: cfg }).find((c) => c.legs[0].symbol === "USDC" && c.legs[0].marketId === "main")!;
    // Pretend the USDC sits in the syzUSD market, so depositing in the main pool is a move: the main pool's rate drops.
    const moved = withSuppliedStart(usdc, snapshot, { ...cfg, supplied: { markets: { USDC: "syzusd" } } })!;
    const reserve = snapshot.markets[0].reserves.find((r) => r.symbol === "USDC")!;
    expect(moved.start!.moved).toBe(true);
    const repriced = applyMarketImpact(moved, snapshot);
    if (!repriced.limit) expect(repriced.candidate.legs[0].baseRate).toBeLessThan(reserve.supplyRate);
    // Already there: nothing is added, so the rate stays at today's.
    const there = { ...usdc, start: { ...moved.start!, marketId: "main", marketName: "main pool", moved: false } };
    expect(applyMarketImpact(there, snapshot).candidate.legs[0].baseRate).toBe(reserve.supplyRate);
  });

  it("hides moves when the market it's in doesn't have the cash to withdraw", () => {
    const tight = structuredClone(snapshot);
    for (const r of tight.markets[0].reserves) if (r.symbol === "AUSD") r.availableLiquidityUsd = 1_000;
    const { strategies, tooBig } = runEngineDetailed(tight, config());
    expect(strategies.some((s) => s.start!.moved && baseName(s.legs[0].symbol) === "AUSD")).toBe(false);
    expect(tooBig).toBeGreaterThan(0);
  });

  it("gives each start its own id, apart from the wallet version", () => {
    const walletIds = new Set(wallet.map((s) => s.id));
    for (const s of supplied) expect(walletIds.has(s.id)).toBe(false);
    expect(new Set(supplied.map((s) => s.id)).size).toBe(supplied.length);
  });

  it("still filters by the token you have", () => {
    const ausd = sortAndFilter(supplied, "yield", "all", "AUSD");
    expect(ausd.length).toBeGreaterThan(0);
    for (const s of ausd) expect(baseName(s.legs.find((l) => l.role === "deposit")!.symbol)).toBe("AUSD");
  });

  it("writes share posts about moving, not depositing", () => {
    const move = supplied.find((s) => s.type === "simpleDeposit")!;
    for (const pick of [0, 0.5, 0.9]) expect(shareText(move, pick)).not.toMatch(/Just deposit/);
  });
});

describe("runEngine from the wallet", () => {
  it("is unchanged: no start, and plain deposits open with Deposit", () => {
    for (const s of wallet) expect(s.start).toBeUndefined();
    const plain = wallet.find((s) => s.type === "simpleDeposit")!;
    expect(plain.text.action).toMatch(/^Deposit \S+ in the /);
    expect(depositVerb(plain)).toBe("Deposit");
  });
});
