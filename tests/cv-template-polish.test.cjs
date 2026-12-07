// Regression tests for the December 2026 resume-template fixes:
// name/designation styling, Template 1 contact icons, real Auto Adjust in
// Templates 1/2/4, and Template 6 headline, About Me, skills and bullets.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..', 'cvbanao');
const read = id => fs.readFileSync(path.join(root, `template${id}`, 'index.html'), 'utf8');

function editorScript(html) {
  return [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)]
    .map(match => match[1])
    .find(source => source.includes('function getFormData('));
}

test('Name and designation headings have separate styles (Templates 1, 3, 4, 5)', () => {
  const selectors = { 1: '.resume-info', 3: '.sidebar-name', 4: '.resume-top', 5: '.cv-name-block' };
  for (const [id, sel] of Object.entries(selectors)) {
    const html = read(id);
    const escaped = sel.replace('.', '\\.');
    const plain = html.match(new RegExp(`${escaped} h2\\s*\\{`, 'g')) || [];
    assert.equal(plain.length, 0, `Template ${id}: no bare "${sel} h2" rule that would style both headings alike`);
    assert.match(html, new RegExp(`${escaped} h2:first-of-type\\s*\\{`), `Template ${id}: name rule`);
    assert.match(html, new RegExp(`${escaped} h2 \\+ h2\\s*\\{`), `Template ${id}: designation rule`);
  }
});

test('Template 1 contact row uses icons, not damaged emoji', () => {
  const html = read(1);
  assert.ok(!html.includes('\u{1F4CB}'), 'no stray clipboard emoji from the damaged characters');
  assert.match(html, /fa-envelope[^`]*escapeHTML\(data\.email\)/);
  assert.match(html, /fa-phone[^`]*escapeHTML\(data\.phone\)/);
  assert.match(html, /fa-location-dot[^`]*escapeHTML\(data\.address\)/);
});

test('Auto Adjust searches for a fitting size and a live warning exists (Templates 1, 2, 4)', () => {
  for (const id of [1, 2, 4]) {
    const html = read(id);
    assert.ok(!/function autoAdjustFont\(\)\s*\{\s*adjustFontSize\(9, true\)/.test(html), `Template ${id}: not hard-coded to 9pt`);
    assert.match(html, /function autoAdjustFont\(\)[\s\S]*?isResumeOverflowing\(\)/, `Template ${id}: checks overflow while fitting`);
    assert.match(html, /id="overflowWarning"/, `Template ${id}: warning element`);
    assert.match(html, /function checkOverflowWarning\(\)/, `Template ${id}: warning updater`);

    // Run autoAdjustFont against a fake page that overflows above 8.5pt.
    const script = editorScript(html);
    const fn = script.match(/function autoAdjustFont\(\)\s*\{[\s\S]*?\n    \}/)[0];
    const ctx = vm.createContext({ size: 12, toasts: [] });
    vm.runInContext(`
      let currentFontSize = 12;
      function adjustFontSize(s) { currentFontSize = s; }
      function isResumeOverflowing() { return currentFontSize > 8.5; }
      function checkOverflowWarning() {}
      function showToast(m, t) { toasts.push(t); }
      ${fn}
      autoAdjustFont();
      size = currentFontSize;
    `, ctx);
    assert.equal(ctx.size, 8.5, `Template ${id}: picks the largest size that fits`);
    assert.deepEqual(ctx.toasts, ['success']);
  }
});

test('Template 6 shows headline and About Me, keeps commas inside skills, bullets duties', () => {
  const html = read(6);
  assert.match(html, /id="aboutMe"/);
  assert.match(html, /eu-headline/);
  assert.match(html, /ABOUT ME/);

  const script = editorScript(html);
  const pick = name => script.match(new RegExp(`function ${name}\\([^)]*\\)\\s*\\{[\\s\\S]*?\\n    \\}`))[0];
  const ctx = vm.createContext({});
  vm.runInContext(`
    function escapeHTML(str) { return String(str || "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;"); }
    ${pick('formatPipedSkills')}
    ${pick('formatDob')}
    ${pick('formatResponsibilities')}
  `, ctx);

  const lines = vm.runInContext('formatPipedSkills("Milling\\nMulti-Axis Machining (A, B and C Axes)")', ctx);
  assert.ok(lines.includes('Multi-Axis Machining (A, B and C Axes)'), 'commas kept when one skill per line');
  const commas = vm.runInContext('formatPipedSkills("Welding, Turning, Milling")', ctx);
  assert.equal((commas.match(/eu-skill-sep/g) || []).length, 2, 'single line still splits on commas');

  assert.equal(vm.runInContext('formatDob("1997-04-11")', ctx), '11/04/1997');
  assert.equal(vm.runInContext('formatDob("11/04/1997")', ctx), '11/04/1997');

  const list = vm.runInContext('formatResponsibilities("- Set up machines\\n- Inspect parts")', ctx);
  assert.match(list, /<ul class="eu-exp-list"><li>Set up machines<\/li><li>Inspect parts<\/li><\/ul>/);
  const para = vm.runInContext('formatResponsibilities("One paragraph only.")', ctx);
  assert.match(para, /<p class="eu-exp-desc">One paragraph only\.<\/p>/);
});
