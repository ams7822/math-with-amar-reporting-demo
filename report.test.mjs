import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildReport } from './report.mjs';

const fixture = JSON.parse(readFileSync(new URL('./sample-input.json', import.meta.url), 'utf8'));
const copy = () => structuredClone(fixture);

test('joins by post ID across independently ordered sources and preserves both observation times', () => {
  const result = buildReport(fixture);
  assert.deepEqual(result.posts.map(row => row.id), ['demo-alpha', 'demo-bravo', 'demo-charlie']);
  assert.deepEqual(result.posts.map(row => row.views), [12, 0, null]);
  assert.ok(result.posts.every(row => row.status === 'published'));
  assert.equal(result.generatedAt, '2025-04-04T18:00:00.000Z');
  assert.equal(result.posts[0].publicationObservedAt, '2025-04-02T12:00:00.000Z');
  assert.equal(result.posts[0].viewsObservedAt, '2025-04-03T09:00:00.000Z');
  assert.equal(result.posts[2].viewsObservedAt, null);
  assert.deepEqual(result.totals, { knownViews: 12, measuredPosts: 2, totalPosts: 3 });
});

test('a missing source stays unknown; full measurement unavailability differs from a measured total of zero', () => {
  const input = copy();
  input.publications = [];
  input.measurements = [];
  const noObservations = buildReport(input);
  assert.ok(noObservations.posts.every(row => row.status === 'unknown' && row.publicationObservedAt === null));
  assert.deepEqual(noObservations.totals, { knownViews: null, measuredPosts: 0, totalPosts: 3 });
  input.measurements.push(fixture.measurements[0]);
  assert.deepEqual(buildReport(input).totals, { knownViews: 0, measuredPosts: 1, totalPosts: 3 });
});

test('rejects missing source arrays, duplicate IDs and records outside the campaign', () => {
  for (const key of ['manifest', 'publications', 'measurements']) {
    const input = copy();
    input[key].push(input[key][0]);
    assert.throws(() => buildReport(input), /Duplicate/);
    delete input[key];
    assert.throws(() => buildReport(input), /must be an array/);
  }
  for (const key of ['publications', 'measurements']) {
    const input = copy();
    input[key][0].id = 'demo-outside';
    assert.throws(() => buildReport(input), /Unknown post ID/);
  }
  const blankId = copy();
  blankId.manifest[0].id = ' ';
  assert.throws(() => buildReport(blankId), /Invalid post ID/);
});

test('rejects negative, fractional, nonnumeric and unsafe counts, including an unsafe sum', () => {
  for (const count of [-1, 1.25, '0', null, Number.MAX_SAFE_INTEGER + 1]) {
    const input = copy();
    input.measurements[0].views = count;
    assert.throws(() => buildReport(input), /Invalid view count/);
  }
  const oversized = copy();
  oversized.measurements[0].views = Number.MAX_SAFE_INTEGER;
  assert.throws(() => buildReport(oversized), /Combined view count/);
});

test('rejects unsupported publication status, missing or impossible dates, and observations after generation', () => {
  const input = copy();
  input.publications[0].status = 'maybe';
  assert.throws(() => buildReport(input), /Invalid publication status/);
  for (const key of ['publications', 'measurements']) {
    for (const value of [null, '2025-02-30T00:00:00Z', '2025-04-05T00:00:00Z']) {
      const broken = copy();
      broken[key][0].observedAt = value;
      assert.throws(() => buildReport(broken), /Invalid UTC timestamp|after report generation/);
    }
  }
});

test('CLI prints the report as JSON and exits nonzero when invoked incorrectly', () => {
  const cwd = fileURLToPath(new URL('./', import.meta.url));
  const run = args => spawnSync(process.execPath, ['report.mjs', ...args], { cwd, encoding: 'utf8' });
  const result = run(['sample-input.json']);
  assert.equal(result.status, 0);
  assert.deepEqual(JSON.parse(result.stdout), buildReport(fixture));
  const broken = run([]);
  assert.equal(broken.status, 1);
  assert.equal(broken.stdout, '');
  assert.match(broken.stderr, /Usage:/);
});
