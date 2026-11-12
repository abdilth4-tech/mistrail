/*
 * MISTRAIL — Helper grafik (Chart.js 4, dimuat dari cdnjs).
 * Plugin: pita warna level (Normal/Waspada/Siaga/Awas) dan garis penanda vertikal putus-putus.
 */
window.MT = window.MT || {};
(function (MT) {
  'use strict';
  const u = MT.u;
  const SRC = 'https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js';
  const registry = new Map();

  const levelBands = {
    id: 'levelBands',
    beforeDatasetsDraw(chart, _a, opts) {
      if (!opts || !opts.enabled) return;
      const { ctx, chartArea: { left, right }, scales: { y } } = chart;
      const L = u.thresholds().levels;
      const bands = [[0, L.waspada, 'normal'], [L.waspada, L.siaga, 'waspada'], [L.siaga, L.awas, 'siaga'], [L.awas, 100, 'awas']];
      ctx.save();
      for (const [a, b, k] of bands) {
        const y0 = y.getPixelForValue(a), y1 = y.getPixelForValue(b);
        ctx.fillStyle = u.LEVELS[k].bg;
        ctx.globalAlpha = 0.7;
        ctx.fillRect(left, y1, right - left, y0 - y1);
        ctx.globalAlpha = 1;
        ctx.fillStyle = u.LEVELS[k].fg;
        ctx.font = '600 10px Inter, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(u.LEVELS[k].label, right - 6, y1 + 12);
      }
      ctx.restore();
    }
  };
  const markers = {
    id: 'markers',
    afterDatasetsDraw(chart, _a, opts) {
      if (!opts || !opts.items || !opts.items.length) return;
      const { ctx, chartArea: { top, bottom }, scales: { x } } = chart;
      ctx.save();
      for (const m of opts.items) {
        const px = x.getPixelForValue(m.index);
        ctx.strokeStyle = m.color; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.moveTo(px, top); ctx.lineTo(px, bottom); ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = '700 10px Inter, sans-serif';
        const w = ctx.measureText(m.label).width + 10;
        const lx = Math.min(Math.max(px - w / 2, chart.chartArea.left), chart.chartArea.right - w);
        ctx.fillStyle = m.color; ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(lx, top + 2, w, 17, 4); else ctx.rect(lx, top + 2, w, 17);
        ctx.fill();
        ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(m.label, lx + w / 2, top + 14);
      }
      ctx.restore();
    }
  };

  async function load() {
    await u.loadScript(SRC);
    if (!load.done) {
      const C = window.Chart;
      C.defaults.font.family = "Inter, system-ui, sans-serif";
      C.defaults.font.size = 11;
      C.defaults.color = '#5B6779';
      C.defaults.borderColor = '#EEF2F6';
      C.defaults.maintainAspectRatio = false;
      C.defaults.animation.duration = 300;
      C.defaults.plugins.legend.display = false;
      C.defaults.plugins.tooltip.backgroundColor = '#0B1220';
      C.defaults.plugins.tooltip.padding = 10;
      C.defaults.plugins.tooltip.cornerRadius = 8;
      C.defaults.plugins.tooltip.titleFont = { weight: '600' };
      C.defaults.elements.point.radius = 0;
      C.defaults.elements.point.hoverRadius = 4;
      C.defaults.elements.line.tension = 0.25;
      C.defaults.elements.line.borderWidth = 2;
      C.defaults.interaction = { mode: 'index', intersect: false };
      load.done = true;
    }
    return window.Chart;
  }

  /** Buat/ganti grafik pada <canvas id>. */
  function draw(canvasId, config) {
    const el = document.getElementById(canvasId);
    if (!el) return null;
    const old = registry.get(canvasId);
    if (old) old.destroy();
    const c = new window.Chart(el, config);
    registry.set(canvasId, c);
    return c;
  }

  function axisX(maxTicks = 8) {
    return { grid: { display: false }, ticks: { maxTicksLimit: maxTicks, maxRotation: 0, autoSkip: true } };
  }
  function axisY(title, extra = {}) {
    return Object.assign({ grid: { color: '#EEF2F6' }, border: { display: false }, title: { display: !!title, text: title, font: { size: 10 } }, ticks: { callback: v => u.num(v, Number.isInteger(v) ? 0 : Math.abs(v * 10 - Math.round(v * 10)) < 1e-6 ? 1 : 2) } }, extra);
  }
  function tooltipUnit(unit, d = 1) {
    return { callbacks: { label: (c) => ` ${c.dataset.label}: ${u.num(c.parsed.y, d)}${unit ? ' ' + unit : ''}` } };
  }
  function failBox(el, msg) {
    el.innerHTML = `<div class="empty">${u.icon('activity')}<b>${MT.t('Grafik tidak dapat dimuat')}</b><span class="small">${u.esc(msg || MT.t('Periksa koneksi internet (Chart.js dimuat dari CDN).'))}</span></div>`;
  }

  MT.charts = { load, draw, levelBands, markers, axisX, axisY, tooltipUnit, failBox };
})(window.MT);
