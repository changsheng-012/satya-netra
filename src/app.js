(function (csv, engine, sample) {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const view = $('#view'), dialog = $('#panel'), panel = $('#panel-body');
  const titles = { overview: 'Audit overview', queue: 'Review queue', districts: 'District breakdown', method: 'How it works' };
  const limit = 12;
  const numeric = n => n.toLocaleString('en-IN');
  const percent = (n, total) => total ? +(100 * n / total).toFixed(1) + '%' : '0%';
  const icon = name => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const checked = new Set();
  const blankFilters = () => ({ scheme: '', district: '', rule: '', status: '', query: '' });
  let filters = blankFilters(), config = engine.defaults, page = 1, noticeTimer;
  let rows, links, data, custom = false, loading = false;
  const route = () => Object.hasOwn(titles, location.hash.slice(1)) ? location.hash.slice(1) : 'overview';
  const selected = () => engine.filter(data.flagged, filters, checked);

  // Dynamic markup uses only validated schema values, numbers and constant labels.
  // Search strings and file errors use DOM properties directly.
  function notify(message) {
    const box = $('#notice');
    box.textContent = message;
    box.hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { box.hidden = true; }, 3600);
  }

  function openPanel(title, content) {
    $('#panel-title').textContent = title;
    panel.innerHTML = content;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
  }

  function goQueue(values = {}) {
    filters = { ...blankFilters(), ...values };
    page = 1;
    if (route() !== 'queue') location.hash = 'queue';
    else render();
  }

  function makeCard(label, n, caption, image, tone, target) {
    const contents = `<span class="metric-name">${label}</span><span class="tile ${tone}">${icon(image)}</span>
      <strong>${numeric(n)}</strong><span class="caption">${caption}</span>`;
    return target ? `<button class="card metric" data-action="${target}">${contents}</button>` :
      `<div class="card metric">${contents}</div>`;
  }

  function overview() {
    const total = rows.length, n = data.flagged.length;
    const schemes = new Set(rows.map(r => r.scheme)).size;
    const top = data.districts[0].count || 1;
    const bars = data.districts.map(d => `
      <button class="bar" data-action="district" data-district="${d.name}" ${!d.count ? 'disabled' : ''}
        aria-label="${d.name}, ${d.count} flagged records">
        <span>${d.name}</span><span class="rail"><span style="width:${100 * d.count / top}%"></span></span>
        <b>${numeric(d.count)}</b>
      </button>`).join('');
    const totalMatches = Object.values(data.counts).reduce((sum, n) => sum + n, 0);
    let offset = 0;
    const slices = engine.rules.map(rule => {
      const size = 100 * data.counts[rule.key] / (totalMatches || 1);
      const gap = totalMatches === data.counts[rule.key] ? 0 : Math.min(size / 5, 0.8);
      const arc = `<circle cx="60" cy="60" r="50" pathLength="100" stroke="${rule.colour}"
        stroke-dasharray="${size - gap} ${100 - size + gap}" stroke-dashoffset="${-offset - gap / 2}"/>`;
      offset += size;
      return size ? arc : '';
    }).join('');
    const legend = engine.rules.map(rule => `<button class="legend" data-action="rule" data-rule="${rule.key}"
        ${!data.counts[rule.key] ? 'disabled' : ''}><span class="swatch" style="background:${rule.colour}"></span>
        <span>${rule.label}</span><b>${numeric(data.counts[rule.key])}</b>${icon('next')}</button>`).join('');
    return `<section aria-label="Summary" class="metrics">
        ${makeCard('Records scanned', total, 'Across ' + schemes + (schemes === 1 ? ' scheme' : ' schemes'), 'db', 'violet')}
        ${makeCard('Flagged records', n, percent(n, total) + ' of all records', 'flag', 'orange', 'queue')}
        ${makeCard('Linked subjects', data.linked, 'In multiple schemes', 'link', 'blue')}
        ${makeCard('Checked', checked.size, numeric(n - checked.size) + ' pending review', 'check', 'teal', 'checked')}
      </section>
      <div class="charts">
        <section class="card chart">
          <div class="section-head"><h2>Flags by district</h2><a href="#districts" class="action">View districts ${icon('arrow')}</a></div>
          <p>Unique flagged records in each district</p>
          <div class="bars">${bars}</div>
        </section>
        <section class="card chart">
          <div class="section-head"><h2>Rule matches</h2><button class="action" data-action="settings">${icon('gear')} Adjust rules</button></div>
          <p>One record can match several rules.</p>
          <div class="distribution">
            <div class="ring">
              <svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="50" stroke="#eceef5"/>${slices}</svg>
              <div><b>${numeric(totalMatches)}</b><span>matches</span></div>
            </div>
            <div class="legend-list">${legend}</div>
          </div>
        </section>
      </div>
      <section class="card records">
        <div class="section-head"><h2>Highest priority</h2><button class="action" data-action="queue">View full queue ${icon('arrow')}</button></div>
        ${table(data.flagged.slice(0, 5))}
      </section>`;
  }

  function tags(row) {
    return row.matches.map(m => `<span class="tag ${m.key}">${m.label}</span>`).join('');
  }
  function status(row) {
    return checked.has(row.id) ? `<span class="status done">${icon('check')}Checked</span>` :
      `<span class="status">${icon('clock')}Pending</span>`;
  }
  function table(records) {
    if (!records.length) return `<div class="empty"><h3>${data.flagged.length ? 'No records match these filters' : 'No records matched the rules'}</h3>
      <button data-action="${data.flagged.length ? 'clear' : 'settings'}">${data.flagged.length ? 'Clear filters' : 'Adjust rules'}</button></div>`;
    return `<table class="results">
      <thead><tr><th>Record ID</th><th>Scheme</th><th>District</th><th>Rule matches</th><th>Points ↓</th><th>Status</th><th aria-label="Open"></th></tr></thead>
      <tbody>${records.map(row => `<tr data-id="${row.id}">
        <td><button class="record-link" data-action="detail" data-id="${row.id}" aria-label="Review ${row.id}">${row.id}</button></td>
        <td>${row.scheme}</td><td>${row.district}</td><td><div class="tags">${tags(row)}</div></td>
        <td class="points">${row.score}<span>/100</span></td><td>${status(row)}</td><td>${icon('next')}</td>
      </tr>`).join('')}</tbody></table>`;
  }

  function dropdown(name, label, choices) {
    return `<select data-key="${name}" aria-label="${label}"><option value="">${label}</option>
      ${choices.map(([key, value]) => `<option value="${key}" ${filters[name] === key ? 'selected' : ''}>${value}</option>`).join('')}</select>`;
  }
  function queue() {
    return `<section class="card records">
      <div class="filters">
        <label class="search">${icon('search')}<input id="query" type="search" placeholder="Search ID or district" aria-label="Search ID or district" maxlength="80"></label>
        ${dropdown('scheme', 'All schemes', csv.schemes.map(s => [s,s]))}
        ${dropdown('district', 'All districts', data.districts.map(d => [d.name, d.name]))}
        ${dropdown('rule', 'All rules', engine.rules.map(r => [r.key, r.label]))}
        ${dropdown('status', 'All statuses', [['pending','Pending'], ['checked','Checked']])}
        <button class="action" data-action="clear">Clear</button>
      </div>
      <div id="queue-rows"></div>
    </section>`;
  }

  function renderRows() {
    const records = selected();
    const pages = Math.ceil(records.length / limit);
    page = Math.max(1, Math.min(page, pages));
    const start = (page - 1) * limit;
    const end = Math.min(start + limit, records.length);
    const visible = start + 1 === end ? numeric(end) : numeric(start + 1) + '–' + numeric(end);
    $('#queue-rows').innerHTML = table(records.slice(start, start + limit)) +
      (records.length ? `<div class="pager">
        <span>${records.length === 1 ? '1 record' : visible + ' of ' + numeric(records.length) + ' records'}</span>
        <div><button data-action="prev" ${page <= 1 ? 'disabled' : ''}>Previous</button>
        <button data-action="next" ${page >= pages ? 'disabled' : ''}>Next</button></div>
      </div>` : '');
    $('#subtitle').textContent = numeric(records.length) + ' of ' + numeric(data.flagged.length) + ' flagged records · Sorted by review points';
    $('#export').disabled = !records.length;
  }

  function districts() {
    const max = Math.max(1, ...data.districts.flatMap(d => d.cells));
    return `<section class="card matrix">
      <h2>Flagged records by scheme</h2>
      <p>Choose a count to open its review queue. Darker cells show larger counts.</p>
      <div class="matrix-wrap" tabindex="0" role="region" aria-label="Flagged records per district and scheme">
        <table><thead><tr><th>District</th>${csv.schemes.map(s => `<th>${s}</th>`).join('')}<th>Flagged</th><th>Scanned</th><th>Flag rate</th></tr></thead>
          <tbody>${data.districts.map(d => `<tr><th scope="row">${d.name}</th>
            ${d.cells.map((n,i) => {
              const strength = Math.sqrt(n / max);
              return `<td><button data-action="district" data-scheme="${csv.schemes[i]}" data-district="${d.name}"
                aria-label="${d.name} ${csv.schemes[i]}, ${n} flagged" ${!n ? 'disabled' : ''}
                style="background:rgba(79,65,200,${n ? 0.08 + 0.9 * strength : 0.025});color:${strength > 0.62 ? '#fff' : '#302861'}">${numeric(n)}</button></td>`;
            }).join('')}
            <td><button class="action" data-action="district" data-district="${d.name}" ${!d.count ? 'disabled' : ''}>${numeric(d.count)}</button></td>
            <td>${numeric(d.total)}</td><td>${percent(d.count, d.total)}</td></tr>`).join('')}</tbody>
        </table>
      </div>
    </section>`;
  }

  function descriptions() {
    return {
      travel: `Two consecutive observations of a subject are more than ${config.km} km apart within ${config.hours} h. Both records enter the queue. Distances use the Haversine formula and illustrative district centres.`,
      group: `At least ${config.groupMin} different subject IDs share a fictional group token. Repeated observations of the same subject count once. A shared group can be legitimate.`,
      batch: `At least ${config.batchMin} MGNREGA rows in one district, UTC day and batch have the same positive amount. Standard rates could explain this pattern.`
    };
  }

  function method() {
    const explanation = descriptions();
    return `<div class="explain">
      <section class="card"><div class="section-head"><h2>Review rules</h2><button class="action" data-action="settings">${icon('gear')} Adjust rules</button></div>
        <p>Each match adds its points once per record. A higher total moves a record up the queue. Points measure review priority only.</p>
        ${engine.rules.map(r => `<div class="rule-note"><h3><span class="swatch" style="background:${r.colour}"></span>${r.label}<b>+${config[r.key]} pts</b></h3>
          <p>${explanation[r.key]}</p></div>`).join('')}
      </section>
      <aside class="card">
        <h2>From CSV to review</h2>
        <h3>1. Validate</h3><p>Load a synthetic sample. Each row needs a unique record ID, a mock subject token, a scheme, a district, a UTC timestamp and an amount. Group and batch IDs are optional.</p>
        <h3>2. Link observations</h3><p>${links.hashed ? 'Web Crypto computes SHA-256 digests of synthetic subject tokens for exact matching.' : 'Web Crypto is unavailable here. The demo joins synthetic subject tokens directly.'}
          ${numeric(data.linked)} of ${numeric(data.subjects)} subjects appear in multiple schemes. This overlap adds zero points.</p>
        <h3>3. Check the evidence</h3><p>Open a queue entry, read the reasons and mark it checked. Export the filtered report to keep a copy. No record establishes wrongdoing or determines eligibility.</p>
        <button data-action="sample">${icon('down')} Sample CSV</button>
      </aside>
    </div>`;
  }

  function detail(id) {
    const r = data.flagged.find(row => row.id === id);
    if (!r) return;
    const next = checked.has(id) ? 'Reopen record' : 'Mark as checked';
    openPanel('Record ' + r.id, `<div class="dialog-content">
      <div class="record-summary"><div><strong>${r.score}</strong> / 100 review points</div>${status(r)}</div>
      <dl>
        <div><dt>Scheme</dt><dd>${r.scheme}</dd></div><div><dt>District</dt><dd>${r.district}</dd></div>
        <div><dt>Subject ID</dt><dd>${r.subject}</dd></div><div><dt>Observed at (UTC)</dt><dd>${r.at.slice(0, 19).replace('T', ' ')}</dd></div>
        <div><dt>Amount</dt><dd>₹${(r.paise / 100).toLocaleString('en-IN', {minimumFractionDigits: 2})}</dd></div>
        <div><dt>Schemes for this ID</dt><dd>${r.schemes.join(' · ')}</dd></div>
      </dl>
      <h3>Why it entered the queue</h3>
      ${r.matches.map(m => `<section class="rule-note"><h3><span class="swatch" style="background:${m.colour}"></span>${m.label}<b>+${m.points} pts</b></h3>
      <p>${m.detail}</p></section>`).join('')}
      <p class="note">Checking a record only marks the review as complete. The rules do not determine fraud or eligibility.</p></div>
      <div class="dialog-foot"><button data-action="close">Close</button><button class="primary" data-action="toggle" data-id="${id}">${icon('check')}${next}</button></div>`);
  }

  function settings() {
    const fields = { km: 'Distance above (km)', hours: 'Within (hours)', groupMin: 'Minimum subjects', batchMin: 'Minimum batch rows' };
    const input = (key, label) => {
      const [lo, hi] = engine.bounds[key];
      return `<label>${label}<input name="${key}" type="number" min="${lo}" max="${hi}" value="${config[key]}" required><small>${lo}–${hi}</small></label>`;
    };
    openPanel('Adjust rules', `<form id="rules-form">
      <div class="dialog-content"><h3>Thresholds</h3>
      <div class="numbers">${Object.entries(fields).map(([key, label]) => input(key, label)).join('')}</div>
      <h3>Points per match</h3>
      <div class="numbers weights">${engine.rules.map(r => input(r.key, r.label)).join('')}</div>
      <p id="total" aria-live="polite"></p>
      <p class="note">Changing a rule recalculates the full dataset and resets the review status and filters.${checked.size ? ' Export the report first to keep your progress.' : ''}</p>
      </div>
      <div class="dialog-foot"><button data-action="defaults" type="button">Restore defaults</button>
        <button class="primary" type="submit">Apply rules</button></div>
      </form>`);
    showTotal();
  }
  function formValues() {
    return Object.fromEntries([...new FormData($('#rules-form'))].map(([key, value]) => [key, Number(value)]));
  }
  function showTotal() {
    const values = formValues();
    const sum = engine.rules.reduce((n, r) => n + values[r.key], 0);
    $('#total').textContent = 'Total ' + sum + ' / 100 points' + (sum !== 100 ? ' · Values must add up to 100.' : '');
    $('#total').classList.toggle('error', sum !== 100);
    $('#rules-form [type=submit]').disabled = sum !== 100;
  }

  function importPanel() {
    openPanel('Import synthetic CSV', `<div class="dialog-content">
      <p>Use fictional data only. The file stays in this tab. Leave out names, government IDs and personal information.</p>
      <div class="file-picker"><label for="upload">Select a CSV file</label>
        <input id="upload" type="file" accept=".csv,text/csv"><small>Up to 10,000 rows and 2 MiB</small></div>
      <button class="action" data-action="sample">${icon('down')} Download sample CSV</button>
      <details><summary>Format and supported districts</summary>
        <p>Use the sample column order. Keep the SN-, SUB-, GRP- and BAT- prefixes followed by four to six digits. Only group and batch can be empty. Use UTC timestamps and rupee amounts with at most two decimal places.</p>
        <p>${Object.keys(csv.districts).join(', ')}.</p>
      </details>
      <p class="note">Importing a valid file replaces the dataset and clears review progress. Current rule settings stay in effect.</p>
      <p id="file-error" class="error" role="alert"></p></div>
      <div class="dialog-foot">
        ${custom ? '<button data-action="restore">Restore demo</button>' : '<button data-action="close">Cancel</button>'}
        <button data-action="load" class="primary" disabled>Import records</button>
      </div>`);
  }

  // Compute the entire replacement before changing the active session.
  async function replaceSource(file) {
    if (loading) return;
    loading = true;
    if (dialog.open) {
      $('#file-error').textContent = 'Reading records…';
      dialog.querySelectorAll('button,input').forEach(b => b.disabled = true);
    }
    try {
      if (file && (!/\.csv$/i.test(file.name) || file.size > csv.maxBytes))
        throw new Error('Choose a .csv file of 2 MiB or less.');
      const replacement = csv.read(file ? await file.text() : sample.generate());
      const newLinks = await engine.linkKeys(replacement).catch(() => engine.linkKeys(replacement, null));
      const result = engine.analyse(replacement, config, newLinks.keys);
      rows = replacement;
      links = newLinks;
      data = result;
      custom = Boolean(file);
      checked.clear();
      filters = blankFilters();
      page = 1;
      if (dialog.open) {
        dialog.close();
        notify(custom ? 'Imported ' + numeric(rows.length) + ' synthetic records.' : 'Demo data restored.');
        if (route() !== 'overview') location.hash = 'overview';
      }
      render();
    } catch (err) {
      if (dialog.open) {
        dialog.querySelectorAll('button,input').forEach(b => b.disabled = false);
        $('[data-action="load"]').disabled = !$('#upload').files.length;
        $('#file-error').textContent = err.message;
      } else $('#subtitle').textContent = 'Unable to start the demo. ' + err.message;
    } finally { loading = false; }
  }

  function download(name, contents) {
    const url = URL.createObjectURL(new Blob(['\uFEFF', contents], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = name;
    (dialog.open ? dialog : document.body).appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  function render() {
    if (!data) return;
    const name = route();
    document.querySelectorAll('nav a').forEach(a => {
      if (a.hash === '#' + name) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    $('#source-label').textContent = custom ? 'Imported sample' : 'Synthetic data';
    $('#title').textContent = titles[name];
    document.title = 'Satya Netra · ' + titles[name];
    $('#actions').hidden = false;
    $('#export').disabled = !data.flagged.length;
    $('#export span').textContent = name === 'queue' ? 'Export results' : 'Export CSV';
    $('#export').title = name === 'queue' ? 'Export every filtered row, across all pages' : 'Export all flagged records';
    const dates = rows.map(r => r.at).sort();
    const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
    const range = date.formatRange(new Date(dates[0]), new Date(dates[dates.length - 1]));
    $('#subtitle').textContent = {
      overview: range + '  ·  ' + data.districts.length + (data.districts.length === 1 ? ' district' : ' districts') +
        (config === engine.defaults ? '' : '  ·  Custom rules'),
      districts: numeric(data.flagged.length) + ' flagged records out of ' + numeric(rows.length) + ' scanned',
      method: 'A local simulation using fictional records from three welfare schemes.'
    }[name] || '';
    view.innerHTML = ({ overview, queue, districts, method })[name]();
    if (name === 'queue') {
      $('#query').value = filters.query;
      renderRows();
    }
  }

  document.addEventListener('click', event => {
    const button = event.target.closest('[data-action]');
    if (loading) return;
    if (!button) {
      const row = event.target.closest('tr[data-id]');
      if (row) detail(row.dataset.id);
      return;
    }
    const { action, id, district, scheme, rule } = button.dataset;
    switch (action) {
      case 'queue': case 'clear': goQueue(); break;
      case 'checked': goQueue({ status: 'checked' }); break;
      case 'rule': goQueue({ rule }); break;
      case 'district': goQueue({ district, scheme: scheme || '' }); break;
      case 'close': dialog.close(); break;
      case 'detail': detail(id); break;
      case 'toggle': {
        if (checked.has(id)) checked.delete(id);
        else checked.add(id);
        dialog.close();
        render();
        const focus = Array.from(document.querySelectorAll('.record-link')).find(b => b.dataset.id === id);
        (focus || $('#query') || $('#main')).focus({ preventScroll: true });
        notify(id + (checked.has(id) ? ' marked as checked.' : ' reopened.'));
        break;
      }
      case 'next': case 'prev':
        page += action === 'next' ? 1 : -1;
        renderRows();
        $('#query').focus({ preventScroll: true });
        window.scrollTo(0, 0);
        break;
      case 'settings': settings(); break;
      case 'defaults':
        for (const [key, value] of Object.entries(engine.defaults))
          $('#rules-form').elements.namedItem(key).value = value;
        showTotal();
        break;
      case 'export': {
        const matches = route() === 'queue' ? selected() : data.flagged;
        if (matches.length) download('satya-netra-review.csv', csv.report(matches, checked, config));
        break;
      }
      case 'import': importPanel(); break;
      case 'sample': download('satya-netra-sample.csv', sample.generate()); break;
      case 'restore': replaceSource(); break;
      case 'load': if ($('#upload').files[0]) replaceSource($('#upload').files[0]); break;
    }
  });

  view.addEventListener('input', e => {
    if (e.target.id !== 'query') return;
    filters.query = e.target.value;
    page = 1;
    renderRows();
  });
  view.addEventListener('change', e => {
    if (!e.target.dataset.key) return;
    filters[e.target.dataset.key] = e.target.value;
    page = 1;
    renderRows();
  });
  panel.addEventListener('change', e => {
    if (e.target.id === 'upload') {
      $('[data-action="load"]').disabled = !e.target.files.length;
      $('#file-error').textContent = '';
    }
  });
  panel.addEventListener('input', e => { if (e.target.form?.id === 'rules-form') showTotal(); });
  panel.addEventListener('submit', e => {
    e.preventDefault();
    const values = formValues();
    engine.validate(values);
    dialog.close();
    if (Object.keys(values).every(k => values[k] === config[k])) return;
    config = Object.keys(values).every(k => values[k] === engine.defaults[k]) ? engine.defaults : values;
    data = engine.analyse(rows, config, links.keys);
    checked.clear();
    filters = blankFilters();
    page = 1;
    render();
    notify(numeric(data.flagged.length) + ' records matched the updated rules.');
  });
  dialog.addEventListener('cancel', e => { if (loading) e.preventDefault(); });
  dialog.addEventListener('close', () => { if (!dialog.open) panel.innerHTML = ''; });
  document.querySelector('.skip').addEventListener('click', event => {
    event.preventDefault();
    $('#main').focus();
  });
  window.addEventListener('hashchange', () => {
    if (dialog.open && !loading) dialog.close();
    render();
    window.scrollTo(0, 0);
  });
  replaceSource();
})(SatyaCSV, SatyaEngine, SatyaSample);
