/*
 * Scheduled publishing uses INDIA time (Asia/Kolkata, UTC+05:30, no daylight saving), so the
 * admin shows the same date whether the page is rendered on the server (UTC) or in the browser.
 */
const IST = "Asia/Kolkata";

/** "2026-12-05T04:30:00Z" → "2026-12-05T10:00" (value for <input type="datetime-local">). */
export function isoToIstInput(iso: string | null): string {
  if (!iso) return "";
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: IST, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(new Date(iso)).map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

/** "2026-12-05T10:00" (India time) → ISO string in UTC. Returns null for empty/invalid input. */
export function istInputToIso(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const d = new Date(`${value}:00+05:30`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** "5 Dec, 10:00 am" in India time. */
export const formatIst = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: IST, day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
