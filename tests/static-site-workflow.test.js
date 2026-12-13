'use strict';

// Triggers of .github/workflows/static-site.yml, read from the YAML with a small
// line parser (this repo has no YAML library). A push to main that touches the
// site code or the workflow itself must publish; the existing triggers stay.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const WORKFLOW = path.join(__dirname, '..', '.github', 'workflows', 'static-site.yml');
const LINES = fs.readFileSync(WORKFLOW, 'utf8').split('\n');

// The lines under `header`: everything after it, until a non-blank line at the
// header's indentation or less.
function section(lines, header) {
  const start = lines.findIndex((line) => line.trimEnd() === header);
  if (start === -1) return [];
  const indent = header.length - header.trimStart().length;
  const body = [];
  for (const line of lines.slice(start + 1)) {
    const lead = line.length - line.trimStart().length;
    if (line.trim() !== '' && lead <= indent) break;
    body.push(line);
  }
  return body;
}

function hasKey(lines, header) {
  return lines.some((line) => line.trimEnd() === header);
}

function listItems(lines) {
  return lines
    .map((line) => line.trim())
    .filter((line) => line.startsWith('- '))
    .map((line) => line.slice(2).replace(/^"|"$/g, ''));
}

const ON = section(LINES, 'on:');
const PUSH = section(ON, '  push:');
const PUSH_PATHS = listItems(section(PUSH, '    paths:'));
const PUSH_BRANCHES = (() => {
  const line = PUSH.map((l) => l.trim()).find((l) => l.startsWith('branches:')) ?? '';
  const inline = line.match(/\[(.*)\]/);
  return inline ? inline[1].split(',').map((b) => b.trim()) : [];
})();

test('a push to main that touches site/ publishes (change of site)', () => {
  assert.deepEqual(PUSH_BRANCHES, ['main']);
  assert.ok(
    PUSH_PATHS.includes('site/**'),
    `on.push.paths has no "site/**": ${PUSH_PATHS.join(', ')}`,
  );
});

test('a push to main that touches only the workflow publishes (limit case)', () => {
  assert.ok(
    PUSH_PATHS.includes('.github/workflows/static-site.yml'),
    `on.push.paths has no workflow path: ${PUSH_PATHS.join(', ')}`,
  );
});

test('existing triggers are kept (schedule, summary, upptime config, dispatches)', () => {
  assert.ok(hasKey(ON, '  schedule:'), 'on.schedule is missing');
  assert.ok(PUSH_PATHS.includes('history/summary.json'), 'history/summary.json path is missing');
  assert.ok(PUSH_PATHS.includes('.upptimerc.yml'), '.upptimerc.yml path is missing');
  assert.ok(hasKey(ON, '  repository_dispatch:'), 'on.repository_dispatch is missing');
  assert.ok(hasKey(ON, '  workflow_dispatch:'), 'on.workflow_dispatch is missing');
});
