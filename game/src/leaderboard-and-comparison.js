// leaderboard-and-comparison.js — runRoundRobinLeaderboard and compareBotVersions,
// both driven by the real duel engine on identical seeds.
import { createDuelLog, flatEntries } from "./duel-engine.js";
import { builtInBots } from "./bot-interface.js";

// Every pair, both seat orders: fixture 1 A in Seat 1 first, fixture 2 B first,
// on different order sequences (seed and seed+1000) so both fixtures count.
export function runRoundRobinLeaderboard(baseSeed) {
  const rows = new Map(builtInBots.map((b) => [b.id, {
    bot: b, played: 0, wins: 0, draws: 0, losses: 0, points: 0, scoreSum: 0,
  }]));
  const fixtures = [];
  for (let i = 0; i < builtInBots.length; i++) {
    for (let j = i + 1; j < builtInBots.length; j++) {
      const a = builtInBots[i], b = builtInBots[j];
      for (const [first, second, seed] of [[a, b, baseSeed], [b, a, String(Number(baseSeed) + 1000 || baseSeed + "-r")]]) {
        const log = createDuelLog(first, second, seed);
        fixtures.push({ a: first.id, b: second.id, seed, totals: log.totals, winner: log.winner, hash: log.hash });
        for (const bot of [a, b]) {
          const row = rows.get(bot.id);
          row.played++; row.scoreSum += log.totals[bot.id];
          if (log.winner === null) { row.draws++; row.points += 1; }
          else if (log.winner === bot.id) { row.wins++; row.points += 3; }
          else row.losses++;
        }
      }
    }
  }
  const table = [...rows.values()]
    .map((r) => ({ ...r, avgScore: r.scoreSum / r.played }))
    .sort((x, y) => y.points - x.points || y.avgScore - x.avgScore || x.bot.name.localeCompare(y.bot.name));
  return { table, fixtures };
}

// Version X vs version Y against the same three opponents on the same seeds.
// Changed orders: same leg/order where who took the order (version bot / opponent /
// nobody) or the version bot's profit differs between the X duel and the Y duel.
export function compareBotVersions(botX, botY, opponents, seeds) {
  const matches = [];
  const changedOrders = [];
  let xScore = 0, yScore = 0, xWins = 0, yWins = 0;
  for (const opponent of opponents) {
    for (const seed of seeds) {
      const logX = createDuelLog(botX, opponent, seed);
      const logY = createDuelLog(botY, opponent, seed);
      const sx = logX.totals[botX.id], sy = logY.totals[botY.id];
      xScore += sx; yScore += sy;
      if (logX.winner === botX.id) xWins++;
      if (logY.winner === botY.id) yWins++;
      matches.push({
        opponent: opponent.name, seed,
        xScore: sx, xOpponent: logX.totals[opponent.id],
        yScore: sy, yOpponent: logY.totals[opponent.id],
        diff: sy - sx,
      });
      const ex = flatEntries(logX), ey = flatEntries(logY);
      for (let k = 0; k < ex.length; k++) {
        const outcome = (e, selfId) => e.winnerBot === null ? "nobody" : e.winnerBot === selfId ? "version bot" : "opponent";
        const ox = outcome(ex[k], botX.id), oy = outcome(ey[k], botY.id);
        const px = ex[k].winnerBot === botX.id ? ex[k].profit : 0;
        const py = ey[k].winnerBot === botY.id ? ey[k].profit : 0;
        if (ox !== oy || px !== py) {
          changedOrders.push({
            opponent: opponent.name, seed, leg: ex[k].leg, order: ex[k].index + 1,
            size: ex[k].size, ceiling: ex[k].ceiling,
            xOutcome: ox, yOutcome: oy, xProfit: px, yProfit: py,
          });
        }
      }
    }
  }
  return { matches, changedOrders, xScore, yScore, diff: yScore - xScore, xWins, yWins };
}
