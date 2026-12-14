/* =====================================================================
   ChurnAI — main.js
   Shared behaviour used by every page:
     • Theme engine (dark / light, persisted, system aware)
     • Toast notifications
     • Mobile navigation drawer
     • Navbar scroll state
     • Smooth anchor scrolling
     • Animated number counters
     • Scroll reveal
     • Pointer-tracked card shine
     • Lucide icon bootstrapping
   ===================================================================== */
(function () {
  'use strict';

  /* Global namespace ------------------------------------------------- */
  var ChurnAI = (window.ChurnAI = window.ChurnAI || {});

  var THEME_KEY = 'churnai.theme';
  var THEME_COLORS = { dark: '#080B16', light: '#EEF1F9' };

  /* -----------------------------------------------------------------
     Helpers
     ----------------------------------------------------------------- */
  function qs(selector, scope) {
    return (scope || document).querySelector(selector);
  }

  function qsa(selector, scope) {
    return Array.prototype.slice.call((scope || document).querySelectorAll(selector));
  }

  function formatNumber(value, decimals) {
    var d = typeof decimals === 'number' ? decimals : 0;
    return Number(value).toLocaleString('en-US', {
      minimumFractionDigits: d,
      maximumFractionDigits: d
    });
  }

  function formatCurrency(value, decimals) {
    var d = typeof decimals === 'number' ? decimals : 0;
    return '$' + Number(value).toLocaleString('en-US', {
      minimumFractionDigits: d,
      maximumFractionDigits: d
    });
  }

  /* =================================================================
     THEME ENGINE
     ================================================================= */

  /** Read the persisted theme; fall back to the OS preference. */
  function storedTheme() {
    try {
      var saved = window.localStorage.getItem(THEME_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch (error) { /* storage unavailable — ignore */ }

    return window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches
      ? 'light'
      : 'dark';
  }

  function currentTheme() {
    return document.documentElement.getAttribute('data-theme') || 'dark';
  }

  /**
   * Apply a theme to <html>, persist it and sync the browser chrome colour.
   * @param {'dark'|'light'} theme
   * @param {object} [options] { persist:boolean, silent:boolean }
   */
  function applyTheme(theme, options) {
    options = options || {};
    theme = theme === 'light' ? 'light' : 'dark';

    document.documentElement.setAttribute('data-theme', theme);

    // Keep the mobile browser address bar in sync with the theme.
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', THEME_COLORS[theme]);

    // Reflect state on every toggle button for accessibility.
    qsa('[data-theme-toggle]').forEach(function (button) {
      button.setAttribute('aria-pressed', String(theme === 'light'));
      button.setAttribute('aria-label', theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme');
    });

    if (options.persist !== false) {
      try { window.localStorage.setItem(THEME_KEY, theme); } catch (error) { /* ignore */ }
    }

    // Charts listen for this so they can re-render with theme colours.
    window.dispatchEvent(new CustomEvent('churnai:themechange', { detail: { theme: theme } }));

    if (!options.silent && ChurnAI.toast) {
      ChurnAI.toast(
        theme === 'light' ? 'Light mode enabled.' : 'Dark mode enabled.',
        'info',
        { title: 'Theme updated', duration: 2000 }
      );
    }
  }

  function toggleTheme() {
    applyTheme(currentTheme() === 'light' ? 'dark' : 'light');
  }

  /** Wire up every element carrying [data-theme-toggle]. */
  function initTheme() {
    // The inline head script normally sets data-theme before paint to avoid a
    // flash. If it did not run, resolve the theme here instead.
    var resolved = document.documentElement.getAttribute('data-theme') || storedTheme();
    applyTheme(resolved, { persist: false, silent: true });

    document.addEventListener('click', function (event) {
      var button = event.target.closest('[data-theme-toggle]');
      if (!button) return;
      event.preventDefault();
      toggleTheme();
    });

    // Follow the OS preference while the user has not made an explicit choice.
    if (window.matchMedia) {
      var media = window.matchMedia('(prefers-color-scheme: light)');
      var onChange = function (event) {
        var saved = null;
        try { saved = window.localStorage.getItem(THEME_KEY); } catch (error) { /* ignore */ }
        if (saved) return; // user override wins
        applyTheme(event.matches ? 'light' : 'dark', { persist: false, silent: true });
      };
      if (media.addEventListener) media.addEventListener('change', onChange);
      else if (media.addListener) media.addListener(onChange);
    }
  }

  /* =================================================================
     TOASTS
     ================================================================= */
  var TOAST_ICONS = {
    success: 'check-circle-2',
    error: 'x-circle',
    warning: 'alert-triangle',
    info: 'info'
  };

  var TOAST_TITLES = {
    success: 'Success',
    error: 'Something went wrong',
    warning: 'Heads up',
    info: 'Notice'
  };

  function toastStack() {
    var stack = qs('.toast-stack');
    if (!stack) {
      stack = document.createElement('div');
      stack.className = 'toast-stack';
      stack.setAttribute('role', 'status');
      stack.setAttribute('aria-live', 'polite');
      document.body.appendChild(stack);
    }
    return stack;
  }

  function toast(message, type, opts) {
    type = TOAST_ICONS[type] ? type : 'info';
    opts = opts || {};

    var node = document.createElement('div');
    node.className = 'toast toast--' + type;

    var icon = document.createElement('i');
    icon.className = 'toast__icon';
    icon.setAttribute('data-lucide', TOAST_ICONS[type]);

    var body = document.createElement('div');
    body.className = 'toast__body';

    var strong = document.createElement('strong');
    strong.textContent = opts.title || TOAST_TITLES[type];

    var span = document.createElement('span');
    span.textContent = message;

    body.appendChild(strong);
    body.appendChild(span);
    node.appendChild(icon);
    node.appendChild(body);
    toastStack().appendChild(node);

    if (window.lucide) window.lucide.createIcons({ nameAttr: 'data-lucide' });

    var duration = typeof opts.duration === 'number' ? opts.duration : 3600;
    var timer = window.setTimeout(dismiss, duration);

    function dismiss() {
      window.clearTimeout(timer);
      node.classList.add('is-leaving');
      node.addEventListener('animationend', function () {
        if (node.parentNode) node.parentNode.removeChild(node);
      });
    }

    node.addEventListener('click', dismiss);
    return node;
  }

  /* =================================================================
     MOBILE NAVIGATION
     ================================================================= */
  function initMobileNav() {
    var toggle = qs('.nav-toggle');
    var links = qs('.nav-links');
    if (!toggle || !links) return;

    toggle.addEventListener('click', function () {
      var open = links.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', String(open));
      toggle.innerHTML = '<i data-lucide="' + (open ? 'x' : 'menu') + '"></i>';
      if (window.lucide) window.lucide.createIcons();
    });

    links.addEventListener('click', function (event) {
      if (!event.target.closest('a')) return;
      links.classList.remove('is-open');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.innerHTML = '<i data-lucide="menu"></i>';
      if (window.lucide) window.lucide.createIcons();
    });
  }

  /* =================================================================
     NAVBAR SCROLL STATE
     ================================================================= */
  function initNavbarScroll() {
    var navbar = qs('.navbar');
    if (!navbar) return;

    function update() {
      navbar.classList.toggle('is-scrolled', window.scrollY > 24);
    }

    update();
    window.addEventListener('scroll', update, { passive: true });
  }

  /* =================================================================
     SMOOTH ANCHOR SCROLLING
     ================================================================= */
  function initSmoothScroll() {
    document.addEventListener('click', function (event) {
      var link = event.target.closest('a[href^="#"]');
      if (!link) return;

      var id = link.getAttribute('href');
      if (!id || id === '#') return;

      var target = document.getElementById(id.slice(1));
      if (!target) return;

      event.preventDefault();
      var top = target.getBoundingClientRect().top + window.scrollY - 92;
      window.scrollTo({ top: top, behavior: 'smooth' });
    });
  }

  /* =================================================================
     ANIMATED COUNTERS
     ================================================================= */
  var easeOutCubic = function (t) { return 1 - Math.pow(1 - t, 3); };

  function animateCount(el, options) {
    if (!el) return;
    options = options || {};

    var target = parseFloat(options.target != null ? options.target : el.getAttribute('data-count'));
    if (isNaN(target)) return;

    var decimals = parseFloat(options.decimals != null ? options.decimals : el.getAttribute('data-decimals')) || 0;
    var prefix = options.prefix != null ? options.prefix : (el.getAttribute('data-prefix') || '');
    var suffix = options.suffix != null ? options.suffix : (el.getAttribute('data-suffix') || '');
    var duration = options.duration || 1600;
    var start = null;

    if (el._countRaf) cancelAnimationFrame(el._countRaf);

    function frame(now) {
      if (start === null) start = now;
      var progress = Math.min((now - start) / duration, 1);
      var value = target * easeOutCubic(progress);
      el.textContent = prefix + formatNumber(value, decimals) + suffix;
      if (progress < 1) el._countRaf = requestAnimationFrame(frame);
      else el.textContent = prefix + formatNumber(target, decimals) + suffix;
    }

    el._countRaf = requestAnimationFrame(frame);
  }

  function initCounters(scope) {
    qsa('[data-count]', scope).forEach(function (el) {
      if (el.dataset.counted === 'done') return;
      el.dataset.counted = 'done';
      animateCount(el);
    });
  }

  /* =================================================================
     SCROLL REVEAL
     ================================================================= */
  function initReveal() {
    var items = qsa('.reveal');
    if (!items.length) return;

    if (!('IntersectionObserver' in window)) {
      items.forEach(function (el) { el.classList.add('is-visible'); });
      return;
    }

    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var el = entry.target;
        var delay = parseFloat(el.getAttribute('data-delay')) || 0;
        window.setTimeout(function () { el.classList.add('is-visible'); }, delay);
        observer.unobserve(el);
      });
    }, { threshold: 0.14, rootMargin: '0px 0px -60px 0px' });

    items.forEach(function (el) { observer.observe(el); });
  }

  /* =================================================================
     POINTER-TRACKED CARD SHINE
     ================================================================= */
  function initCardShine() {
    qsa('.card--shine').forEach(function (card) {
      card.addEventListener('pointermove', function (event) {
        var rect = card.getBoundingClientRect();
        card.style.setProperty('--mx', (event.clientX - rect.left) + 'px');
        card.style.setProperty('--my', (event.clientY - rect.top) + 'px');
      });
    });
  }

  /* =================================================================
     LUCIDE ICONS
     ================================================================= */
  function initIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons({ nameAttr: 'data-lucide' });
    }
  }

  /* =================================================================
     BOOT
     ================================================================= */
  function boot() {
    initTheme();
    initIcons();
    initMobileNav();
    initNavbarScroll();
    initSmoothScroll();
    initCounters();
    initReveal();
    initCardShine();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  /* =================================================================
     PUBLIC API
     ================================================================= */
  ChurnAI.toast = toast;
  ChurnAI.animateCount = animateCount;
  ChurnAI.initCounters = initCounters;
  ChurnAI.initReveal = initReveal;
  ChurnAI.initIcons = initIcons;
  ChurnAI.theme = {
    get: currentTheme,
    set: applyTheme,
    toggle: toggleTheme,
    KEY: THEME_KEY
  };
  ChurnAI.qs = qs;
  ChurnAI.qsa = qsa;
  ChurnAI.formatNumber = formatNumber;
  ChurnAI.formatCurrency = formatCurrency;
})();
