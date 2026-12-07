(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Shader7Attendance = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const MONTH_KEY = /^(\d{4})-(0[1-9]|1[0-2])$/;

  function assertMonthKey(monthKey) {
    if (!MONTH_KEY.test(monthKey || '') || Number(monthKey.slice(0, 4)) < 1900) {
      throw new RangeError('Choose a valid month from 1900 onward.');
    }
    return monthKey;
  }

  function clampMonthCount(value) {
    const count = Number(value);
    return Number.isInteger(count) && count >= 1 && count <= 3 ? count : 1;
  }

  function getMonthSequence(startMonth, count) {
    assertMonthKey(startMonth);
    const safeCount = clampMonthCount(count);
    const [year, month] = startMonth.split('-').map(Number);
    return Array.from({ length: safeCount }, (_, index) => {
      const date = new Date(Date.UTC(year, month - 1 + index, 1));
      return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
    });
  }

  function getMonthDays(monthKey) {
    assertMonthKey(monthKey);
    const [year, month] = monthKey.split('-').map(Number);
    return new Date(Date.UTC(year, month, 0)).getUTCDate();
  }

  function getMonthRows(monthKey, locale = 'en-GB') {
    assertMonthKey(monthKey);
    const [year, month] = monthKey.split('-').map(Number);
    const days = getMonthDays(monthKey);
    return Array.from({ length: 31 }, (_, index) => {
      const day = index + 1;
      if (day > days) return { day, empty: true, weekday: '', weekend: false };
      const date = new Date(Date.UTC(year, month - 1, day));
      const weekdayIndex = date.getUTCDay();
      return {
        day,
        empty: false,
        weekday: new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(date),
        weekend: weekdayIndex === 0 || weekdayIndex === 6
      };
    });
  }

  function formatMonth(monthKey, locale = 'en-GB') {
    assertMonthKey(monthKey);
    const [year, month] = monthKey.split('-').map(Number);
    return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' })
      .format(new Date(Date.UTC(year, month - 1, 1)));
  }

  /* Default clock-in times per shift. Out is always In + logged hours, so the two never disagree. */
  const DEFAULT_SHIFT_STARTS = Object.freeze({ standard: '09:00', day: '07:00', night: '19:00', A: '06:00', B: '14:00', C: '22:00' });
  const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

  function normalizeShiftStarts(starts = {}) {
    const result = {};
    for (const [key, fallback] of Object.entries(DEFAULT_SHIFT_STARTS)) {
      result[key] = TIME.test(starts?.[key] || '') ? starts[key] : fallback;
    }
    return result;
  }

  function startKeyForShift(hours, shift) {
    const value = String(shift || '');
    if (value === 'Night') return 'night';
    if (value === 'Day' || value === '12') return 'day';
    if (value === 'A' || value === 'B' || value === 'C') return value;
    if (value === '8') return 'standard';
    return hours === 12 ? 'day' : 'standard'; // no shift, OT or anything else
  }

  function addHours(time, hours) {
    const [h, m] = time.split(':').map(Number);
    const total = ((h * 60 + m + Math.round(hours * 60)) % 1440 + 1440) % 1440;
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
  }

  /* Returns { in, out, hours } for a logged day, { off: true } for a day off, or null when nothing is logged. */
  function shiftTimes(rawHours, shift, starts) {
    if (rawHours === undefined || rawHours === null || rawHours === '') return null;
    const hours = Number(rawHours);
    // The logged hours decide, like on the Salary page: 8 h with a stale "Off" shift is a worked day.
    if (hours === 0 && String(rawHours).trim() !== '') return { off: true };
    if (!Number.isFinite(hours) || hours <= 0) return null;
    if (shift === '0') shift = '';
    const safeHours = Math.min(hours, 24);
    const startTime = normalizeShiftStarts(starts)[startKeyForShift(safeHours, shift)];
    return { in: startTime, out: addHours(startTime, safeHours), hours: safeHours };
  }

  return { assertMonthKey, clampMonthCount, getMonthSequence, getMonthDays, getMonthRows, formatMonth, DEFAULT_SHIFT_STARTS, normalizeShiftStarts, shiftTimes };
});
