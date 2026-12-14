/* =====================================================================
   ChurnAI — api.js
   All network / prediction logic lives here, completely separated from
   the UI layer.

   ┌───────────────────────────────────────────────────────────────────┐
   │  HOW TO CONNECT YOUR FASTAPI BACKEND                              │
   │                                                                   │
   │  1. Run your FastAPI server so it listens on 127.0.0.1:8000       │
   │     and exposes  POST /predict  returning JSON such as:           │
   │                                                                   │
   │       { "churn_probability": 0.8123,                              │
   │         "prediction": 1 }                                         │
   │                                                                   │
   │  2. Change  CONFIG.mode  below from 'demo' to 'live'.             │
   │                                                                   │
   │  3. Reload the browser. Every page will now call the real model.  │
   │     Until then, results are clearly labelled as DEMO.             │
   └───────────────────────────────────────────────────────────────────┘
   ===================================================================== */
(function () {
  'use strict';

  var ChurnAI = (window.ChurnAI = window.ChurnAI || {});

  /* -----------------------------------------------------------------
     Configuration
     ----------------------------------------------------------------- */
  var CONFIG = {
    baseUrl: 'http://127.0.0.1:8000', // FastAPI root
    endpoint: '/predict',             // POST route
    healthEndpoint: '/health',        // optional readiness probe
    timeout: 15000,                   // ms
    /*
     * 'demo' → never touches the network, returns an explainable
     *          heuristic score clearly flagged as DEMO.
     * 'live' → performs a real fetch() against the FastAPI service.
     */
    mode: 'demo'
  };

  /* -----------------------------------------------------------------
     Domain constants (mirror the Telco Customer Churn dataset)
     ----------------------------------------------------------------- */
  var RISK_THRESHOLDS = { low: 0.30, medium: 0.60 };

  /** All 16 model features with their default Telco values. */
  var FEATURE_DEFAULTS = {
    Gender: 'Female',
    SeniorCitizen: 'No',
    Partner: 'No',
    Dependents: 'No',
    tenure: 12,
    PhoneService: 'Yes',
    InternetService: 'Fiber optic',
    OnlineSecurity: 'No',
    OnlineBackup: 'No',
    DeviceProtection: 'No',
    TechSupport: 'No',
    Contract: 'Month-to-month',
    PaperlessBilling: 'Yes',
    PaymentMethod: 'Electronic check',
    MonthlyCharges: 70.35,
    TotalCharges: 840.5
  };

  /** Human readable labels for the 16 features. */
  var FEATURE_LABELS = {
    Gender: 'Gender',
    SeniorCitizen: 'Senior Citizen',
    Partner: 'Partner',
    Dependents: 'Dependents',
    tenure: 'Tenure (months)',
    PhoneService: 'Phone Service',
    InternetService: 'Internet Service',
    OnlineSecurity: 'Online Security',
    OnlineBackup: 'Online Backup',
    DeviceProtection: 'Device Protection',
    TechSupport: 'Tech Support',
    Contract: 'Contract',
    PaperlessBilling: 'Paperless Billing',
    PaymentMethod: 'Payment Method',
    MonthlyCharges: 'Monthly Charges',
    TotalCharges: 'Total Charges'
  };

  /* -----------------------------------------------------------------
     Risk helpers
     ----------------------------------------------------------------- */
  /**
   * Convert a probability (0–1) into a risk band object.
   * @returns {{level:'Low'|'Medium'|'High', tone:string, label:string}}
   */
  function classifyRisk(probability) {
    var p = Number(probability) || 0;
    if (p < RISK_THRESHOLDS.low) {
      return { level: 'Low', tone: 'low', label: 'Low Risk' };
    }
    if (p < RISK_THRESHOLDS.medium) {
      return { level: 'Medium', tone: 'medium', label: 'Medium Risk' };
    }
    return { level: 'High', tone: 'high', label: 'High Risk' };
  }

  /* -----------------------------------------------------------------
     DEMO scoring heuristic
     -----------------------------------------------------------------
     This is NOT the machine-learning model. It is a transparent,
     deterministic heuristic that produces plausible values so the UI
     can be exercised before the FastAPI backend is connected.
     Every consumer of this value must display the DEMO label.
     ----------------------------------------------------------------- */
  function demoProbability(features) {
    var f = features || {};
    var z = -0.35;

    // Longer tenure → far less likely to churn
    var tenure = Math.min(Math.max(Number(f.tenure) || 0, 0), 72);
    z -= (tenure / 72) * 1.55;

    // Contract type is the strongest signal in the Telco dataset
    if (f.Contract === 'Month-to-month') z += 0.95;
    else if (f.Contract === 'One year') z += 0.15;
    else if (f.Contract === 'Two year') z -= 0.45;

    // Internet service
    if (f.InternetService === 'Fiber optic') z += 0.55;
    else if (f.InternetService === 'DSL') z += 0.10;
    else if (f.InternetService === 'No') z -= 0.25;

    // Monthly charges — price sensitivity
    var monthly = Number(f.MonthlyCharges) || 0;
    z += ((monthly - 65) / 60) * 0.60;

    // Payment method — manual payment correlates with churn
    if (f.PaymentMethod === 'Electronic check') z += 0.50;
    else if (String(f.PaymentMethod || '').indexOf('automatic') !== -1) z -= 0.28;

    // Add-on services act as retention anchors
    ['OnlineSecurity', 'OnlineBackup', 'DeviceProtection', 'TechSupport'].forEach(function (key) {
      if (f[key] === 'Yes') z -= 0.22;
      else if (f[key] === 'No internet service') z -= 0.05;
      else z += 0.06;
    });

    // Demographics
    if (f.SeniorCitizen === 'Yes' || f.SeniorCitizen === 1 || f.SeniorCitizen === true) z += 0.20;
    if (f.Dependents === 'Yes') z -= 0.15;
    if (f.Partner === 'Yes') z -= 0.10;
    if (f.PhoneService === 'No') z -= 0.05;
    if (f.PaperlessBilling === 'Yes') z += 0.12;

    var p = 1 / (1 + Math.exp(-z));
    return Math.min(0.97, Math.max(0.02, p));
  }

  /* -----------------------------------------------------------------
     Recommendation engine
     ----------------------------------------------------------------- */
  /**
   * Build a prioritised list of retention actions from the input
   * features and the predicted risk. Purely rule based and safe to
   * show alongside a real model — it explains *why* a customer is
   * at risk rather than inventing model output.
   */
  function buildRecommendations(features, risk) {
    var f = features || {};
    var out = [];

    if (f.Contract === 'Month-to-month') {
      out.push({
        icon: 'file-signature',
        title: 'Offer a 12‑month contract incentive',
        detail: 'Month‑to‑month customers churn far more often. A discounted annual plan typically lifts retention by double digits.'
      });
    }

    if (f.InternetService === 'Fiber optic' && (Number(f.MonthlyCharges) || 0) > 75) {
      out.push({
        icon: 'wifi',
        title: 'Review fibre pricing / bundle',
        detail: 'High monthly charges on fibre plans are a leading churn driver. Offer a loyalty rate or a higher‑value bundle.'
      });
    }

    if (f.PaymentMethod === 'Electronic check') {
      out.push({
        icon: 'credit-card',
        title: 'Move to automatic payments',
        detail: 'Customers on electronic cheque churn noticeably more. Incentivise auto‑pay with a small recurring credit.'
      });
    }

    if ((Number(f.tenure) || 0) < 12) {
      out.push({
        icon: 'sparkles',
        title: 'Launch an onboarding success plan',
        detail: 'New customers are the most fragile cohort. Schedule a 30‑day check‑in and guided setup session.'
      });
    }

    if (f.TechSupport !== 'Yes') {
      out.push({
        icon: 'life-buoy',
        title: 'Add proactive technical support',
        detail: 'Bundling tech support reduces churn materially and increases perceived value of the subscription.'
      });
    }

    if (f.OnlineSecurity !== 'Yes') {
      out.push({
        icon: 'shield-check',
        title: 'Bundle online security',
        detail: 'Security add‑ons correlate strongly with longer customer lifetimes.'
      });
    }

    if (risk && risk.level === 'High') {
      out.push({
        icon: 'phone-call',
        title: 'Assign a retention specialist',
        detail: 'High‑risk accounts justify white‑glove outreach within 48 hours with a personalised save offer.'
      });
    }

    if (risk && risk.level === 'Low') {
      out.push({
        icon: 'trending-up',
        title: 'Pursue expansion revenue',
        detail: 'This customer is stable — a good candidate for an upsell or referral programme.'
      });
    }

    // Always return something useful
    if (!out.length) {
      out.push({
        icon: 'heart-handshake',
        title: 'Maintain engagement cadence',
        detail: 'No critical risk factors detected. Keep the current nurture programme running.'
      });
    }

    return out;
  }

  /* -----------------------------------------------------------------
     Revenue-at-risk indicator
     ----------------------------------------------------------------- */
  /**
   * Estimate the revenue exposed by this customer.
   * Annualised exposure is the simplest defensible demo figure.
   */
  function estimateRevenueRisk(features, probability) {
    var monthly = Number((features || {}).MonthlyCharges) || 0;
    var annual = monthly * 12;
    var expectedLoss = annual * (Number(probability) || 0);

    return {
      monthly: monthly,
      annualValue: annual,
      expectedAnnualLoss: expectedLoss,
      currency: 'USD'
    };
  }

  /* -----------------------------------------------------------------
     Payload normalisation
     ----------------------------------------------------------------- */
  /** Ensure every feature is present and correctly typed. */
  function buildPayload(features) {
    var payload = {};
    Object.keys(FEATURE_DEFAULTS).forEach(function (key) {
      var value = features && features[key] != null ? features[key] : FEATURE_DEFAULTS[key];
      if (key === 'tenure' || key === 'MonthlyCharges' || key === 'TotalCharges') {
        var num = parseFloat(value);
        payload[key] = isNaN(num) ? FEATURE_DEFAULTS[key] : num;
      } else {
        payload[key] = value;
      }
    });
    return payload;
  }

  /* -----------------------------------------------------------------
     Transport
     ----------------------------------------------------------------- */
  function delay(ms) {
    return new Promise(function (resolve) { window.setTimeout(resolve, ms); });
  }

  /** fetch() with an abort-based timeout. */
  function fetchWithTimeout(url, options, timeout) {
    var controller = new AbortController();
    var timer = window.setTimeout(function () { controller.abort(); }, timeout);

    return fetch(url, Object.assign({}, options, { signal: controller.signal }))
      .then(function (response) {
        window.clearTimeout(timer);
        return response;
      })
      .catch(function (error) {
        window.clearTimeout(timer);
        if (error.name === 'AbortError') {
          throw new Error('The prediction service timed out. Please try again.');
        }
        throw error;
      });
  }

  /* -----------------------------------------------------------------
     predictChurn — the single public prediction entry point
     ----------------------------------------------------------------- */
  /**
   * Predict churn for a single customer.
   *
   * @param {object} features  Raw form values (see FEATURE_DEFAULTS).
   * @returns {Promise<object>} Normalised result:
   *   {
   *     probability, probabilityPct, risk, prediction, label,
   *     recommendations, revenueRisk, mode, modelVersion, latencyMs,
   *     source, createdAt
   *   }
   */
  function predictChurn(features) {
    var payload = buildPayload(features);

    if (CONFIG.mode === 'live') {
      return predictChurnLive(payload);
    }
    return predictChurnDemo(payload);
  }

  /** Real FastAPI call. */
  function predictChurnLive(payload) {
    var started = performance.now();
    var url = CONFIG.baseUrl.replace(/\/$/, '') + CONFIG.endpoint;

    return fetchWithTimeout(
      url,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload)
      },
      CONFIG.timeout
    ).then(function (response) {
      if (!response.ok) {
        throw new Error('Prediction service responded with status ' + response.status + '.');
      }
      return response.json().catch(function () {
        throw new Error('The prediction service returned an invalid JSON response.');
      });
    }).then(function (data) {
      // Accept a few common response shapes from FastAPI services.
      var raw =
        data.churn_probability != null ? data.churn_probability :
        data.probability != null ? data.probability :
        data.churn_probability_percent != null ? data.churn_probability_percent / 100 :
        null;

      if (raw == null || isNaN(Number(raw))) {
        throw new Error('The prediction response did not contain a churn probability.');
      }

      var probability = Math.min(1, Math.max(0, Number(raw)));
      var risk = classifyRisk(probability);

      return {
        probability: probability,
        probabilityPct: probability * 100,
        risk: risk,
        prediction: probability >= 0.5 ? 1 : 0,
        label: probability >= 0.5 ? 'Likely to Churn' : 'Likely to Stay',
        recommendations: buildRecommendations(payload, risk),
        revenueRisk: estimateRevenueRisk(payload, probability),
        mode: 'live',
        modelVersion: data.model_version || data.modelVersion || 'churn-model',
        latencyMs: Math.round(performance.now() - started),
        source: url,
        features: payload,
        createdAt: new Date().toISOString()
      };
    }).catch(function (error) {
      // Surface a clean, human readable error to the caller.
      if (error instanceof TypeError) {
        throw new Error('Could not reach the prediction service at ' + CONFIG.baseUrl + '. Is the FastAPI server running?');
      }
      throw error;
    });
  }

  /** Offline DEMO result — never labelled as a real model output. */
  function predictChurnDemo(payload) {
    var started = performance.now();

    // Simulated round-trip so loading states are exercised realistically.
    return delay(950 + Math.random() * 550).then(function () {
      var probability = demoProbability(payload);
      var risk = classifyRisk(probability);

      return {
        probability: probability,
        probabilityPct: probability * 100,
        risk: risk,
        prediction: probability >= 0.5 ? 1 : 0,
        label: probability >= 0.5 ? 'Likely to Churn' : 'Likely to Stay',
        recommendations: buildRecommendations(payload, risk),
        revenueRisk: estimateRevenueRisk(payload, probability),
        mode: 'demo',
        modelVersion: 'demo-heuristic (not a trained model)',
        latencyMs: Math.round(performance.now() - started),
        source: 'local-demo',
        features: payload,
        createdAt: new Date().toISOString()
      };
    });
  }

  /* -----------------------------------------------------------------
     Health check (optional, used by the dashboard status widget)
     ----------------------------------------------------------------- */
  function checkHealth() {
    if (CONFIG.mode !== 'live') {
      return Promise.resolve({ ok: false, mode: 'demo' });
    }
    var url = CONFIG.baseUrl.replace(/\/$/, '') + CONFIG.healthEndpoint;
    return fetchWithTimeout(url, { method: 'GET' }, 5000)
      .then(function (r) { return { ok: r.ok, mode: 'live', status: r.status }; })
      .catch(function () { return { ok: false, mode: 'live', status: 0 }; });
  }

  /* -----------------------------------------------------------------
     Public API
     ----------------------------------------------------------------- */
  ChurnAI.api = {
    CONFIG: CONFIG,
    RISK_THRESHOLDS: RISK_THRESHOLDS,
    FEATURE_DEFAULTS: FEATURE_DEFAULTS,
    FEATURE_LABELS: FEATURE_LABELS,
    classifyRisk: classifyRisk,
    buildPayload: buildPayload,
    buildRecommendations: buildRecommendations,
    estimateRevenueRisk: estimateRevenueRisk,
    predictChurn: predictChurn,
    checkHealth: checkHealth,
    /** True when results must be labelled DEMO. */
    isDemo: function () { return CONFIG.mode !== 'live'; }
  };
})();
