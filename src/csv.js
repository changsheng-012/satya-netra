// All user-supplied fields pass through a closed, synthetic-only schema.
(function (root, make) {
  'use strict';
  const api = make();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SatyaCSV = api;
})(globalThis, function () {
  'use strict';

  const districts = {
    Gorakhpur: [26.76, 83.37], Kozhikode: [11.26, 75.78],
    Indore: [22.72, 75.86], Jaipur: [26.91, 75.79],
    Patna: [25.59, 85.14], Surat: [21.17, 72.83],
    Nagpur: [21.15, 79.09], Ranchi: [23.34, 85.31]
  };
  const schemes = ['MGNREGA', 'PM-KISAN', 'Ration Card'];
  const fields = ['record_id', 'scheme', 'subject_id', 'district', 'observed_at',
    'group_id', 'batch_id', 'amount_inr'];
  const maxBytes = 2 * 1024 * 1024;
  const maxRows = 10000;

  // A cell in this format can never contain a line break. Fail early on oversized lines.
  function splitLine(line, number) {
    const cells = [];
    let cell = '', quoted = false, ended = false;
    if (line.length > 512) throw new Error('Line ' + number + ' is too long.');
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (quoted) {
        if (ch !== '"') cell += ch;
        else if (line[i + 1] === '"') { cell += '"'; i++; }
        else { quoted = false; ended = true; }
      } else if (ch === ',') {
        cells.push(cell.trim());
        cell = ''; ended = false;
      } else if (ch === '"' && !cell && !ended) quoted = true;
      else if (ch === '"' || ended) throw new Error('Check quotes on line ' + number + '.');
      else cell += ch;
    }
    if (quoted) throw new Error('Unclosed quote on line ' + number + '.');
    cells.push(cell.trim());
    return cells;
  }

  function read(text) {
    if (typeof text !== 'string' || new TextEncoder().encode(text).length > maxBytes)
      throw new Error('Choose a CSV of 2 MiB or less.');
    const lines = text.replace(/^\uFEFF/, '').replace(/[\r\n]+$/, '').split(/\r\n|\n|\r/);
    const header = splitLine(lines[0], 1);
    if (header.length !== fields.length || fields.some((f, i) => header[i] !== f))
      throw new Error('Expected the eight sample columns in their original order. Download the sample CSV to check the header.');
    if (lines.length < 2 || lines.length > maxRows + 1)
      throw new Error('Include 1 to 10,000 data rows.');
    const seen = new Set();
    return lines.slice(1).map((line, i) => {
      const lineNo = i + 2;
      const values = splitLine(line, lineNo);
      const validate = (valid, msg) => {
        if (!valid) throw new Error('Line ' + lineNo + ' — ' + msg);
      };
      validate(values.length === fields.length, 'expected eight columns.');
      const [id, scheme, subject, district, at, group, batch, amount] = values;
      validate(/^SN-\d{4,6}$/.test(id), 'use record_id like SN-0001.');
      validate(!seen.has(id), 'record_id must be unique.');
      seen.add(id);
      validate(schemes.includes(scheme), 'use MGNREGA, PM-KISAN or Ration Card.');
      validate(/^SUB-\d{4,6}$/.test(subject), 'use a synthetic subject_id like SUB-0001.');
      validate(Object.hasOwn(districts, district), 'use a district in the sample catalogue.');
      validate(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(at) && Number.isFinite(Date.parse(at)) &&
        new Date(at).toISOString() === at.replace('Z', '.000Z'), 'use a valid UTC time like 2026-03-12T08:30:00Z.');
      validate(!group || /^GRP-\d{4,6}$/.test(group), 'use GRP-0001 format or leave group_id empty.');
      validate(!batch || /^BAT-\d{4,6}$/.test(batch), 'use BAT-0001 format or leave batch_id empty.');
      validate(/^(0|[1-9]\d{0,6})(\.\d{1,2})?$/.test(amount), 'enter a non-negative amount with up to two decimal places.');
      const [whole, fraction = ''] = amount.split('.');
      return { id, scheme, subject, district, at, group, batch,
        paise: Number(whole) * 100 + Number(fraction.padEnd(2, '0')) };
    });
  }

  function encode(rows) {
    return rows.map(row => row.map(value => {
      let cell = String(value ?? '');
      if (/^\s*[=+\-@]/.test(cell)) cell = "'" + cell;
      return '"' + cell.replace(/"/g, '""') + '"';
    }).join(',')).join('\r\n') + '\r\n';
  }

  function sourceRow(r) {
    return [r.id, r.scheme, r.subject, r.district, r.at, r.group, r.batch, (r.paise / 100).toFixed(2)];
  }

  function report(records, checked, config) {
    const settings = ['distance_km', 'hours', 'group_min', 'batch_min', 'travel_points', 'group_points', 'batch_points'];
    return encode([
      [...fields, 'review_points', 'status', 'linked_schemes', 'rule_matches', 'evidence', ...settings],
      ...records.map(r => [
        ...sourceRow(r), r.score, checked.has(r.id) ? 'Checked' : 'Pending', r.schemes.join(' | '),
        r.matches.map(m => m.label).join(' | '), r.matches.map(m => m.detail).join(' | '),
        config.km, config.hours, config.groupMin, config.batchMin, config.travel, config.group, config.batch
      ])
    ]);
  }
  return { fields, schemes, districts, maxBytes, maxRows, read, encode, sourceRow, report };
});
