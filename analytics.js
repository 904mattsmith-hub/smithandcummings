/*
 * Smith & Cummings — lead and campaign tracking.
 *
 * Works with Umami (cookieless, no consent banner needed). The provider
 * script tag sits in each page's <head>; this file only adds:
 *   1. Campaign capture: utm_* params from the landing URL are kept for the
 *      visit and copied into every intake form, so lead emails show which
 *      holiday campaign the person came from.
 *   2. Lead events: forms redirect to thanks.html?form=<type>, and the thank-
 *      you page records a "lead" event with the form type and campaign.
 *   3. Click events: phone, email, home value and MLS search links.
 */
(function () {
  var UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
  var STORE = 'sc_campaign';

  function track(name, data) {
    var tries = 0;
    (function send() {
      if (window.umami && typeof window.umami.track === 'function') {
        window.umami.track(name, data);
      } else if (tries++ < 20) {
        setTimeout(send, 250);
      }
    })();
  }

  function readStore() {
    try { return JSON.parse(sessionStorage.getItem(STORE)) || {}; } catch (e) { return {}; }
  }

  // 1. Remember campaign params for the rest of the visit.
  var params = new URLSearchParams(location.search);
  var campaign = readStore();
  if (UTM_KEYS.some(function (k) { return params.get(k); })) {
    campaign = { landing_page: location.pathname };
    UTM_KEYS.forEach(function (k) { if (params.get(k)) campaign[k] = params.get(k); });
    try { sessionStorage.setItem(STORE, JSON.stringify(campaign)); } catch (e) {}
  }

  document.addEventListener('DOMContentLoaded', function () {
    // Copy campaign into forms and tag the redirect with the form type.
    document.querySelectorAll('form.intake[data-lead]').forEach(function (form) {
      var type = form.getAttribute('data-lead');
      Object.keys(campaign).forEach(function (k) {
        var input = document.createElement('input');
        input.type = 'hidden';
        input.name = k;
        input.value = campaign[k];
        form.appendChild(input);
      });
      var redirect = form.querySelector('input[name="redirect"]');
      if (redirect && redirect.value.indexOf('?') === -1) {
        redirect.value += '?form=' + encodeURIComponent(type);
      }
    });

    // 2. Count the lead on the thank-you page.
    var form = params.get('form');
    if (/\/thanks(\.html)?$/.test(location.pathname) && form) {
      track('lead', {
        form: form,
        campaign: campaign.utm_campaign || '(none)',
        source: campaign.utm_source || '(none)'
      });
      // Drop the query so a refresh doesn't count the lead twice.
      history.replaceState(null, '', location.pathname);
    }

    // 3. Outbound and contact clicks.
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href]');
      if (!a) return;
      var href = a.getAttribute('href');
      var name = null;
      if (href.indexOf('tel:') === 0) name = 'call_click';
      else if (href.indexOf('mailto:') === 0) name = 'email_click';
      else if (href.indexOf('instahomeprices.com') !== -1) name = 'home_value_click';
      else if (href.indexOf('propertyinjax.com') !== -1) name = 'mls_search_click';
      if (name) track(name, { page: location.pathname, campaign: campaign.utm_campaign || '(none)' });
    });
  });
})();
