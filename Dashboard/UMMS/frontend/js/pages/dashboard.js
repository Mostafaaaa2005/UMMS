/* Dashboard — page logic.
   Assumptions (change if the Backend Lead agrees on something else):
   - Login stores the signed-in user in sessionStorage under "umms_user" as JSON: { "fullName": "..." }
   - GET /api/requests returns the current user's own requests as a JSON array of:
     { requestId, category, location, description, status, createdAt }
   - Set USE_MOCK = false once the list endpoint is ready. */
(function () {
  'use strict';

  var USE_MOCK = true;
  var API_URL = '/api/requests';

  // Status -> label styling + Lucide icon (text + icon + colour, never colour alone)
  var STATUS = {
    'Pending Review':         { cls: 'pending',       icon: 'clock' },
    'Clarification Required': { cls: 'clarification', icon: 'message-circle-question' },
    'Accepted':               { cls: 'accepted',      icon: 'check' },
    'Completed':              { cls: 'completed',     icon: 'check-circle-2' },
    'Rejected':               { cls: 'rejected',      icon: 'x' }
  };
  var STATUS_ORDER = ['Pending Review', 'Clarification Required', 'Accepted', 'Completed', 'Rejected'];
  var OPEN_STATUSES = ['Pending Review', 'Clarification Required', 'Accepted'];

  var $ = function (id) { return document.getElementById(id); };

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function formatDate(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return '';
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function statusBadge(status) {
    var s = STATUS[status] || { cls: 'pending', icon: 'clock' };
    return '<span class="status status--' + s.cls + '">' +
      '<i data-lucide="' + s.icon + '" aria-hidden="true"></i>' + esc(status) + '</span>';
  }

  function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') window.lucide.createIcons();
  }

  /* ---------- User + welcome ---------- */
  function getUser() {
    try {
      var raw = sessionStorage.getItem('umms_user');
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  function renderWelcome() {
    var user = getUser();
    var first = user && user.fullName ? String(user.fullName).split(' ')[0] : '';
    var hour = new Date().getHours();
    var greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

    $('welcomeTitle').textContent = first ? greeting + ', ' + first : greeting;
    $('userName').textContent = user && user.fullName ? user.fullName : '';
    $('todayLabel').textContent = new Date().toLocaleDateString('en-GB',
      { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  }

  /* ---------- Data ---------- */
  function loadRequests() {
    if (USE_MOCK) {
      return Promise.resolve(window.UMMSDemoData.getRequests().map(function (request) {
        return {
          requestId: request.id,
          category: request.category,
          location: request.location,
          description: request.description,
          status: request.status,
          createdAt: request.submittedAt
        };
      }));
    }
    return fetch(API_URL, { credentials: 'include', headers: { 'Accept': 'application/json' } })
      .then(function (res) {
        if (!res.ok) throw new Error('Request failed with status ' + res.status);
        return res.json();
      });
  }

  function countBy(requests) {
    var counts = {};
    STATUS_ORDER.forEach(function (s) { counts[s] = 0; });
    requests.forEach(function (r) { if (counts[r.status] !== undefined) counts[r.status]++; });
    return counts;
  }

  /* ---------- Render: focal panel ---------- */
  function renderFocus(requests) {
    var counts = countBy(requests);
    var open = OPEN_STATUSES.reduce(function (sum, s) { return sum + counts[s]; }, 0);

    $('openCount').textContent = open;

    var parts = [];
    if (counts['Pending Review']) parts.push(counts['Pending Review'] + ' waiting for review');
    if (counts['Clarification Required']) parts.push(counts['Clarification Required'] + ' needing your reply');
    if (counts['Accepted']) parts.push(counts['Accepted'] + ' accepted');
    $('focusText').textContent = open === 0
      ? 'Nothing is open right now. Create a request when something on campus needs fixing.'
      : parts.join(', ') + '.';

    var bar = $('spreadBar');
    var legend = $('spreadLegend');
    var total = requests.length;
    var barHtml = '';
    var legendHtml = '';

    STATUS_ORDER.forEach(function (status) {
      var n = counts[status];
      if (!n) return;
      var cls = STATUS[status].cls;
      barHtml += '<span class="seg--' + cls + '" style="flex:' + n + '"></span>';
      legendHtml += '<li><i class="seg--' + cls + '"></i>' + esc(status) + ' <b>' + n + '</b></li>';
    });

    bar.innerHTML = barHtml;
    bar.setAttribute('aria-label', total + ' requests in total, grouped by status');
    bar.hidden = total === 0;
    legend.innerHTML = legendHtml;
  }

  /* ---------- Render: attention panel ---------- */
  function renderAttention(requests) {
    var panel = $('attention');
    var needsReply = requests.filter(function (r) { return r.status === 'Clarification Required'; })[0];

    if (needsReply) {
      panel.className = 'attention attention--action';
      panel.innerHTML =
        '<span class="attention__icon"><i data-lucide="message-circle-question" aria-hidden="true"></i></span>' +
        '<h2 id="attentionTitle">Maintenance needs more details</h2>' +
        '<p>' + esc(needsReply.category) + ' · ' + esc(needsReply.location) + '</p>' +
        '<p class="attention__meta">' + esc(needsReply.requestId) + ' · submitted ' + esc(formatDate(needsReply.createdAt)) + '</p>' +
        '<a class="btn btn-primary" href="../../../../MyRequests/request-details.html?id=' + encodeURIComponent(needsReply.requestId) + '">Open request</a>';
    } else {
      panel.className = 'attention';
      panel.innerHTML =
        '<span class="attention__icon"><i data-lucide="check-circle-2" aria-hidden="true"></i></span>' +
        '<h2 id="attentionTitle">Nothing needs your reply</h2>' +
        '<p>You will see a request here when maintenance asks you for more information.</p>';
    }
  }

  /* ---------- Render: recent list ---------- */
  function renderRecent(requests) {
    var list = $('recentList');
    var recent = requests.slice().sort(function (a, b) {
      return new Date(b.createdAt) - new Date(a.createdAt);
    }).slice(0, 5);

    if (recent.length === 0) {
      list.innerHTML = '<li class="empty">You have not submitted any requests yet. ' +
        '<a href="../../../../CreateRequestSource/pages/create-request.html">Create your first request</a>.</li>';
      return;
    }

    list.innerHTML = recent.map(function (r) {
      return '<li><a class="req" href="../../../../MyRequests/request-details.html?id=' + encodeURIComponent(r.requestId) + '">' +
        '<span class="req__id">' + esc(r.requestId) + '</span>' +
        '<span class="req__main">' +
          '<span class="req__title">' + esc(r.category) + '</span>' +
          '<span class="req__sub" style="display:block">' + esc(r.location) + ' · ' + esc(r.description) + '</span>' +
        '</span>' +
        '<span class="req__date">' + esc(formatDate(r.createdAt)) + '</span>' +
        statusBadge(r.status) +
      '</a></li>';
    }).join('');
  }

  /* ---------- Page flow ---------- */
  function showError() {
    var state = $('state');
    state.className = 'state state--error';
    state.innerHTML = 'We could not load your requests. <button type="button" id="retryBtn">Try again</button>';
    $('retryBtn').addEventListener('click', init);
  }

  function init() {
    var state = $('state');
    state.className = 'state';
    state.textContent = 'Loading your requests…';
    $('content').hidden = true;

    loadRequests().then(function (requests) {
      state.textContent = '';
      renderFocus(requests);
      renderAttention(requests);
      renderRecent(requests);
      $('content').hidden = false;
      refreshIcons();
    }).catch(function () {
      showError();
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    renderWelcome();
    refreshIcons();

    $('logoutBtn').addEventListener('click', function () {
      try { sessionStorage.removeItem('umms_user'); } catch (e) { /* ignore */ }
      window.location.href = '../../../../Login/pages/login.html';
    });

    init();
  });
})();
