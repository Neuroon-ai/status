'use strict';
// Pure status-page logic, no DOM. Node: module.exports. Browser: window.StatusModel.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.StatusModel = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const TZ = 'Europe/Madrid';
  const DAYS_SHOWN = 90;
  // Public services in display order. Anything else (api-http-development) is never shown.
  const PUBLIC_SERVICES = {
    'api-http-production': { name: 'Buscador y asistente', description: 'La búsqueda y el asistente que ven tus clientes', incident: 'El buscador y el asistente no respondían' },
    'widget-cdn': { name: 'Widget en tu tienda', description: 'El código que carga el buscador en tu web', incident: 'El buscador no cargaba en las tiendas' },
    dashboard: { name: 'Panel de control', description: 'neuroon.ai/dashboard', incident: 'El panel de control no cargaba' },
    documentation: { name: 'Documentación', description: 'docs.neuroon.ai', incident: 'La documentación no cargaba' },
  };
  const STATUS_LABELS = { up: 'Operativo', degraded: 'Lento', down: 'Caído' };
  const PARTS = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const DATE = new Intl.DateTimeFormat('es-ES', { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric' });
  const MONTH = new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC', month: 'long', year: 'numeric' });

  const isPublic = (slug) => Object.prototype.hasOwnProperty.call(PUBLIC_SERVICES, slug);
  function parts(date) {
    const p = {};
    for (const x of PARTS.formatToParts(date)) p[x.type] = x.value;
    return p;
  }
  // "YYYY-MM-DD" of an instant, as seen in Madrid.
  const dayKey = (date) => { const p = parts(date); return `${p.year}-${p.month}-${p.day}`; };
  const monthKeyOf = (iso) => dayKey(new Date(iso)).slice(0, 7);
  const addDays = (day, delta) => { const [y, m, d] = day.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10); };
  const previousMonth = (key) => { const [y, m] = key.split('-').map(Number); return new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7); };
  // The last `count` day keys ending today (Madrid), oldest first.
  const lastDays = (now, count) => Array.from({ length: count }, (_, i) => addDays(dayKey(now), i - count + 1));

  const formatDate = (iso) => DATE.format(new Date(iso));
  const formatDay = (day) => DATE.format(new Date(`${day}T12:00:00Z`));
  const formatTime = (iso) => { const p = parts(new Date(iso)); return `${p.hour}:${p.minute}`; };
  function monthLabel(key) {
    const [y, m] = key.split('-').map(Number);
    const text = MONTH.format(new Date(Date.UTC(y, m - 1, 15)));
    return text.charAt(0).toUpperCase() + text.slice(1);
  }
  const minutesBetween = (start, end) => Math.round((Date.parse(end) - Date.parse(start)) / 60000);
  // 64 → "1 h 4 min", 45 → "45 min", 120 → "2 h".
  function formatDuration(minutes) {
    const total = Math.round(minutes);
    if (total < 1) return 'menos de 1 min';
    const h = Math.floor(total / 60);
    const min = total % 60;
    if (h === 0) return `${min} min`;
    if (min === 0) return `${h} h`;
    return `${h} h ${min} min`;
  }
  // Availability over the days of the period that have data, from the same minutes as the bars:
  // 1 − minutes down / (days × 1440). "100 %" with no fall; two decimals otherwise.
  function availability(minutesByDay, days, startTime) {
    const first = startTime ? dayKey(new Date(startTime)) : '';
    const counted = days.filter((day) => day >= first);
    if (counted.length === 0) return 'Sin datos';
    const down = counted.reduce((sum, day) => sum + (Number(minutesByDay[day]) || 0), 0);
    if (down === 0) return '100 %';
    return `${(100 * (1 - down / (counted.length * 1440))).toFixed(2).replace('.', ',')} %`;
  }

  // green 0 min, amber 1-29, red 30+, and gray "none" before the start day (the start day counts).
  function dayColor(minutesDown, day, startTime) {
    if (startTime && day < dayKey(new Date(startTime))) return 'none';
    const minutes = Number(minutesDown) || 0;
    if (minutes >= 30) return 'red';
    return minutes >= 1 ? 'amber' : 'green';
  }
  function dayLabel(day, minutesDown, color) {
    const date = formatDay(day);
    if (color === 'none') return `${date}: sin datos`;
    if (color === 'green') return `${date}: sin caídas`;
    return `${date}: caído ${formatDuration(Number(minutesDown) || 0)}`;
  }
  // Banner level from the services returned by buildServices.
  function overallStatus(services) {
    const statuses = services.map((s) => s.status);
    if (statuses.includes('down')) return { level: 'down', text: 'Algunos servicios no funcionan' };
    if (statuses.some((s) => s !== 'up')) return { level: 'degraded', text: 'Algunos servicios van lentos' };
    return { level: 'up', text: 'Todos los servicios funcionan con normalidad' };
  }

  // entries: [{ slug, status, startTime, dailyMinutesDown }] from data.json.
  function buildServices(entries, now) {
    const days = lastDays(now, DAYS_SHOWN);
    return Object.keys(PUBLIC_SERVICES).flatMap((slug) => {
      const entry = entries.find((e) => e.slug === slug);
      if (!entry) return [];
      const meta = PUBLIC_SERVICES[slug];
      const minutesByDay = entry.dailyMinutesDown || {};
      return [{
        slug,
        name: meta.name,
        description: meta.description,
        status: entry.status,
        statusLabel: STATUS_LABELS[entry.status] || 'Sin datos',
        availability90: availability(minutesByDay, days, entry.startTime),
        availability30: availability(minutesByDay, days.slice(-30), entry.startTime),
        days: days.map((day) => {
          const minutesDown = Number(minutesByDay[day]) || 0;
          const color = dayColor(minutesDown, day, entry.startTime);
          return { day, color, minutesDown, label: dayLabel(day, minutesDown, color) };
        }),
      }];
    });
  }

  // entries: [{ slug, state: 'open'|'closed', createdAt, closedAt }] from data.json.
  function incidentView(incident) {
    const meta = PUBLIC_SERVICES[incident.slug];
    const resolved = incident.state === 'closed';
    return {
      serviceName: meta.name,
      title: meta.incident,
      resolved,
      startedAt: incident.createdAt,
      startedDate: formatDate(incident.createdAt),
      startedTime: formatTime(incident.createdAt),
      monthKey: monthKeyOf(incident.createdAt),
      durationLabel: resolved ? formatDuration(minutesBetween(incident.createdAt, incident.closedAt)) : null,
    };
  }
  const publicIncidents = (incidents) => incidents.filter((i) => isPublic(i.slug)).map(incidentView);
  const openIncidents = (incidents) => publicIncidents(incidents).filter((i) => !i.resolved).sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  // Months from the current one back to the oldest public incident, newest first.
  function incidentsByMonth(incidents, now) {
    const views = publicIncidents(incidents);
    const current = dayKey(now).slice(0, 7);
    const oldest = views.reduce((min, v) => (v.monthKey < min ? v.monthKey : min), current);
    const months = [];
    for (let key = current; key >= oldest; key = previousMonth(key)) {
      const items = views.filter((v) => v.monthKey === key).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
      months.push({ key, label: monthLabel(key), items });
    }
    return months;
  }

  return {
    PUBLIC_SERVICES, dayKey, lastDays, dayColor, dayLabel, overallStatus, buildServices,
    openIncidents, incidentsByMonth, formatDuration, formatDate, formatTime, availability, minutesBetween,
  };
});
