import { Clock } from "lucide-react";

const TZ = "Australia/Sydney";

const easter = (y) => {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  return new Date(Date.UTC(y, Math.floor((h + l - 7 * m + 114) / 31) - 1, ((h + l - 7 * m + 114) % 31) + 1, 12));
};
const key = (d) => d.toISOString().slice(0, 10);
const shift = (d, n) => new Date(d.getTime() + n * 86400000);
// National public holidays: New Year, Australia Day, Easter, Anzac Day, Christmas, Boxing Day (+ weekend substitutes)
const holidays = (y) => {
  const set = new Set();
  const fixed = (m, day) => new Date(Date.UTC(y, m, day, 12));
  const observe = (d) => { set.add(key(d)); if (d.getUTCDay() === 6) set.add(key(shift(d, 2))); if (d.getUTCDay() === 0) set.add(key(shift(d, 1))); };
  observe(fixed(0, 1));
  observe(fixed(0, 26));
  set.add(key(fixed(3, 25)));
  const e = easter(y);
  set.add(key(shift(e, -2)));
  set.add(key(shift(e, 1)));
  const xmas = fixed(11, 25), boxing = fixed(11, 26);
  set.add(key(xmas)); set.add(key(boxing));
  if (xmas.getUTCDay() === 6) { set.add(key(shift(xmas, 2))); set.add(key(shift(xmas, 3))); }
  else if (xmas.getUTCDay() === 0) { set.add(key(shift(xmas, 2))); }
  else if (boxing.getUTCDay() === 6) { set.add(key(shift(boxing, 2))); }
  return set;
};
const isWorkday = (d) => d.getUTCDay() !== 0 && d.getUTCDay() !== 6 && !holidays(d.getUTCFullYear()).has(key(d));

export const dispatchDate = (days, from = new Date()) => {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-AU", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(from).map((p) => [p.type, p.value]));
  const d = new Date(Date.UTC(+parts.year, +parts.month - 1, +parts.day, 12));
  let left = days;
  while (left > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (isWorkday(d)) left -= 1;
  }
  return d;
};

export const printLabel = (days) => (days === 2 ? "48h" : `${days} business day${days === 1 ? "" : "s"}`);

export const PrintTimeBadge = ({ days = 2 }) => {
  const date = dispatchDate(days).toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  return (
    <div className="mt-6 flex items-center gap-3 rounded-xl border border-[#00F0FF]/25 bg-[#00F0FF]/5 px-4 py-3" data-testid="print-time-badge">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#00F0FF]/15 text-[#00F0FF]"><Clock className="h-4 w-4" /></span>
      <div className="text-sm">
        <p>Printed & dispatched by <span className="font-semibold text-[#00F0FF]" data-testid="print-dispatch-date">{date}</span> if you order today</p>
        <p className="font-mono text-[11px] text-white/40" data-testid="print-time-label">Print time {printLabel(days)}{days === 2 ? " · business days" : ""} · excludes public holidays · Sydney time</p>
      </div>
    </div>
  );
};
