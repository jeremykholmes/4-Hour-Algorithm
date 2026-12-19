#!/usr/bin/env node
// Decides whether an automatic scan has anything new to do.
// Compares the newest 4-hour candle that has closed with the one already published in
// docs/data/summary.json, so a late or repeated start never re-scans (or re-emails) a
// candle that's done, and a missed scan is caught up by the next start.
// Prints run=true or run=false for the workflow's "gate" job.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// NYSE full-day holidays and 1:00 PM early closes. Extend each year (also HOLIDAYS in docs/index.html).
export const HOLIDAYS = ["2026-11-26", "2026-12-25", "2027-01-01", "2027-01-18", "2027-02-15", "2027-03-26", "2027-05-31", "2027-06-18", "2027-07-05", "2027-09-06", "2027-11-25", "2027-12-24"];
export const HALF_DAYS = ["2026-11-27", "2026-12-24", "2027-11-26"];
const DELAY = 16;   // minutes before Alpaca's free data is available

const NY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const isTradingDay = d => { const w = new Date(d + "T00:00:00Z").getUTCDay(); return w !== 0 && w !== 6 && !HOLIDAYS.includes(d); };
const lastOf = d => `${d} ${HALF_DAYS.includes(d) ? "09:30:00" : "13:30:00"}`;

// The newest candle that has closed and is available at time `now` (ms).
export function newestClosed(now) {
  const p = Object.fromEntries(NY.formatToParts(new Date(now - DELAY * 60e3)).map(x => [x.type, x.value]));
  let date = `${p.year}-${p.month}-${p.day}`;
  const min = +p.hour * 60 + +p.minute;
  if (isTradingDay(date)) {
    if (min >= 960) return lastOf(date);
    if (min >= (HALF_DAYS.includes(date) ? 780 : 810)) return `${date} 09:30:00`;
  }
  do { const d = new Date(date + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() - 1); date = d.toISOString().slice(0, 10); } while (!isTradingDay(date));
  return lastOf(date);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  let have = "";
  try { have = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "docs", "data", "summary.json"), "utf8")).lastCandle || ""; } catch { /* no results yet */ }
  const want = newestClosed(Date.now());
  console.error(`Newest closed candle: ${want}. Published: ${have || "none"}.`);
  console.log(`run=${have < want}`);
}
