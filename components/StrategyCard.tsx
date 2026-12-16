import { displayName, getAsset } from "@/config/assets";
import { ENGINE_CONFIG } from "@/config/engine";
import { formatDate, listJoin, tokenAmount, usd } from "@/lib/format";
import { heldTokens } from "@/lib/engine/math";
import type { Leg, Strategy } from "@/lib/engine/types";
import { Chevron } from "./Chevron";
import { typeLabel } from "@/lib/strategyTypes";
import { EarningsBreakdown } from "./EarningsBreakdown";
import { StrategyFlow } from "./StrategyFlow";
import { RiskBadge } from "./RiskBadge";
import { ShareButton } from "./ShareButton";


/**
 * Yearly rewards on `amount` in this leg, e.g. "about $18 in MON rewards and about 430 DUST".
 * Held tokens like DUST are given in tokens, never dollars.
 */
function rewardsOn(leg: Leg, amount: number, heldPriceUsd: Record<string, number>): string {
  const { heldRewards, rewardValuation } = ENGINE_CONFIG;
  const tokens = leg.incentives.filter((i) => i.apr > 0.00005);
  const spent = tokens.filter((i) => !heldRewards.includes(i.token));
  const parts: string[] = [];
  const total = spent.reduce((sum, i) => sum + i.apr * (rewardValuation[i.token] ?? 1), 0) * amount;
  if (total >= 0.5) parts.push(`about ${usd(total)} in ${listJoin(spent.map((i) => i.token))} rewards`);
  for (const i of tokens.filter((i) => heldRewards.includes(i.token))) {
    const n = heldTokens(i.apr * amount, heldPriceUsd[i.token]);
    if (n >= 0.5) parts.push(`about ${tokenAmount(n)} ${i.token}`);
  }
  return listJoin(parts);
}

/** "That earns about $580 a year, plus about 430 DUST." for `amount` in this leg. */
function earnsSentence(leg: Leg, amount: number, heldPriceUsd: Record<string, number>): string {
  const earn = (leg.baseRate + leg.builtInRate) * amount;
  const rewards = rewardsOn(leg, amount, heldPriceUsd);
  const main = earn >= 0.5 ? `That earns about ${usd(earn)} a year` : "";
  if (main && rewards) return `${main}, plus ${rewards}.`;
  if (main) return `${main}.`;
  return rewards ? `That earns ${rewards} a year.` : "";
}

function swapWhere(symbol: string): string {
  const conv = getAsset(symbol)?.conversion;
  return conv === "inApp" ? " in the Neverland app" : conv === "swap" ? " on a DEX" : "";
}

function getStep(symbol: string): string | null {
  const asset = getAsset(symbol);
  if (!asset?.conversion) return null;
  const name = displayName(symbol);
  const from = asset.family === "MON" ? "MON" : "AUSD";
  if (asset.conversion === "stake" && asset.stakeWith)
    return `If you don't have ${name} yet, stake MON with ${asset.stakeWith} to get it, or swap MON for it on a DEX (a token-swap app).`;
  const where = asset.conversion === "inApp" ? "in the Neverland app" : "on a DEX (a token-swap app)";
  return `If you don't have ${name} yet, swap ${from} for it ${where}.`;
}

/** Rounds of borrow-and-redeposit needed to get ~90% of the way to the target loop size. */
function loopRounds(b: number): number {
  return Math.max(2, Math.min(6, Math.ceil(Math.log(0.1) / Math.log(b))));
}

const TIMES: Record<number, string> = { 1: "once more", 2: "twice more", 3: "three more times", 4: "four more times", 5: "five more times", 6: "six more times" };

/** 0.75 → "75%", 0.375 → "37.5%". */
function percent(x: number): string {
  return `${+(x * 100).toFixed(1)}%`;
}

/** Turning on E-Mode, when the loan is sized from the E-Mode borrow limit. */
function eModeStep(s: Strategy): string | null {
  const l = s.borrowLimits;
  if (!l?.eMode) return null;
  const deposit = s.legs.find((x) => x.role === "deposit")!;
  const borrow = s.legs.find((x) => x.role === "borrow")!;
  const d = displayName(deposit.symbol);
  const share = borrow.amountUsd / deposit.amountUsd;
  const without =
    share >= l.normalLtv
      ? "Without it, Neverland won't let you borrow this much."
      : `Without it, your Health Factor would start at about ${(l.normalLiquidationThreshold / share).toFixed(1)} instead of ${(
          l.liquidationThreshold / share
        ).toFixed(1)}, leaving less room before liquidation.`;
  return `Before borrowing, turn on E-Mode in the Neverland app and choose "${l.eMode}". It raises how much you can borrow against your ${d} from ${percent(l.normalLtv)} to ${percent(l.ltv)} of its value. ${without}`;
}

/** Where the loan size comes from: the market's borrow limit (LTV) and the share of it this plan uses. */
function limitSentence(s: Strategy, deposit: Leg, collateralUsd: number): string {
  const l = s.borrowLimits;
  if (!l) return "";
  const d = displayName(deposit.symbol);
  return `In the ${deposit.marketName} you can borrow up to ${percent(l.ltv)} of your ${d}'s value (its borrow limit, or LTV), which would be ${usd(
    collateralUsd * l.ltv,
  )}. This plan borrows ${percent(l.borrowShare)} of your deposit, leaving a safe cushion before liquidation.`;
}

/** What the Health Factor should read once the loan is taken, and when to act. */
function healthStep(s: Strategy, deposit: Leg, borrow: Leg): string {
  const l = s.borrowLimits;
  const hf = l ? (deposit.amountUsd * l.liquidationThreshold) / borrow.amountUsd : null;
  const d = displayName(deposit.symbol);
  const start = hf
    ? `${s.type === "yieldLoop" ? "Once you're done" : "Right after borrowing"}, the Neverland app should show a Health Factor of about ${hf.toFixed(1)}. Check it now and then:`
    : "Check your Health Factor in the Neverland app now and then:";
  return `${start} if it drops below 1.2, repay some of the loan. At 1, part of your ${d} is sold to pay the loan back.`;
}

/** A walkthrough in full sentences, using the amount the user typed. */
function steps(s: Strategy, principal: number): string[] {
  const deposit = s.legs.find((l) => l.role === "deposit")!;
  const borrow = s.legs.find((l) => l.role === "borrow");
  const lend = s.legs.find((l) => l.role === "lend");
  const d = displayName(deposit.symbol);
  const lines: string[] = [];
  const looping = s.type === "yieldLoop";
  const earns = looping ? "" : ` ${earnsSentence(deposit, principal, s.heldPriceUsd)}`;
  if (!s.start) {
    const get = getStep(deposit.symbol);
    if (get) lines.push(get);
    lines.push(`Deposit your ${usd(principal)} of ${d} in the ${deposit.marketName}.${earns}`);
  } else if (s.start.moved) {
    lines.push(`Withdraw your ${usd(principal)} of ${d} from the ${s.start.marketName}.`);
    lines.push(`Deposit it in the ${deposit.marketName}.${earns}`);
  } else {
    lines.push(
      `Your ${usd(principal)} of ${d} is already deposited in the ${deposit.marketName}. Make sure "Use as collateral" is switched on for it in the Neverland app. This plan assumes nothing is borrowed against it yet.`,
    );
  }
  if (!borrow) {
    const maturity = getAsset(deposit.symbol)?.builtInYield?.kind === "pt";
    lines.push(
      maturity
        ? `That's it. ${d} reaches its full value on its maturity date. You can withdraw and sell it earlier, but you may get less than you paid.`
        : "That's it. You can withdraw whenever you like, as long as the market has cash available.",
    );
    return lines;
  }
  const b = displayName(borrow.symbol);
  const borrowRewards = rewardsOn(borrow, borrow.amountUsd, s.heldPriceUsd);
  const costLine = `The loan costs about ${usd(borrow.baseRate * borrow.amountUsd)} a year in interest${
    borrowRewards ? `, and you collect ${borrowRewards} for borrowing` : ""
  }.`;
  const eMode = eModeStep(s);
  if (eMode) lines.push(eMode);
  if (looping) {
    const fraction = borrow.amountUsd / deposit.amountUsd;
    // Each round borrows `fraction` of what was just deposited; the last one tops up to the full loan.
    const rounds = loopRounds(fraction);
    const amounts = Array.from({ length: rounds }, (_, k) => principal * fraction ** (k + 2));
    amounts[rounds - 1] = borrow.amountUsd - principal * fraction - amounts.slice(0, -1).reduce((a, x) => a + x, 0);
    const n = lines.length + 1;
    lines.push(
      `Borrow ${usd(principal * fraction)} of ${b} against your deposit. ${limitSentence(s, deposit, principal)} Each round, you borrow ${percent(
        fraction,
      )} of what you've just deposited.`,
    );
    const asset = getAsset(deposit.symbol);
    lines.push(
      asset?.conversion === "stake" && asset.stakeWith
        ? `Stake the borrowed ${b} with ${asset.stakeWith} (or swap it on a DEX) to get more ${d}, and deposit it too.`
        : `Swap the borrowed ${b} for more ${d}${swapWhere(deposit.symbol)} and deposit it too.`,
    );
    lines.push(
      `Repeat steps ${n} and ${n + 1} ${TIMES[rounds] ?? `${rounds} more times`}, borrowing ${amounts.map((a) => usd(a)).join(", then ")} of ${b}.`,
    );
    lines.push(
      `You've now borrowed ${usd(borrow.amountUsd)} of ${b} in total and have ${usd(deposit.amountUsd)} of ${d} deposited. ${earnsSentence(
        deposit,
        deposit.amountUsd,
        s.heldPriceUsd,
      )} ${costLine}`,
    );
  } else if (lend) {
    lines.push(`Borrow ${usd(borrow.amountUsd)} of ${b} against your deposit. ${limitSentence(s, deposit, principal)} ${costLine}`);
    const l = displayName(lend.symbol);
    const move =
      lend.symbol === borrow.symbol
        ? `Lend the ${usd(lend.amountUsd)} of ${b} in the ${lend.marketName}.`
        : `Swap the ${usd(borrow.amountUsd)} of ${b} for ${l}${swapWhere(lend.symbol)} and deposit it in the ${lend.marketName}.`;
    lines.push(`${move} ${earnsSentence(lend, lend.amountUsd, s.heldPriceUsd)}`);
  }
  lines.push(healthStep(s, deposit, borrow));
  return lines;
}

/** How to unwind a borrowing strategy. */
function exitSteps(s: Strategy): string[] {
  const deposit = s.legs.find((l) => l.role === "deposit")!;
  const borrow = s.legs.find((l) => l.role === "borrow");
  const lend = s.legs.find((l) => l.role === "lend");
  if (!borrow) return [];
  const b = displayName(borrow.symbol);
  const d = displayName(deposit.symbol);
  const first =
    s.type === "yieldLoop"
      ? `Withdraw some ${d}, swap it back to ${b}, and repay part of the loan. Repeat until the loan is paid off.`
      : `Withdraw your ${lend ? displayName(lend.symbol) : b}${
          lend && lend.symbol !== borrow.symbol ? `, swap it back to ${b},` : ""
        } and repay the ${b} loan.`;
  const pt = s.legs.find((l) => l.role !== "borrow" && getAsset(l.symbol)?.builtInYield?.kind === "pt");
  const earnsMon = s.legs.some((l) => l.incentives.some((i) => i.token === "MON" && i.apr > 0));
  const claim = earnsMon
    ? "Claim any MON rewards on merkl.xyz. Collect your DUST in the Neverland app and lock it for a weekly cut of Neverland's revenue."
    : "Collect your DUST in the Neverland app and lock it for a weekly cut of Neverland's revenue.";
  const lines = [first, s.start ? `Withdraw your ${d}, or leave it deposited as before.` : `Withdraw your ${d}.`, claim];
  if (pt) {
    lines.push(
      `If you leave before ${displayName(pt.symbol)} matures${
        s.vars.maturity ? ` on ${formatDate(s.vars.maturity)}` : ""
      }, swapping it back may return less than you paid, which can eat into your earnings.`,
    );
  }
  return lines;
}

/** How the position's dollar value moves with market prices (separate from liquidation risk). */
function priceLine(s: Strategy): string {
  const simple = s.type === "simpleDeposit" && getAsset(s.legs[0].symbol)?.builtInYield?.kind !== "pt";
  return simple
    ? "Your money stays in a stablecoin, so its dollar value holds steady unless the stablecoin loses its $1 price."
    : "Your money stays in stablecoins, so it holds about steady unless one of them loses its $1 price.";
}

export function StrategyCard({
  s,
  rank,
  principalUsd,
  highlight = false,
  fetchedAt,
}: {
  s: Strategy;
  rank: number;
  principalUsd: number;
  highlight?: boolean;
  /** When the rates were checked, printed on the share card. */
  fetchedAt?: string;
}) {
  const stable = getAsset(s.legs.find((l) => l.role === "deposit")!.symbol)?.family === "USD";
  return (
    <article
      id={`card-${s.id}`}
      className={`panel flex min-w-0 scroll-mt-6 flex-col gap-4 p-5 transition-shadow duration-500 sm:p-6 ${
        highlight ? "ring-2 ring-violet-strong" : ""
      }`}
    >
      <header>
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-semibold tabular-nums text-ink-muted">#{rank}</span>
          <ShareButton s={s} principalUsd={principalUsd} fetchedAt={fetchedAt} />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <span className="label tracking-[0.1em]">{typeLabel(s)}</span>
          <RiskBadge level={s.risk} reasons={s.riskReasons} />
        </div>
        <h2 className="mt-1 text-lg font-semibold tracking-[0.02em]">{s.text.name}</h2>
      </header>

      <StrategyFlow s={s} />
      <p className="text-[15px] leading-relaxed text-ink-secondary">{s.text.action}</p>
      <EarningsBreakdown s={s} principalUsd={principalUsd} />

      <details className="group rounded-panel bg-black/10 px-4 text-sm open:pb-4">
        <summary className="-mx-4 flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2.5 text-ink-muted transition-colors hover:text-ink">
          <span>Details: why it works, risks and steps</span>
          <Chevron />
        </summary>

        <div className="space-y-5 pt-2 leading-relaxed text-ink-muted">
          <section>
            <h3 className="text-base font-semibold text-ink">Why it works</h3>
            <p className="mt-2">{s.text.whyNow}</p>
          </section>
          <section className="border-t border-white/10 pt-5">
            <h3 className="text-base font-semibold text-ink">Main risk</h3>
            <p className="mt-2">{s.text.mainRisk}</p>
            <p className="mt-2 text-xs text-ink-muted">
              <span className="font-semibold">Why {s.risk.toLowerCase()} risk:</span> {s.riskReasons.join(". ")}.
            </p>
            {stable && (
              <p className="mt-1 text-xs text-ink-muted">
                <span className="font-semibold">Dollar value:</span> {priceLine(s)}
              </p>
            )}
          </section>
          <section className="border-t border-white/10 pt-5">
            <h3 className="text-base font-semibold text-ink">Step by step</h3>
            <ol className="mt-2 space-y-2">
              {steps(s, principalUsd).map((line, i) => (
                <li key={i} className="flex gap-2">
                  <span className="tabular-nums">{i + 1}.</span>
                  <span>{line}</span>
                </li>
              ))}
            </ol>
          </section>
          {exitSteps(s).length > 0 && (
            <section className="border-t border-white/10 pt-5">
              <h3 className="text-base font-semibold text-ink">How to get out</h3>
              <ol className="mt-2 space-y-2">
                {exitSteps(s).map((line, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="tabular-nums">{i + 1}.</span>
                    <span>{line}</span>
                  </li>
                ))}
              </ol>
            </section>
          )}
          <a
            href="https://app.neverland.money"
            target="_blank"
            rel="noopener noreferrer"
            className="btn-ghost h-9 text-[13px]"
          >
            Open Neverland ↗
          </a>
        </div>
      </details>
    </article>
  );
}
