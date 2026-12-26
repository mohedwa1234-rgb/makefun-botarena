// duel-engine.js — the deterministic sealed-bid duel engine (no DOM, no network).
// Rules: 30 orders, size 1-5, ceiling 8-28, cost 3/unit, 24 capacity per bot per leg,
// valid bid = integer above cost, at most the ceiling, with enough capacity; lowest
// valid bid wins, equal bids go to Seat 1 (fixed seat priority, shown in the app);
// winner spends capacity and earns bid - cost. The same 30 orders are played twice
// with the seats swapped; the higher total wins, equal totals draw.
export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const SEAT_PRIORITY = 0; // Seat 1 (index 0) wins equal bids, always.

export function hashString(text) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
}

export function seededRandom(seedText) {
  let a = parseInt(hashString(String(seedText)).slice(0, 8), 16) >>> 0;
  return function nextRandom() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateOrders(seed) {
  const rand = seededRandom("orders:" + seed);
  return Array.from({ length: ORDERS_PER_DUEL }, (_, i) => ({
    index: i,
    size: 1 + Math.floor(rand() * 5),
    ceiling: 8 + Math.floor(rand() * 21),
  }));
}

export function bidValidity(bid, order, capacity) {
  const cost = order.size * COST_PER_UNIT;
  if (bid === null || bid === undefined || bid === "pass") return { valid: false, reason: "passed" };
  if (!Number.isInteger(bid)) return { valid: false, reason: "not an integer bid" };
  if (capacity < order.size) return { valid: false, reason: "not enough capacity" };
  if (bid <= cost) return { valid: false, reason: "bid not above cost " + cost };
  if (bid > order.ceiling) return { valid: false, reason: "bid above ceiling " + order.ceiling };
  return { valid: true, reason: "valid" };
}

function playLeg(orders, seatBots, seed, leg) {
  const capacity = [START_CAPACITY, START_CAPACITY];
  const score = [0, 0];
  const history = [];
  const entries = orders.map((order) => {
    const cost = order.size * COST_PER_UNIT;
    const bids = seatBots.map((bot, seat) => {
      const visibleState = {
        seed, leg, seat, orderIndex: order.index,
        ordersLeft: ORDERS_PER_DUEL - order.index,
        order: { size: order.size, ceiling: order.ceiling },
        cost, myCapacity: capacity[seat], myScore: score[seat],
        history: history.map((h) => ({ ...h })),
        random: seededRandom(`bot:${seed}:${bot.id}:${leg}:${order.index}`)(),
      };
      let bid;
      try { bid = bot.bid(visibleState); } catch { bid = null; }
      return bid === undefined ? null : bid;
    });
    const checks = bids.map((bid, seat) => bidValidity(bid, order, capacity[seat]));
    let winnerSeat = null, reason;
    const validSeats = [0, 1].filter((s) => checks[s].valid);
    if (validSeats.length === 0) {
      reason = "No valid bid — order goes to nobody (" +
        seatBots.map((b, s) => `${b.name}: ${checks[s].reason}`).join("; ") + ").";
    } else if (validSeats.length === 1) {
      winnerSeat = validSeats[0];
      reason = `${seatBots[winnerSeat].name} wins: only valid bid (${bids[winnerSeat]}); ` +
        `${seatBots[1 - winnerSeat].name} ${checks[1 - winnerSeat].reason}.`;
    } else if (bids[0] === bids[1]) {
      winnerSeat = SEAT_PRIORITY;
      reason = `Equal bids at ${bids[0]} — fixed seat priority gives the order to Seat 1 (${seatBots[winnerSeat].name}).`;
    } else {
      winnerSeat = bids[0] < bids[1] ? 0 : 1;
      reason = `${seatBots[winnerSeat].name} wins with the lower bid ${bids[winnerSeat]} against ${bids[1 - winnerSeat]}.`;
    }
    let profit = 0;
    if (winnerSeat !== null) {
      profit = bids[winnerSeat] - cost;
      capacity[winnerSeat] -= order.size;
      score[winnerSeat] += profit;
    }
    const entry = {
      leg, index: order.index, size: order.size, ceiling: order.ceiling, cost,
      bids, bidNotes: checks.map((c) => c.reason),
      winnerSeat, winnerBot: winnerSeat === null ? null : seatBots[winnerSeat].id,
      profit, reason,
      capacityAfter: [...capacity], scoreAfter: [...score],
    };
    history.push({ index: order.index, size: order.size, ceiling: order.ceiling, bids: [...bids], winnerSeat });
    return entry;
  });
  return { leg, seatBots: seatBots.map((b) => b.id), entries, legScore: [...score], capacityLeft: [...capacity] };
}

export function createDuelLog(botA, botB, seed) {
  const cleanSeed = String(seed ?? "1").trim() || "1";
  const orders = generateOrders(cleanSeed);
  const legs = [
    playLeg(orders, [botA, botB], cleanSeed, 1),
    playLeg(orders, [botB, botA], cleanSeed, 2),
  ];
  const totals = {
    [botA.id]: legs[0].legScore[0] + legs[1].legScore[1],
    [botB.id]: legs[0].legScore[1] + legs[1].legScore[0],
  };
  const winner = totals[botA.id] === totals[botB.id] ? null
    : (totals[botA.id] > totals[botB.id] ? botA.id : botB.id);
  const log = {
    format: "botarena-duel-log/v1", seed: cleanSeed,
    bots: [botA.id, botB.id], botNames: [botA.name, botB.name],
    seatPriority: "Seat 1 wins equal bids",
    rules: { orders: ORDERS_PER_DUEL, startCapacity: START_CAPACITY, costPerUnit: COST_PER_UNIT },
    orders, legs, totals, winner,
  };
  log.hash = hashDuelLog(log);
  return log;
}

export function hashDuelLog(log) {
  const { hash, ...rest } = log;
  return hashString(JSON.stringify(rest)).slice(0, 12);
}

export function flatEntries(log) {
  return log.legs.flatMap((leg) => leg.entries.map((e) => ({ ...e, seatBots: leg.seatBots })));
}
