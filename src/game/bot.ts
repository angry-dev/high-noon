// Prototype opponent. It only knows what a human opponent could know:
// its own ammo, and the player's ammo counted from revealed actions.

import { Action, MAX_AMMO } from "./rules";

export type Rng = () => number;

export interface BotView {
  myAmmo: number;
  theirAmmo: number; // counted from revealed actions
  theirHistory: Action[]; // player's revealed actions this duel
}

function pick(rng: Rng, weights: Partial<Record<Action, number>>): Action {
  const entries = Object.entries(weights).filter(([, w]) => (w ?? 0) > 0) as [Action, number][];
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let r = rng() * total;
  for (const [a, w] of entries) {
    r -= w;
    if (r <= 0) return a;
  }
  return entries[entries.length - 1][0];
}

export function botDecide(v: BotView, rng: Rng): Action {
  const canLoad = v.myAmmo < MAX_AMMO;
  const recent = v.theirHistory.slice(-4);
  const shootRate = recent.length ? recent.filter((a) => a === "shoot").length / recent.length : 0.3;

  // Player is empty: no danger this round.
  if (v.theirAmmo === 0) {
    if (v.myAmmo === 0) return "load";
    return pick(rng, { shoot: 0.55, load: canLoad ? 0.45 : 0, cover: 0.05 });
  }
  // Bot is empty: must load, but loading in front of a loaded gun is risky.
  if (v.myAmmo === 0) {
    return pick(rng, { load: 0.55, cover: 0.45 + shootRate * 0.3 });
  }
  return pick(rng, {
    shoot: 0.4 + (v.theirAmmo === 0 ? 0.3 : 0),
    cover: 0.3 + shootRate * 0.4,
    load: canLoad ? 0.3 : 0,
  });
}

/**
 * The bot's "tell": how far its hand drifts toward the holster while thinking.
 * Honest most of the time when it plans to shoot, sometimes a bluff when it doesn't.
 */
export function botTell(plan: Action, rng: Rng): number {
  if (plan === "shoot") return rng() < 0.65 ? 0.6 + rng() * 0.4 : rng() * 0.2;
  return rng() < 0.25 ? 0.5 + rng() * 0.4 : rng() * 0.15;
}

/** When the bot locks in, as a fraction of the decision time. */
export function botThinkFraction(rng: Rng): number {
  return 0.2 + rng() * 0.6;
}

/** Quickdraw reaction for the bot, in ms after DRAW, or null if it misses everything. */
export function botQuickdrawMs(rng: Rng): number | null {
  const base = 270 + rng() * 170;
  if (rng() < 0.12) return null;
  return rng() < 0.2 ? base + 250 : base; // sometimes a first shot misses
}
