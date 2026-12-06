const test = require('node:test');
const assert = require('node:assert/strict');
const { calculate, suggestMaterial, chipThinningFactor, gcode, meanChipThickness, materialKc } = require('../cnc-machinist/millingcalculation/milling-core.js');

const setup = { vc: 120, fz: 0.06, diameter: 12, teeth: 4, ap: 3, ae: 4, length: 150, passes: 1, maxRpm: 8000, maxToolRpm: 12000, maxFeed: 3000, kc: '', availablePower: '' };

test('calculates a milling pass from metric milling formulas', () => {
  const result = calculate(setup);
  assert.equal(result.rpm, 3183);
  assert.equal(result.feed, 763);
  assert.ok(Math.abs(result.mrr - 3 * 4 * result.feed / 1000) < 0.001);
  assert.ok(Math.abs(result.minutes - 150 / result.feed) < 0.001);
  assert.equal(result.power, null);
});

test('caps spindle then feed and reports achieved cutting conditions', () => {
  const result = calculate({ ...setup, maxRpm: 2000, maxFeed: 300 });
  assert.equal(result.rpm, 2000);
  assert.equal(result.feed, 300);
  assert.ok(Math.abs(result.actualVc - Math.PI * 12 * 2) < 0.001);
  assert.equal(result.actualFz, 300 / (2000 * 4));
  assert.equal(result.warnings.length, 3); // RPM, feed, and low radial engagement
});

test('optional cutting power uses supplied specific cutting force', () => {
  const result = calculate({ ...setup, kc: 1800, availablePower: 0.1 });
  assert.ok(Math.abs(result.power - 3 * 4 * result.feed * 1800 / 60000000) < 0.001);
  assert.match(result.warnings.join(' '), /exceeds available spindle power/);
});

test('respects the tool assembly RPM rating independently of machine limit', () => {
  const result = calculate({ ...setup, maxToolRpm: 1800 });
  assert.equal(result.rpm, 1800);
  assert.match(result.warnings.join(' '), /tool rating/);
});

test('programmed values never round above machine limits', () => {
  const result = calculate({ ...setup, maxRpm: 2000.8, maxFeed: 300.08 });
  assert.equal(result.rpm, 2000);
  assert.equal(result.feed, 300);
});

test('cutting time scales with identical pass count', () => {
  const one = calculate(setup);
  const three = calculate({ ...setup, passes: 3 });
  assert.equal(three.minutes, one.minutes * 3);
});

test('rejects impossible or missing inputs without returning a setup', () => {
  for (const patch of [{ diameter: 0 }, { ae: 13 }, { teeth: 2.5 }, { passes: 1.5 }, { fz: '' }, { kc: -1 }, { maxFeed: 'abc' }]) {
    assert.ok(calculate({ ...setup, ...patch }).error);
  }
});

test('material selection reads manufacturer values for a 12 mm side-milling reference case', () => {
  assert.deepEqual(
    { vc: suggestMaterial('unalloyed_steel', 12, 6).vc, fz: suggestMaterial('unalloyed_steel', 12, 6).fz },
    { vc: 175, fz: 0.072 }
  );
  assert.deepEqual(
    { vc: suggestMaterial('stainless_austenitic', 12, 6).vc, fz: suggestMaterial('stainless_austenitic', 12, 6).fz },
    { vc: 80, fz: 0.072 }
  );
  assert.deepEqual(
    { vc: suggestMaterial('aluminum_wrought', 12, 6).vc, fz: suggestMaterial('aluminum_wrought', 12, 6).fz },
    { vc: 835, fz: 0.092 }
  );
});

test('material suggestion switches reference case and interpolates between listed diameters', () => {
  const slot = suggestMaterial('low_alloy_steel', 12, 12);
  assert.equal(slot.vc, 110);
  assert.equal(slot.fz, 0.054);
  assert.equal(slot.referenceAp, 0.5);
  const between = suggestMaterial('low_alloy_steel', 11, 5.5);
  assert.equal(between.fz, 0.067);
});

test('material chart boundaries and depth mismatch are explicit', () => {
  assert.equal(suggestMaterial('custom', 12, 6), null);
  assert.match(suggestMaterial('unalloyed_steel', 30, 6).error, /2–25 mm/);
  assert.match(suggestMaterial('unalloyed_steel', 12, 2).error, /Below 30%/);
  const result = calculate({ ...setup, material: 'unalloyed_steel', ap: 13 });
  assert.match(result.warnings.join(' '), /Axial depth exceeds/);
});

test('radial chip thinning reports max chip thickness and compensated feed per tooth', () => {
  assert.equal(chipThinningFactor(12, 6), 1);
  assert.equal(chipThinningFactor(12, 12), 1);
  const factor = chipThinningFactor(10, 1); // ae/D = 10%
  assert.ok(Math.abs(factor - 0.6) < 1e-9);
  const result = calculate({ ...setup, diameter: 10, ae: 1, maxFeed: 100000 });
  assert.ok(Math.abs(result.hex - result.actualFz * 0.6) < 1e-9);
  assert.ok(Math.abs(result.compensatedFz - 0.1) < 1e-9);
  assert.match(result.warnings.join(' '), /Radial chip thinning/);
});

test('engagement angle, torque and power utilisation follow from the pass', () => {
  assert.ok(Math.abs(calculate({ ...setup, ae: 6 }).engagementAngle - 90) < 1e-9);
  assert.ok(Math.abs(calculate({ ...setup, ae: 12 }).engagementAngle - 180) < 1e-9);
  const result = calculate({ ...setup, kc: 1800, availablePower: 1 });
  assert.ok(Math.abs(result.torque - result.power * 60000 / (2 * Math.PI * result.rpm)) < 1e-9);
  assert.ok(Math.abs(result.powerUse - result.power) < 1e-9);
  assert.equal(calculate(setup).torque, null);
});

test('G-code line uses the programmed, limit-respecting values', () => {
  assert.equal(gcode(calculate(setup)), 'S3183 M03\nG01 F763');
});

test('program feed is a whole number, rounded down', () => {
  const r = calculate(setup);
  assert.ok(Number.isInteger(r.feed));
  assert.match(gcode(r), /G01 F763$/);
  assert.ok(calculate({ ...setup, fz: 0.00001 }).error);
});

test('mean chip thickness matches Sandvik formula at full slot and half width', () => {
  // slot: hm = 180·D·fz/(π·D·90) = 2fz/π
  assert.ok(Math.abs(meanChipThickness(10, 10, 0.1) - 0.2 / Math.PI) < 1e-9);
  assert.ok(meanChipThickness(10, 2, 0.1) < meanChipThickness(10, 5, 0.1));
});

test('power estimate works from the material when kc is left blank', () => {
  const r = calculate({ ...setup, material: 'unalloyed_steel' });
  assert.equal(r.kcSource, 'material');
  assert.ok(r.kc > 2500 && r.kc < 4500, 'kc ' + r.kc); // thin chips (hm ≈ 0.035 mm) raise kc above kc1 = 1500
  assert.ok(r.power > 0 && r.torque > 0);
  const entered = calculate({ ...setup, material: 'unalloyed_steel', kc: 1800 });
  assert.equal(entered.kcSource, 'entered'); assert.equal(entered.kc, 1800);
  assert.equal(calculate(setup).power, null); // custom data, no kc: no guess
  assert.ok(materialKc('aluminum_wrought', 12, 4, 0.06) < materialKc('stainless_austenitic', 12, 4, 0.06));
});
