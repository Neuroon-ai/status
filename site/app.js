'use strict';

// Builds the page from data.json; all logic lives in status-model.js.
(function () {
  const M = window.StatusModel;
  const $ = (id) => document.getElementById(id);
  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  const ICON = {
    up: '<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#10B981" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M7.5 12.5l3 3 6-6.5"/></svg>',
    degraded: '<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#FBBF24" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/></svg>',
    down: '<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#F87171" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9 9l6 6M15 9l-6 6"/></svg>',
  };

  function renderCurrent(open) {
    $('current').hidden = open.length === 0;
    $('current-list').replaceChildren(...open.map((item) => {
      const row = el('div', 'incident');
      const text = el('div');
      text.append(el('p', 'incident-title', item.title), el('p', 'muted', `${item.serviceName} · desde las ${item.startedTime}`));
      row.append(text, el('span', 'tag tag--live', 'En curso'));
      return row;
    }));
  }

  function renderService(s) {
    const kind = { up: 'up', degraded: 'degraded', down: 'down' }[s.status] || 'none';
    const names = el('div');
    names.append(el('p', 'service-name', s.name), el('p', 'service-desc', s.description));
    const state = el('span', `state state--${kind}`);
    state.append(el('i', 'dot'), s.statusLabel);
    const head = el('div', 'service-head');
    head.append(names, state);
    const days = el('ol', 'days');
    days.setAttribute('aria-label', 'Últimos 90 días');
    days.append(...s.days.map((day) => {
      const bar = el('li', `day day--${day.color}`);
      bar.title = day.label;
      bar.append(el('span', 'sr-only', day.label));
      return bar;
    }));
    const start = el('span');
    start.append(el('span', 'axis-long', 'Hace 90 días'), el('span', 'axis-short', 'Hace 30 días'));
    const axis = el('div', 'days-axis');
    const avail = el('span');
    avail.append(el('span', 'axis-long', `${s.availability90} disponible`), el('span', 'axis-short', `${s.availability30} disponible`));
    axis.append(start, avail, el('span', null, 'Hoy'));
    const row = el('article', 'service');
    row.append(head, days, axis);
    return row;
  }

  function renderIncident(item) {
    const text = el('div');
    const end = item.resolved ? `duró ${item.durationLabel}` : 'en curso';
    text.append(el('p', 'incident-title', item.title), el('p', 'muted', `${item.serviceName} · ${item.startedDate} · ${end}`));
    const row = el('div', 'incident');
    row.append(text, item.resolved ? el('span', 'tag', 'Resuelta') : el('span', 'tag tag--live', 'En curso'));
    return row;
  }

  function renderMonth(month) {
    const section = el('div', 'month');
    const head = el('div', 'month-head');
    head.append(el('span', null, month.label), el('span', 'muted', month.items.length ? '' : 'Sin incidencias'));
    section.append(head, ...month.items.map(renderIncident));
    return section;
  }

  function setBanner(level, text) {
    $('overall').className = `banner banner--${level}`;
    $('ico').innerHTML = ICON[level] || '';
    $('overall-text').textContent = text;
  }

  function render(data) {
    const now = new Date();
    const services = M.buildServices(data.services || [], now);
    const overall = M.overallStatus(services);
    setBanner(overall.level, overall.text);
    renderCurrent(M.openIncidents(data.incidents || []));
    $('services').replaceChildren(...services.map(renderService));
    const months = M.incidentsByMonth(data.incidents || [], now);
    $('history').replaceChildren(...months.slice(0, 6).map(renderMonth));
    $('more').hidden = months.length <= 6;
    $('more-list').replaceChildren(...months.slice(6).map(renderMonth));
  }

  function showError() {
    setBanner('loading', 'No se pudo cargar el estado. Inténtalo de nuevo en unos minutos.');
  }

  fetch('data.json', { cache: 'no-store' })
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    })
    .then(render)
    .catch(showError);
})();
