'use strict';

// Layout values of the status page, resolved from site/styles.css with a small
// cascade (specificity, then source order). No browser: a rule that sets
// padding on .wrap would hide the padding of main, and this test catches it.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const CSS = fs.readFileSync(path.join(__dirname, '..', 'site', 'styles.css'), 'utf8');
const MOBILE_START = '@media (max-width: 640px) {';

// The desktop sheet: everything before the mobile media block.
const DESKTOP = CSS.split(MOBILE_START)[0];

function parseRules(sheet) {
  const rules = [];
  for (const match of sheet.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const decls = match[2]
      .split(';')
      .map((d) => d.trim())
      .filter(Boolean)
      .map((d) => {
        const i = d.indexOf(':');
        return [d.slice(0, i).trim(), d.slice(i + 1).trim()];
      });
    for (const selector of match[1].split(',')) {
      rules.push({ selector: selector.trim(), decls, order: rules.length });
    }
  }
  return rules;
}

// padding / margin shorthands expanded to their sides.
function expand(prop, value) {
  const parts = value.split(/\s+/);
  const sides = ['top', 'right', 'bottom', 'left'];
  if (prop === 'padding' || prop === 'margin') {
    const [t, r = t, b = t, l = r] = parts;
    return sides.map((side, i) => [`${prop}-${side}`, [t, r, b, l][i]]);
  }
  if (prop === 'padding-inline' || prop === 'margin-inline') {
    const [x, y = x] = parts;
    return [[`${prop.replace('-inline', '')}-left`, x], [`${prop.replace('-inline', '')}-right`, y]];
  }
  return [[prop, value]];
}

function specificity(selector) {
  const classes = (selector.match(/\./g) || []).length;
  const tags = (selector.match(/(^|\s)[a-z]+/g) || []).length;
  return classes * 10 + tags;
}

// Computed value of `prop` for an element that matches the simple selectors given.
function computed(sheet, selectors, prop) {
  let best = null;
  for (const rule of parseRules(sheet)) {
    if (!selectors.includes(rule.selector)) continue;
    for (const [decl, raw] of rule.decls) {
      for (const [name, value] of expand(decl, raw)) {
        if (name !== prop) continue;
        const key = [specificity(rule.selector), rule.order];
        if (!best || key[0] > best.key[0] || (key[0] === best.key[0] && key[1] > best.key[1])) {
          best = { key, value };
        }
      }
    }
  }
  return best ? best.value : null;
}

const px = (value) => parseInt(value, 10);

test('desktop: main keeps 48 px above the banner and 48 px below the history link', () => {
  // main carries the .wrap class in the markup, so both selectors apply to it.
  assert.equal(computed(DESKTOP, ['main', '.wrap'], 'padding-top'), '48px');
  assert.equal(computed(DESKTOP, ['main', '.wrap'], 'padding-bottom'), '48px');
});

test('mobile: main keeps 32 px above the banner', () => {
  assert.equal(computed(CSS, ['main', '.wrap'], 'padding-top'), '32px');
});

test('the history link has 12 px above it', () => {
  assert.equal(computed(DESKTOP, ['details'], 'margin-top'), '12px');
});

test('content is 960 px wide at most, in the header and the footer alike', () => {
  for (const selector of ['.wrap', '.foot p']) {
    const max = px(computed(DESKTOP, [selector], 'max-width'));
    const inner = max - px(computed(DESKTOP, [selector], 'padding-left')) - px(computed(DESKTOP, [selector], 'padding-right'));
    assert.equal(inner, 960, selector);
  }
});

test('the history link is underlined', () => {
  assert.equal(computed(DESKTOP, ['summary'], 'text-decoration'), 'underline');
});
