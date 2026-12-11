# High Noon

A first-person western duel for the browser. Two gunslingers choose **Load**, **Fire** or **Cover** at the same time. When both fire at once, it goes to a **quickdraw**: aim and click first.

Prototype: you vs a bot, one map, PC controls. UI in English and Korean (switch at the top right; the browser language is the default).

## Run

```bash
npm install
npm run dev     # http://localhost:3000
npm test        # rule tests
```

## Controls

| Action | Key |
| --- | --- |
| Load (+1 bullet, max 3) | R |
| Fire | Click or F |
| Cover | Space |
| Quickdraw | Aim and click after **DRAW!**, not before |

## Rules

- Each round, both players choose within 3 s. The time shrinks to 2 s and then 1 s as a duel drags on.
- Each player starts with 1 bullet. Running out of time means doing nothing, which leaves you open.
- One hit ends a duel. Best of 3 duels wins the match.
- Opponent ammo is hidden. Watch his gun hand: it may give him away.

## Code

| Path | What |
| --- | --- |
| `src/game/rules.ts` | Pure duel rules, shared later by the server |
| `src/game/bot.ts` | Bot decisions, tells, quickdraw reaction |
| `src/game/engine.ts` | Three.js scene, match flow, input, HUD |
| `src/game/world.ts` | Street, sky, lights, props |
| `src/game/gunslinger.ts` | Opponent model and animation |
| `src/game/viewmodel.ts` | First-person revolver |
| `src/game/effects.ts` | Muzzle smoke, tracers, dust, camera shake |
| `src/game/spring.ts` | Spring and easing helpers for animation |
| `src/game/audio.ts` | Synthesized WebAudio sound |
| `src/game/i18n.ts` | English and Korean UI text |

Stack: Next.js · Three.js · Vercel.
