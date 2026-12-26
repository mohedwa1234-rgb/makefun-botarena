// bot-interface.js — a bot is a JavaScript function bid(visibleState) -> integer bid | null (pass).
// visibleState: { seed, leg, seat, orderIndex, ordersLeft, order:{size,ceiling}, cost,
//   myCapacity, myScore, history:[{index,size,ceiling,bids,winnerSeat}], random (seeded 0..1) }
// The engine rejects bids that are not integers above cost, above the ceiling, or beyond capacity.
export function defineBot(id, name, blurb, bid) {
  return { id, name, blurb, bid };
}

const clampBid = (state, bid) => {
  if (state.myCapacity < state.order.size) return null;
  const b = Math.round(bid);
  if (b <= state.cost || b > state.order.ceiling) return null;
  return b;
};

export const sprintBot = defineBot("sprint", "Sprint", "Bids cost + 1 to win volume.", (s) =>
  clampBid(s, s.cost + 1));

export const margeBot = defineBot("marge", "Marge", "Bids for margin; passes thin orders.", (s) => {
  const room = s.order.ceiling - s.cost;
  if (room < 4) return null;
  return clampBid(s, s.cost + Math.ceil(room * 0.65));
});

export function taktikBid(s, aggression = 0.45) {
  const room = s.order.ceiling - s.cost;
  if (room < 1) return null;
  const capacityPressure = s.myCapacity / Math.max(1, s.ordersLeft); // units per order left
  const late = s.ordersLeft <= 6;
  if (!late && capacityPressure < 0.55 && s.order.size >= 4 && room < 6) return null; // save scarce capacity
  let share = aggression + (capacityPressure > 1.1 ? -0.18 : 0.12) + (late ? -0.15 : 0);
  share = Math.min(0.85, Math.max(0.08, share));
  return clampBid(s, s.cost + Math.max(1, Math.round(room * share)));
}
export const taktikBot = defineBot("taktik", "Taktik", "Adapts to capacity left and orders left.", (s) => taktikBid(s, 0.45));
export const taktikV2Bot = defineBot("taktik-v2", "Taktik v2", "Taktik, tuned: holds a little more margin per order.", (s) => taktikBid(s, 0.5));

export const zufallFixBot = defineBot("zufall-fix", "Zufall-fix", "Seeded pseudo-random markup; same seed, same bids.", (s) => {
  const room = s.order.ceiling - s.cost;
  if (room < 1 || s.random < 0.15) return null;
  return clampBid(s, s.cost + 1 + Math.floor(s.random * room));
});

export const sprintV2Bot = defineBot("sprint-v2", "Sprint v2", "Sprint, tuned: cost + 2, skips 5-unit orders early.", (s) => {
  if (s.order.size === 5 && s.ordersLeft > 10) return null;
  return clampBid(s, s.cost + 2);
});

export const builtInBots = [sprintBot, margeBot, taktikBot, zufallFixBot];
export const versionBots = [taktikBot, taktikV2Bot, sprintBot, sprintV2Bot, margeBot, zufallFixBot];

const registry = new Map([...builtInBots, taktikV2Bot, sprintV2Bot].map((b) => [b.id, b]));
export function botById(id) { return registry.get(id); }
export function allBots() { return [...registry.values()]; }

// Register a parameter bot from the Developer page (markup share + pass threshold).
export function registerParameterBot(name, markupShare, minRoom) {
  const id = "custom-" + name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const bot = defineBot(id || "custom-bot", name, `Custom: markup ${Math.round(markupShare * 100)}% of room, passes room < ${minRoom}.`, (s) => {
    const room = s.order.ceiling - s.cost;
    if (room < Math.max(1, minRoom)) return null;
    return clampBid(s, s.cost + Math.max(1, Math.round(room * markupShare)));
  });
  registry.set(bot.id, bot);
  return bot;
}
