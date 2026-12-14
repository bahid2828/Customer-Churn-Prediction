/* =====================================================================
   ChurnAI — dashboard.js
   Wires the analytics workspace: app-shell navigation, lazy Chart.js
   charts, the reusable customer data table, prediction history, reports
   and the settings cards.

   Relies on the shared modules: js/api.js, js/history.js and js/main.js
   (window.ChurnAI). Vanilla only — no frameworks, no ES modules.
   ===================================================================== */
(function () {
  'use strict';

  var ChurnAI = window.ChurnAI || {};

  /* -----------------------------------------------------------------
     Tiny DOM helpers
     ----------------------------------------------------------------- */
  function qs(selector, scope) { return (scope || document).querySelector(selector); }
  function qsa(selector, scope) {
    return Array.prototype.slice.call((scope || document).querySelectorAll(selector));
  }
  function byId(id) { return document.getElementById(id); }
  function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons({ nameAttr: 'data-lucide' });
    }
  }

  /* =================================================================
     THEME COLOUR BRIDGE
     Charts must read the *live* CSS custom properties so both themes
     render correctly. THEME is refreshed whenever the theme changes.
     ================================================================= */
  function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  /** Add alpha to a hex / rgb / rgba colour string. */
  function withAlpha(color, alpha) {
    if (!color) return color;
    var c = color.trim();

    if (c.charAt(0) === '#') {
      var hex = c.slice(1);
      if (hex.length === 3) hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
      var num = parseInt(hex, 16);
      var r = (num >> 16) & 255;
      var g = (num >> 8) & 255;
      var b = num & 255;
      return 'rgba(' + r + ', ' + g + ', ' + b + ', ' + alpha + ')';
    }

    var m = c.match(/rgba?\(([^)]+)\)/);
    if (m) {
      var parts = m[1].split(',').map(function (v) { return v.trim(); });
      return 'rgba(' + parts[0] + ', ' + parts[1] + ', ' + parts[2] + ', ' + alpha + ')';
    }
    return c;
  }

  var THEME = {};
  function readTheme() {
    THEME = {
      text: cssVar('--text'),
      text2: cssVar('--text-2'),
      text3: cssVar('--text-3'),
      grid: cssVar('--border'),
      strong: cssVar('--border-strong'),
      card: cssVar('--card'),
      surfaceSolid: cssVar('--surface-solid'),
      purple: cssVar('--purple'),
      purpleSoft: cssVar('--purple-soft'),
      blue: cssVar('--blue'),
      blueSoft: cssVar('--blue-soft'),
      cyan: cssVar('--cyan'),
      cyanSoft: cssVar('--cyan-soft'),
      success: cssVar('--success'),
      warning: cssVar('--warning'),
      danger: cssVar('--danger'),
      info: cssVar('--info')
    };
  }

  function applyChartDefaults() {
    if (!window.Chart) return;
    window.Chart.defaults.color = THEME.text2;
    window.Chart.defaults.borderColor = THEME.grid;
    window.Chart.defaults.font.family = "'Inter', system-ui, -apple-system, 'Segoe UI', sans-serif";
    window.Chart.defaults.font.size = 12;
  }

  /* =================================================================
     CHART CONFIGURATION
     Each chart is built from the current THEME. Charts are created
     lazily the first time their panel becomes visible.
     ================================================================= */
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function axisTitle(text) {
    return { display: true, text: text, color: THEME.text3, font: { size: 11 } };
  }

  function legendConfig() {
    return {
      display: true,
      position: 'bottom',
      labels: {
        color: THEME.text2,
        usePointStyle: true,
        pointStyle: 'circle',
        boxWidth: 9,
        boxHeight: 9,
        padding: 16,
        font: { size: 12 }
      }
    };
  }

  function tooltipConfig(callbacks) {
    var cfg = {
      backgroundColor: THEME.surfaceSolid,
      titleColor: THEME.text,
      bodyColor: THEME.text2,
      borderColor: THEME.strong,
      borderWidth: 1,
      padding: 12,
      cornerRadius: 10,
      boxPadding: 6,
      titleFont: { size: 12, weight: '600' },
      bodyFont: { size: 12 }
    };
    if (callbacks) cfg.callbacks = callbacks;
    return cfg;
  }

  /** Tooltip callback that appends the share-of-total percentage. */
  function doughnutPercent(total) {
    return {
      label: function (ctx) {
        var value = Number(ctx.parsed) || 0;
        var pct = total ? Math.round((value / total) * 1000) / 10 : 0;
        return ' ' + ctx.label + ': ' + value.toLocaleString('en-US') + ' (' + pct + '%)';
      }
    };
  }

  /** Shared cartesian scale factory. */
  function scales(opts) {
    opts = opts || {};
    var y = {
      beginAtZero: true,
      grid: { color: THEME.grid, drawTicks: false },
      border: { display: false },
      ticks: { color: THEME.text3, font: { size: 11 }, padding: 8 }
    };
    if (opts.yTitle) y.title = axisTitle(opts.yTitle);
    if (opts.yMin != null) y.suggestedMin = opts.yMin;
    if (opts.yMax != null) y.suggestedMax = opts.yMax;

    var x = {
      grid: { display: false },
      border: { display: false },
      ticks: { color: THEME.text3, font: { size: 11 } }
    };
    if (opts.xTitle) x.title = axisTitle(opts.xTitle);

    return { x: x, y: y };
  }

  /** Build the Chart.js config for a given canvas id. */
  function chartConfig(id) {
    var T = THEME;

    switch (id) {
      /* ---------- OVERVIEW ---------- */
      case 'ovChurnDist':
        return {
          type: 'doughnut',
          data: {
            labels: ['Churned', 'Retained'],
            datasets: [{
              data: [1869, 5174],
              backgroundColor: [withAlpha(T.purple, 0.9), withAlpha(T.cyan, 0.85)],
              borderColor: T.card,
              borderWidth: 2,
              hoverOffset: 6
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '64%',
            plugins: { legend: legendConfig(), tooltip: tooltipConfig(doughnutPercent(7043)) }
          }
        };

      case 'ovRetention':
        return {
          type: 'line',
          data: {
            labels: MONTHS,
            datasets: [{
              label: 'Retention rate',
              data: [68.1, 68.6, 69.2, 69.8, 70.3, 71.0, 71.5, 72.1, 72.6, 73.0, 73.5, 74.0],
              borderColor: T.cyan,
              backgroundColor: withAlpha(T.cyan, 0.14),
              fill: true,
              tension: 0.4,
              borderWidth: 2.5,
              pointRadius: 3,
              pointBackgroundColor: T.cyan,
              pointBorderColor: T.card,
              pointBorderWidth: 2,
              pointHoverRadius: 5
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: false },
              tooltip: tooltipConfig({
                label: function (ctx) { return ' Retention: ' + ctx.parsed.y + '%'; }
              })
            },
            scales: scales({ yTitle: 'Retention (%)', yMin: 60, yMax: 80 })
          }
        };

      case 'ovContract':
        return {
          type: 'bar',
          data: {
            labels: ['Month-to-month', 'One year', 'Two year'],
            datasets: [{
              label: 'Churn rate',
              data: [42.7, 11.3, 2.8],
              backgroundColor: [withAlpha(T.purple, 0.85), withAlpha(T.blue, 0.85), withAlpha(T.cyan, 0.85)],
              hoverBackgroundColor: [T.purple, T.blue, T.cyan],
              borderRadius: 8,
              borderSkipped: false,
              maxBarThickness: 56
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: false },
              tooltip: tooltipConfig({ label: function (ctx) { return ' Churn rate: ' + ctx.parsed.y + '%'; } })
            },
            scales: scales({ yTitle: 'Churn rate (%)' })
          }
        };

      case 'ovCharges':
        return {
          type: 'bar',
          data: {
            labels: ['$20-30', '$30-40', '$40-50', '$50-60', '$60-70', '$70-80', '$80-90', '$90-100', '$100-110'],
            datasets: [{
              label: 'Customers',
              data: [1021, 288, 402, 610, 742, 1037, 1080, 940, 923],
              backgroundColor: withAlpha(T.blue, 0.8),
              hoverBackgroundColor: T.blue,
              borderRadius: 8,
              borderSkipped: false,
              maxBarThickness: 46
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: false },
              tooltip: tooltipConfig({ label: function (ctx) { return ' ' + ctx.parsed.y.toLocaleString('en-US') + ' customers'; } })
            },
            scales: scales({ yTitle: 'Customers' })
          }
        };

      case 'ovTenure':
        return {
          type: 'line',
          data: {
            labels: ['0-6', '6-12', '12-24', '24-36', '36-48', '48-60', '60-72'],
            datasets: [{
              label: 'Customers',
              data: [883, 444, 1024, 900, 850, 830, 2112],
              borderColor: T.purpleSoft,
              backgroundColor: withAlpha(T.purple, 0.18),
              fill: true,
              tension: 0.38,
              borderWidth: 2.5,
              pointRadius: 4,
              pointBackgroundColor: T.purpleSoft,
              pointBorderColor: T.card,
              pointBorderWidth: 2
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: false },
              tooltip: tooltipConfig({ label: function (ctx) { return ' ' + ctx.parsed.y.toLocaleString('en-US') + ' customers'; } })
            },
            scales: scales({ xTitle: 'Tenure bucket (months)', yTitle: 'Customers' })
          }
        };

      case 'ovPayment':
        return {
          type: 'doughnut',
          data: {
            labels: ['Electronic check', 'Mailed check', 'Bank transfer (automatic)', 'Credit card (automatic)'],
            datasets: [{
              data: [2365, 1612, 1544, 1522],
              backgroundColor: [withAlpha(T.purple, 0.88), withAlpha(T.blue, 0.88), withAlpha(T.cyan, 0.85), withAlpha(T.cyanSoft, 0.85)],
              borderColor: T.card,
              borderWidth: 2,
              hoverOffset: 6
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '60%',
            plugins: { legend: legendConfig(), tooltip: tooltipConfig(doughnutPercent(7043)) }
          }
        };

      /* ---------- ANALYTICS ---------- */
      case 'anInternet':
        return {
          type: 'bar',
          data: {
            labels: ['DSL', 'Fiber optic', 'No internet'],
            datasets: [{
              label: 'Churn rate',
              data: [18.96, 41.89, 7.43],
              backgroundColor: [withAlpha(T.blue, 0.85), withAlpha(T.danger, 0.85), withAlpha(T.cyan, 0.85)],
              hoverBackgroundColor: [T.blue, T.danger, T.cyan],
              borderRadius: 8,
              borderSkipped: false,
              maxBarThickness: 56
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: false },
              tooltip: tooltipConfig({ label: function (ctx) { return ' Churn rate: ' + ctx.parsed.y + '%'; } })
            },
            scales: scales({ yTitle: 'Churn rate (%)' })
          }
        };

      case 'anPayment':
        return {
          type: 'bar',
          data: {
            labels: ['Electronic check', 'Mailed check', 'Bank transfer', 'Credit card'],
            datasets: [{
              label: 'Churn rate',
              data: [45.3, 19.1, 16.7, 15.2],
              backgroundColor: [withAlpha(T.danger, 0.85), withAlpha(T.purple, 0.85), withAlpha(T.blue, 0.85), withAlpha(T.cyan, 0.85)],
              hoverBackgroundColor: [T.danger, T.purple, T.blue, T.cyan],
              borderRadius: 8,
              borderSkipped: false,
              maxBarThickness: 46
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: false },
              tooltip: tooltipConfig({ label: function (ctx) { return ' Churn rate: ' + ctx.parsed.y + '%'; } })
            },
            scales: scales({ yTitle: 'Churn rate (%)' })
          }
        };

      case 'anComposition':
        return {
          type: 'doughnut',
          data: {
            labels: ['Male', 'Female', 'Senior', 'Non-senior'],
            datasets: [{
              data: [3555, 3488, 1142, 5901],
              backgroundColor: [withAlpha(T.purple, 0.88), withAlpha(T.purpleSoft, 0.8), withAlpha(T.cyan, 0.85), withAlpha(T.blue, 0.8)],
              borderColor: T.card,
              borderWidth: 2,
              hoverOffset: 6
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '58%',
            plugins: { legend: legendConfig(), tooltip: tooltipConfig(doughnutPercent(14086)) }
          }
        };

      /* ---------- CHURN ANALYSIS ---------- */
      case 'caTrend':
        return {
          type: 'line',
          data: {
            labels: MONTHS,
            datasets: [{
              label: 'Churned customers',
              data: [152, 158, 161, 145, 158, 166, 171, 163, 158, 149, 142, 146],
              borderColor: T.danger,
              backgroundColor: withAlpha(T.danger, 0.14),
              fill: true,
              tension: 0.4,
              borderWidth: 2.5,
              pointRadius: 3,
              pointBackgroundColor: T.danger,
              pointBorderColor: T.card,
              pointBorderWidth: 2
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: false },
              tooltip: tooltipConfig({ label: function (ctx) { return ' ' + ctx.parsed.y + ' churned'; } })
            },
            scales: scales({ yTitle: 'Churned customers' })
          }
        };

      case 'caRevenue':
        return {
          type: 'bar',
          data: {
            labels: ['Month-to-month', 'One year', 'Two year'],
            datasets: [{
              label: 'Monthly revenue at risk',
              data: [86400, 21700, 6300],
              backgroundColor: [withAlpha(T.purple, 0.85), withAlpha(T.blue, 0.85), withAlpha(T.cyan, 0.85)],
              hoverBackgroundColor: [T.purple, T.blue, T.cyan],
              borderRadius: 8,
              borderSkipped: false,
              maxBarThickness: 56
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: false },
              tooltip: tooltipConfig({
                label: function (ctx) { return ' $' + ctx.parsed.y.toLocaleString('en-US') + ' / month'; }
              })
            },
            scales: (function () {
              var s = scales({ yTitle: 'Monthly revenue at risk ($)' });
              s.y.ticks.callback = function (value) { return '$' + (value / 1000) + 'k'; };
              return s;
            })()
          }
        };

      /* ---------- SEGMENTATION ---------- */
      case 'segChart':
        return {
          type: 'bar',
          data: {
            labels: ['Loyal High-Value', 'Price Sensitive', 'Dormant / Low Engagement', 'New & At-Risk'],
            datasets: [{
              label: 'Churn risk',
              data: [4, 31, 22, 48],
              backgroundColor: [withAlpha(T.success, 0.85), withAlpha(T.warning, 0.85), withAlpha(T.cyan, 0.85), withAlpha(T.danger, 0.85)],
              hoverBackgroundColor: [T.success, T.warning, T.cyan, T.danger],
              borderRadius: 8,
              borderSkipped: false,
              maxBarThickness: 34
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            indexAxis: 'y',
            plugins: {
              legend: { display: false },
              tooltip: tooltipConfig({ label: function (ctx) { return ' Churn risk: ' + ctx.parsed.x + '%'; } })
            },
            scales: {
              x: {
                beginAtZero: true,
                grid: { color: THEME.grid, drawTicks: false },
                border: { display: false },
                ticks: { color: THEME.text3, font: { size: 11 }, callback: function (v) { return v + '%'; } }
              },
              y: {
                grid: { display: false },
                border: { display: false },
                ticks: { color: THEME.text2, font: { size: 11 } }
              }
            }
          }
        };

      default:
        return null;
    }
  }

  /* Which canvases belong to which panel (used for lazy creation). */
  var PANEL_CHARTS = {
    overview: ['ovChurnDist', 'ovRetention', 'ovContract', 'ovCharges', 'ovTenure', 'ovPayment'],
    analytics: ['anInternet', 'anPayment', 'anComposition'],
    churn: ['caTrend', 'caRevenue'],
    segmentation: ['segChart']
  };

  var chartRegistry = {}; // canvasId -> { chart, panel }

  function createChart(id) {
    if (chartRegistry[id]) return;
    if (!window.Chart) return; // CDN unavailable — fail soft.

    var canvas = byId(id);
    if (!canvas) return;

    var config = chartConfig(id);
    if (!config) return;

    chartRegistry[id] = {
      chart: new window.Chart(canvas.getContext('2d'), config),
      panel: canvas.closest('.view-panel')
    };
  }

  /** Create any missing charts for a panel and resize existing ones. */
  function ensurePanelCharts(panelId) {
    (PANEL_CHARTS[panelId] || []).forEach(function (id) {
      if (chartRegistry[id]) chartRegistry[id].chart.resize();
      else createChart(id);
    });
  }

  /** Re-theme every chart: rebuild them all from the new palette. */
  function rebuildAllCharts() {
    Object.keys(chartRegistry).forEach(function (id) {
      chartRegistry[id].chart.destroy();
      delete chartRegistry[id];
    });
    var active = currentPanelId();
    window.requestAnimationFrame(function () { ensurePanelCharts(active); });
  }

  /* =================================================================
     CUSTOMER DATA TABLE (reusable factory — instantiated twice)
     ================================================================= */
  var CUSTOMERS = [
    { id: '7590-VHVEG', gender: 'Female', tenure: 1, monthly: 29.85, contract: 'Month-to-month', payment: 'Electronic check', status: 'Churned' },
    { id: '5575-GNVDE', gender: 'Male', tenure: 34, monthly: 56.95, contract: 'One year', payment: 'Mailed check', status: 'Retained' },
    { id: '3668-QPYBK', gender: 'Male', tenure: 2, monthly: 53.85, contract: 'Month-to-month', payment: 'Mailed check', status: 'Churned' },
    { id: '7795-CFOCW', gender: 'Male', tenure: 45, monthly: 42.30, contract: 'One year', payment: 'Bank transfer (automatic)', status: 'Retained' },
    { id: '9237-HQITU', gender: 'Female', tenure: 2, monthly: 70.70, contract: 'Month-to-month', payment: 'Electronic check', status: 'Churned' },
    { id: '9305-CDSKC', gender: 'Female', tenure: 8, monthly: 99.95, contract: 'Month-to-month', payment: 'Electronic check', status: 'Churned' },
    { id: '1452-KIOVK', gender: 'Male', tenure: 22, monthly: 89.10, contract: 'One year', payment: 'Credit card (automatic)', status: 'Retained' },
    { id: '6713-OKOMC', gender: 'Female', tenure: 10, monthly: 29.75, contract: 'Month-to-month', payment: 'Mailed check', status: 'Retained' },
    { id: '7892-POOKP', gender: 'Female', tenure: 28, monthly: 104.80, contract: 'Month-to-month', payment: 'Electronic check', status: 'Churned' },
    { id: '6388-TABGU', gender: 'Male', tenure: 62, monthly: 56.15, contract: 'One year', payment: 'Bank transfer (automatic)', status: 'Retained' },
    { id: '9763-GRSKD', gender: 'Male', tenure: 13, monthly: 49.95, contract: 'Month-to-month', payment: 'Credit card (automatic)', status: 'Retained' },
    { id: '7469-LKBCI', gender: 'Male', tenure: 16, monthly: 17.85, contract: 'Two year', payment: 'Mailed check', status: 'Retained' },
    { id: '8091-TTVAX', gender: 'Male', tenure: 58, monthly: 100.35, contract: 'One year', payment: 'Credit card (automatic)', status: 'Retained' },
    { id: '0280-XJGEX', gender: 'Male', tenure: 49, monthly: 103.70, contract: 'Month-to-month', payment: 'Bank transfer (automatic)', status: 'Churned' },
    { id: '5129-JLPIS', gender: 'Female', tenure: 25, monthly: 105.50, contract: 'Month-to-month', payment: 'Electronic check', status: 'Churned' },
    { id: '3655-SNQYZ', gender: 'Female', tenure: 69, monthly: 94.45, contract: 'Two year', payment: 'Credit card (automatic)', status: 'Retained' },
    { id: '8191-XWSZG', gender: 'Female', tenure: 52, monthly: 76.35, contract: 'One year', payment: 'Bank transfer (automatic)', status: 'Retained' },
    { id: '9959-WOFKT', gender: 'Male', tenure: 71, monthly: 79.95, contract: 'Two year', payment: 'Bank transfer (automatic)', status: 'Retained' },
    { id: '4190-MFLUW', gender: 'Female', tenure: 10, monthly: 63.15, contract: 'Month-to-month', payment: 'Credit card (automatic)', status: 'Churned' },
    { id: '4183-MYFRB', gender: 'Female', tenure: 21, monthly: 64.60, contract: 'Month-to-month', payment: 'Electronic check', status: 'Retained' },
    { id: '8779-QRDMV', gender: 'Male', tenure: 1, monthly: 39.65, contract: 'Month-to-month', payment: 'Electronic check', status: 'Churned' },
    { id: '1680-VDCWW', gender: 'Male', tenure: 12, monthly: 57.05, contract: 'One year', payment: 'Mailed check', status: 'Retained' },
    { id: '1066-JKSGK', gender: 'Male', tenure: 1, monthly: 69.80, contract: 'Month-to-month', payment: 'Electronic check', status: 'Churned' },
    { id: '3638-WEABW', gender: 'Female', tenure: 58, monthly: 57.30, contract: 'Two year', payment: 'Credit card (automatic)', status: 'Retained' },
    { id: '6322-HRPFA', gender: 'Male', tenure: 49, monthly: 77.85, contract: 'Month-to-month', payment: 'Electronic check', status: 'Churned' },
    { id: '6865-JZNKO', gender: 'Female', tenure: 30, monthly: 62.30, contract: 'One year', payment: 'Bank transfer (automatic)', status: 'Retained' },
    { id: '6467-HSNIF', gender: 'Male', tenure: 46, monthly: 73.20, contract: 'One year', payment: 'Credit card (automatic)', status: 'Retained' },
    { id: '3320-VEOYC', gender: 'Male', tenure: 24, monthly: 74.90, contract: 'Month-to-month', payment: 'Electronic check', status: 'Churned' },
    { id: '7892-MYPRK', gender: 'Female', tenure: 4, monthly: 60.45, contract: 'Month-to-month', payment: 'Mailed check', status: 'Churned' },
    { id: '3060-VRNHZ', gender: 'Female', tenure: 60, monthly: 88.65, contract: 'Two year', payment: 'Bank transfer (automatic)', status: 'Retained' },
    { id: '1507-YPRSO', gender: 'Male', tenure: 36, monthly: 80.60, contract: 'Month-to-month', payment: 'Electronic check', status: 'Churned' },
    { id: '4629-NMOXK', gender: 'Female', tenure: 33, monthly: 86.10, contract: 'One year', payment: 'Credit card (automatic)', status: 'Retained' },
    { id: '5019-YPUXQ', gender: 'Male', tenure: 9, monthly: 43.35, contract: 'Month-to-month', payment: 'Electronic check', status: 'Churned' },
    { id: '1543-MJRXZ', gender: 'Female', tenure: 68, monthly: 110.25, contract: 'Two year', payment: 'Credit card (automatic)', status: 'Retained' },
    { id: '8745-PVEQK', gender: 'Female', tenure: 45, monthly: 92.15, contract: 'One year', payment: 'Bank transfer (automatic)', status: 'Retained' },
    { id: '7854-EDSSA', gender: 'Female', tenure: 63, monthly: 102.80, contract: 'Two year', payment: 'Bank transfer (automatic)', status: 'Retained' },
    { id: '4866-KYFNM', gender: 'Male', tenure: 7, monthly: 46.90, contract: 'Month-to-month', payment: 'Electronic check', status: 'Churned' },
    { id: '2231-FJEWY', gender: 'Female', tenure: 27, monthly: 66.40, contract: 'Month-to-month', payment: 'Credit card (automatic)', status: 'Retained' },
    { id: '6725-TOBZL', gender: 'Male', tenure: 55, monthly: 99.50, contract: 'One year', payment: 'Electronic check', status: 'Retained' },
    { id: '8490-BXHQZ', gender: 'Male', tenure: 15, monthly: 61.75, contract: 'Month-to-month', payment: 'Mailed check', status: 'Churned' },
    { id: '5480-WJYHB', gender: 'Female', tenure: 38, monthly: 71.60, contract: 'One year', payment: 'Credit card (automatic)', status: 'Retained' },
    { id: '3821-CQZOW', gender: 'Male', tenure: 44, monthly: 84.40, contract: 'Month-to-month', payment: 'Electronic check', status: 'Churned' },
    { id: '6740-UTMSN', gender: 'Female', tenure: 72, monthly: 109.90, contract: 'Two year', payment: 'Bank transfer (automatic)', status: 'Retained' },
    { id: '1297-CJKCD', gender: 'Male', tenure: 3, monthly: 55.20, contract: 'Month-to-month', payment: 'Electronic check', status: 'Churned' }
  ];

  var TABLE_COLUMNS = [
    { key: 'id', label: 'Customer ID', sortable: true, numeric: false },
    { key: 'gender', label: 'Gender', sortable: true, numeric: false },
    { key: 'tenure', label: 'Tenure (months)', sortable: true, numeric: true },
    { key: 'monthly', label: 'Monthly Charges', sortable: true, numeric: true },
    { key: 'contract', label: 'Contract', sortable: true, numeric: false },
    { key: 'payment', label: 'Payment Method', sortable: true, numeric: false },
    { key: 'status', label: 'Churn Status', sortable: true, numeric: false }
  ];

  /**
   * Build a fully self-contained customer table inside `mount`.
   * Returns a small controller `{ setSearch }`.
   */
  function createCustomerTable(mount) {
    if (!mount) return null;

    var state = {
      search: '',
      contract: 'all',
      payment: 'all',
      status: 'all',
      sortKey: null,
      sortDir: 'asc',
      page: 1,
      pageSize: 8
    };

    // ---- Static chrome (toolbar + table head + footer) ----
    var headHTML = TABLE_COLUMNS.map(function (col) {
      return '<th scope="col">' +
        '<button class="th-sort" type="button" data-key="' + col.key + '">' +
        col.label +
        '<span class="th-sort__icon"><i data-lucide="chevrons-up-down"></i></span>' +
        '</button></th>';
    }).join('');

    mount.innerHTML =
      '<div class="table-toolbar">' +
        '<label class="table-toolbar__search">' +
          '<i data-lucide="search"></i>' +
          '<input type="search" class="ct-search" placeholder="Search by customer ID, contract or payment method" aria-label="Search customers" />' +
        '</label>' +
        '<select class="table-toolbar__select ct-contract" aria-label="Filter by contract">' +
          '<option value="all">All contracts</option>' +
          '<option value="Month-to-month">Month-to-month</option>' +
          '<option value="One year">One year</option>' +
          '<option value="Two year">Two year</option>' +
        '</select>' +
        '<select class="table-toolbar__select ct-payment" aria-label="Filter by payment method">' +
          '<option value="all">All payment methods</option>' +
          '<option value="Electronic check">Electronic check</option>' +
          '<option value="Mailed check">Mailed check</option>' +
          '<option value="Bank transfer (automatic)">Bank transfer (automatic)</option>' +
          '<option value="Credit card (automatic)">Credit card (automatic)</option>' +
        '</select>' +
        '<select class="table-toolbar__select ct-status" aria-label="Filter by churn status">' +
          '<option value="all">All statuses</option>' +
          '<option value="Churned">Churned</option>' +
          '<option value="Retained">Retained</option>' +
        '</select>' +
      '</div>' +
      '<div class="data-table-wrap ct-wrap">' +
        '<table class="data-table"><thead><tr>' + headHTML + '</tr></thead>' +
        '<tbody class="ct-body"></tbody></table>' +
      '</div>' +
      '<div class="empty-state ct-empty hidden">' +
        '<span class="empty-state__icon"><i data-lucide="search-x"></i></span>' +
        '<h3>No matching customers</h3>' +
        '<p>Try a different search term or clear the filters.</p>' +
        '<button class="btn btn--outline btn--sm ct-reset" type="button"><i data-lucide="rotate-ccw"></i> Clear filters</button>' +
      '</div>' +
      '<div class="table-foot ct-foot">' +
        '<span class="table-foot__info ct-info"></span>' +
        '<div class="pager">' +
          '<button class="pager__btn ct-prev" type="button"><i data-lucide="chevron-left"></i> Prev</button>' +
          '<span class="pager__count ct-page"></span>' +
          '<button class="pager__btn ct-next" type="button">Next <i data-lucide="chevron-right"></i></button>' +
        '</div>' +
      '</div>';

    var searchInput = qs('.ct-search', mount);
    var contractSelect = qs('.ct-contract', mount);
    var paymentSelect = qs('.ct-payment', mount);
    var statusSelect = qs('.ct-status', mount);
    var body = qs('.ct-body', mount);
    var wrap = qs('.ct-wrap', mount);
    var foot = qs('.ct-foot', mount);
    var empty = qs('.ct-empty', mount);
    var info = qs('.ct-info', mount);
    var pageLabel = qs('.ct-page', mount);
    var prevBtn = qs('.ct-prev', mount);
    var nextBtn = qs('.ct-next', mount);

    function filtered() {
      var term = state.search.trim().toLowerCase();
      var rows = CUSTOMERS.filter(function (row) {
        if (state.contract !== 'all' && row.contract !== state.contract) return false;
        if (state.payment !== 'all' && row.payment !== state.payment) return false;
        if (state.status !== 'all' && row.status !== state.status) return false;
        if (!term) return true;
        return row.id.toLowerCase().indexOf(term) !== -1 ||
          row.contract.toLowerCase().indexOf(term) !== -1 ||
          row.payment.toLowerCase().indexOf(term) !== -1;
      });

      if (state.sortKey) {
        var col = TABLE_COLUMNS.filter(function (c) { return c.key === state.sortKey; })[0];
        var dir = state.sortDir === 'asc' ? 1 : -1;
        rows.sort(function (a, b) {
          var av = a[state.sortKey];
          var bv = b[state.sortKey];
          if (col && col.numeric) return (av - bv) * dir;
          return String(av).localeCompare(String(bv)) * dir;
        });
      }
      return rows;
    }

    function updateSortIcons() {
      qsa('.th-sort', mount).forEach(function (btn) {
        var icon = qs('.th-sort__icon', btn);
        var key = btn.getAttribute('data-key');
        var sorted = key === state.sortKey;
        btn.classList.toggle('is-sorted', sorted);
        var name = sorted ? (state.sortDir === 'asc' ? 'chevron-up' : 'chevron-down') : 'chevrons-up-down';
        icon.innerHTML = '<i data-lucide="' + name + '"></i>';
      });
      refreshIcons();
    }

    function rowHTML(row) {
      var statusBadge = row.status === 'Churned'
        ? '<span class="badge badge--high">Churned</span>'
        : '<span class="badge badge--low">Retained</span>';
      return '<tr>' +
        '<td class="cell-mono">' + row.id + '</td>' +
        '<td>' + row.gender + '</td>' +
        '<td>' + row.tenure + '</td>' +
        '<td class="cell-strong">' + ChurnAI.formatCurrency(row.monthly, 2) + '</td>' +
        '<td>' + row.contract + '</td>' +
        '<td>' + row.payment + '</td>' +
        '<td>' + statusBadge + '</td>' +
        '</tr>';
    }

    function render() {
      var rows = filtered();
      var total = rows.length;
      var pageCount = Math.max(1, Math.ceil(total / state.pageSize));
      if (state.page > pageCount) state.page = pageCount;
      if (state.page < 1) state.page = 1;

      var start = (state.page - 1) * state.pageSize;
      var slice = rows.slice(start, start + state.pageSize);

      body.innerHTML = slice.map(rowHTML).join('');

      var hasRows = total > 0;
      wrap.classList.toggle('hidden', !hasRows);
      foot.classList.toggle('hidden', !hasRows);
      empty.classList.toggle('hidden', hasRows);

      if (hasRows) {
        info.textContent = 'Showing ' + (start + 1) + '–' + (start + slice.length) + ' of ' + total + ' customers';
        pageLabel.textContent = state.page + ' / ' + pageCount;
      }
      prevBtn.disabled = state.page <= 1;
      nextBtn.disabled = state.page >= pageCount;

      updateSortIcons();
    }

    // ---- Events ----
    searchInput.addEventListener('input', function () {
      state.search = searchInput.value;
      state.page = 1;
      render();
    });

    [contractSelect, paymentSelect, statusSelect].forEach(function (sel) {
      sel.addEventListener('change', function () {
        state.contract = contractSelect.value;
        state.payment = paymentSelect.value;
        state.status = statusSelect.value;
        state.page = 1;
        render();
      });
    });

    qsa('.th-sort', mount).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var key = btn.getAttribute('data-key');
        if (state.sortKey === key) {
          state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
        } else {
          state.sortKey = key;
          state.sortDir = 'asc';
        }
        state.page = 1;
        render();
      });
    });

    prevBtn.addEventListener('click', function () {
      if (state.page > 1) { state.page -= 1; render(); }
    });

    nextBtn.addEventListener('click', function () {
      state.page += 1;
      render();
    });

    qs('.ct-reset', mount).addEventListener('click', function () {
      searchInput.value = '';
      contractSelect.value = 'all';
      paymentSelect.value = 'all';
      statusSelect.value = 'all';
      state.search = '';
      state.contract = 'all';
      state.payment = 'all';
      state.status = 'all';
      state.page = 1;
      render();
    });

    render();

    return {
      setSearch: function (value) {
        searchInput.value = value || '';
        state.search = value || '';
        state.page = 1;
        render();
      }
    };
  }

  /* =================================================================
     CHURN ANALYSIS — risk rows + factor bars
     ================================================================= */
  var RISK_ACCOUNTS = [
    { id: 'CUST-2049', contract: 'Month-to-month', monthly: 104.80, p: 0.94 },
    { id: 'CUST-3117', contract: 'Month-to-month', monthly: 98.20, p: 0.91 },
    { id: 'CUST-1180', contract: 'Month-to-month', monthly: 95.50, p: 0.88 },
    { id: 'CUST-2876', contract: 'Month-to-month', monthly: 89.95, p: 0.83 },
    { id: 'CUST-4421', contract: 'Month-to-month', monthly: 84.70, p: 0.79 },
    { id: 'CUST-1503', contract: 'One year', monthly: 76.40, p: 0.71 },
    { id: 'CUST-3980', contract: 'Month-to-month', monthly: 102.35, p: 0.68 },
    { id: 'CUST-2654', contract: 'One year', monthly: 68.10, p: 0.54 }
  ];

  function toneFor(p) {
    if (p < 0.30) return 'low';
    if (p < 0.60) return 'med';
    return 'high';
  }

  function renderRiskRows() {
    var list = byId('riskRows');
    if (!list) return;

    var TONES = {
      low: { fill: 'is-low', badge: 'badge--low', text: 'Low risk' },
      med: { fill: 'is-med', badge: 'badge--medium', text: 'Medium risk' },
      high: { fill: 'is-high', badge: 'badge--high', text: 'High risk' }
    };

    list.innerHTML = RISK_ACCOUNTS.map(function (row) {
      var pct = Math.round(row.p * 100);
      var tone = TONES[toneFor(row.p)];
      return '<li class="risk-row">' +
        '<span class="risk-row__id">' + row.id + '</span>' +
        '<span class="risk-row__meta">' +
          '<span class="risk-row__contract">' + row.contract + '</span>' +
          '<span class="risk-row__charge">' + ChurnAI.formatCurrency(row.monthly, 2) + ' / mo</span>' +
        '</span>' +
        '<span class="prob-bar"><span class="prob-bar__fill ' + tone.fill + '" style="width:' + pct + '%"></span></span>' +
        '<span class="risk-row__pct">' + pct + '%</span>' +
        '<span class="badge ' + tone.badge + ' risk-row__badge">' + tone.text + '</span>' +
        '</li>';
    }).join('');
  }

  var CHURN_FACTORS = [
    { label: 'Month-to-month contract', pct: 34 },
    { label: 'No tech support / online security', pct: 21 },
    { label: 'Fibre optic with high monthly charge', pct: 18 },
    { label: 'Electronic check payment', pct: 11 },
    { label: 'New customer (under 12 months)', pct: 9 },
    { label: 'No dependents / single account', pct: 7 }
  ];

  function renderFactors() {
    var list = byId('factorList');
    if (!list) return;

    list.innerHTML = CHURN_FACTORS.map(function (f) {
      return '<li class="factor-row">' +
        '<div class="factor-row__head">' +
          '<span class="factor-row__label">' + f.label + '</span>' +
          '<span class="factor-row__pct">' + f.pct + '%</span>' +
        '</div>' +
        '<div class="factor-bar"><span class="factor-bar__fill" data-width="' + f.pct + '%"></span></div>' +
      '</li>';
    }).join('');

    // Animate the bars in on the next frame.
    window.requestAnimationFrame(function () {
      qsa('.factor-bar__fill', list).forEach(function (bar) {
        bar.style.width = bar.getAttribute('data-width');
      });
    });
  }

  /* =================================================================
     CUSTOMER SEGMENTATION
     ================================================================= */
  var SEGMENTS = [
    {
      name: 'Loyal High-Value', icon: 'crown', size: '2,140 customers', risk: 4, riskTone: 'low',
      tenure: '58 mo', monthly: '$92.40', rec: 'Upsell premium add-ons'
    },
    {
      name: 'New & At-Risk', icon: 'user-plus', size: '1,286 customers', risk: 48, riskTone: 'high',
      tenure: '5 mo', monthly: '$71.10', rec: 'Trigger onboarding programme'
    },
    {
      name: 'Price Sensitive', icon: 'tag', size: '1,632 customers', risk: 31, riskTone: 'med',
      tenure: '22 mo', monthly: '$84.60', rec: 'Offer a loyalty discount'
    },
    {
      name: 'Dormant / Low Engagement', icon: 'moon', size: '985 customers', risk: 22, riskTone: 'med',
      tenure: '17 mo', monthly: '$45.30', rec: 'Re-engagement campaign'
    }
  ];

  function renderSegments() {
    var grid = byId('segGrid');
    if (!grid) return;

    grid.innerHTML = SEGMENTS.map(function (seg) {
      var badgeClass = seg.riskTone === 'high' ? 'badge--high' : (seg.riskTone === 'med' ? 'badge--medium' : 'badge--low');
      return '<article class="segment-card">' +
        '<div class="segment-card__head">' +
          '<span class="segment-card__icon"><i data-lucide="' + seg.icon + '"></i></span>' +
          '<div>' +
            '<h3 class="segment-card__name">' + seg.name + '</h3>' +
            '<span class="segment-card__size">' + seg.size + '</span>' +
          '</div>' +
        '</div>' +
        '<div class="segment-card__stats">' +
          '<div class="segment-stat"><span class="segment-stat__label">Churn risk</span><span class="segment-stat__value">' + seg.risk + '%</span></div>' +
          '<div class="segment-stat"><span class="segment-stat__label">Avg tenure</span><span class="segment-stat__value">' + seg.tenure + '</span></div>' +
          '<div class="segment-stat"><span class="segment-stat__label">Avg monthly</span><span class="segment-stat__value">' + seg.monthly + '</span></div>' +
          '<div class="segment-stat"><span class="segment-stat__label">Size</span><span class="segment-stat__value">' + seg.size.replace(' customers', '') + '</span></div>' +
        '</div>' +
        '<div class="segment-card__foot">' +
          '<span class="badge ' + badgeClass + '">' + seg.risk + '% churn risk</span>' +
          '<span class="segment-card__rec"><i data-lucide="check-circle-2"></i>' + seg.rec + '</span>' +
        '</div>' +
      '</article>';
    }).join('');
  }

  /* =================================================================
     PREDICTION HISTORY
     ================================================================= */
  function seedHistoryIfEmpty() {
    if (!ChurnAI.history || !ChurnAI.api) return;
    if (ChurnAI.history.all().length > 0) return;

    var seeds = [
      { customerId: 'CUST-2049', p: 0.94, days: 1, contract: 'Month-to-month', monthly: 104.80 },
      { customerId: 'CUST-2876', p: 0.78, days: 2, contract: 'Month-to-month', monthly: 89.95 },
      { customerId: 'CUST-1503', p: 0.71, days: 3, contract: 'One year', monthly: 76.40 },
      { customerId: 'CUST-2654', p: 0.54, days: 5, contract: 'One year', monthly: 68.10 },
      { customerId: 'CUST-3912', p: 0.38, days: 8, contract: 'Two year', monthly: 58.20 },
      { customerId: 'CUST-4780', p: 0.12, days: 12, contract: 'Two year', monthly: 41.50 }
    ];

    seeds.forEach(function (s) {
      var risk = ChurnAI.api.classifyRisk(s.p);
      ChurnAI.history.add({
        probability: s.p,
        probabilityPct: s.p * 100,
        risk: risk,
        label: s.p >= 0.5 ? 'Likely to Churn' : 'Likely to Stay',
        mode: 'demo',
        createdAt: new Date(Date.now() - s.days * 86400000).toISOString()
      }, {
        customerId: s.customerId,
        summary: { contract: s.contract, monthly: s.monthly }
      });
    });
  }

  function formatDate(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }

  function renderHistory() {
    if (!ChurnAI.history) return;

    var stats = ChurnAI.history.stats();
    byId('histTotal').textContent = ChurnAI.formatNumber(stats.total);
    byId('histHigh').textContent = ChurnAI.formatNumber(stats.high);
    byId('histMedium').textContent = ChurnAI.formatNumber(stats.medium);
    byId('histLow').textContent = ChurnAI.formatNumber(stats.low);
    byId('histAvg').textContent = ChurnAI.formatNumber(stats.averageProbability, 1) + '%';

    var search = byId('histSearch') ? byId('histSearch').value : '';
    var risk = byId('histRisk') ? byId('histRisk').value : 'all';
    var rows = ChurnAI.history.query({ search: search, risk: risk });

    var body = byId('histBody');
    var wrap = byId('histTableWrap');
    var empty = byId('histEmpty');

    if (body) {
      body.innerHTML = rows.map(function (rec) {
        var pct = Number(rec.probabilityPct) || 0;
        var tone = rec.risk === 'High' ? 'is-high' : (rec.risk === 'Medium' ? 'is-med' : 'is-low');
        var badgeClass = rec.risk === 'High' ? 'badge--high' : (rec.risk === 'Medium' ? 'badge--medium' : 'badge--low');
        return '<tr>' +
          '<td class="cell-mono">' + rec.customerId + '</td>' +
          '<td>' + formatDate(rec.createdAt) + '</td>' +
          '<td>' +
            '<span class="cell-prob">' +
              '<span class="cell-prob__bar"><span class="cell-prob__fill ' + tone + '" style="width:' + Math.min(100, pct).toFixed(1) + '%"></span></span>' +
              '<span class="cell-prob__num">' + pct.toFixed(1) + '%</span>' +
            '</span>' +
          '</td>' +
          '<td><span class="badge ' + badgeClass + '">' + rec.risk + '</span></td>' +
          '<td class="cell-strong">' + (rec.label || '—') + '</td>' +
        '</tr>';
      }).join('');
    }

    var hasRows = rows.length > 0;
    if (wrap) wrap.hidden = !hasRows;
    if (empty) empty.hidden = hasRows;
  }

  function initHistory() {
    if (!byId('histBody')) return;

    seedHistoryIfEmpty();

    var search = byId('histSearch');
    var risk = byId('histRisk');
    var reset = byId('histReset');

    if (search) search.addEventListener('input', renderHistory);
    if (risk) risk.addEventListener('change', renderHistory);

    if (reset) {
      reset.addEventListener('click', function () {
        if (!window.confirm('Reset the entire prediction history? This cannot be undone.')) return;
        ChurnAI.history.clear();
        renderHistory();
        ChurnAI.toast('Prediction history cleared.', 'info');
      });
    }

    renderHistory();
  }

  /* =================================================================
     REPORTS
     ================================================================= */
  function initReports() {
    qsa('[data-report]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        ChurnAI.toast('Demo report generated — connect your FastAPI backend to export real data.', 'info', {
          title: btn.getAttribute('data-report') || 'Report'
        });
      });
    });

    var generate = byId('generateReport');
    if (generate) {
      generate.addEventListener('click', function () {
        if (generate.disabled) return;
        var original = generate.innerHTML;
        generate.disabled = true;
        generate.innerHTML = '<span class="spinner"></span> Generating…';

        window.setTimeout(function () {
          generate.disabled = false;
          generate.innerHTML = original;
          refreshIcons();
          var type = byId('reportType') ? byId('reportType').options[byId('reportType').selectedIndex].text : 'Report';
          ChurnAI.toast('“' + type + '” is ready — connect your FastAPI backend to download the full export.', 'success', {
            title: 'Report generated'
          });
        }, 1200);
      });
    }
  }

  /* =================================================================
     SETTINGS
     ================================================================= */
  function initSettings() {
    // ---- Decision threshold slider ----
    var range = byId('thresholdRange');
    var readout = byId('thresholdReadout');
    if (range && readout) {
      var sync = function () { readout.textContent = Number(range.value).toFixed(2); };
      range.addEventListener('input', sync);
      sync();
    }

    // ---- Backend connection (read live values from api.js) ----
    var CONFIG = ChurnAI.api ? ChurnAI.api.CONFIG : null;
    if (CONFIG) {
      var modeEl = byId('apiMode');
      var baseEl = byId('apiBase');
      var endpointEl = byId('apiEndpoint');
      var badge = byId('apiModeBadge');

      if (modeEl) modeEl.textContent = CONFIG.mode;
      if (baseEl) baseEl.textContent = CONFIG.baseUrl;
      if (endpointEl) endpointEl.textContent = 'POST ' + CONFIG.endpoint;
      if (badge) {
        badge.textContent = 'Mode: ' + CONFIG.mode;
        badge.classList.toggle('badge--low', CONFIG.mode === 'live');
        badge.classList.toggle('badge--neutral', CONFIG.mode !== 'live');
      }
    }

    var testBtn = byId('testConnection');
    if (testBtn) {
      testBtn.addEventListener('click', function () {
        if (testBtn.disabled) return;
        var original = testBtn.innerHTML;
        testBtn.disabled = true;
        testBtn.innerHTML = '<span class="spinner"></span> Testing…';

        ChurnAI.api.checkHealth().then(function (result) {
          testBtn.disabled = false;
          testBtn.innerHTML = original;
          refreshIcons();

          if (result.mode === 'demo') {
            ChurnAI.toast('Running in demo mode. Set CONFIG.mode = \'live\' in js/api.js to reach the FastAPI service.', 'info', {
              title: 'Demo mode'
            });
          } else if (result.ok) {
            ChurnAI.toast('Connected to the FastAPI service (status ' + result.status + ').', 'success', {
              title: 'Connection OK'
            });
          } else {
            ChurnAI.toast('Could not reach the prediction service. Is FastAPI running on ' + CONFIG.baseUrl + '?', 'error', {
              title: 'Connection failed'
            });
          }
        });
      });
    }

    // ---- Appearance switch ----
    var themeSwitch = byId('themeSwitch');
    if (themeSwitch) {
      themeSwitch.checked = ChurnAI.theme && ChurnAI.theme.get() === 'light';
      themeSwitch.addEventListener('change', function () {
        if (ChurnAI.theme) ChurnAI.theme.toggle();
      });
    }

    // ---- Notification switches (demo only) ----
    [
      { id: 'notifyEmail', name: 'Email alerts' },
      { id: 'notifyDigest', name: 'Weekly digest' },
      { id: 'notifyHigh', name: 'High-risk alerts' }
    ].forEach(function (item) {
      var el = byId(item.id);
      if (!el) return;
      el.addEventListener('change', function () {
        ChurnAI.toast(item.name + (el.checked ? ' enabled.' : ' disabled.'), 'info', { duration: 2000 });
      });
    });
  }

  /* =================================================================
     PANELS + SIDEBAR NAVIGATION
     ================================================================= */
  function currentPanelId() {
    var active = qs('.side-link.is-active');
    return active ? active.getAttribute('data-panel') : 'overview';
  }

  /** Re-run the entrance counters for a freshly shown panel. */
  function runCounters(panel) {
    qsa('[data-count]', panel).forEach(function (el) {
      delete el.dataset.counted;
      ChurnAI.animateCount(el);
    });
  }

  function activatePanel(panelId) {
    var target = byId('panel-' + panelId);
    if (!target) return;

    qsa('.view-panel').forEach(function (panel) {
      var isTarget = panel === target;
      panel.classList.remove('is-active');
      panel.classList.toggle('hidden', !isTarget);
    });
    // Re-add the class so the entrance animation replays on every switch.
    void target.offsetWidth;
    target.classList.add('is-active');

    qsa('.side-link').forEach(function (link) {
      var isActive = link.getAttribute('data-panel') === panelId;
      link.classList.toggle('is-active', isActive);
      if (isActive) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });

    // Topbar title + breadcrumb
    var title = target.getAttribute('data-title') || '';
    if (byId('pageTitle')) byId('pageTitle').textContent = title;
    if (byId('crumbCurrent')) byId('crumbCurrent').textContent = title;

    closeSidebar();

    // Counters + charts must run after the panel is visible.
    window.requestAnimationFrame(function () {
      runCounters(target);
      ensurePanelCharts(panelId);
    });
  }

  function initPanels() {
    qsa('.side-link').forEach(function (link) {
      link.addEventListener('click', function () {
        activatePanel(link.getAttribute('data-panel'));
      });
    });
  }

  /* =================================================================
     OFF-CANVAS SIDEBAR (< 1024px)
     ================================================================= */
  var sidebarEl = null;
  var backdropEl = null;
  var menuBtn = null;

  function openSidebar() {
    if (!sidebarEl || !backdropEl) return;
    sidebarEl.classList.add('is-open');
    backdropEl.hidden = false;
    window.requestAnimationFrame(function () { backdropEl.classList.add('is-visible'); });
    if (menuBtn) menuBtn.setAttribute('aria-expanded', 'true');
  }

  function closeSidebar() {
    if (!sidebarEl || !backdropEl) return;
    if (!sidebarEl.classList.contains('is-open')) return;
    sidebarEl.classList.remove('is-open');
    backdropEl.classList.remove('is-visible');
    window.setTimeout(function () { backdropEl.hidden = true; }, 320);
    if (menuBtn) menuBtn.setAttribute('aria-expanded', 'false');
  }

  function initSidebar() {
    sidebarEl = byId('sidebar');
    backdropEl = byId('sidebarBackdrop');
    menuBtn = qs('[data-sidebar-toggle]');

    if (menuBtn) {
      menuBtn.addEventListener('click', function () {
        if (sidebarEl.classList.contains('is-open')) closeSidebar();
        else openSidebar();
      });
    }
    if (backdropEl) backdropEl.addEventListener('click', closeSidebar);

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') closeSidebar();
    });
  }

  /* =================================================================
     MISC TOPBAR WIDGETS
     ================================================================= */
  function initTopbar() {
    var bell = qs('.topbar__bell');
    if (bell) {
      bell.addEventListener('click', function () {
        ChurnAI.toast('You are all caught up — no new notifications.', 'info', { duration: 2200 });
      });
    }

    var dateRange = byId('dateRange');
    if (dateRange) {
      dateRange.addEventListener('change', function () {
        var label = dateRange.options[dateRange.selectedIndex].text;
        ChurnAI.toast('Date range set to “' + label + '”.', 'info', { duration: 1800 });
      });
    }
  }

  /* Global topbar search feeds the Overview customer table. */
  function initGlobalSearch(overviewTable) {
    var input = byId('globalSearch');
    if (!input) return;

    var timer = null;
    input.addEventListener('input', function () {
      var value = input.value;
      window.clearTimeout(timer);
      timer = window.setTimeout(function () {
        if (!value) return;
        if (currentPanelId() !== 'overview') activatePanel('overview');
        window.setTimeout(function () {
          if (overviewTable) overviewTable.setSearch(value);
        }, 60);
      }, 260);
    });
  }

  /* =================================================================
     BOOT
     ================================================================= */
  function boot() {
    readTheme();
    applyChartDefaults();

    initSidebar();
    initPanels();

    var ovTable = createCustomerTable(byId('ovTable'));
    createCustomerTable(byId('anTable'));

    renderRiskRows();
    renderFactors();
    renderSegments();
    initHistory();
    initReports();
    initSettings();
    initTopbar();
    initGlobalSearch(ovTable);

    // Charts for the initially-visible panel.
    ensurePanelCharts('overview');

    refreshIcons();
  }

  /* Re-theme charts whenever main.js flips the theme. */
  window.addEventListener('churnai:themechange', function () {
    readTheme();
    applyChartDefaults();
    rebuildAllCharts();
  });

  if (!ChurnAI.theme) {
    // main.js has not loaded — nothing meaningful can run.
    return;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
