// Deterministic rules for a synthetic data review exercise. No model or external service.
(function (root, make) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = make(require('./csv.js'));
  else root.SatyaEngine = make(root.SatyaCSV);
})(globalThis, function (csv) {
  'use strict';
  const rules = [
    { key: 'travel', label: 'Location gap', colour: '#5446d6' },
    { key: 'group', label: 'Shared group', colour: '#13877f' },
    { key: 'batch', label: 'Uniform batch', colour: '#e99837' }
  ];
  const defaults = Object.freeze({ km: 500, hours: 24, groupMin: 4, batchMin: 101,
    travel: 40, group: 35, batch: 25 });
  const bounds = {
    km: [100, 2000], hours: [1, 72], groupMin: [2, 20], batchMin: [2, 500],
    travel: [1, 98], group: [1, 98], batch: [1, 98]
  };

  function validate(config) {
    for (const [name, [min, max]] of Object.entries(bounds)) {
      if (!Number.isInteger(config[name]) || config[name] < min || config[name] > max)
        throw new Error('Choose whole numbers within the displayed limits.');
    }
    if (rules.reduce((sum, rule) => sum + config[rule.key], 0) !== 100)
      throw new Error('The three point values must add up to 100.');
  }

  function distance(a, b) {
    const rad = d => d * Math.PI / 180;
    const [latA, lonA] = a.map(rad);
    const [latB, lonB] = b.map(rad);
    const h = Math.sin((latB - latA) / 2) ** 2 +
      Math.cos(latA) * Math.cos(latB) * Math.sin((lonB - lonA) / 2) ** 2;
    return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, h)));
  }

  function groupBy(rows, key) {
    const groups = new Map();
    for (const row of rows) {
      const value = key(row);
      if (!value) continue;
      if (!groups.has(value)) groups.set(value, []);
      groups.get(value).push(row);
    }
    return groups;
  }

  // These tokens are fictional and low entropy. Hashing illustrates an exact join only.
  async function linkKeys(rows, subtle = globalThis.crypto?.subtle) {
    const ids = [...new Set(rows.map(r => r.subject))];
    const keys = new Map();
    if (!subtle) return { keys, hashed: false };
    const encoder = new TextEncoder();
    for (let start = 0; start < ids.length; start += 128) {
      await Promise.all(ids.slice(start, start + 128).map(async id => {
        const digest = await subtle.digest('SHA-256', encoder.encode('satya-netra/v1|' + id));
        keys.set(id, Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, '0')).join(''));
      }));
    }
    return { keys, hashed: true };
  }

  const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
  function analyse(rows, config = defaults, keys = new Map()) {
    validate(config);
    const records = rows.map(r => ({ ...r, score: 0, matches: [], schemes: [] }));
    const bySubject = groupBy(records, r => keys.get(r.subject) ?? r.subject);
    function match(row, rule, detail) {
      // A middle observation can be in two pairs. Count each rule once per row.
      if (row.matches.some(m => m.key === rule.key)) return;
      const points = config[rule.key];
      row.matches.push({ ...rule, points, detail });
      row.score += points;
    }
    let linked = 0;
    for (const events of bySubject.values()) {
      const schemes = [...new Set(events.map(r => r.scheme))].sort();
      if (schemes.length > 1) linked++;
      events.sort((a, b) => compare(a.at, b.at) || compare(a.id, b.id));
      events.forEach(r => { r.schemes = schemes; });
      for (let i = 1; i < events.length; i++) {
        const a = events[i - 1], b = events[i];
        const hours = (Date.parse(b.at) - Date.parse(a.at)) / 3600000;
        if (hours > config.hours) continue;
        const km = distance(csv.districts[a.district], csv.districts[b.district]);
        if (km <= config.km) continue;
        const seconds = Math.round(hours * 3600);
        const elapsed = hours < 1 ? seconds + (seconds === 1 ? ' second' : ' seconds') :
          +hours.toFixed(2) + (+hours.toFixed(2) === 1 ? ' hour' : ' hours');
        const detail = a.id + ' in ' + a.district + ' and ' + b.id + ' in ' + b.district +
          ' are about ' + Math.round(km).toLocaleString('en-IN') + ' km apart. The observations are ' +
          elapsed + ' apart for ' + a.subject + '.';
        match(a, rules[0], detail);
        match(b, rules[0], detail);
      }
    }

    for (const [token, events] of groupBy(records, r => r.group)) {
      const count = new Set(events.map(r => r.subject)).size;
      if (count < config.groupMin) continue;
      const detail = token + ' contains ' + count + ' distinct subject IDs in ' + events.length + ' records.';
      for (const row of events) match(row, rules[1], detail);
    }

    const batches = groupBy(records, r => r.scheme === 'MGNREGA' && r.batch &&
      [r.district, r.at.slice(0, 10), r.batch].join('|'));
    for (const events of batches.values()) {
      const first = events[0];
      if (events.length < config.batchMin || first.paise === 0 ||
          events.some(r => r.paise !== first.paise)) continue;
      const detail = 'All ' + events.length + ' entries in ' + first.batch + ' for ' + first.district +
        ' on ' + first.at.slice(0, 10) + ' show the same amount of INR ' + (first.paise / 100).toFixed(2) + '.';
      for (const row of events) match(row, rules[2], detail);
    }
    const flagged = records.filter(r => r.score).sort((a, b) => b.score - a.score || compare(a.id, b.id));
    const counts = Object.fromEntries(rules.map(rule =>
      [rule.key, flagged.filter(r => r.matches.some(m => m.key === rule.key)).length]));
    const districts = [...groupBy(records, r => r.district)].map(([name, all]) => {
      const selected = all.filter(r => r.score);
      const cells = csv.schemes.map(s => selected.filter(r => r.scheme === s).length);
      return { name, total: all.length, count: selected.length, cells };
    }).sort((a, b) => b.count - a.count || compare(a.name, b.name));
    return { records, flagged, counts, linked, districts, subjects: bySubject.size };
  }

  function filter(records, filters, checked) {
    const q = filters.query.trim().toLowerCase();
    return records.filter(r =>
      (!filters.scheme || r.scheme === filters.scheme) &&
      (!filters.district || r.district === filters.district) &&
      (!filters.rule || r.matches.some(m => m.key === filters.rule)) &&
      (!filters.status || checked.has(r.id) === (filters.status === 'checked')) &&
      (!q || [r.id, r.subject, r.group, r.batch, r.district].some(x => x.toLowerCase().includes(q)))
    );
  }
  return { rules, bounds, defaults, validate, distance, linkKeys, analyse, filter };
});
