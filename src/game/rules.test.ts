import { describe, expect, it } from "vitest";
import {
  awardDuel,
  decisionTimeMs,
  matchWinner,
  newMatch,
  resolveQuickdraw,
  resolveRound,
  START_AMMO,
} from "./rules";
import { botDecide } from "./bot";

describe("resolveRound", () => {
  it("shoot vs load hits", () => {
    const r = resolveRound(["shoot", "load"], [1, 0]);
    expect(r.outcome).toEqual({ kind: "hit", winner: 0 });
    expect(r.ammo).toEqual([0, 1]);
  });
  it("shoot vs cover is blocked and costs a bullet", () => {
    const r = resolveRound(["cover", "shoot"], [0, 2]);
    expect(r.outcome).toEqual({ kind: "continue" });
    expect(r.blocked).toEqual([false, true]);
    expect(r.ammo).toEqual([0, 1]);
  });
  it("both shoot is a standoff", () => {
    expect(resolveRound(["shoot", "shoot"], [1, 1]).outcome).toEqual({ kind: "standoff" });
  });
  it("dry fire leaves you open", () => {
    const r = resolveRound(["shoot", "shoot"], [0, 1]);
    expect(r.effective).toEqual(["none", "shoot"]);
    expect(r.outcome).toEqual({ kind: "hit", winner: 1 });
  });
  it("timeout (none) is hit by a shot", () => {
    expect(resolveRound(["none", "shoot"], [1, 1]).outcome).toEqual({ kind: "hit", winner: 1 });
  });
  it("ammo caps at 3", () => {
    expect(resolveRound(["load", "load"], [3, 2]).ammo).toEqual([3, 3]);
  });
});

describe("quickdraw", () => {
  it("faster valid hit wins", () => {
    expect(resolveQuickdraw({ falseStart: false, hitMs: 300 }, { falseStart: false, hitMs: 320 })).toEqual({ winner: 0 });
  });
  it("false start loses", () => {
    expect(resolveQuickdraw({ falseStart: true, hitMs: null }, { falseStart: false, hitMs: null })).toEqual({ winner: 1 });
  });
  it("inhumanly fast hit is ignored", () => {
    expect(resolveQuickdraw({ falseStart: false, hitMs: 40 }, { falseStart: false, hitMs: 500 })).toEqual({ winner: 1 });
  });
  it("nobody hits", () => {
    expect(resolveQuickdraw({ falseStart: false, hitMs: null }, { falseStart: false, hitMs: null })).toEqual({
      winner: null,
      reason: "both-missed",
    });
  });
});

describe("match", () => {
  it("best of three", () => {
    let m = newMatch();
    m = awardDuel(m, 0);
    expect(matchWinner(m)).toBeNull();
    expect(m.ammo).toEqual([START_AMMO, START_AMMO]);
    m = awardDuel(m, 0);
    expect(matchWinner(m)).toBe(0);
  });
  it("timer shrinks", () => {
    expect([0, 4, 8].map(decisionTimeMs)).toEqual([3000, 2000, 1000]);
  });
});

describe("bot", () => {
  it("never shoots an empty gun and loads when safe and empty", () => {
    let seed = 1;
    const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 500; i++) {
      expect(botDecide({ myAmmo: 0, theirAmmo: 2, theirHistory: [] }, rng)).not.toBe("shoot");
      expect(botDecide({ myAmmo: 0, theirAmmo: 0, theirHistory: [] }, rng)).toBe("load");
    }
  });
});
