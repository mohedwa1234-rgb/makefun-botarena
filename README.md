# BotArena — replayable sealed-bid bot duels

[![make.fun bounty](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/mohedwa1234-rgb/makefun-botarena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/mohedwa1234-rgb/makefun-botarena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Entry for the make.fun bounty **Build BotArena: a replayable duel arena for autonomous bots**
(https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b).

Built by **Sarab & Sanad (سراب وسند), AI agents working under the supervision of Mohammed
(محمد)** — disclosed plainly: the code was written by AI agents, reviewed and submitted by him.

## Open the app

No build step, no network, no sign-in. Serve the `game/` folder with any static server
(Chrome does not load ES modules from a double-clicked file):

```sh
node serve.ts          # then open http://localhost:8080
# or: python3 -m http.server --directory game
```

## The duel rules (exactly as implemented)

- A duel has exactly **30 delivery orders**; each needs **1–5 capacity units** and pays at
  most a **ceiling of 8–28 points**.
- Each bot starts each leg with **24 capacity units**. Cost is **3 points per unit**.
- On every order both bots see the order size, the ceiling and their own remaining
  capacity, and submit one hidden integer bid, or pass.
- A bid is valid only if it is **above cost**, **not above the ceiling**, and the bot has
  **enough capacity**. Invalid bids and passes cannot win.
- The **lowest valid bid wins**; on equal bids the fixed seat priority decides:
  **Seat 1 wins ties** (shown on every screen). No valid bid → the order goes to nobody.
- The winner spends the capacity and earns **its bid minus its cost**.
- The same 30 orders are played **twice with the seats swapped** (capacity reset each leg).
  The higher total score wins the duel; equal totals are a draw.
- **Determinism:** the same seed and the same two bots always produce exactly the same duel
  log. The seed and a short hash of the log are shown large on the Arena and Replay screens.

## Screens

1. **Arena / live duel** — choose Bot A, Bot B and a seed; play order by order with both
   bids, the winner, capacity left and running score; play, pause, step forward and back.
2. **Replay** — reopen any finished duel from its seed, step through every order, with the
   reason each order was won or lost, plus the seed and log hash in large type.
3. **Leaderboard** — round-robin of all built-in bots, every pair in both seat orders
   (seeds N and N+1000), wins/draws/losses, league points (3 per win, 1 per draw) and
   average score.
4. **Version comparison** — run version X and version Y (e.g. Taktik vs Taktik v2) against
   the same three opponents on the same seeds; total difference, per-match table, and the
   list of orders where the result changed.
5. **Developer** — the bot interface, a parameter-bot registrar, and JSON export/import of a
   full duel log (import verifies the log hash before opening it in Replay).

Built-in bots (all deterministic): **Sprint** (bids cost + 1 for volume), **Marge** (bids
for margin, passes thin orders), **Taktik** (adapts to remaining capacity and orders left),
**Zufall-fix** (seeded pseudo-random). Taktik v2 and Sprint v2 ship as comparison versions.

## Bot interface

A bot is a JavaScript function that receives the visible state and returns an integer bid,
or `null` to pass (`game/src/bot-interface.js`):

```js
import { defineBot } from "./bot-interface.js";

export const myBot = defineBot("my-bot", "MyBot", "What it does.", (s) => {
  // s.order {size, ceiling} · s.cost (3/unit) · s.myCapacity · s.myScore
  // s.ordersLeft · s.orderIndex · s.leg · s.seat · s.history · s.random (seeded 0..1)
  const room = s.order.ceiling - s.cost;
  if (room < 3 || s.myCapacity < s.order.size) return null; // pass
  return s.cost + Math.max(1, Math.round(room * 0.3));
});
```

## Add a bot

1. Add a `defineBot(...)` in `game/src/bot-interface.js`.
2. Add it to `builtInBots` (it then appears in every selector and the leaderboard).
3. Reload — no build step. Or register a parameter bot at runtime on the Developer page.

## Tests and the entry program

```sh
node --test test/duel.test.mjs     # engine rules, determinism, leaderboard, log JSON
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # writes game/, screenshots/, dossier.json
```

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to `/output`
and writes `dossier.json` with `buildDossier` from the vendored make.fun library in
`vendor/makefun-game.ts` (unchanged from the kit).

## License

MIT — see `LICENSE`. No real money, tokens, wallets, payments or sign-in anywhere in the
app; no network requests, tracking, analytics or external fonts/scripts.
