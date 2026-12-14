/* ============================================================
   CHURN.AI — Frontend Logic
   Vanilla JS · Demo mode (no ML connection)
   ============================================================ */
(function () {
  'use strict';

  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  // ---------- Theme Engine ----------
  var THEME_KEY = 'churnai.theme';
  function getTheme() {
    var t = document.documentElement.getAttribute('data-theme');
    return (t === 'light') ? 'light' : 'dark';
  }
  function setTheme(theme, silent) {
    theme = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'light' ? '#EEF1F9' : '#080D1A');
    try { localStorage.setItem(THEME_KEY, theme); } catch (e) {}
    $$('.theme-opt').forEach(function (b) { b.classList.toggle('is-active', b.dataset.theme === theme); });
    if (!silent) window.dispatchEvent(new CustomEvent('churnai:themechange', { detail: { theme: theme } }));
  }
  function initTheme() {
    setTheme(getTheme(), true);
    document.addEventListener('click', function (e) {
      var t = e.target.closest('[data-theme]');
      if (t && t.classList && t.classList.contains('theme-opt')) { setTheme(t.dataset.theme); }
      var toggle = e.target.closest('#themeToggle');
      if (toggle) { e.preventDefault(); setTheme(getTheme() === 'dark' ? 'light' : 'dark'); }
    });
    $$('.theme-opt').forEach(function (b) { b.classList.toggle('is-active', b.dataset.theme === getTheme()); });
  }

  // ---------- Toast ----------
  function toast(msg, type, opts) {
    opts = opts || {};
    type = type || 'info';
    var icons = { success: 'check-circle-2', error: 'x-circle', warning: 'alert-triangle', info: 'info' };
    var stack = $('#toastStack');
    var el = document.createElement('div');
    el.className = 'toast toast--' + type;
    el.innerHTML = '<i data-lucide="' + icons[type] + '" class="toast__icon"></i>' +
      '<div class="toast__body"><strong>' + (opts.title || '') + '</strong><p>' + msg + '</p></div>';
    stack.appendChild(el);
    if (window.lucide) lucide.createIcons({ nodes: [el] });
    setTimeout(function () {
      el.classList.add('removing');
      setTimeout(function () { el.remove(); }, 250);
    }, opts.duration || 3200);
  }

  // ---------- Counters ----------
  function animateCount(el) {
    var target = parseFloat(el.dataset.count);
    var decimals = parseInt(el.dataset.decimals || '0', 10);
    var suffix = el.dataset.suffix || '';
    var prefix = el.dataset.prefix || '';
    var duration = 1400;
    var start = performance.now();
    function tick(now) {
      var p = Math.min((now - start) / duration, 1);
      var eased = 1 - Math.pow(1 - p, 3);
      var val = target * eased;
      el.textContent = prefix + val.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + suffix;
      if (p < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }
  function initCounters(scope) {
    $$('[data-count]', scope).forEach(animateCount);
  }

  // ---------- Navigation ----------
  function initNav() {
    var navItems = $$('.nav-item');
    var views = $$('.view');

    function showView(name) {
      navItems.forEach(function (n) { n.classList.toggle('is-active', n.dataset.view === name); });
      views.forEach(function (v) { v.classList.toggle('is-active', v.dataset.view === name); });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      // Lazy init counters & charts for the view
      var view = $('.view[data-view="' + name + '"]');
      if (view) {
        initCounters(view);
        initChartsForView(name);
      }
    }

    navItems.forEach(function (n) { n.addEventListener('click', function () { showView(n.dataset.view); closeSidebarMobile(); }); });
    $$('[data-view]').forEach(function (el) {
      if (el.tagName === 'A') el.addEventListener('click', function (e) { e.preventDefault(); showView(el.dataset.view); });
    });

    // Default view
    showView('dashboard');
    window.__showView = showView;
  }

  function closeSidebarMobile() {
    var sb = $('#sidebar');
    if (window.innerWidth <= 900) sb.classList.remove('is-open');
  }

  // ---------- Sidebar ----------
  function initSidebar() {
    var sb = $('#sidebar');
    $('#sidebarCollapse').addEventListener('click', function () {
      var collapsed = sb.dataset.collapsed === 'true';
      sb.dataset.collapsed = collapsed ? 'false' : 'true';
    });
    $('#mobileMenu').addEventListener('click', function () {
      sb.classList.toggle('is-open');
    });
    document.addEventListener('click', function (e) {
      if (window.innerWidth > 900) return;
      if (!sb.contains(e.target) && !e.target.closest('#mobileMenu')) sb.classList.remove('is-open');
    });
  }

  // ---------- Topnav ----------
  function initTopnav() {
    var d = new Date();
    $('#currentDate').textContent = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });

    $('#profileBtn').addEventListener('click', function (e) {
      e.stopPropagation();
      $('#profileMenu').classList.toggle('is-open');
    });
    document.addEventListener('click', function () { $('#profileMenu').classList.remove('is-open'); });

    $('#notifBtn').addEventListener('click', function () {
      toast('You have 3 new high-risk alerts.', 'info', { title: 'Notifications' });
    });

    $('#globalSearch').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && this.value.trim()) {
        toast('Searching for "' + this.value.trim() + '"…', 'info', { title: 'Global Search' });
      }
    });
  }

  // ---------- Chart helpers ----------
  var charts = {};
  function chartColors() {
    var isLight = getTheme() === 'light';
    return {
      grid: isLight ? 'rgba(15,23,42,0.06)' : 'rgba(148,163,184,0.08)',
      text: isLight ? '#64748B' : '#94A3B8',
      blue: '#3B82F6', cyan: '#22D3EE', purple: '#8B5CF6',
      green: '#22C55E', amber: '#F59E0B', red: '#EF4444'
    };
  }
  function baseOptions() {
    var c = chartColors();
    return {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { labels: { color: c.text, usePointStyle: true, padding: 16, font: { size: 12 } } } },
      scales: {
        x: { grid: { color: c.grid }, ticks: { color: c.text, font: { size: 11 } } },
        y: { grid: { color: c.grid }, ticks: { color: c.text, font: { size: 11 } }, beginAtZero: true }
      }
    };
  }

  function destroyChart(id) { if (charts[id]) { charts[id].destroy(); delete charts[id]; } }

  // ---------- Dashboard Charts ----------
  function initDashboardCharts() {
    var c = chartColors();
    var months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

    // Growth
    destroyChart('growthChart');
    charts.growthChart = new Chart($('#growthChart'), {
      type: 'line',
      data: { labels: months, datasets: [{
        label: 'New Customers', data: [420,480,510,560,610,680,720,790,830,890,940,1010],
        borderColor: c.blue, backgroundColor: 'rgba(59,130,246,0.12)',
        fill: true, tension: 0.4, borderWidth: 2.5, pointRadius: 3, pointBackgroundColor: c.blue
      }]},
      options: baseOptions()
    });

    // Doughnut
    destroyChart('doughnutChart');
    charts.doughnutChart = new Chart($('#doughnutChart'), {
      type: 'doughnut',
      data: { labels: ['Low Risk','Medium Risk','High Risk'], datasets: [{
        data: [3120, 2054, 1869],
        backgroundColor: [c.green, c.amber, c.red],
        borderColor: 'transparent', borderWidth: 0, hoverOffset: 8
      }]},
      options: { responsive: true, maintainAspectRatio: false, cutout: '68%',
        plugins: { legend: { position: 'bottom', labels: { color: c.text, usePointStyle: true, padding: 14, font: { size: 12 } } } } }
    });

    // Churn trend
    destroyChart('churnTrendChart');
    charts.churnTrendChart = new Chart($('#churnTrendChart'), {
      type: 'bar',
      data: { labels: months, datasets: [{
        label: 'Churned', data: [120,132,141,128,156,149,163,171,158,169,182,200],
        backgroundColor: c.red, borderRadius: 6, barPercentage: 0.6
      }]},
      options: baseOptions()
    });

    // Retention
    destroyChart('retentionChart');
    charts.retentionChart = new Chart($('#retentionChart'), {
      type: 'line',
      data: { labels: ['0','6','12','18','24','30','36','48','60','72'], datasets: [{
        label: 'Retention %', data: [100,82,71,63,58,54,51,48,46,45],
        borderColor: c.cyan, backgroundColor: 'rgba(34,211,238,0.12)',
        fill: true, tension: 0.4, borderWidth: 2.5, pointRadius: 3
      }]},
      options: baseOptions()
    });
  }

  // ---------- Analytics Charts ----------
  function initAnalyticsCharts() {
    var c = chartColors();

    destroyChart('contractChart');
    charts.contractChart = new Chart($('#contractChart'), {
      type: 'bar',
      data: { labels: ['Month-to-month','One year','Two year'], datasets: [
        { label: 'Churned', data: [1451, 220, 98], backgroundColor: c.red, borderRadius: 6, barPercentage: 0.5 },
        { label: 'Retained', data: [2220, 1120, 1834], backgroundColor: c.green, borderRadius: 6, barPercentage: 0.5 }
      ]},
      options: baseOptions()
    });

    destroyChart('paymentChart');
    charts.paymentChart = new Chart($('#paymentChart'), {
      type: 'doughnut',
      data: { labels: ['Electronic check','Mailed check','Bank transfer','Credit card'], datasets: [{
        data: [1071, 308, 258, 232],
        backgroundColor: [c.red, c.amber, c.blue, c.green], borderWidth: 0
      }]},
      options: { responsive: true, maintainAspectRatio: false, cutout: '62%',
        plugins: { legend: { position: 'bottom', labels: { color: c.text, usePointStyle: true, padding: 12, font: { size: 11 } } } } }
    });

    destroyChart('internetChart');
    charts.internetChart = new Chart($('#internetChart'), {
      type: 'bar',
      data: { labels: ['DSL','Fiber optic','No'], datasets: [
        { label: 'Churned', data: [459, 1297, 113], backgroundColor: c.red, borderRadius: 6, barPercentage: 0.55 },
        { label: 'Retained', data: [1962, 1799, 1413], backgroundColor: c.green, borderRadius: 6, barPercentage: 0.55 }
      ]},
      options: baseOptions()
    });

    destroyChart('chargesChart');
    charts.chargesChart = new Chart($('#chargesChart'), {
      type: 'bar',
      data: { labels: ['<$30','$30-60','$60-90','$90-120','$120+'], datasets: [{
        label: 'Customers', data: [920, 1450, 1820, 1680, 1173],
        backgroundColor: [c.cyan, c.blue, c.purple, c.amber, c.red], borderRadius: 6
      }]},
      options: baseOptions()
    });

    destroyChart('tenureChart');
    charts.tenureChart = new Chart($('#tenureChart'), {
      type: 'line',
      data: { labels: ['0-6','7-12','13-24','25-36','37-48','49-60','61-72'], datasets: [
        { label: 'Churn Rate %', data: [42, 28, 22, 16, 11, 8, 5],
          borderColor: c.red, backgroundColor: 'rgba(239,68,68,0.12)', fill: true, tension: 0.4, borderWidth: 2.5 }
      ]},
      options: baseOptions()
    });

    destroyChart('segmentChart');
    charts.segmentChart = new Chart($('#segmentChart'), {
      type: 'polarArea',
      data: { labels: ['Loyal','At-Risk','New','Churned'], datasets: [{
        data: [2800, 1500, 874, 1869],
        backgroundColor: ['rgba(34,197,94,0.6)','rgba(245,158,11,0.6)','rgba(59,130,246,0.6)','rgba(239,68,68,0.6)'], borderWidth: 0
      }]},
      options: { responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom', labels: { color: c.text, usePointStyle: true, padding: 12, font: { size: 11 } } } },
        scales: { r: { grid: { color: chartColors().grid }, ticks: { color: c.text, backdropColor: 'transparent' } } } }
    });
  }

  // ---------- Model ROC ----------
  function initModelCharts() {
    var c = chartColors();
    destroyChart('rocChart');
    var fpr = [], tpr = [];
    for (var i = 0; i <= 1; i += 0.05) { fpr.push(i); tpr.push(Math.min(1, Math.pow(i, 0.35))); }
    charts.rocChart = new Chart($('#rocChart'), {
      type: 'line',
      data: { datasets: [
        { label: 'ROC Curve', data: fpr.map(function (x, i) { return { x: x, y: tpr[i] }; }),
          borderColor: c.blue, backgroundColor: 'rgba(59,130,246,0.1)', fill: true, tension: 0.3, borderWidth: 2.5, pointRadius: 0 },
        { label: 'Random', data: [{x:0,y:0},{x:1,y:1}], borderColor: c.text, borderDash: [6,6], borderWidth: 1.5, pointRadius: 0, fill: false }
      ]},
      options: { responsive: true, maintainAspectRatio: false,
        scales: {
          x: { type: 'linear', min: 0, max: 1, title: { display: true, text: 'False Positive Rate', color: c.text }, grid: { color: c.grid }, ticks: { color: c.text } },
          y: { min: 0, max: 1, title: { display: true, text: 'True Positive Rate', color: c.text }, grid: { color: c.grid }, ticks: { color: c.text } }
        },
        plugins: { legend: { labels: { color: c.text, usePointStyle: true, padding: 12 } } } }
    });
  }

  function initChartsForView(name) {
    if (name === 'dashboard') initDashboardCharts();
    if (name === 'analytics') initAnalyticsCharts();
    if (name === 'model') initModelCharts();
  }

  // Re-render all visible charts on theme change
  window.addEventListener('churnai:themechange', function () {
    var active = $('.view.is-active');
    if (active) initChartsForView(active.dataset.view);
  });

  // ---------- Recent Activity Table ----------
  function initRecentTable() {
    var data = [
      { name: 'Olivia Bennett', plan: 'Fiber 1G', tenure: 48, charges: 99.5, risk: 'Low', status: 'Retained' },
      { name: 'Ethan Carter', plan: 'DSL Basic', tenure: 4, charges: 45.2, risk: 'High', status: 'Churned' },
      { name: 'Sophia Patel', plan: 'Fiber 500', tenure: 22, charges: 74.9, risk: 'Medium', status: 'Retained' },
      { name: 'Liam Nguyen', plan: 'Fiber 1G', tenure: 61, charges: 110.0, risk: 'Low', status: 'Retained' },
      { name: 'Mia Rossi', plan: 'DSL Basic', tenure: 8, charges: 39.9, risk: 'High', status: 'Churned' },
      { name: 'Noah Kim', plan: 'Fiber 500', tenure: 35, charges: 69.0, risk: 'Medium', status: 'Retained' }
    ];
    var tbody = $('#recentTableBody');
    tbody.innerHTML = data.map(function (r) {
      var riskBadge = r.risk === 'Low' ? 'badge--green' : r.risk === 'High' ? 'badge--red' : 'badge--amber';
      var statusBadge = r.status === 'Retained' ? 'badge--green' : 'badge--red';
      var initials = r.name.split(' ').map(function (n) { return n[0]; }).join('');
      return '<tr>' +
        '<td><div class="customer-cell"><div class="avatar">' + initials + '</div><div><strong>' + r.name + '</strong></div></div></td>' +
        '<td>' + r.plan + '</td>' +
        '<td>' + r.tenure + ' mo</td>' +
        '<td>$' + r.charges.toFixed(2) + '</td>' +
        '<td><span class="badge ' + riskBadge + '">' + r.risk + '</span></td>' +
        '<td><span class="badge ' + statusBadge + '">' + r.status + '</span></td>' +
        '</tr>';
    }).join('');
  }

  // ---------- Customer Insights Table ----------
  var CUSTOMERS = (function () {
    var names = ['Olivia Bennett','Ethan Carter','Sophia Patel','Liam Nguyen','Mia Rossi','Noah Kim','Ava Martinez','Lucas Brown','Isabella Lee','Mason Davis','Charlotte Wilson','Logan Moore','Amelia Taylor','Ethan Anderson','Harper Thomas','Benjamin Lee','Evelyn White','James Harris','Abigail Martin','Henry Thompson','Emily Garcia','Alexander Martinez','Elizabeth Brown','Daniel Robinson','Ella Clark','Matthew Lewis','Scarlett Walker','Joseph Hall','Grace Allen','Samuel Young','Chloe King','Andrew Wright','Zoey Scott','Joseph Green','Lily Adams','Christopher Baker','Aria Nelson','Ryan Carter','Hannah Mitchell','Jason Perez','Layla Roberts','Aaron Cook','Aubrey Murphy','Nathan Reed','Eleanor Bailey','Christian Cooper','Madison Reed','Hunter Peterson','Ella Foster','Dylan Cox'];
    var plans = ['Fiber 1G','Fiber 500','DSL Basic','DSL Plus'];
    var contracts = ['Month-to-month','One year','Two year'];
    var statuses = ['Retained','Churned'];
    var out = [];
    for (var i = 0; i < names.length; i++) {
      var s = statuses[i % 3 === 0 ? 1 : 0];
      var risk = s === 'Churned' ? 'High' : (i % 5 === 0 ? 'Medium' : 'Low');
      out.push({
        id: 'CUST-' + (1000 + i),
        name: names[i],
        email: names[i].toLowerCase().replace(' ', '.') + '@churnai.io',
        plan: plans[i % plans.length],
        contract: contracts[i % contracts.length],
        tenure: (i * 7) % 72 + 1,
        monthly: 39.9 + (i * 3.7) % 80,
        risk: risk,
        status: s
      });
    }
    return out;
  })();

  var tableState = { page: 1, perPage: 8, sortKey: 'name', sortDir: 'asc', search: '', churnFilter: '', contractFilter: '' };

  function filterCustomers() {
    var q = tableState.search.toLowerCase();
    return CUSTOMERS.filter(function (c) {
      if (tableState.churnFilter && c.status !== tableState.churnFilter) return false;
      if (tableState.contractFilter && c.contract !== tableState.contractFilter) return false;
      if (q && !(c.name.toLowerCase().includes(q) || c.id.toLowerCase().includes(q) || c.email.toLowerCase().includes(q))) return false;
      return true;
    }).sort(function (a, b) {
      var av = a[tableState.sortKey], bv = b[tableState.sortKey];
      if (typeof av === 'number') { av = av; bv = bv; } else { av = String(av).toLowerCase(); bv = String(bv).toLowerCase(); }
      if (av < bv) return tableState.sortDir === 'asc' ? -1 : 1;
      if (av > bv) return tableState.sortDir === 'asc' ? 1 : -1;
      return 0;
    });
  }

  function renderCustomerTable() {
    var filtered = filterCustomers();
    var totalPages = Math.max(1, Math.ceil(filtered.length / tableState.perPage));
    if (tableState.page > totalPages) tableState.page = totalPages;
    var start = (tableState.page - 1) * tableState.perPage;
    var pageData = filtered.slice(start, start + tableState.perPage);

    var tbody = $('#custTableBody');
    if (pageData.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:40px;color:var(--text-3)">No customers match your filters.</td></tr>';
    } else {
      tbody.innerHTML = pageData.map(function (r) {
        var riskBadge = r.risk === 'Low' ? 'badge--green' : r.risk === 'High' ? 'badge--red' : 'badge--amber';
        var statusBadge = r.status === 'Retained' ? 'badge--green' : 'badge--red';
        var initials = r.name.split(' ').map(function (n) { return n[0]; }).join('');
        return '<tr>' +
          '<td><div class="customer-cell"><div class="avatar">' + initials + '</div><div><strong>' + r.name + '</strong><small>' + r.id + '</small></div></div></td>' +
          '<td>' + r.contract + '</td>' +
          '<td>' + r.tenure + ' mo</td>' +
          '<td>$' + r.monthly.toFixed(2) + '</td>' +
          '<td><span class="badge ' + riskBadge + '">' + r.risk + '</span></td>' +
          '<td><span class="badge ' + statusBadge + '">' + r.status + '</span></td>' +
          '<td><button class="btn btn--ghost btn--sm" data-name="' + r.name + '"><i data-lucide="eye"></i>View</button></td>' +
          '</tr>';
      }).join('');
      if (window.lucide) lucide.createIcons({ nodes: [tbody] });
    }

    // Pagination
    var pag = $('#pagination');
    var pages = [];
    for (var i = 1; i <= totalPages; i++) pages.push(i);
    pag.innerHTML = '<span class="pagination__info">Showing ' + (pageData.length ? start + 1 : 0) + '–' + (start + pageData.length) + ' of ' + filtered.length + '</span>' +
      '<div class="pagination__pages">' +
      '<button class="page-btn" data-page="prev" ' + (tableState.page === 1 ? 'disabled' : '') + '><i data-lucide="chevron-left"></i></button>' +
      pages.map(function (p) { return '<button class="page-btn ' + (p === tableState.page ? 'is-active' : '') + '" data-page="' + p + '">' + p + '</button>'; }).join('') +
      '<button class="page-btn" data-page="next" ' + (tableState.page === totalPages ? 'disabled' : '') + '><i data-lucide="chevron-right"></i></button>' +
      '</div>';
    if (window.lucide) lucide.createIcons({ nodes: [pag] });

    pag.querySelectorAll('.page-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        var p = b.dataset.page;
        if (p === 'prev') tableState.page = Math.max(1, tableState.page - 1);
        else if (p === 'next') tableState.page = Math.min(totalPages, tableState.page + 1);
        else tableState.page = parseInt(p, 10);
        renderCustomerTable();
      });
    });

    tbody.querySelectorAll('[data-name]').forEach(function (b) {
      b.addEventListener('click', function () {
        var name = b.dataset.name;
        var c = CUSTOMERS.find(function (x) { return x.name === name; });
        if (c) toast(c.name + ' · ' + c.plan + ' · ' + c.contract, 'info', { title: 'Customer Details' });
      });
    });
  }

  function initCustomerTable() {
    $('#custSearch').addEventListener('input', function () { tableState.search = this.value; tableState.page = 1; renderCustomerTable(); });
    $('#custChurnFilter').addEventListener('change', function () { tableState.churnFilter = this.value; tableState.page = 1; renderCustomerTable(); });
    $('#custContractFilter').addEventListener('change', function () { tableState.contractFilter = this.value; tableState.page = 1; renderCustomerTable(); });

    $$('#custTable thead th[data-sort]').forEach(function (th) {
      th.addEventListener('click', function () {
        var key = th.dataset.sort;
        if (tableState.sortKey === key) tableState.sortDir = tableState.sortDir === 'asc' ? 'desc' : 'asc';
        else { tableState.sortKey = key; tableState.sortDir = 'asc'; }
        renderCustomerTable();
      });
    });

    renderCustomerTable();
  }

  // ---------- Prediction (Demo) ----------
  function demoPredict(formData) {
    // Transparent logistic-style heuristic (NOT a trained model)
    var z = 0;
    z += formData.contract === 'Month-to-month' ? 1.4 : formData.contract === 'One year' ? -0.3 : -1.1;
    z += formData.internetservice === 'Fiber optic' ? 0.9 : formData.internetservice === 'DSL' ? 0.2 : -1.0;
    z += formData.paymentmethod === 'Electronic check' ? 0.7 : -0.2;
    z += formData.tenure <= 6 ? 1.1 : formData.tenure <= 12 ? 0.4 : formData.tenure <= 24 ? 0 : -0.7;
    z += formData.onlinesecurity === 'No' ? 0.4 : -0.4;
    z += formData.techsupport === 'No' ? 0.4 : -0.4;
    z += formData.monthly > 80 ? 0.5 : 0;
    z += formData.paperless === 'Yes' ? 0.3 : 0;
    z += formData.partner === 'No' ? 0.3 : -0.2;
    z += formData.dependents === 'No' ? 0.2 : -0.2;
    var p = 1 / (1 + Math.exp(-z));
    p = Math.max(0.02, Math.min(0.98, p));
    var level = p < 0.30 ? 'Low' : p < 0.60 ? 'Medium' : 'High';
    var recs = [];
    if (formData.contract === 'Month-to-month') recs.push('Offer a 1-year or 2-year contract with a loyalty discount to lock in retention.');
    if (formData.internetservice === 'Fiber optic') recs.push('Fiber customers churn more — send a satisfaction survey and bundle streaming add-ons.');
    if (formData.onlinesecurity === 'No') recs.push('Pitch Online Security & Tech Support add-ons to increase switching costs.');
    if (formData.tenure <= 12) recs.push('Early-tenure customers are fragile — assign a success manager for onboarding.');
    if (formData.paymentmethod === 'Electronic check') recs.push('Recommend auto-pay (bank/card) to reduce friction and missed payments.');
    if (recs.length === 0) recs.push('Maintain current service quality; this customer shows healthy retention signals.');
    var monthly = parseFloat(formData.monthly) || 0;
    var annual = monthly * 12;
    var loss = annual * p;
    return { probability: p, probabilityPct: +(p * 100).toFixed(1), level: level, recs: recs, monthly: monthly, annual: +annual.toFixed(2), loss: +loss.toFixed(2) };
  }

  function initPrediction() {
    var form = $('#predictForm');
    var btn = $('#predictBtn');
    var empty = $('#resultEmpty');
    var card = $('#resultCard');

    form.addEventListener('reset', function () {
      setTimeout(function () { card.classList.add('hidden'); empty.classList.remove('hidden'); }, 50);
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!form.checkValidity()) { form.reportValidity(); return; }

      var original = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner"></span><span>Analysing…</span>';

      var fd = new FormData(form);
      var data = {};
      fd.forEach(function (v, k) { data[k] = v; });
      data.tenure = parseInt(data.tenure, 10);
      data.monthly = parseFloat(data.monthly);

      setTimeout(function () {
        var r = demoPredict(data);

        // Gauge animation
        var gauge = $('#gaugeBar');
        var CIRC = 251.3;
        var offset = CIRC - (r.probabilityPct / 100) * CIRC;
        gauge.style.strokeDashoffset = CIRC;
        setTimeout(function () { gauge.style.strokeDashoffset = offset; }, 60);

        // Percentage counter
        var pct = $('#gaugePct');
        var start = performance.now();
        (function tick(now) {
          var p = Math.min((now - start) / 1200, 1);
          pct.textContent = (r.probabilityPct * (1 - Math.pow(1 - p, 3))).toFixed(1);
          if (p < 1) requestAnimationFrame(tick);
        })(start);

        $('#riskBadge').className = 'risk-badge ' + r.level.toLowerCase();
        $('#riskBadge').textContent = r.level + ' Risk';
        $('#verdict').textContent = r.level === 'High' ? 'Likely to Churn' : 'Likely to Stay';
        $('#verdictSub').textContent = 'Churn probability: ' + r.probabilityPct + '% · Risk thresholds: Low < 30%, Medium 30–60%, High > 60%';
        $('#resultMeta').textContent = 'Model: churn-rf-v2.4 · DEMO heuristic · ' + new Date().toLocaleTimeString();

        var fmt = function (n) { return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
        $('#revMonthly').textContent = fmt(r.monthly);
        $('#revAnnual').textContent = fmt(r.annual);
        $('#revLoss').textContent = fmt(r.loss);

        $('#recList').innerHTML = r.recs.map(function (t) { return '<li><i data-lucide="lightbulb"></i>' + t + '</li>'; }).join('');
        if (window.lucide) lucide.createIcons({ nodes: [$('#recList')] });

        empty.classList.add('hidden');
        card.classList.remove('hidden');

        btn.disabled = false;
        btn.innerHTML = original;
        toast('Prediction complete — ' + r.level + ' risk (' + r.probabilityPct + '%).', r.level === 'High' ? 'warning' : 'success', { title: 'Churn Analysis' });
      }, 1100);
    });
  }

  // ---------- Settings ----------
  function initSettings() {
    $('#healthBtn').addEventListener('click', function () {
      var b = $('#healthBtn');
      var orig = b.innerHTML;
      b.disabled = true; b.innerHTML = '<span class="spinner"></span> Testing…';
      setTimeout(function () {
        b.disabled = false; b.innerHTML = orig;
        toast('Backend not connected — running in DEMO mode. Set mode to "live" in api config to connect FastAPI.', 'info', { title: 'Connection Test', duration: 5000 });
      }, 1200);
    });
  }

  // ---------- Init ----------
  document.addEventListener('DOMContentLoaded', function () {
    if (window.lucide) lucide.createIcons();
    initTheme();
    initSidebar();
    initTopnav();
    initNav();
    initRecentTable();
    initPrediction();
    initSettings();
    // Customer table chart setup happens on view activation
    var insightsView = $('.view[data-view="insights"]');
    var observer = new MutationObserver(function () {
      if (insightsView.classList.contains('is-active')) { initCustomerTable(); observer.disconnect(); }
    });
    observer.observe(insightsView, { attributes: true, attributeFilter: ['class'] });
  });

  // Expose minimal API
  window.ChurnAI = { toast: toast, setTheme: setTheme };
})();
