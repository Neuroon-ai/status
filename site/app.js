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

  function renderCurrent(open) {
    $('current').hidden = open.length === 0;
    $('current-list').replaceChildren(...open.map((item) => {
      const row = el('div', 'incident-row');
      const text = el('div');
      text.append(el('p', 'incident-title', item.title), el('p', 'incident-meta', `${item.serviceName} · desde las ${item.startedTime}`));
      row.append(text, el('span', 'tag tag--live', 'En curso'));
      return row;
    }));
  }

  function renderService(service) {
    const pillKind = { up: 'up', degraded: 'degraded', down: 'down' }[service.status] || 'none';
    const names = el('div');
    names.append(el('h3', 'service-name', service.name), el('p', 'service-desc', service.description));
    const head = el('div', 'service-head');
    head.append(names, el('span', `pill pill--${pillKind}`, service.statusLabel));
    const days = el('ol', 'days');
    days.setAttribute('aria-label', 'Últimos 90 días');
    days.append(...service.days.map((day) => {
      const bar = el('li', `day day--${day.color}`);
      bar.title = day.label;
      bar.append(el('span', 'sr-only', day.label));
      return bar;
    }));
    const axis = el('div', 'days-axis');
    axis.append(el('span', 'axis-long', '90 días atrás'), el('span', 'axis-short', '30 días atrás'), el('span', null, 'Hoy'));
    const foot = el('div', 'service-foot');
    foot.append(el('span', null, 'Disponibilidad'), el('strong', null, service.availability));
    const card = el('article', 'service');
    card.append(head, days, axis, foot);
    return card;
  }

  function renderIncident(item) {
    const text = el('div');
    text.append(el('p', 'incident-title', item.title), el('p', 'muted', item.serviceName));
    const side = el('div', 'incident-side');
    side.append(el('time', null, item.startedDate));
    if (item.resolved) {
      side.append(el('span', null, `duró ${item.durationLabel}`), el('span', 'tag tag--resolved', 'Resuelta'));
    } else {
      side.append(el('span', 'tag tag--live', 'En curso'));
    }
    const row = el('li', 'incident-row');
    row.append(text, side);
    return row;
  }

  function renderMonth(month) {
    const section = el('section', 'month');
    section.append(el('h3', null, month.label));
    if (month.items.length === 0) {
      section.append(el('p', 'empty', 'Sin incidencias'));
    } else {
      const list = el('ul');
      list.append(...month.items.map(renderIncident));
      section.append(list);
    }
    return section;
  }

  function render(data) {
    const now = new Date();
    const services = M.buildServices(data.services || [], now);
    const overall = M.overallStatus(services);
    const banner = $('overall');
    banner.className = `banner banner--${overall.level}`;
    banner.textContent = overall.text;
    renderCurrent(M.openIncidents(data.incidents || []));
    $('services').replaceChildren(...services.map(renderService));
    $('history').replaceChildren(...M.incidentsByMonth(data.incidents || [], now).map(renderMonth));
  }

  function showError() {
    const banner = $('overall');
    banner.className = 'banner banner--loading error';
    banner.textContent = 'No se pudo cargar el estado. Inténtalo de nuevo en unos minutos.';
  }

  fetch('data.json', { cache: 'no-store' })
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    })
    .then(render)
    .catch(showError);
})();
