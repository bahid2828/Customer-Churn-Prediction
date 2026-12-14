/* =====================================================================
   ChurnAI — prediction.js
   Page controller for prediction.html.

   Responsibilities
   ----------------
   • Read / write the 16-feature Telco form
   • Validate inputs and focus the first invalid control
   • Call window.ChurnAI.api.predictChurn() (ALL networking lives in api.js)
   • Animate the SVG probability gauge and render the full result
   • Persist results to window.ChurnAI.history and render the log

   Everything reusable (toasts, counters, icons, currency formatting) is
   delegated to window.ChurnAI rather than re-implemented here.
   ===================================================================== */
(function () {
  'use strict';

  var CH = window.ChurnAI;
  if (!CH || !CH.api || !CH.history) return;

  /* -----------------------------------------------------------------
     Sample quick profiles — realistic Telco Customer Churn values.
     Keys match ChurnAI.api.FEATURE_DEFAULTS exactly.
     ----------------------------------------------------------------- */
  var PROFILES = {
    highRisk: {
      Gender: 'Female', SeniorCitizen: 'No', Partner: 'No', Dependents: 'No',
      tenure: 3, PhoneService: 'Yes', InternetService: 'Fiber optic',
      OnlineSecurity: 'No', OnlineBackup: 'No', DeviceProtection: 'No', TechSupport: 'No',
      Contract: 'Month-to-month', PaperlessBilling: 'Yes', PaymentMethod: 'Electronic check',
      MonthlyCharges: 95.5, TotalCharges: 286.5
    },
    loyal: {
      Gender: 'Male', SeniorCitizen: 'No', Partner: 'Yes', Dependents: 'Yes',
      tenure: 68, PhoneService: 'Yes', InternetService: 'DSL',
      OnlineSecurity: 'Yes', OnlineBackup: 'Yes', DeviceProtection: 'Yes', TechSupport: 'Yes',
      Contract: 'Two year', PaperlessBilling: 'No', PaymentMethod: 'Bank transfer (automatic)',
      MonthlyCharges: 45.2, TotalCharges: 3073.6
    }
  };

  /* Field-level validation rules (only the required fields). */
  var NUMBER_KEYS = ['tenure', 'MonthlyCharges', 'TotalCharges'];

  var VALIDATORS = {
    Gender: { msg: 'Please select a gender.', test: function (v) { return v === 'Female' || v === 'Male'; } },
    tenure: { msg: 'Tenure must be between 0 and 72 months.', test: function (v) { return isRange(v, 0, 72); } },
    InternetService: { msg: 'Please select an internet service.', test: function (v) { return v === 'DSL' || v === 'Fiber optic' || v === 'No'; } },
    Contract: { msg: 'Please select a contract type.', test: function (v) { return v === 'Month-to-month' || v === 'One year' || v === 'Two year'; } },
    MonthlyCharges: { msg: 'Monthly charges must be between $0 and $200.', test: function (v) { return isRange(v, 0, 200); } },
    TotalCharges: { msg: 'Total charges must be between $0 and $10,000.', test: function (v) { return isRange(v, 0, 10000); } }
  };

  function isRange(value, min, max) {
    if (value === '' || value == null) return false;
    var n = Number(value);
    return isFinite(n) && n >= min && n <= max;
  }

  /* Geometry of the SVG gauge (r = 52). */
  var GAUGE_RADIUS = 52;
  var CIRCUMFERENCE = 2 * Math.PI * GAUGE_RADIUS;

  /* -----------------------------------------------------------------
     DOM references
     ----------------------------------------------------------------- */
  var form = document.getElementById('predictionForm');
  if (!form) return;

  var els = {
    submit: document.getElementById('submitBtn'),
    gauge: document.getElementById('gauge'),
    gaugeValue: document.getElementById('gaugeValue'),
    gaugePct: document.getElementById('gaugePct'),
    riskBadge: document.getElementById('resultRiskBadge'),
    demo: document.getElementById('resultDemo'),
    verdict: document.getElementById('resultVerdict'),
    thresholds: document.getElementById('resultThresholds'),
    revMonthly: document.getElementById('revMonthly'),
    revAnnual: document.getElementById('revAnnual'),
    revLoss: document.getElementById('revLoss'),
    recs: document.getElementById('resultRecs'),
    profile: document.getElementById('resultProfile'),
    meta: document.getElementById('resultMeta'),
    resultsEmpty: document.getElementById('resultsEmpty'),
    resultsSkeleton: document.getElementById('resultsSkeleton'),
    resultsError: document.getElementById('resultsError'),
    resultsErrorMessage: document.getElementById('resultsErrorMessage'),
    resultsContent: document.getElementById('resultsContent'),
    resultsRetry: document.getElementById('resultsRetry'),
    analyzeAnother: document.getElementById('analyzeAnother'),
    copyJson: document.getElementById('copyJson'),
    useSuggested: document.getElementById('useSuggested'),
    historySearch: document.getElementById('historySearch'),
    historyFilter: document.getElementById('historyFilter'),
    historyClear: document.getElementById('historyClear'),
    historyTotal: document.getElementById('historyTotal'),
    historyLow: document.getElementById('historyLow'),
    historyMedium: document.getElementById('historyMedium'),
    historyHigh: document.getElementById('historyHigh'),
    historyAvg: document.getElementById('historyAvg'),
    historyTableWrap: document.getElementById('historyTableWrap'),
    historyBody: document.getElementById('historyBody'),
    historyEmpty: document.getElementById('historyEmpty'),
    historyEmptyCta: document.getElementById('historyEmptyCta'),
    modelMode: document.getElementById('modelMode')
  };

  /* State */
  var submitOriginalHTML = '';
  var lastFeatures = null;
  var touched = false;

  /* =================================================================
     Small helpers
     ================================================================= */
  function qsa(selector, scope) {
    return Array.prototype.slice.call((scope || document).querySelectorAll(selector));
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDate(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleString(undefined, {
      year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
    });
  }

  function toneClass(level) {
    return String(level || '').toLowerCase();
  }

  function scrollToElement(el) {
    if (!el) return;
    var top = el.getBoundingClientRect().top + window.scrollY - 92;
    window.scrollTo({ top: top, behavior: 'smooth' });
  }

  /* =================================================================
     Switch helper — the checkbox drives the visible Yes/No caption
     ================================================================= */
  function updateSwitchState(input) {
    var label = input.closest('.switch');
    if (!label) return;
    var state = label.querySelector('.switch__state');
    if (state) state.textContent = input.checked ? 'Yes' : 'No';
  }

  /* =================================================================
     Reading & writing the form
     ================================================================= */
  /** Collect all 16 features; keys match FEATURE_DEFAULTS exactly. */
  function readFeatures() {
    var features = {};
    Object.keys(CH.api.FEATURE_DEFAULTS).forEach(function (key) {
      var el = form.elements[key];
      if (!el) return;
      if (el.type === 'checkbox') {
        features[key] = el.checked ? 'Yes' : 'No';       // switches emit strings
      } else if (NUMBER_KEYS.indexOf(key) !== -1) {
        features[key] = el.value === '' ? NaN : Number(el.value); // numbers
      } else {
        features[key] = el.value;
      }
    });
    return features;
  }

  /** Push a profile object into the form controls. */
  function applyFeatures(source) {
    Object.keys(CH.api.FEATURE_DEFAULTS).forEach(function (key) {
      var el = form.elements[key];
      if (!el) return;
      var value = source[key] != null ? source[key] : CH.api.FEATURE_DEFAULTS[key];
      if (el.type === 'checkbox') {
        el.checked = value === 'Yes' || value === true;
        updateSwitchState(el);
      } else {
        el.value = value;
      }
    });
    Object.keys(VALIDATORS).forEach(function (key) { setFieldError(key, ''); });
  }

  /* =================================================================
     Validation
     ================================================================= */
  function setFieldError(key, message) {
    var el = form.elements[key];
    var error = form.querySelector('[data-error-for="' + key + '"]');
    if (el) {
      if (message) el.setAttribute('aria-invalid', 'true');
      else el.removeAttribute('aria-invalid');
    }
    if (!error) return;
    if (message) {
      error.textContent = message;
      error.hidden = false;
    } else {
      error.textContent = '';
      error.hidden = true;
    }
  }

  /** Validate one field, remembering whether we already tried to submit. */
  function revalidate(key) {
    var el = form.elements[key];
    if (!el) return;
    var ok = VALIDATORS[key].test(el.value);
    if (ok || touched) setFieldError(key, ok ? '' : VALIDATORS[key].msg);
  }

  /** Validate every rule; returns the first invalid control or null. */
  function validateAll() {
    var firstInvalid = null;
    Object.keys(VALIDATORS).forEach(function (key) {
      var el = form.elements[key];
      if (!el) return;
      var ok = VALIDATORS[key].test(el.value);
      setFieldError(key, ok ? '' : VALIDATORS[key].msg);
      if (!ok && !firstInvalid) firstInvalid = el;
    });
    return firstInvalid;
  }

  /* =================================================================
     Results panel states
     ================================================================= */
  function showEmpty() { toggleStates('empty'); }
  function showSkeleton() { toggleStates('skeleton'); }
  function showContent() { toggleStates('content'); }

  function toggleStates(which) {
    els.resultsEmpty.hidden = which !== 'empty';
    els.resultsSkeleton.hidden = which !== 'skeleton';
    els.resultsError.hidden = which !== 'error';
    els.resultsContent.hidden = which !== 'content';
  }

  function showError(message) {
    els.resultsErrorMessage.textContent = message;
    toggleStates('error');
  }

  /* =================================================================
     Loading state on the submit button
     ================================================================= */
  function setLoading(on) {
    if (on) {
      els.submit.disabled = true;
      els.submit.innerHTML = '<span class="spinner"></span><span>Analysing customer behaviour…</span>';
    } else {
      els.submit.disabled = false;
      els.submit.innerHTML = submitOriginalHTML;
      CH.initIcons();
    }
  }

  /* =================================================================
     Gauge animation
     ================================================================= */
  function animateGauge(pct) {
    var clamped = Math.min(Math.max(Number(pct) || 0, 0), 100);
    var target = CIRCUMFERENCE * (1 - clamped / 100);

    els.gaugeValue.style.strokeDashoffset = String(CIRCUMFERENCE);

    var duration = 1100;
    var startTime = null;

    function frame(now) {
      if (startTime === null) startTime = now;
      var progress = Math.min((now - startTime) / duration, 1);
      var eased = 1 - Math.pow(1 - progress, 3);
      els.gaugeValue.style.strokeDashoffset = String(CIRCUMFERENCE + (target - CIRCUMFERENCE) * eased);
      if (progress < 1) window.requestAnimationFrame(frame);
    }

    window.requestAnimationFrame(frame);

    // Count the percentage up in the centre of the ring.
    CH.animateCount(els.gaugePct, { target: clamped, decimals: 1, suffix: '%', duration: 1200 });
  }

  /* =================================================================
     Result rendering
     ================================================================= */
  function renderResults(result, features) {
    var tone = toneClass(result.risk.tone); // low | medium | high

    // 1. Gauge
    els.gauge.classList.remove('is-low', 'is-medium', 'is-high');
    els.gauge.classList.add('is-' + tone);
    animateGauge(result.probabilityPct);

    // 2. Risk classification badge
    els.riskBadge.className = 'badge badge--' + tone;
    els.riskBadge.textContent = result.risk.label;

    // DEMO flag (visible whenever the result is not from a real model)
    els.demo.hidden = result.mode !== 'demo';

    // 3. Verdict
    var isChurn = result.prediction === 1;
    els.verdict.className = 'result-verdict ' + (isChurn ? 'is-churn' : 'is-stay');
    els.verdict.innerHTML =
      '<i data-lucide="' + (isChurn ? 'trending-down' : 'shield-check') + '"></i>' +
      '<span>' + escapeHtml(result.label) + '</span>';

    // Threshold explanation straight from the shared constants
    var low = Math.round(CH.api.RISK_THRESHOLDS.low * 100);
    var med = Math.round(CH.api.RISK_THRESHOLDS.medium * 100);
    els.thresholds.textContent =
      'Risk bands — Low below ' + low + '%, Medium ' + low + '–' + med + '%, High ' + med + '% and above.';

    // 4. Revenue risk
    var rev = result.revenueRisk;
    els.revMonthly.textContent = CH.formatCurrency(rev.monthly, 2);
    els.revAnnual.textContent = CH.formatCurrency(rev.annualValue, 2);
    els.revLoss.textContent = CH.formatCurrency(rev.expectedAnnualLoss, 2);

    // 5. Retention recommendations
    els.recs.innerHTML = result.recommendations.map(function (rec, index) {
      return '<li class="recommendation">' +
        '<span class="recommendation__num">' + (index + 1) + '</span>' +
        '<span class="recommendation__icon"><i data-lucide="' + escapeHtml(rec.icon) + '"></i></span>' +
        '<div class="recommendation__text">' +
          '<h4>' + escapeHtml(rec.title) + '</h4>' +
          '<p>' + escapeHtml(rec.detail) + '</p>' +
        '</div>' +
      '</li>';
    }).join('');

    // 6. Profile summary (all 16 submitted values)
    els.profile.innerHTML = Object.keys(CH.api.FEATURE_LABELS).map(function (key) {
      var value = features[key];
      if (key === 'MonthlyCharges' || key === 'TotalCharges') value = CH.formatCurrency(value, 2);
      else if (key === 'tenure') value = CH.formatNumber(value) + ' months';
      return '<div class="profile-summary__item">' +
        '<span class="profile-summary__key">' + escapeHtml(CH.api.FEATURE_LABELS[key]) + '</span>' +
        '<span class="profile-summary__val">' + escapeHtml(String(value)) + '</span>' +
      '</div>';
    }).join('');

    // 7. Meta row
    var chips = [
      'Model: ' + result.modelVersion,
      'Latency: ' + result.latencyMs + ' ms',
      'Time: ' + formatDate(result.createdAt)
    ].map(function (text) {
      return '<span class="badge badge--neutral">' + escapeHtml(text) + '</span>';
    });
    if (result.mode === 'demo') {
      chips.push('<span class="badge badge--medium">DEMO result — not a trained model</span>');
    }
    els.meta.innerHTML = chips.join('');

    showContent();
    CH.initIcons();
  }

  /* =================================================================
     Submit / prediction lifecycle
     ================================================================= */
  function runPrediction(features) {
    setLoading(true);
    showSkeleton();
    scrollToElement(document.getElementById('results'));

    CH.api.predictChurn(features)
      .then(function (result) {
        lastFeatures = features;
        renderResults(result, features);
        CH.history.add(result, {
          summary: {
            tenure: features.tenure,
            Contract: features.Contract,
            InternetService: features.InternetService,
            MonthlyCharges: features.MonthlyCharges
          }
        });
        renderHistory();
        CH.toast('Prediction complete — customer scored.', 'success', { title: 'Analysis ready' });
      })
      .catch(function (error) {
        // Never leave the panel stuck on the skeleton.
        showError(error && error.message ? error.message : 'An unexpected error occurred while scoring this customer.');
        CH.toast('The prediction could not be completed. Please try again.', 'error');
      })
      .finally(function () {
        setLoading(false);
      });
  }

  function handleSubmit(event) {
    event.preventDefault();
    touched = true;

    var firstInvalid = validateAll();
    if (firstInvalid) {
      firstInvalid.focus();
      CH.toast('Please fix the highlighted fields before analysing.', 'warning', { title: 'Almost there' });
      return;
    }

    runPrediction(readFeatures());
  }

  /* =================================================================
     Prediction history
     ================================================================= */
  function renderHistory() {
    var stats = CH.history.stats();
    els.historyTotal.textContent = CH.formatNumber(stats.total);
    els.historyLow.textContent = CH.formatNumber(stats.low);
    els.historyMedium.textContent = CH.formatNumber(stats.medium);
    els.historyHigh.textContent = CH.formatNumber(stats.high);
    els.historyAvg.textContent = CH.formatNumber(stats.averageProbability, 1) + '%';

    // No stored predictions at all → the section's empty state.
    if (stats.total === 0) {
      els.historyTableWrap.hidden = true;
      els.historyEmpty.hidden = false;
      return;
    }
    els.historyEmpty.hidden = true;
    els.historyTableWrap.hidden = false;

    var records = CH.history.query({
      search: els.historySearch.value,
      risk: els.historyFilter.value
    });

    if (!records.length) {
      els.historyBody.innerHTML =
        '<tr><td class="cell-empty" colspan="6">No predictions match your search or filter.</td></tr>';
      return;
    }

    els.historyBody.innerHTML = records.map(function (record) {
      var tone = toneClass(record.risk);
      var isChurn = record.label === 'Likely to Churn';
      var pct = Number(record.probabilityPct) || 0;
      var barWidth = Math.min(Math.max(pct, 2), 100);

      return '<tr>' +
        '<td class="cell-id">' + escapeHtml(record.customerId) + '</td>' +
        '<td>' + escapeHtml(formatDate(record.createdAt)) + '</td>' +
        '<td>' +
          '<div class="history-prob">' +
            '<span class="history-prob__num">' + CH.formatNumber(pct, 1) + '%</span>' +
            '<span class="history-prob__bar">' +
              '<span class="history-prob__fill is-' + tone + '" style="width:' + barWidth + '%"></span>' +
            '</span>' +
          '</div>' +
        '</td>' +
        '<td><span class="badge badge--' + tone + '">' + escapeHtml(record.risk) + '</span></td>' +
        '<td><span class="history-pred ' + (isChurn ? 'is-churn' : 'is-stay') + '">' +
          escapeHtml(record.label) + '</span></td>' +
        '<td><button class="history-delete" type="button" data-id="' + escapeHtml(record.id) +
          '" aria-label="Delete prediction ' + escapeHtml(record.customerId) + '">' +
          '<i data-lucide="trash-2"></i></button></td>' +
      '</tr>';
    }).join('');

    CH.initIcons();
  }

  /* =================================================================
     Form reset / quick profiles
     ================================================================= */
  function resetForm() {
    form.reset();
    Object.keys(VALIDATORS).forEach(function (key) { setFieldError(key, ''); });
    qsa('.switch__input').forEach(updateSwitchState);
    touched = false;
  }

  /* =================================================================
     Event wiring
     ================================================================= */
  function bindEvents() {
    form.addEventListener('submit', handleSubmit);

    // Clear / refresh inline errors as the user edits required fields.
    Object.keys(VALIDATORS).forEach(function (key) {
      var el = form.elements[key];
      if (!el) return;
      el.addEventListener('input', function () { revalidate(key); });
      el.addEventListener('change', function () { revalidate(key); });
    });

    // Keep the Yes/No caption in sync with every toggle switch.
    qsa('.switch__input').forEach(function (input) {
      updateSwitchState(input);
      input.addEventListener('change', function () { updateSwitchState(input); });
    });

    // "Use suggested": TotalCharges ≈ tenure × monthly charges.
    els.useSuggested.addEventListener('click', function () {
      var tenureEl = form.elements['tenure'];
      var monthlyEl = form.elements['MonthlyCharges'];
      if (tenureEl.value === '' || monthlyEl.value === '') {
        CH.toast('Enter tenure and monthly charges first.', 'warning');
        return;
      }
      var suggested = Math.round(Number(tenureEl.value) * Number(monthlyEl.value) * 100) / 100;
      if (!isFinite(suggested)) {
        CH.toast('Enter valid tenure and monthly charges first.', 'warning');
        return;
      }
      form.elements['TotalCharges'].value = String(suggested);
      setFieldError('TotalCharges', '');
    });

    // Retry from the error state.
    els.resultsRetry.addEventListener('click', function () {
      var features = readFeatures();
      var firstInvalid = validateAll();
      if (firstInvalid) { firstInvalid.focus(); return; }
      runPrediction(features);
    });

    // Analyze another customer → reset, clear results, scroll back up.
    els.analyzeAnother.addEventListener('click', function () {
      resetForm();
      showEmpty();
      scrollToElement(document.getElementById('predict'));
    });

    // Copy the exact payload that would be sent to POST /predict.
    els.copyJson.addEventListener('click', function () {
      if (!lastFeatures) {
        CH.toast('Run a prediction first.', 'warning');
        return;
      }
      var payload = JSON.stringify(CH.api.buildPayload(lastFeatures), null, 2);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(payload)
          .then(function () { CH.toast('Prediction payload copied to clipboard.', 'success'); })
          .catch(function () { CH.toast('Could not access the clipboard.', 'error'); });
      } else {
        CH.toast('Clipboard access is unavailable in this browser.', 'error');
      }
    });

    // Quick profiles.
    qsa('[data-profile]').forEach(function (button) {
      button.addEventListener('click', function () {
        var kind = button.getAttribute('data-profile');
        if (kind === 'reset') {
          resetForm();
          CH.toast('Form reset.', 'info');
          return;
        }
        applyFeatures(kind === 'high-risk' ? PROFILES.highRisk : PROFILES.loyal);
        CH.toast(kind === 'high-risk' ? 'High-risk profile loaded.' : 'Loyal profile loaded.', 'success');
      });
    });

    // History controls.
    els.historySearch.addEventListener('input', renderHistory);
    els.historyFilter.addEventListener('change', renderHistory);

    els.historyClear.addEventListener('click', function () {
      if (CH.history.all().length === 0) {
        CH.toast('There is no history to clear.', 'info');
        return;
      }
      if (!window.confirm('Delete all stored predictions? This cannot be undone.')) return;
      CH.history.clear();
      renderHistory();
      CH.toast('Prediction history cleared.', 'success');
    });

    // Per-row delete (event delegation).
    els.historyBody.addEventListener('click', function (event) {
      var button = event.target.closest('.history-delete');
      if (!button) return;
      CH.history.remove(button.getAttribute('data-id'));
      renderHistory();
      CH.toast('Prediction removed from history.', 'info');
    });

    // Empty-state call to action.
    els.historyEmptyCta.addEventListener('click', function () {
      scrollToElement(document.getElementById('predict'));
    });
  }

  /* =================================================================
     Boot
     ================================================================= */
  function init() {
    // Captured after main.js has rendered the initial Lucide icons.
    submitOriginalHTML = els.submit.innerHTML;

    // Reflect the live API mode in the Model Information card.
    els.modelMode.textContent = CH.api.CONFIG.mode;

    bindEvents();
    showEmpty();
    renderHistory();

    // Footer year (index.html does this inline; keep parity here).
    var year = document.getElementById('year');
    if (year) year.textContent = new Date().getFullYear();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
