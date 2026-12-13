'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const model = require('../site/status-model.js');

// Fixed clock: 2026-12-13 19:00 UTC is 20:00 in Madrid.
const NOW = new Date('2026-12-13T19:00:00Z');
const START = '2026-05-07T13:41:22.945Z';

function entry(slug, status, extra = {}) {
  return {
    slug,
    status,
    uptime: '100.00%',
    startTime: START,
    dailyMinutesDown: {},
    ...extra,
  };
}

function allPublic(overrides = {}) {
  return [
    entry('api-http-production', overrides['api-http-production'] || 'up'),
    entry('widget-cdn', overrides['widget-cdn'] || 'up'),
    entry('dashboard', overrides.dashboard || 'up'),
    entry('documentation', overrides.documentation || 'up'),
  ];
}

test('overallStatus: all public services up shows the green message', () => {
  const overall = model.overallStatus(model.buildServices(allPublic(), NOW));
  assert.equal(overall.level, 'up');
  assert.equal(overall.text, 'Todos los servicios funcionan con normalidad');
});

test('overallStatus: a degraded service and no down one shows the amber message', () => {
  const services = model.buildServices(allPublic({ 'api-http-production': 'degraded' }), NOW);
  const overall = model.overallStatus(services);
  assert.equal(overall.level, 'degraded');
  assert.equal(overall.text, 'Algunos servicios van lentos');
  const api = services.find((s) => s.slug === 'api-http-production');
  assert.equal(api.statusLabel, 'Lento');
});

test('overallStatus: a down service shows the red message', () => {
  const services = model.buildServices(allPublic({ 'widget-cdn': 'down' }), NOW);
  const overall = model.overallStatus(services);
  assert.equal(overall.level, 'down');
  assert.equal(overall.text, 'Algunos servicios no funcionan');
  const widget = services.find((s) => s.slug === 'widget-cdn');
  assert.equal(widget.statusLabel, 'Caído');
  assert.equal(widget.name, 'Widget en tu tienda');
});

test('buildServices: lists the four public services in Spanish with an Operativo label', () => {
  const services = model.buildServices(allPublic(), NOW);
  assert.deepEqual(
    services.map((s) => s.name),
    ['Buscador y asistente', 'Widget en tu tienda', 'Panel de control', 'Documentación'],
  );
  assert.ok(services.every((s) => s.statusLabel === 'Operativo'));
  assert.equal(services[0].availability90, '100 %');
  assert.equal(services[0].availability30, '100 %');
});

test('buildServices: api-http-development is never listed', () => {
  const data = [...allPublic(), entry('api-http-development', 'down')];
  const services = model.buildServices(data, NOW);
  assert.equal(services.length, 4);
  assert.ok(services.every((s) => s.slug !== 'api-http-development'));
  assert.equal(model.overallStatus(services).level, 'up');
});

test('dayColor: zero minutes is green, 1 to 29 amber, 30 or more red', () => {
  assert.equal(model.dayColor(0, '2026-12-10', START), 'green');
  assert.equal(model.dayColor(1, '2026-12-10', START), 'amber');
  assert.equal(model.dayColor(29, '2026-12-10', START), 'amber');
  assert.equal(model.dayColor(30, '2026-12-10', START), 'red');
});

test('dayColor: days before the start time are no data and the start day counts', () => {
  const start = '2026-11-01T00:00:00Z';
  assert.equal(model.dayColor(0, '2026-10-31', start), 'none');
  assert.equal(model.dayColor(0, '2026-11-01', start), 'green');
});

test('barras: 1 dic amber, 2 dic red and the rest green over 90 days', () => {
  const data = [
    entry('widget-cdn', 'up', {
      dailyMinutesDown: { '2026-12-01': 26, '2026-12-02': 64 },
    }),
  ];
  const [widget] = model.buildServices(data, NOW);
  assert.equal(widget.days.length, 90);
  assert.equal(widget.days[widget.days.length - 1].day, '2026-12-13');
  assert.equal(widget.days[0].day, '2026-09-15');
  const byDay = Object.fromEntries(widget.days.map((d) => [d.day, d]));
  assert.equal(byDay['2026-12-01'].color, 'amber');
  assert.equal(byDay['2026-12-02'].color, 'red');
  assert.equal(byDay['2026-12-03'].color, 'green');
  assert.equal(byDay['2026-12-01'].label, '1 dic 2026: caído 26 min');
  assert.equal(byDay['2026-12-02'].label, '2 dic 2026: caído 1 h 4 min');
  assert.equal(byDay['2026-12-13'].label, '13 dic 2026: sin caídas');
});

test('sin-datos: days before the 1 nov start are gray and the start day is green', () => {
  const data = [entry('dashboard', 'up', { startTime: '2026-11-01T00:00:00Z' })];
  const [dashboard] = model.buildServices(data, NOW);
  const byDay = Object.fromEntries(dashboard.days.map((d) => [d.day, d]));
  assert.equal(byDay['2026-10-31'].color, 'none');
  assert.equal(byDay['2026-10-31'].label, '31 oct 2026: sin datos');
  assert.equal(byDay['2026-11-01'].color, 'green');
});

test('formatDuration: 63.6 minutes reads as 1 h 4 min', () => {
  assert.equal(model.formatDuration(model.minutesBetween('2026-08-10T14:02:24Z', '2026-08-10T15:06:00Z')), '1 h 4 min');
  assert.equal(model.formatDuration(45), '45 min');
  assert.equal(model.formatDuration(120), '2 h');
});

test('historial: incident of August shows and the months back to it are listed', () => {
  const incidents = [
    {
      number: 7,
      slug: 'widget-cdn',
      state: 'closed',
      createdAt: '2026-08-10T14:02:24Z',
      closedAt: '2026-08-10T15:06:00Z',
    },
  ];
  const months = model.incidentsByMonth(incidents, NOW);
  assert.deepEqual(
    months.map((m) => m.label),
    ['Diciembre de 2026', 'Noviembre de 2026', 'Octubre de 2026', 'Septiembre de 2026', 'Agosto de 2026'],
  );
  const august = months[months.length - 1];
  assert.equal(august.items.length, 1);
  const [item] = august.items;
  assert.equal(item.title, 'El buscador no cargaba en las tiendas');
  assert.equal(item.serviceName, 'Widget en tu tienda');
  assert.equal(item.startedDate, '10 ago 2026');
  assert.equal(item.durationLabel, '1 h 4 min');
  assert.equal(item.resolved, true);
  for (const month of months.slice(0, 4)) {
    assert.equal(month.items.length, 0);
  }
});

test('en-curso: an open public incident shows its service and start time in Madrid', () => {
  const incidents = [
    {
      number: 9,
      slug: 'widget-cdn',
      state: 'open',
      createdAt: '2026-12-13T17:40:00Z',
      closedAt: null,
    },
  ];
  const [open] = model.openIncidents(incidents);
  assert.equal(open.title, 'El buscador no cargaba en las tiendas');
  assert.equal(open.serviceName, 'Widget en tu tienda');
  assert.equal(open.startedTime, '18:40');
  assert.equal(open.resolved, false);
  const months = model.incidentsByMonth(incidents, NOW);
  assert.equal(months[0].items[0].resolved, false);
});

test('sin-dev: incidents of api-http-development are never listed', () => {
  const incidents = [4, 5, 6, 8].map((number) => ({
    number,
    slug: 'api-http-development',
    state: 'closed',
    createdAt: '2026-09-03T10:00:00Z',
    closedAt: '2026-09-03T11:00:00Z',
  }));
  assert.deepEqual(model.openIncidents(incidents), []);
  const months = model.incidentsByMonth(incidents, NOW);
  assert.equal(months.length, 1);
  assert.equal(months[0].items.length, 0);
});

test('availability: 30 min down inside the last 30 days reads 99,93 % at 30 days and 99,98 % at 90', () => {
  const data = [entry('widget-cdn', 'up', { dailyMinutesDown: { '2026-12-13': 30 } })];
  const [widget] = model.buildServices(data, NOW);
  assert.equal(widget.availability30, '99,93 %');
  assert.equal(widget.availability90, '99,98 %');
});

test('availability: a fall older than 30 days does not count at 30 days', () => {
  const data = [entry('widget-cdn', 'up', { dailyMinutesDown: { '2026-11-01': 30 } })];
  const [widget] = model.buildServices(data, NOW);
  assert.equal(widget.availability30, '100 %');
  assert.equal(widget.availability90, '99,98 %');
});

test('availability: no fall means 100 % at both periods', () => {
  const [widget] = model.buildServices([entry('widget-cdn', 'up')], NOW);
  assert.equal(widget.availability90, '100 %');
  assert.equal(widget.availability30, '100 %');
});

test('availability: days before the start time are not counted', () => {
  // 4 days with data in the last 30 (12-10 to 12-13); 720 min down → 1 − 720/5760 = 87,50 %.
  const data = [entry('dashboard', 'up', { startTime: '2026-12-10T00:00:00Z', dailyMinutesDown: { '2026-12-12': 720 } })];
  const [dashboard] = model.buildServices(data, NOW);
  assert.equal(dashboard.availability30, '87,50 %');
});
