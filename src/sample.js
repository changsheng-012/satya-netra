// A fixed fixture. Generated in memory so the dashboard also runs from a file URL.
(function (root, make) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = make(require('./csv.js'));
  else root.SatyaSample = make(root.SatyaCSV);
})(globalThis, function (csv) {
  'use strict';
  const id = (prefix, n) => prefix + '-' + String(n).padStart(4, '0');
  const cities = Object.keys(csv.districts);
  const day = n => '2026-03-' + String(n).padStart(2, '0') + 'T08:30:00Z';

  function generate() {
    const rows = Array.from({ length: 2400 }, (_, i) => ({
      id: id('SN', i + 1), scheme: csv.schemes[i % 3], subject: id('SUB', i + 1),
      district: cities[(i * 3 + Math.floor(i / 17)) % cities.length], at: day(i % 31 + 1),
      group: '', batch: '', paise: [175 + (i * 13 % 95), 2000, 0][i % 3] * 100
    }));

    // Two equal-amount batches, just above the default threshold.
    for (let i = 0; i < 210; i++) {
      const first = i < 108;
      Object.assign(rows[i], { scheme: 'MGNREGA', district: first ? 'Gorakhpur' : 'Patna',
        at: day(first ? 12 : 19), batch: id('BAT', first ? 1 : 2), paise: first ? 17600 : 23500 });
    }
    // Four common group members overlap with the first batch. The first record
    // also pairs with SN-0211, so one record visibly matches all three rules.
    for (let i = 0; i < 4; i++) rows[i].group = id('GRP', 1);
    Object.assign(rows[210], { subject: rows[0].subject, scheme: 'PM-KISAN', paise: 200000,
      district: 'Kozhikode', at: '2026-03-12T13:00:00Z' });
    for (let i = 0; i < 30; i++) {
      const a = rows[211 + i * 2], b = rows[212 + i * 2];
      a.district = ['Jaipur', 'Ranchi', 'Nagpur', 'Indore'][i % 4];
      b.district = ['Ranchi', 'Surat', 'Kozhikode', 'Patna'][i % 4];
      b.subject = a.subject;
      b.at = a.at.slice(0, 11) + String(10 + (i % 12)) + ':30:00Z';
    }
    let cursor = 271;
    for (let n = 2; n <= 18; n++) {
      const district = ['Jaipur', 'Indore', 'Surat', 'Jaipur', 'Kozhikode', 'Nagpur', 'Gorakhpur'][n % 7];
      for (let i = 0; i < 4 + n % 5; i++) {
        Object.assign(rows[cursor++], { group: id('GRP', n), district });
      }
    }

    // Matching a token in a second scheme is deliberately a negative control.
    for (let i = 400; i < 560; i += 2) {
      rows[i + 1].subject = rows[i].subject;
      rows[i + 1].district = rows[i].district;
    }
    // A varied batch and a smaller group exercise the other negative cases.
    for (let i = 600; i < 720; i++) {
      Object.assign(rows[i], { scheme: 'MGNREGA', district: 'Indore', batch: id('BAT', 3),
        at: day(20), paise: 20000 + i % 7 * 100 });
    }
    for (let i = 720; i < 723; i++) rows[i].group = id('GRP', 19);
    return csv.encode([csv.fields, ...rows.map(csv.sourceRow)]);
  }
  return { generate };
});
