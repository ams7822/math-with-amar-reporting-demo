import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

function recordsById(records, name, manifest) {
  if (!Array.isArray(records)) throw new Error(`${name} must be an array`);
  const byId = new Map();
  for (const record of records) {
    const id = record?.id;
    if (typeof id !== 'string' || !id.trim() || id !== id.trim()) {
      throw new Error(`Invalid post ID in ${name}`);
    }
    if (byId.has(id)) throw new Error(`Duplicate ${name} record for ${id}`);
    if (manifest && !manifest.has(id)) throw new Error(`Unknown post ID ${id} in ${name}`);
    byId.set(id, record);
  }
  return byId;
}

function timestamp(value, name) {
  // Require UTC and round-trip the calendar date so JavaScript cannot normalize impossible days.
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/.test(value)) {
    const millis = Date.parse(value);
    const canonical = value.includes('.') ? value : value.replace('Z', '.000Z');
    if (Number.isFinite(millis) && new Date(millis).toISOString() === canonical) return canonical;
  }
  throw new Error(`Invalid UTC timestamp for ${name}`);
}

function observedAt(record, generatedAt, name) {
  const time = timestamp(record.observedAt, `${name} ${record.id}`);
  if (time > generatedAt) throw new Error(`${name} ${record.id} was observed after report generation`);
  return time;
}

export function buildReport(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Expected a report input object');
  const generatedAt = timestamp(input.generatedAt, 'generatedAt');
  const manifest = recordsById(input.manifest, 'manifest');
  const publications = recordsById(input.publications, 'publications', manifest);
  const measurements = recordsById(input.measurements, 'measurements', manifest);
  const rows = [];
  let knownViews = 0;

  for (const id of manifest.keys()) {
    const publication = publications.get(id);
    const measurement = measurements.get(id);
    const row = { id, status: 'unknown', publicationObservedAt: null, views: null, viewsObservedAt: null };
    if (publication) {
      if (!['published', 'pending', 'failed', 'unknown'].includes(publication.status)) {
        throw new Error(`Invalid publication status for ${id}`);
      }
      row.status = publication.status;
      row.publicationObservedAt = observedAt(publication, generatedAt, 'publication');
    }
    if (measurement) {
      if (!Number.isSafeInteger(measurement.views) || measurement.views < 0) {
        throw new Error(`Invalid view count for ${id}`);
      }
      row.views = measurement.views;
      row.viewsObservedAt = observedAt(measurement, generatedAt, 'measurement');
      knownViews += row.views;
      if (!Number.isSafeInteger(knownViews)) throw new Error('Combined view count exceeds the safe integer range');
    }
    rows.push(row);
  }

  const measuredPosts = measurements.size;
  const totals = { knownViews: measuredPosts ? knownViews : null, measuredPosts, totalPosts: manifest.size };
  return { generatedAt, posts: rows, totals };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    if (process.argv.length !== 3) throw new Error('Usage: node report.mjs <input.json>');
    const source = JSON.parse(await readFile(process.argv[2], 'utf8'));
    process.stdout.write(`${JSON.stringify(buildReport(source), null, 2)}\n`);
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
