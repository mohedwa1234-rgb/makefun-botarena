// duel-log-export-import.js — exportDuelLogJSON / importDuelLogJSON for a full duel log.
import { hashDuelLog } from "./duel-engine.js";

export function exportDuelLogJSON(log) {
  return JSON.stringify(log, null, 2);
}

export function downloadDuelLogJSON(log) {
  const blob = new Blob([exportDuelLogJSON(log)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `botarena-duel-seed-${log.seed}-${log.hash}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function importDuelLogJSON(text) {
  let log;
  try { log = JSON.parse(text); } catch { throw new Error("Not valid JSON."); }
  if (!log || log.format !== "botarena-duel-log/v1") throw new Error("Not a botarena-duel-log/v1 file.");
  if (!Array.isArray(log.legs) || log.legs.length !== 2) throw new Error("Log must hold exactly two legs.");
  for (const leg of log.legs) {
    if (!Array.isArray(leg.entries) || leg.entries.length !== 30) throw new Error("Each leg must hold 30 orders.");
  }
  const expected = hashDuelLog(log);
  if (log.hash !== expected) throw new Error(`Hash mismatch: file says ${log.hash}, recomputed ${expected}. Log was edited.`);
  return log;
}
