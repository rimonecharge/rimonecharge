/**
 * Rimone — Site Analytics (Google Analytics 4 + Microsoft Clarity)
 *
 * Loaded once across every active page via assets/js/include.js.
 *
 * SETUP (one-time):
 *   1. Google Analytics 4:
 *      - Create a property at https://analytics.google.com/
 *      - Add a Web data stream for https://rimonecharge.com
 *      - Paste the Measurement ID (starts with "G-") below.
 *   2. Microsoft Clarity (free heatmaps & session recordings):
 *      - Create a project at https://clarity.microsoft.com/
 *      - Copy the Project ID from Settings -> Overview
 *      - Paste it below.
 *
 * Tracking is automatically skipped on localhost / 127.0.0.1 / file://
 * so local previews never pollute production visitor data.
 */

(function () {
  'use strict';

  /* ---------- config ---------- */

  var GA4_MEASUREMENT_ID = 'G-0M91CB25EL';
  var CLARITY_PROJECT_ID = ''; // e.g. 'abcd1234ef'

  /* ---------------------------- */

  var host = window.location.hostname;
  var isLocal =
    window.location.protocol === 'file:' ||
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '[::1]';

  var gaEnabled = !isLocal && isConfiguredId(GA4_MEASUREMENT_ID, /^G-[A-Z0-9]+$/i, 'G-XXXXXXXXXX');
  var clarityEnabled = !isLocal && isConfiguredId(CLARITY_PROJECT_ID, /^[a-z0-9]{6,}$/i, 'YOUR_CLARITY_ID');

  var CLARITY_EVENTS = {
    app_store_click: true,
    brochure_download: true,
    form_submit_success: true,
    form_submit_error: true,
    phone_click: true,
    email_click: true,
    job_apply_click: true
  };

  if (gaEnabled) {
    initGA4(GA4_MEASUREMENT_ID);
  }

  if (clarityEnabled) {
    initClarity(CLARITY_PROJECT_ID);
  }

  // Exposed so forms.js (or other scripts) can record conversion events safely.
  window.RimoneAnalytics = {
    isEnabled: function () {
      return gaEnabled || clarityEnabled;
    },
    track: trackEvent
  };

  initAutoTracking();

  /* ---------- loaders ---------- */

  function isConfiguredId(value, pattern, placeholder) {
    var id = String(value || '').trim();
    if (!id || id === placeholder || /X{5,}/i.test(id)) return false;
    return pattern.test(id);
  }

  function initGA4(measurementId) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () {
      window.dataLayer.push(arguments);
    };
    window.gtag('js', new Date());
    window.gtag('config', measurementId, {
      send_page_view: true,
      anonymize_ip: true
    });

    var script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(measurementId);
    document.head.appendChild(script);
  }

  function initClarity(projectId) {
    (function (c, l, a, r, i, t, y) {
      c[a] =
        c[a] ||
        function () {
          (c[a].q = c[a].q || []).push(arguments);
        };
      t = l.createElement(r);
      t.async = 1;
      t.src = 'https://www.clarity.ms/tag/' + encodeURIComponent(i);
      y = l.getElementsByTagName(r)[0];
      y.parentNode.insertBefore(t, y);
    })(window, document, 'clarity', 'script', projectId);
  }

  /* ---------- event dispatching ---------- */

  function trackEvent(name, params) {
    var payload = Object.assign({ page_path: window.location.pathname || '/' }, params || {});

    if (gaEnabled && typeof window.gtag === 'function') {
      window.gtag('event', name, payload);
    }

    if (clarityEnabled && CLARITY_EVENTS[name] && typeof window.clarity === 'function') {
      window.clarity('event', name);
    }
  }

  /* ---------- automatic interaction tracking ---------- */

  function initAutoTracking() {
    // Delegated listener covers links inside async-injected header/footer partials and job cards.
    document.addEventListener('click', function (event) {
      var link = event.target && event.target.closest ? event.target.closest('a[href]') : null;
      if (!link) return;

      var rawHref = (link.getAttribute('href') || '').trim();
      if (!rawHref || rawHref.charAt(0) === '#') return;

      if (rawHref.indexOf('tel:') === 0) {
        trackEvent('phone_click');
        return;
      }

      if (rawHref.indexOf('mailto:') === 0) {
        trackEvent('email_click');
        return;
      }

      var lowerHref = rawHref.toLowerCase();

      if (lowerHref.indexOf('play.google.com/store') !== -1) {
        trackEvent('app_store_click', { store: 'google_play', link_url: rawHref });
        return;
      }

      if (lowerHref.indexOf('apps.apple.com/') !== -1) {
        trackEvent('app_store_click', { store: 'app_store', link_url: rawHref });
        return;
      }

      if (/\.pdf(?:[?#]|$)/i.test(rawHref)) {
        var fileName = rawHref.split('?')[0].split('#')[0].split('/').pop();
        trackEvent('brochure_download', { file_name: fileName, link_url: rawHref });
        return;
      }

      if (link.classList.contains('job-apply')) {
        var card = link.closest('.job-card');
        var titleEl = card ? card.querySelector('.job-title') : null;
        trackEvent('job_apply_click', {
          job_title: titleEl ? titleEl.textContent.trim() : 'unknown',
          link_url: rawHref
        });
        return;
      }

      var socialPlatform = detectSocialPlatform(lowerHref);
      if (socialPlatform) {
        trackEvent('social_click', { platform: socialPlatform, link_url: rawHref });
        return;
      }

      if (
        link.classList.contains('btn-primary') ||
        link.classList.contains('mobile-nav-cta') ||
        link.classList.contains('plan-cta')
      ) {
        trackEvent('cta_click', {
          cta_text: (link.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60),
          destination: rawHref
        });
      }
    });

    initScrollMilestones();
  }

  function detectSocialPlatform(lowerHref) {
    if (lowerHref.indexOf('facebook.com/') !== -1) return 'facebook';
    if (lowerHref.indexOf('linkedin.com/') !== -1) return 'linkedin';
    if (lowerHref.indexOf('instagram.com/') !== -1) return 'instagram';
    if (lowerHref.indexOf('twitter.com/') !== -1 || lowerHref.indexOf('x.com/') !== -1) return 'twitter';
    return null;
  }

  function initScrollMilestones() {
    var milestones = [25, 50, 75, 90];
    var reached = {};
    var ticking = false;

    function checkScroll() {
      ticking = false;
      var docHeight = Math.max(
        document.documentElement.scrollHeight - window.innerHeight,
        0
      );
      if (docHeight <= 0) return;

      var pct = Math.round((window.scrollY / docHeight) * 100);
      for (var i = 0; i < milestones.length; i++) {
        var m = milestones[i];
        if (!reached[m] && pct >= m) {
          reached[m] = true;
          trackEvent('scroll_milestone', { percent_scrolled: m });
        }
      }
    }

    window.addEventListener(
      'scroll',
      function () {
        if (!ticking) {
          ticking = true;
          window.requestAnimationFrame(checkScroll);
        }
      },
      { passive: true }
    );
  }
})();
