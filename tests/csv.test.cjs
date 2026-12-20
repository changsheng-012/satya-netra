'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const csv = require('../src/csv.js');
const sample = require('../src/sample.js');
const header = csv.fields.join(',');
const row = ['SN-0001', 'MGNREGA', 'SUB-0001', 'Gorakhpur', '2026-03-12T08:30:00Z', '', '', '176.25'];
const file = (cells = row) => header + '\n' + cells.join(',');
const replace = (i, value) => file(row.map((x, n) => n === i ? value : x));

test('a generated CSV round-trips without data loss', () => {
  const text = sample.generate();
  assert.equal(csv.encode([csv.fields, ...csv.read(text).map(csv.sourceRow)]), text);
});

test('BOM, quoted cells, CRLF, LF and integer paise are supported', () => {
  const quoted = '\uFEFF' + csv.encode([csv.fields, row]);
  assert.deepEqual(csv.read(quoted), csv.read(file()));
  assert.equal(csv.read(file())[0].paise, 17625);
  assert.equal(csv.read(replace(7, '0.1'))[0].paise, 10);
  assert.equal(csv.read(replace(7, '0.29'))[0].paise, 29);
});

test('absent, extra, repeated and out-of-order columns fail before processing', () => {
  for (const wrong of ['', header, file().replace('record_id,scheme', 'scheme,record_id'),
    file().replace('amount_inr', 'district'), file() + ',extra', file(row.slice(1))])
    assert.throws(() => csv.read(wrong));
});

test('duplicate record IDs and malformed quotes give line numbers', () => {
  assert.throws(() => csv.read(file() + '\n' + row.join(',')), /Line 3/);
  assert.throws(() => csv.read(replace(0, '"SN-0001')), /line 2/i);
  assert.throws(() => csv.read(replace(0, '"SN-0001"x')), /line 2/i);
  assert.throws(() => csv.read(replace(0, 'SN-"0001')), /line 2/i);
});

test('unrecognised tokens, schemes, districts, HTML and formulas are rejected', () => {
  for (const [i, value] of [[0, 'SN-1'], [0, '123456789012'], [1, 'Other'], [2, '<img>'], [3, 'constructor'],
    [3, '__proto__'], [4, 'today'], [5, 'GRP-A1'], [6, '=2+2'], [7, '-10']])
    assert.throws(() => csv.read(replace(i, value)), /Line 2/);
});

test('dates use real UTC calendar values with second precision', () => {
  for (const time of ['2026-02-29T09:00:00Z','2026-01-02T24:00:00Z','2026-03-12T08:30:00','2026-04-31T00:00:00Z'])
    assert.throws(() => csv.read(replace(4, time)), /UTC/);
  assert.equal(csv.read(replace(4, '2028-02-29T00:00:00Z')).length, 1);
});

test('blank, ambiguous, excessive and non-finite amounts are rejected', () => {
  for (const amount of ['', '02.00', '10000000', 'NaN', 'Infinity', '1e5', '0.001', '₹90', '"1,500"'])
    assert.throws(() => csv.read(replace(7, amount)), /amount/);
});

test('CSV limits are applied to bytes, line length and record count', () => {
  assert.throws(() => csv.read('x'.repeat(csv.maxBytes + 1)), /MiB/);
  assert.throws(() => csv.read(header + '\n' + 'x'.repeat(513)), /too long/);
  const full = Array.from({ length: csv.maxRows }, (_, i) =>
    [ 'SN-' + String(i + 1).padStart(4, '0'), ...row.slice(1) ].join(','));
  const large = header + '\n' + full.join('\n');
  assert.equal(csv.read(large).length, csv.maxRows);
  assert.throws(() => csv.read(large + '\n' + row.join(',')), /10,000/);
});

test('CSV writer escapes double quotes and neutralises formula prefixes', () => {
  assert.equal(csv.encode([['A, B', 'x"y', '=1+1', ' +1', '@foo', '-42']]),
    '"A, B","x""y","\'=1+1","\' +1","\'@foo","\'-42"\r\n');
});
