/* =====================================================================
   ChurnAI — history.js
   Prediction history persistence backed by localStorage.

   Records are stored in a single array under STORAGE_KEY. Every record
   has a stable shape so the UI can render it without defensive checks:

     {
       id:           string   unique id
       customerId:   string   e.g. "CUST-2049"
       createdAt:    string   ISO timestamp
       probability:  number   0–1
       probabilityPct: number 0–100
       risk:         'Low' | 'Medium' | 'High'
       label:        'Likely to Churn' | 'Likely to Stay'
       mode:         'demo' | 'live'
       summary:      object   a few key inputs for display
     }
   ===================================================================== */
(function () {
  'use strict';

  var ChurnAI = (window.ChurnAI = window.ChurnAI || {});

  var STORAGE_KEY = 'churnai.prediction.history.v1';
  var MAX_RECORDS = 200;

  /* -----------------------------------------------------------------
     Low level storage access (fails soft when unavailable)
     ----------------------------------------------------------------- */
  function readRaw() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      console.warn('[ChurnAI] Unable to read prediction history:', error);
      return [];
    }
  }

  function writeRaw(list) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
      return true;
    } catch (error) {
      console.warn('[ChurnAI] Unable to persist prediction history:', error);
      return false;
    }
  }

  /* -----------------------------------------------------------------
     Identifiers
     ----------------------------------------------------------------- */
  function makeId() {
    return 'p_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  /**
   * Generate a readable demo customer id (CUST-0001 …).
   * Uses the current record count so ids stay unique in demo mode.
   */
  function nextCustomerId() {
    var seq = readRaw().length + 1;
    return 'CUST-' + String(seq).padStart(4, '0');
  }

  /* -----------------------------------------------------------------
     Public operations
     ----------------------------------------------------------------- */
  function all() {
    return readRaw();
  }

  /** Add a result object returned by ChurnAI.api.predictChurn(). */
  function add(result, options) {
    options = options || {};
    var list = readRaw();

    var record = {
      id: makeId(),
      customerId: options.customerId || nextCustomerId(),
      createdAt: result.createdAt || new Date().toISOString(),
      probability: Number(result.probability) || 0,
      probabilityPct: Number(result.probabilityPct) || 0,
      risk: result.risk ? result.risk.level : 'Low',
      label: result.label || '',
      mode: result.mode || 'demo',
      summary: options.summary || {}
    };

    list.unshift(record);

    // Keep the store bounded.
    if (list.length > MAX_RECORDS) list = list.slice(0, MAX_RECORDS);

    writeRaw(list);
    return record;
  }

  function remove(id) {
    var list = readRaw().filter(function (record) { return record.id !== id; });
    writeRaw(list);
    return list;
  }

  function clear() {
    writeRaw([]);
    return [];
  }

  /**
   * Query the history.
   * @param {object} [filters] { search, risk }
   */
  function query(filters) {
    filters = filters || {};
    var search = String(filters.search || '').trim().toLowerCase();
    var risk = filters.risk && filters.risk !== 'all' ? filters.risk : null;

    return readRaw().filter(function (record) {
      if (risk && record.risk !== risk) return false;
      if (!search) return true;
      return (
        String(record.customerId).toLowerCase().indexOf(search) !== -1 ||
        String(record.risk).toLowerCase().indexOf(search) !== -1 ||
        String(record.label).toLowerCase().indexOf(search) !== -1
      );
    });
  }

  /** Aggregate stats used by the history summary tiles. */
  function stats() {
    var list = readRaw();
    var counts = { Low: 0, Medium: 0, High: 0 };
    var totalPct = 0;

    list.forEach(function (record) {
      if (counts[record.risk] != null) counts[record.risk] += 1;
      totalPct += Number(record.probabilityPct) || 0;
    });

    return {
      total: list.length,
      low: counts.Low,
      medium: counts.Medium,
      high: counts.High,
      averageProbability: list.length ? totalPct / list.length : 0,
      flaggedForReview: counts.Medium + counts.High
    };
  }

  /* -----------------------------------------------------------------
     Public API
     ----------------------------------------------------------------- */
  ChurnAI.history = {
    STORAGE_KEY: STORAGE_KEY,
    all: all,
    add: add,
    remove: remove,
    clear: clear,
    query: query,
    stats: stats,
    nextCustomerId: nextCustomerId
  };
})();
