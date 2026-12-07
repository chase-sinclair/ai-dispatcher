/**
 * Timezone-aware (America/New_York) editorial window and catch-up calculator.
 * Handles DST transitions, month/year boundaries, and laptop-sleep catch-up safely
 * without ever using fragile day-of-month modulo cron expressions.
 */

const DEFAULT_TZ = 'America/New_York';

function getZonedParts(date, timeZone = DEFAULT_TZ) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const parts = Object.fromEntries(
    formatter.formatToParts(date).map((p) => [p.type, p.value])
  );
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    weekday: parts.weekday, // Mon, Tue, Wed, Thu, Fri, Sat, Sun
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

/**
 * Convert a local wall-clock date/time in `timeZone` to an exact UTC Date,
 * correctly resolving EDT (-04:00) vs EST (-05:00) across DST transitions.
 */
export function localWallTimeToUtc(year, month, day, hour = 0, minute = 0, timeZone = DEFAULT_TZ) {
  // Initial UTC guess (treating wall clock as UTC), then iteratively adjust by actual offset
  let utcMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  for (let i = 0; i < 3; i += 1) {
    const p = getZonedParts(new Date(utcMs), timeZone);
    const asUtcMs = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, 0);
    const targetMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
    const diff = targetMs - asUtcMs;
    if (diff === 0) break;
    utcMs += diff;
  }
  return new Date(utcMs);
}

function addCalendarDays(year, month, day, deltaDays) {
  const d = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
  };
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const HOUR_MS = 3600000;

export function computeEditorialWindow(series, cutoff, timeZone = DEFAULT_TZ) {
  const end = new Date(cutoff);
  let start = new Date(end.getTime() - (series === 'general' ? 72 : 168) * HOUR_MS);
  if (series === 'weekend') {
    const p = getZonedParts(end, timeZone);
    const friday = addCalendarDays(p.year, p.month, p.day, -((WEEKDAYS.indexOf(p.weekday) + 2) % 7));
    start = localWallTimeToUtc(friday.year, friday.month, friday.day, 0, 0, timeZone);
  }
  return { windowStart: start.toISOString(), windowEnd: end.toISOString() };
}

function nextWeeklyDue(dueDate, cadence, timeZone) {
  const p = getZonedParts(dueDate, timeZone);
  const weekday = WEEKDAYS.findIndex(day => cadence.day_of_week?.toLowerCase().startsWith(day.toLowerCase()));
  const daysUntilNext = (weekday - WEEKDAYS.indexOf(p.weekday) + 7) % 7;
  const next = addCalendarDays(p.year, p.month, p.day, weekday < 0 ? 7 : daysUntilNext || 7);
  const [hour, minute] = cadence.local_time?.split(':').map(Number) ?? [p.hour, p.minute];
  return localWallTimeToUtc(next.year, next.month, next.day, hour, minute, timeZone);
}

/** Catch up at most one edition per series and preserve its configured local time across DST. */
export function evaluateDueSchedule({ series, nextDueAt, cadence = {}, now = new Date(), timeZone = DEFAULT_TZ }) {
  const nowDate = new Date(now);
  const dueDate = new Date(nextDueAt);
  if (nowDate < dueDate) {
    return { isDue: false, skippedCount: 0, uncoveredGap: null, nextDueAt: dueDate.toISOString() };
  }

  let cursor = dueDate;
  let lastDue = dueDate;
  let dueCount = 0;
  while (cursor <= nowDate) {
    lastDue = cursor;
    dueCount += 1;
    cursor = nextWeeklyDue(cursor, cadence, timeZone);
  }

  const window = computeEditorialWindow(series, lastDue, timeZone);
  const skippedCount = Math.max(0, dueCount - 1);
  return {
    isDue: true,
    ...window,
    skippedCount,
    uncoveredGap: skippedCount > 0 ? {
      firstMissedDueAt: dueDate.toISOString(),
      catchupWindowStart: window.windowStart,
      missedRuns: skippedCount,
    } : null,
    nextDueAt: cursor.toISOString(),
  };
}

/** Compute bounded provider lookbacks, including the time elapsed since a missed cutoff. */
export function computeRequiredResearchCoverage({
  windowStart,
  windowEnd,
  now = new Date(),
  maxOfficialHours = 336,
  maxGrokHours = 240,
}) {
  const nowMs = new Date(now).getTime();
  const startMs = Date.parse(windowStart);
  const rawHours = Math.ceil(Math.max(0, nowMs - startMs) / HOUR_MS) + 1;
  return {
    officialWindowHours: Math.min(maxOfficialHours, Math.max(168, rawHours)),
    grokWindowHours: Math.min(maxGrokHours, Math.max(48, rawHours)),
    officialRequiredStart: new Date(Math.max(startMs, nowMs - maxOfficialHours * HOUR_MS)).toISOString(),
    grokRequiredStart: new Date(Math.max(startMs, nowMs - maxGrokHours * HOUR_MS)).toISOString(),
    officialRequiredEnd: windowEnd,
    grokRequiredEnd: windowEnd,
    grokCapped: rawHours > maxGrokHours,
  };
}

/**
 * Determine whether a completed research run satisfies BOTH freshness TTL and
 * actual editorial window coverage [requiredStart, requiredEnd] within tolerance.
 */
export function isResearchRunReusable({
  run,
  now = new Date(),
  reuseTtlMinutes = 90,
  requiredStart,
  requiredEnd,
  toleranceMinutes = 15,
}) {
  if (!run || !run.finished_at || !run.window_start || !run.window_end) return false;
  if (run.status !== 'SUCCESS' && run.status !== 'PARTIAL') return false;
  const nowMs = Date.parse(new Date(now).toISOString());
  const finishedMs = Date.parse(run.finished_at);
  const runStartMs = Date.parse(run.window_start);
  const runEndMs = Date.parse(run.window_end);
  const reqStartMs = Date.parse(requiredStart);
  const reqEndMs = Date.parse(requiredEnd);
  const tolMs = toleranceMinutes * 60 * 1000;

  if (finishedMs < nowMs - Math.max(reuseTtlMinutes, 5) * 60 * 1000) return false;
  if (runStartMs > reqStartMs + tolMs) return false;
  if (runEndMs < reqEndMs - tolMs) return false;
  return true;
}
