const test = require('node:test');
const assert = require('node:assert/strict');
const attendance = require('../hourlysalarycalculator/attendance-core.js');

test('one to three consecutive months roll across years', () => {
  assert.deepEqual(attendance.getMonthSequence('2026-11', 3), ['2026-11', '2026-12', '2027-01']);
  assert.deepEqual(attendance.getMonthSequence('2026-04', 2), ['2026-04', '2026-05']);
  assert.deepEqual(attendance.getMonthSequence('2026-04', 1), ['2026-04']);
});

test('every month panel has 31 printable rows and marks unused dates', () => {
  const february = attendance.getMonthRows('2024-02');
  assert.equal(february.length, 31);
  assert.equal(february[28].empty, false);
  assert.equal(february[29].empty, true);
  assert.equal(february[30].empty, true);
  assert.equal(attendance.getMonthRows('2026-01').filter(row => row.empty).length, 0);
});

test('weekends and leap-year boundaries are calculated in UTC', () => {
  assert.equal(attendance.getMonthDays('2024-02'), 29);
  assert.equal(attendance.getMonthDays('2026-02'), 28);
  const rows = attendance.getMonthRows('2026-09');
  assert.equal(rows[4].weekday, 'Sat');
  assert.equal(rows[4].weekend, true);
  assert.equal(rows[6].weekend, false);
});

test('invalid months and page counts are handled safely', () => {
  for (const bad of ['', '2026-2', '2026-00', '2026-13', '1899-12', 'bad']) assert.throws(() => attendance.getMonthRows(bad));
  assert.equal(attendance.clampMonthCount(0), 1);
  assert.equal(attendance.clampMonthCount(4), 1);
  assert.equal(attendance.clampMonthCount('3'), 3);
});

test('In/Out times always span the logged hours, per shift', () => {
  const core = require('../hourlysalarycalculator/attendance-core.js');
  const t = (h, s, starts) => core.shiftTimes(h, s, starts);
  assert.deepEqual(t('8', '8'), { in: '09:00', out: '17:00', hours: 8 });
  assert.deepEqual(t('12', 'Night'), { in: '19:00', out: '07:00', hours: 12 });
  assert.deepEqual(t('12', 'Day'), { in: '07:00', out: '19:00', hours: 12 });
  assert.deepEqual(t('12', 'A'), { in: '06:00', out: '18:00', hours: 12 });
  assert.deepEqual(t('8', 'B'), { in: '14:00', out: '22:00', hours: 8 });
  assert.deepEqual(t('8', 'C'), { in: '22:00', out: '06:00', hours: 8 });
  assert.deepEqual(t('10', 'OT'), { in: '09:00', out: '19:00', hours: 10 });
  assert.deepEqual(t('7.5', ''), { in: '09:00', out: '16:30', hours: 7.5 });
  assert.deepEqual(t('12', ''), { in: '07:00', out: '19:00', hours: 12 });
  assert.deepEqual(t('0', ''), { off: true });
  assert.deepEqual(t('8', '0'), { in: '09:00', out: '17:00', hours: 8 }); // stale Off shift, hours win
  assert.deepEqual(t('0', 'Day'), { off: true });
  assert.equal(t('', 'Day'), null);
  assert.equal(t('abc', ''), null);
  assert.deepEqual(t('9', 'Night', { night: '20:30' }), { in: '20:30', out: '05:30', hours: 9 });
  assert.deepEqual(t('8', '8', { standard: '25:00' }), { in: '09:00', out: '17:00', hours: 8 });
});
