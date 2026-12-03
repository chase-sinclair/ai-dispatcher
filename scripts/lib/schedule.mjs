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

/**
 * Compute the next general digest due time: 2 local calendar days later at 08:30 America/New_York.
 */
export function computeNextGeneralDue(currentDueDate, timeZone = DEFAULT_TZ) {
  const p = getZonedParts(new Date(currentDueDate), timeZone);
  const nextDay = addCalendarDays(p.year, p.month, p.day, 2);
  return localWallTimeToUtc(nextDay.year, nextDay.month, nextDay.day, 8, 30, timeZone);
}

/**
 * Compute the general digest coverage window ending at `windowEndDate`:
 * 2 local calendar days earlier at the same local wall-clock time (handles 47h/49h across DST cleanly),
 * plus a 12-hour late-discovery lookback boundary.
 */
export function computeGeneralWindow(windowEndDate, timeZone = DEFAULT_TZ) {
  const end = new Date(windowEndDate);
  const p = getZonedParts(end, timeZone);
  const startDay = addCalendarDays(p.year, p.month, p.day, -2);
  const windowStart = localWallTimeToUtc(startDay.year, startDay.month, startDay.day, p.hour, p.minute, timeZone);
  const lateDiscoveryStart = new Date(windowStart.getTime() - 12 * 3600 * 1000);
  return {
    windowStart: windowStart.toISOString(),
    windowEnd: end.toISOString(),
    lateDiscoveryStart: lateDiscoveryStart.toISOString(),
  };
}

/**
 * Compute AI Battle Labs half-open weekly window:
 * [previous Monday 00:00 local, current Monday 00:00 local).
 */
export function computeBattleLabsWindow(referenceDate, timeZone = DEFAULT_TZ) {
  const ref = new Date(referenceDate);
  const p = getZonedParts(ref, timeZone);
  const weekdayOffset = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 }[p.weekday];
  const currentMonday = addCalendarDays(p.year, p.month, p.day, -weekdayOffset);
  const prevMonday = addCalendarDays(currentMonday.year, currentMonday.month, currentMonday.day, -7);

  const windowStart = localWallTimeToUtc(prevMonday.year, prevMonday.month, prevMonday.day, 0, 0, timeZone);
  const windowEnd = localWallTimeToUtc(currentMonday.year, currentMonday.month, currentMonday.day, 0, 0, timeZone);
  const nextDue = localWallTimeToUtc(
    ...Object.values(addCalendarDays(currentMonday.year, currentMonday.month, currentMonday.day, 7)),
    9,
    0,
    timeZone
  );

  return {
    windowStart: windowStart.toISOString(),
    windowEnd: windowEnd.toISOString(),
    nextDueAt: nextDue.toISOString(),
  };
}

/**
 * Laptop-sleep catch-up evaluator:
 * If one or more scheduled slots were missed while offline, catches up AT MOST ONE
 * most-recent window, advances next_due_at into the future, and flags any skipped gap.
 */
export function evaluateDueSchedule({ series, nextDueAt, now = new Date(), timeZone = DEFAULT_TZ }) {
  const nowDate = new Date(now);
  const dueDate = new Date(nextDueAt);

  if (nowDate < dueDate) {
    return { isDue: false, skippedCount: 0, uncoveredGap: null, nextDueAt: dueDate.toISOString() };
  }

  let cursor = dueDate;
  let lastDue = dueDate;
  let dueCount = 0;

  while (cursor <= nowDate && dueCount < 100) {
    lastDue = cursor;
    dueCount += 1;
    if (series === 'general') {
      cursor = computeNextGeneralDue(cursor, timeZone);
    } else {
      const p = getZonedParts(cursor, timeZone);
      const nextMon = addCalendarDays(p.year, p.month, p.day, 7);
      cursor = localWallTimeToUtc(nextMon.year, nextMon.month, nextMon.day, 9, 0, timeZone);
    }
  }

  const window =
    series === 'general'
      ? computeGeneralWindow(lastDue, timeZone)
      : computeBattleLabsWindow(lastDue, timeZone);

  const skippedCount = Math.max(0, dueCount - 1);
  const uncoveredGap =
    skippedCount > 0
      ? {
          firstMissedDueAt: dueDate.toISOString(),
          catchupWindowStart: window.windowStart,
          missedRuns: skippedCount,
        }
      : null;

  return {
    isDue: true,
    windowStart: window.windowStart,
    windowEnd: window.windowEnd,
    lateDiscoveryStart: window.lateDiscoveryStart ?? null,
    skippedCount,
    uncoveredGap,
    nextDueAt: cursor.toISOString(),
  };
}

/**
 * Compute the exact research lookback hours and coverage boundaries required for a
 * scheduled editorial slot — including Monday General/Battle Labs overlap and
 * downtime catch-up. Ensures research reuse verifies actual window coverage
 * ([run.window_start, run.window_end] covers [requiredStart, requiredEnd]),
 * not just a recent run of sufficient duration.
 */
export function computeRequiredResearchCoverage({
  series,
  windowStart,
  windowEnd,
  lateDiscoveryStart = null,
  now = new Date(),
  overlappingBattleWindowStart = null,
  maxOfficialHours = 336,
  maxGrokHours = 240,
  minOfficialHours = 168,
  minGrokHours = 48,
}) {
  const nowMs = Date.parse(new Date(now).toISOString());
  const winStartMs = Date.parse(windowStart);
  const winEndMs = Date.parse(windowEnd);
  const lateStartMs = lateDiscoveryStart ? Date.parse(lateDiscoveryStart) : winStartMs;
  const overlapStartMs = overlappingBattleWindowStart ? Date.parse(overlappingBattleWindowStart) : null;

  const rawOfficialStartMs = overlapStartMs !== null ? Math.min(lateStartMs, overlapStartMs) : lateStartMs;
  const rawGrokStartMs = overlapStartMs !== null ? Math.min(winStartMs, overlapStartMs) : winStartMs;

  const rawOfficialHours = Math.ceil(Math.max(0, nowMs - rawOfficialStartMs) / 3600000) + 1;
  const rawGrokHours = Math.ceil(Math.max(0, nowMs - rawGrokStartMs) / 3600000) + 1;

  const officialWindowHours = Math.min(maxOfficialHours, Math.max(minOfficialHours, rawOfficialHours));
  const grokWindowHours = Math.min(maxGrokHours, Math.max(minGrokHours, rawGrokHours));

  const grokCapped = rawGrokHours > maxGrokHours;
  const officialCapped = rawOfficialHours > maxOfficialHours;

  // Effective required start respects the bounded lookback ceiling so a freshly-completed
  // max-window catch-up run is still reusable without redundant re-runs.
  const effectiveOfficialStartMs = Math.max(rawOfficialStartMs, nowMs - maxOfficialHours * 3600000);
  const effectiveGrokStartMs = Math.max(rawGrokStartMs, nowMs - maxGrokHours * 3600000);

  return {
    series,
    officialWindowHours,
    grokWindowHours,
    officialRequiredStart: new Date(effectiveOfficialStartMs).toISOString(),
    officialRequiredEnd: new Date(winEndMs).toISOString(),
    grokRequiredStart: new Date(effectiveGrokStartMs).toISOString(),
    grokRequiredEnd: new Date(winEndMs).toISOString(),
    officialCapped,
    grokCapped,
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
