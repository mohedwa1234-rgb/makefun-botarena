// app.js — BotArena screens: Arena, Replay, Leaderboard, Version compare, Developer.
// Every screen is driven by duel-engine.js; nothing here hard-codes a result.
import { createDuelLog, flatEntries, START_CAPACITY } from "./duel-engine.js";
import { allBots, botById, builtInBots, versionBots, registerParameterBot } from "./bot-interface.js";
import { runRoundRobinLeaderboard, compareBotVersions } from "./leaderboard-and-comparison.js";
import { exportDuelLogJSON, downloadDuelLogJSON, importDuelLogJSON } from "./duel-log-export-import.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const nameOf = (log, id) => log.botNames[log.bots.indexOf(id)] ?? id;

function fillBotSelects() {
  const opts = allBots().map((b) => `<option value="${b.id}">${esc(b.name)}</option>`).join("");
  for (const id of ["arena-a", "arena-b", "replay-a", "replay-b"]) {
    const el = $(id), keep = el.value;
    el.innerHTML = opts;
    if (keep) el.value = keep;
  }
  const vopts = versionBots.map((b) => `<option value="${b.id}">${esc(b.name)}</option>`).join("");
  $("cmp-x").innerHTML = vopts; $("cmp-y").innerHTML = vopts;
  $("cmp-x").value = "taktik"; $("cmp-y").value = "taktik-v2";
}

// ---- shared stage renderer: position p = orders revealed (0..60) ----
function stageHTML(log, p) {
  const entries = flatEntries(log);
  const cur = p > 0 ? entries[p - 1] : null;
  const leg = cur ? cur.leg : 1;
  const seatBots = log.legs[leg - 1].seatBots;
  const totalsSoFar = { [log.bots[0]]: 0, [log.bots[1]]: 0 };
  for (let i = 0; i < p; i++) if (entries[i].winnerBot) totalsSoFar[entries[i].winnerBot] += entries[i].profit;
  const stats = (id) => {
    let won = 0, passed = 0, profit = 0;
    for (let i = 0; i < p; i++) {
      const e = entries[i], seat = e.seatBots.indexOf(id);
      if (e.winnerBot === id) { won++; profit += e.profit; }
      if (e.bids[seat] === null) passed++;
    }
    return { won, passed, avg: won ? (profit / won).toFixed(1) : "—" };
  };
  const botCard = (seat) => {
    const id = seatBots[seat], bot = botById(id), st = stats(id);
    const cap = cur && cur.leg === leg ? cur.capacityAfter[seat] : START_CAPACITY;
    const bid = cur ? cur.bids[seat] : null;
    const isWinner = cur && cur.winnerSeat === seat;
    const pips = Array.from({ length: START_CAPACITY }, (_, i) =>
      `<i class="${i < cap ? "on" : ""}"></i>`).join("");
    return `<div class="card botcard ${seat === 1 ? "b" : ""} ${isWinner ? "winner" : ""}">
      <div class="seat">Seat ${seat + 1}${seat === 0 ? " · wins equal bids" : ""}</div>
      <div class="avatar" aria-hidden="true">${esc(nameOf(log, id).slice(0, 1))}</div>
      <div class="name">${esc(nameOf(log, id))}</div>
      <div class="blurb">${esc(bot ? bot.blurb : "")}</div>
      <div class="bid">${cur ? (bid === null ? "PASS" : bid) : "—"}<small> ${cur ? esc(cur.bidNotes[seat]) : "sealed bid"}</small></div>
      ${isWinner ? `<div class="winbadge">Wins this order · +${cur.profit} profit</div>` : `<div class="winbadge ghost">—</div>`}
      <div class="capbar"><i style="width:${(cap / START_CAPACITY) * 100}%"></i></div>
      <div>Capacity left <b>${cap}</b> / ${START_CAPACITY}</div>
      <div class="pips" aria-hidden="true">${pips}</div>
      <div class="score">Score <b>${totalsSoFar[id]}</b></div>
      <div class="statrow"><span>Orders won <b>${st.won}</b></span><span>Passes <b>${st.passed}</b></span><span>Avg profit <b>${st.avg}</b></span></div>
    </div>`;
  };
  const raceTotal = Math.max(1, totalsSoFar[log.bots[0]] + totalsSoFar[log.bots[1]]);
  const race = `<div class="race" role="img" aria-label="Score race ${esc(log.botNames[0])} ${totalsSoFar[log.bots[0]]} to ${totalsSoFar[log.bots[1]]} ${esc(log.botNames[1])}">
    <span>${esc(log.botNames[0])} <b>${totalsSoFar[log.bots[0]]}</b></span>
    <div class="racebar"><i style="width:${(totalsSoFar[log.bots[0]] / raceTotal) * 100}%"></i></div>
    <span><b>${totalsSoFar[log.bots[1]]}</b> ${esc(log.botNames[1])}</span></div>`;
  const dots = entries.map((e, i) =>
    `<i class="${i < p ? (e.winnerSeat === null ? "none" : "s" + e.winnerSeat) : ""} ${i === p - 1 ? "cur" : ""}" title="Leg ${e.leg} order ${e.index + 1}">${e.index + 1}</i>`).join("");
  const final = p === entries.length
    ? `<div class="reason"><b>Duel result:</b> ${esc(log.botNames[0])} ${log.totals[log.bots[0]]} — ${log.totals[log.bots[1]]} ${esc(log.botNames[1])}. ` +
      (log.winner ? `<b>${esc(nameOf(log, log.winner))} wins the duel.</b>` : "<b>Draw.</b>") + `</div>` : "";
  const sizeBlocks = cur ? `<div class="sizeblocks" aria-hidden="true">${Array.from({ length: 5 }, (_, i) =>
    `<i class="${i < cur.size ? "on" : ""}"></i>`).join("")}</div>` : "";
  return `${race}<div class="stage">${botCard(0)}
    <div class="card ordercard">
      <div class="pos">Leg ${leg} of 2 · seats ${leg === 1 ? "as chosen" : "swapped"} · order ${cur ? cur.index + 1 : 0} of 30 · revealed ${p}/60</div>
      ${cur ? `<div class="big">Size ${cur.size} · ceiling ${cur.ceiling}</div>${sizeBlocks}
      <div>Cost ${cur.cost} (3/unit) · profit if won = bid − ${cur.cost}</div>
      <div class="reason"><b>Why:</b> ${esc(cur.reason)}</div>`
      : `<div class="big">Ready</div><div>Press Play or Step. Bids are sealed until each order is revealed.</div>`}
      <div class="dots">${dots}</div>
      <div class="legend"><span><i class="s0"></i>Seat 1 won</span><span><i class="s1"></i>Seat 2 won</span><span><i class="none"></i>nobody</span></div>${final}
    </div>${botCard(1)}</div>`;
}

function seedHashHTML(log) {
  return `Seed <span class="hash">${esc(log.seed)}</span> · Log hash <span class="hash">#${log.hash}</span>`;
}

// ---- Arena ----
let arenaLog = null, arenaPos = 0, arenaTimer = null;
function renderArena() {
  $("arena-seedhash").innerHTML = seedHashHTML(arenaLog);
  $("arena-stage").innerHTML = stageHTML(arenaLog, arenaPos);
  const entries = flatEntries(arenaLog);
  $("arena-log").innerHTML = entries.slice(0, arenaPos).map((e, i) =>
    `<div class="${i === arenaPos - 1 ? "cur" : ""}">L${e.leg} #${e.index + 1} size ${e.size} ceil ${e.ceiling} · ` +
    `${esc(nameOf(arenaLog, e.seatBots[0]))} bid ${e.bids[0] ?? "pass"} vs ${esc(nameOf(arenaLog, e.seatBots[1]))} bid ${e.bids[1] ?? "pass"} → ` +
    `${e.winnerBot ? esc(nameOf(arenaLog, e.winnerBot)) + " +" + e.profit : "nobody"}</div>`).join("") || "No orders revealed yet.";
  $("arena-log").scrollTop = $("arena-log").scrollHeight;
  $("arena-play").textContent = arenaTimer ? "⏸ Pause" : "▶ Play";
}
function newArenaDuel(pos = 0) {
  stopArena();
  arenaLog = createDuelLog(botById($("arena-a").value), botById($("arena-b").value), $("arena-seed").value);
  arenaPos = pos;
  renderArena();
}
function stopArena() { if (arenaTimer) { clearInterval(arenaTimer); arenaTimer = null; } }
$("arena-new").onclick = () => newArenaDuel(0);
$("arena-fwd").onclick = () => { arenaPos = Math.min(60, arenaPos + 1); renderArena(); };
$("arena-back").onclick = () => { arenaPos = Math.max(0, arenaPos - 1); renderArena(); };
$("arena-play").onclick = () => {
  if (arenaTimer) { stopArena(); renderArena(); return; }
  if (arenaPos >= 60) arenaPos = 0;
  arenaTimer = setInterval(() => {
    arenaPos++;
    if (arenaPos >= 60) stopArena();
    renderArena();
  }, Number($("arena-speed").value));
  renderArena();
};

// ---- Replay ----
let replayLog = null, replayPos = 0;
function renderReplay() {
  $("replay-seedhash").innerHTML = seedHashHTML(replayLog);
  $("replay-stage").innerHTML = stageHTML(replayLog, replayPos);
  $("replay-slider").value = replayPos;
}
function loadReplay(log, pos = 0) { replayLog = log; replayPos = pos; renderReplay(); }
$("replay-load").onclick = () =>
  loadReplay(createDuelLog(botById($("replay-a").value), botById($("replay-b").value), $("replay-seed").value), 0);
$("replay-fwd").onclick = () => { replayPos = Math.min(60, replayPos + 1); renderReplay(); };
$("replay-back").onclick = () => { replayPos = Math.max(0, replayPos - 1); renderReplay(); };
$("replay-slider").oninput = (e) => { replayPos = Number(e.target.value); renderReplay(); };

// ---- Leaderboard ----
function renderLeaderboard() {
  const { table, fixtures } = runRoundRobinLeaderboard($("lb-seed").value.trim() || "7");
  $("lb-out").innerHTML = `<h3>Round-robin leaderboard — ${fixtures.length} duels, base seed ${esc($("lb-seed").value)}</h3>
    <table><tr><th>#</th><th>Bot</th><th>Played</th><th>W</th><th>D</th><th>L</th><th>Points (3/1)</th><th>Avg score</th></tr>
    ${table.map((r, i) => `<tr class="${i === 0 ? "top" : ""}"><td>${i + 1}</td><td>${esc(r.bot.name)} <span class="hint">${esc(r.bot.blurb)}</span></td>
      <td>${r.played}</td><td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td><td><b class="points">${r.points}</b></td>
      <td>${r.avgScore.toFixed(1)}<div class="avgbar"><i style="width:${Math.min(100, (r.avgScore / Math.max(1, table[0].avgScore)) * 100)}%"></i></div></td></tr>`).join("")}
    </table>
    <p class="hint">Fixtures: ${fixtures.map((f) => `${esc(botById(f.a).name)} vs ${esc(botById(f.b).name)} seed ${esc(f.seed)}: ${f.totals[f.a]}–${f.totals[f.b]} (#${f.hash})`).join(" · ")}</p>`;
}
$("lb-run").onclick = renderLeaderboard;

// ---- Version comparison ----
function renderCompare() {
  const botX = botById($("cmp-x").value), botY = botById($("cmp-y").value);
  const opponents = builtInBots.filter((b) => ["sprint", "marge", "zufall-fix"].includes(b.id));
  const seeds = $("cmp-seeds").value.split(",").map((s) => s.trim()).filter(Boolean);
  const r = compareBotVersions(botX, botY, opponents, seeds);
  $("cmp-out").innerHTML = `<h3>${esc(botX.name)} (X) vs ${esc(botY.name)} (Y) — same 3 opponents, same seeds (${seeds.map(esc).join(", ")})</h3>
    <div class="diffbanner">Total X <b>${r.xScore}</b> (${r.xWins} wins) · Y <b>${r.yScore}</b> (${r.yWins} wins) ·
    Difference Y − X <span class="${r.diff >= 0 ? "pos-diff" : "neg-diff"}">${r.diff >= 0 ? "+" : ""}${r.diff}</span></div>
    <table><tr><th>Opponent</th><th>Seed</th><th>X score</th><th>vs opp</th><th>Y score</th><th>vs opp</th><th>Diff Y−X</th></tr>
    ${r.matches.map((m) => `<tr><td>${esc(m.opponent)}</td><td>${esc(m.seed)}</td><td>${m.xScore}</td><td>${m.xOpponent}</td>
      <td>${m.yScore}</td><td>${m.yOpponent}</td><td class="${m.diff >= 0 ? "pos-diff" : "neg-diff"}">${m.diff >= 0 ? "+" : ""}${m.diff}</td></tr>`).join("")}
    </table>
    <h3>Orders where the result changed (${r.changedOrders.length})</h3>
    <div class="changed"><table><tr><th>Opponent</th><th>Seed</th><th>Leg/order</th><th>Size/ceil</th><th>With X</th><th>With Y</th><th>Profit X→Y</th></tr>
    ${r.changedOrders.map((c) => `<tr><td>${esc(c.opponent)}</td><td>${esc(c.seed)}</td><td>L${c.leg} #${c.order}</td>
      <td>${c.size}/${c.ceiling}</td><td>${c.xOutcome}</td><td>${c.yOutcome}</td><td>${c.xProfit} → ${c.yProfit}</td></tr>`).join("")}
    </table></div>`;
}
$("cmp-run").onclick = renderCompare;

// ---- Developer ----
$("dev-code").textContent =
`// A bot: bid(visibleState) -> integer bid, or null to pass.
export const myBot = defineBot("my-bot", "MyBot", "What it does.", (s) => {
  // s.order {size, ceiling} · s.cost (3/unit) · s.myCapacity
  // s.ordersLeft · s.myScore · s.history · s.random (seeded 0..1)
  const room = s.order.ceiling - s.cost;
  if (room < 3 || s.myCapacity < s.order.size) return null; // pass
  return s.cost + Math.max(1, Math.round(room * 0.3));
});
// Add it to builtInBots in game/src/bot-interface.js.`;
$("dev-add").onclick = () => {
  const bot = registerParameterBot($("dev-name").value.trim() || "MyBot",
    Math.min(100, Math.max(1, Number($("dev-markup").value))) / 100,
    Math.max(1, Number($("dev-minroom").value)));
  fillBotSelects();
  $("arena-a").value = bot.id;
  $("dev-added").textContent = `Registered ${bot.name} (${bot.id}) and selected it as Bot A in the Arena.`;
};
$("dev-export").onclick = () => {
  $("dev-json").value = exportDuelLogJSON(arenaLog);
  downloadDuelLogJSON(arenaLog);
  $("dev-msg").textContent = `Exported arena duel seed ${arenaLog.seed}, hash #${arenaLog.hash}.`;
};
$("dev-copy").onclick = async () => {
  if (!$("dev-json").value) $("dev-json").value = exportDuelLogJSON(arenaLog);
  await navigator.clipboard.writeText($("dev-json").value).catch(() => {});
  $("dev-msg").textContent = "JSON copied (or select the box and copy manually).";
};
function importFromText(text) {
  try {
    const log = importDuelLogJSON(text);
    loadReplay(log, 0);
    showScreen("replay");
    $("dev-msg").textContent = `Imported seed ${log.seed}, hash #${log.hash} verified — opened in Replay.`;
  } catch (err) { $("dev-msg").textContent = "Import failed: " + err.message; }
}
$("dev-import").onclick = () => importFromText($("dev-json").value);
$("dev-file").onchange = async (e) => { if (e.target.files[0]) importFromText(await e.target.files[0].text()); };

// ---- Tabs + init (screenshot states via ?shot=arena|replay|leaderboard|compare) ----
function showScreen(name) {
  document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.screen === name));
  document.querySelectorAll(".screen").forEach((s) => s.classList.toggle("on", s.id === "screen-" + name));
}
document.querySelectorAll("#tabs button").forEach((b) => b.onclick = () => showScreen(b.dataset.screen));
document.addEventListener("keydown", (e) => {
  if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
  const arenaOn = $("screen-arena").classList.contains("on");
  if (e.code === "Space" && arenaOn) { e.preventDefault(); $("arena-play").click(); }
  if (e.key === "ArrowRight") (arenaOn ? $("arena-fwd") : $("replay-fwd")).click();
  if (e.key === "ArrowLeft") (arenaOn ? $("arena-back") : $("replay-back")).click();
});

fillBotSelects();
$("arena-a").value = "marge"; $("arena-b").value = "zufall-fix";
$("replay-a").value = "marge"; $("replay-b").value = "zufall-fix";
newArenaDuel(0);
loadReplay(createDuelLog(botById("marge"), botById("zufall-fix"), "42"), 0);
renderLeaderboard();
renderCompare();

const q = new URLSearchParams(location.search);
if (q.get("seed")) { $("arena-seed").value = q.get("seed"); $("replay-seed").value = q.get("seed"); }
const shot = q.get("shot");
if (shot === "arena") { newArenaDuel(14); showScreen("arena"); }
else if (shot === "replay") {
  loadReplay(createDuelLog(botById("marge"), botById("zufall-fix"), $("replay-seed").value), 44);
  showScreen("replay");
} else if (shot === "leaderboard") showScreen("leaderboard");
else if (shot === "compare") showScreen("compare");
else if (shot === "developer") showScreen("developer");
