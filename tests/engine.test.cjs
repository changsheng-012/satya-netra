'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const csv = require('../src/csv.js');
const engine = require('../src/engine.js');
const sample = require('../src/sample.js');

const mini = csv.read(readFileSync(path.join(__dirname, '../examples/walkthrough.csv'), 'utf8'));
const rows = csv.read(sample.generate());
const defaults = engine.defaults;
const options = changes => ({ ...defaults, ...changes });
const analyse = (data, changes) => engine.analyse(data, options(changes));
const pair = [mini[0], mini[4]];
const run = analyse(rows);

test('demo totals reconcile across unique rows, per-rule counts and district cells', () => {
  assert.equal(rows.length, 2400);
  assert.equal(run.linked, 111);
  assert.equal(run.flagged.length, 374);
  assert.deepEqual(run.counts, { travel: 62, group: 107, batch: 210 });
  assert.equal(new Set(run.flagged.map(r => r.id)).size, 374);
  assert.equal(run.districts.reduce((n, d) => n + d.count, 0), 374);
  assert.equal(run.districts.reduce((n, d) => n + d.total, 0), rows.length);
  for (const district of run.districts) {
    assert.equal(district.count, district.cells.reduce((a, b) => a + b, 0));
  }
  assert.equal(run.flagged.reduce((n,r) => n + r.matches.length, 0), 379);
  assert.equal(run.flagged[0].score, 100);
  assert.equal(run.flagged[0].id, 'SN-0001');
  assert.equal(run.flagged.filter(r => r.score === 100).length, 1);
  assert.equal(Object.hasOwn(rows[0], 'score'), false);
});

test('the small CSV walkthrough has five matches by record, six by rule', () => {
  const result = analyse(mini);
  assert.equal(result.linked, 2);
  assert.deepEqual(result.flagged.map(r => r.score), [75, 40, 35, 35, 35]);
  assert.deepEqual(result.counts, { travel: 2, group: 4, batch: 0 });
  assert.equal(analyse(mini, { batchMin: 4 }).flagged[0].score, 100);
});

test('joining the same subject across schemes is neutral without an extra match', () => {
  const result = analyse(mini.slice(-2));
  assert.equal(result.linked, 1);
  assert.equal(result.flagged.length, 0);
  assert.equal(result.records[0].schemes.length, 2);
});

test('Web Crypto exact linkage produces the same result as direct token matching', async () => {
  const { subtle } = require('node:crypto').webcrypto;
  const { keys, hashed } = await engine.linkKeys(mini, subtle);
  assert.equal(hashed, true);
  assert.equal(keys.size, 5);
  assert.match(keys.get(mini[0].subject), /^[a-f0-9]{64}$/);
  assert.deepEqual(engine.analyse(mini, defaults, keys), analyse(mini));
  assert.deepEqual(await engine.linkKeys(mini, null), { keys: new Map(), hashed: false });
});

test('distance uses a spherical Earth and returns kilometres', () => {
  assert.equal(engine.distance([0, 0], [0, 0]), 0);
  assert.ok(Math.abs(engine.distance([0, 0], [0, 90]) - Math.PI * 6371 / 2) < 1e-8);
  assert.ok(Math.abs(engine.distance([0, 179], [0, -179]) - 222.39) < 0.01);
  assert.equal(Math.round(engine.distance(csv.districts.Gorakhpur, csv.districts.Kozhikode)), 1898);
});

test('24 hours is inclusive and the distance threshold is strict', () => {
  const at = time => analyse([pair[0], { ...pair[1], at: time }]).flagged.length;
  assert.equal(at('2026-03-13T08:30:00Z'), 2);
  assert.equal(at('2026-03-13T08:30:01Z'), 0);
  assert.equal(analyse(pair, { km: 1897 }).flagged.length, 2);
  assert.equal(analyse(pair, { km: 1899 }).flagged.length, 0);
});

test('two adjacent pairs count once per record and the input order is irrelevant', () => {
  const triple = [...pair, { ...pair[0], id: 'SN-9999', at: '2026-03-12T16:00:00Z' }];
  const result = analyse(triple);
  assert.equal(result.counts.travel, 3);
  assert.deepEqual(result.flagged.map(r => r.score), [40, 40, 40]);
  assert.deepEqual(analyse([...triple].reverse()).flagged, result.flagged);
});

test('shared groups count distinct subjects, excluding blank identifiers', () => {
  const data = mini.slice(0, 4);
  assert.equal(analyse(data).counts.group, 4);
  assert.equal(analyse([...data.slice(0, 3), { ...data[3], subject: data[0].subject }]).counts.group, 0);
  assert.equal(analyse(data.map(r => ({ ...r, group: '' }))).counts.group, 0);
});

test('the uniform batch check excludes other schemes, empty IDs, zeros and mixed amounts', () => {
  const data = mini.slice(0, 4);
  const count = input => analyse(input, { batchMin: 4 }).counts.batch;
  assert.equal(count(data), 4);
  for (const change of [{scheme:'PM-KISAN'}, {scheme:'Ration Card'}, {paise:0}, {batch:''}])
    assert.equal(count(data.map(r => ({ ...r, ...change }))), 0);
  for (const change of [{district:'Surat'}, {at:'2026-03-13T08:30:00Z'}, {paise:17601}, {batch:'BAT-0002'}])
    assert.equal(count([{ ...data[0], ...change }, ...data.slice(1)]), 0);
});

test('changing thresholds recalculates the queue without stale matches', () => {
  assert.equal(analyse(rows, { batchMin: 109 }).flagged.length, 168);
  assert.equal(analyse(rows, { batchMin: 108 }).counts.batch, 108);
  assert.equal(analyse(rows, { batchMin: 102 }).counts.batch, 210);
  assert.equal(run.flagged.length, 374);
});

test('weights are configurable positive integers with a fixed total', () => {
  for (const change of [{group: 34}, {groupMin: 2.5}, {hours: 0}, {km: NaN}, {batchMin: 501}, {travel:0,group:75}])
    assert.throws(() => analyse(mini, change));
  assert.equal(analyse(pair, { travel: 60, group: 20, batch: 20 }).flagged[0].score, 60);
});

test('search, scheme, district, rule and review status combine by intersection', () => {
  const checked = new Set(['SN-0001']);
  const filters = { query: '', district: 'Gorakhpur', scheme: 'MGNREGA' };
  const search = extra => engine.filter(run.flagged, { ...filters, ...extra }, checked);
  assert.equal(search({}).length, 112);
  assert.equal(search({status:'pending'}).length, 111);
  assert.equal(search({status:'checked',rule:'travel',query:'  sub-0001 '})[0].id, 'SN-0001');
  assert.equal(search({query:'GRP-0001'}).length, 4);
  assert.equal(search({query:'<script>'}).length, 0);
  assert.equal(search({query:'SN-0211'}).length, 0);
});

test('the report includes every filtered row with the applied settings and decision trail', () => {
  const filtered = engine.filter(run.flagged, { query: '', district: 'Gorakhpur', scheme: 'MGNREGA' }, new Set());
  const report = csv.report(filtered, new Set(['SN-0001']), defaults);
  const lines = report.trim().split('\r\n');
  assert.equal(lines.length, 113);
  assert.match(lines[0], /"review_points","status"/);
  assert.match(lines[1], /"SN-0001".*"100","Checked"/);
  assert.match(lines[1], /"500","24","4","101","40","35","25"$/);
  assert.match(lines[2], /"Pending"/);
  assert.ok(!report.includes(',"PM-KISAN","SUB-'));
});

