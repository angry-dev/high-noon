// High Noon — pure duel rules. No rendering, no randomness: safe to run on server or client.

export type Action = "load" | "shoot" | "cover" | "none";

export const MAX_AMMO = 3;
export const START_AMMO = 1;
export const WINS_NEEDED = 2; // best of 3
export const QUICKDRAW_WINDOW_MS = 2000;
export const MIN_HUMAN_REACTION_MS = 100;

export type Outcome =
  | { kind: "continue" }
  | { kind: "hit"; winner: 0 | 1 } // winner = the one who shot the other
  | { kind: "standoff" }; // both fired at once -> quickdraw decides

export interface RoundResult {
  /** What actually happened (an empty gun turns "shoot" into a dry "none"). */
  effective: [Action, Action];
  ammo: [number, number];
  outcome: Outcome;
  /** true when a shot was stopped by cover, per shooter */
  blocked: [boolean, boolean];
}

/** Time the players get to choose, shrinking as a duel drags on. */
export function decisionTimeMs(roundIndex: number): number {
  if (roundIndex < 4) return 3000;
  if (roundIndex < 8) return 2000;
  return 1000;
}

export function effectiveAction(a: Action, ammo: number): Action {
  if (a === "shoot" && ammo <= 0) return "none"; // dry fire: you are standing in the open
  return a;
}

export function resolveRound(
  choice: [Action, Action],
  ammo: [number, number],
): RoundResult {
  const eff: [Action, Action] = [
    effectiveAction(choice[0], ammo[0]),
    effectiveAction(choice[1], ammo[1]),
  ];
  const next: [number, number] = [ammo[0], ammo[1]];
  for (const i of [0, 1] as const) {
    if (eff[i] === "load") next[i] = Math.min(MAX_AMMO, next[i] + 1);
    if (eff[i] === "shoot") next[i] -= 1;
  }

  const shoots = [eff[0] === "shoot", eff[1] === "shoot"];
  const covers = [eff[0] === "cover", eff[1] === "cover"];
  const blocked: [boolean, boolean] = [shoots[0] && covers[1], shoots[1] && covers[0]];

  let outcome: Outcome = { kind: "continue" };
  if (shoots[0] && shoots[1]) outcome = { kind: "standoff" };
  else if (shoots[0] && !covers[1]) outcome = { kind: "hit", winner: 0 };
  else if (shoots[1] && !covers[0]) outcome = { kind: "hit", winner: 1 };

  return { effective: eff, ammo: next, outcome, blocked };
}

/** One side's quickdraw attempt. hitMs = ms after "DRAW!" of the first shot that hit, null = never hit. */
export interface DrawAttempt {
  falseStart: boolean;
  hitMs: number | null;
}

export type DrawResult = { winner: 0 | 1 } | { winner: null; reason: "both-missed" | "both-false-start" };

export function resolveQuickdraw(a: DrawAttempt, b: DrawAttempt): DrawResult {
  if (a.falseStart && b.falseStart) return { winner: null, reason: "both-false-start" };
  if (a.falseStart) return { winner: 1 };
  if (b.falseStart) return { winner: 0 };
  const valid = (x: DrawAttempt) =>
    x.hitMs !== null && x.hitMs >= MIN_HUMAN_REACTION_MS && x.hitMs <= QUICKDRAW_WINDOW_MS ? x.hitMs : null;
  const ta = valid(a);
  const tb = valid(b);
  if (ta === null && tb === null) return { winner: null, reason: "both-missed" };
  if (tb === null) return { winner: 0 };
  if (ta === null) return { winner: 1 };
  return { winner: ta <= tb ? 0 : 1 };
}

export interface MatchState {
  wins: [number, number];
  duel: number; // 0-based duel index
  round: number; // 0-based round inside the duel
  ammo: [number, number];
}

export function newMatch(): MatchState {
  return { wins: [0, 0], duel: 0, round: 0, ammo: [START_AMMO, START_AMMO] };
}

export function awardDuel(m: MatchState, winner: 0 | 1): MatchState {
  const wins: [number, number] = [m.wins[0], m.wins[1]];
  wins[winner] += 1;
  return { wins, duel: m.duel + 1, round: 0, ammo: [START_AMMO, START_AMMO] };
}

export function matchWinner(m: MatchState): 0 | 1 | null {
  if (m.wins[0] >= WINS_NEEDED) return 0;
  if (m.wins[1] >= WINS_NEEDED) return 1;
  return null;
}
