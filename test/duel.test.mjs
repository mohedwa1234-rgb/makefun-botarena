// Engine tests: node --test test/duel.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { createDuelLog, generateOrders, bidValidity, flatEntries } from "../game/src/duel-engine.js";
import { builtInBots, botById, defineBot } from "../game/src/bot-interface.js";
import { runRoundRobinLeaderboard, compareBotVersions } from "../game/src/leaderboard-and-comparison.js";
import { exportDuelLogJSON, importDuelLogJSON } from "../game/src/duel-log-export-import.js";

test("orders: 30, size 1-5, ceiling 8-28, deterministic", () => {
  const o = generateOrders("42");
  assert.equal(o.length, 30);
  for (const x of o) { assert.ok(x.size >= 1 && x.size <= 5); assert.ok(x.ceiling >= 8 && x.ceiling <= 28); }
  assert.deepEqual(generateOrders("42"), o);
  assert.notDeepEqual(generateOrders("43"), o);
});

test("bid validity: above cost, at most ceiling, capacity, integer", () => {
  const order = { size: 2, ceiling: 20 }; // cost 6
  assert.equal(bidValidity(6, order, 24).valid, false);
  assert.equal(bidValidity(7, order, 24).valid, true);
  assert.equal(bidValidity(20, order, 24).valid, true);
  assert.equal(bidValidity(21, order, 24).valid, false);
  assert.equal(bidValidity(7, order, 1).valid, false);
  assert.equal(bidValidity(7.5, order, 24).valid, false);
  assert.equal(bidValidity(null, order, 24).valid, false);
});

test("determinism: same seed + bots = identical log and hash", () => {
  const a = createDuelLog(botById("taktik"), botById("zufall-fix"), "99");
  const b = createDuelLog(botById("taktik"), botById("zufall-fix"), "99");
  assert.deepEqual(a, b);
  assert.equal(a.hash, b.hash);
  assert.notEqual(createDuelLog(botById("taktik"), botById("zufall-fix"), "100").hash, a.hash);
});

test("duel structure: two legs, seats swapped, capacity/score accounting", () => {
  const log = createDuelLog(botById("sprint"), botById("marge"), "7");
  assert.equal(log.legs.length, 2);
  assert.deepEqual(log.legs[0].seatBots, ["sprint", "marge"]);
  assert.deepEqual(log.legs[1].seatBots, ["marge", "sprint"]);
  assert.deepEqual(log.legs[0].entries.map((e) => [e.size, e.ceiling]),
    log.legs[1].entries.map((e) => [e.size, e.ceiling]));
  for (const leg of log.legs) {
    assert.equal(leg.entries.length, 30);
    for (const e of leg.entries) {
      assert.ok(e.capacityAfter[0] >= 0 && e.capacityAfter[1] >= 0);
      if (e.winnerSeat !== null) assert.equal(e.profit, e.bids[e.winnerSeat] - e.cost);
    }
  }
  const sum = flatEntries(log).reduce((s, e) => s + e.profit, 0);
  assert.equal(sum, log.totals.sprint + log.totals.marge);
});

test("tie goes to Seat 1; no valid bid goes to nobody", () => {
  const twin = (id) => defineBot(id, id, "", (s) => (s.myCapacity >= s.order.size && s.cost + 1 <= s.order.ceiling ? s.cost + 1 : null));
  const log = createDuelLog(twin("t1"), twin("t2"), "5");
  for (const e of flatEntries(log)) if (e.bids[0] !== null && e.bids[0] === e.bids[1]) assert.equal(e.winnerSeat, 0);
  const passer = (id) => defineBot(id, id, "", () => null);
  const none = createDuelLog(passer("p1"), passer("p2"), "5");
  assert.ok(flatEntries(none).every((e) => e.winnerBot === null));
  assert.equal(none.winner, null);
});

test("all built-in bots only bid valid or pass, across seeds", () => {
  for (const seed of ["1", "2", "3", "42", "777"]) {
    for (const a of builtInBots) for (const b of builtInBots) {
      if (a === b) continue;
      for (const e of flatEntries(createDuelLog(a, b, seed))) {
        e.bids.forEach((bid) => assert.ok(bid === null || (bid > e.cost && bid <= e.ceiling)));
      }
    }
  }
});

test("leaderboard: 12 fixtures, points 3/1, averages", () => {
  const { table, fixtures } = runRoundRobinLeaderboard("7");
  assert.equal(fixtures.length, 12);
  assert.equal(table.length, 4);
  for (const r of table) {
    assert.equal(r.played, 6);
    assert.equal(r.wins + r.draws + r.losses, 6);
    assert.equal(r.points, r.wins * 3 + r.draws);
    assert.ok(r.avgScore >= 0);
  }
});

test("version comparison: same opponents/seeds, changed orders listed", () => {
  const opponents = ["sprint", "marge", "zufall-fix"].map(botById);
  const r = compareBotVersions(botById("taktik"), botById("taktik-v2"), opponents, ["101", "202"]);
  assert.equal(r.matches.length, 6);
  assert.equal(r.diff, r.yScore - r.xScore);
  assert.ok(Array.isArray(r.changedOrders));
});

test("export/import round-trip verifies hash and rejects edits", () => {
  const log = createDuelLog(botById("taktik"), botById("sprint"), "42");
  assert.deepEqual(importDuelLogJSON(exportDuelLogJSON(log)), log);
  const edited = exportDuelLogJSON(log).replace('"seed": "42"', '"seed": "43"');
  assert.throws(() => importDuelLogJSON(edited), /Hash mismatch/);
});
