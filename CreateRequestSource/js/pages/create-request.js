/* Create Request page — UMMS student prototype (Member 5). Owns only this page.

   ======================= API ASSUMPTIONS (NOT CONFIRMED) =======================
   Neither the SRS nor the Prototype Design PDF defines an API contract, and this
   page has NOT been tested against the real Flask endpoint. Everything below is an
   assumption to be replaced by the Backend Lead's published contract.
   - Endpoint : POST /api/requests. Configurable: set window.UMMS_CONFIG.createRequestUrl
                before this script loads, or edit API.createRequest below.
   - Auth     : session cookie (fetch credentials: 'include'). 401 -> redirect to login page.
   - Request  : multipart/form-data with keys taken from the SRS class model
                (MaintenanceRequest): location, description, suggestedCategory,
                equipmentName (optional), suggestedPriority (optional),
                attachment (optional file; SRS class model has attachmentUrl).
                The frontend does NOT send requestId, status or createdAt.
   - Success  : HTTP 200/201 with JSON { requestId, status, createdAt }.
                status defaults to "Pending Review" (SRS MR-FR-09) if absent.
                createdAt must come from the backend (SRS MR-FR-02).
   - Errors   : 400/422 with { errors: { field: "message" } } or { message };
                401 not signed in; 403 not allowed; anything else = generic retry message.
   =============================================================================== */
(function () {
  'use strict';

  /* ---------- Config (change here once the API contract is agreed) ---------- */
  var API = {
    createRequest: (window.UMMS_CONFIG && window.UMMS_CONFIG.createRequestUrl) || '/api/requests',
    loginPage: '../../Login/pages/login.html',
    myRequestsPage: '../../MyRequests/pageone.html',
    detailsPage: '../../MyRequests/request-details.html'
  };
  var USE_MOCK = window.UMMS_USE_MOCK === true || /[?&]mock=1/.test(location.search);

  /* ---------- Reference data from SRS §5.1 and §5.3 ---------- */
  var CATEGORIES = [
    ['Electrical', 'Power outages, outlets, lighting, breakers, switches'],
    ['HVAC & Ventilation', 'Air conditioning, heating, ventilation, AC leaks'],
    ['IT & Classroom Equipment', 'Wi-Fi/LAN, projectors, smart boards, classroom audio, software/OS'],
    ['Laboratory Equipment', 'Lab computers, oscilloscopes, microscopes, teaching instruments'],
    ['Plumbing & Water', 'Pipes, drains, faucets, restroom water supply'],
    ['Furniture & Fixtures', 'Desks, chairs, doors, locks, windows, whiteboards, ceiling fixtures'],
    ['Cleaning & General Facilities', 'Cleaning and general facility maintenance'],
    ['Building & Structural', 'Structural / building-related faults'],
    ['Safety & Fire Systems', 'Safety and fire-system faults']
  ];
  // PRIORITY — approved baseline: SRS v1.7 §5.3 and ISS-07 define exactly four canonical values:
  // Critical, High, Medium, Low. "Urgent" is only a descriptive alias for Critical (not a fifth value).
  // DISCREPANCY NOTE: if the Create Request Excel specification lists a different set (for example
  // Low/Medium/High without Critical, or with Urgent), that is a discrepancy in the Excel sheet.
  // The SRS is the approved baseline and wins; the Excel sheet should be corrected to match it.
  var PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];

  /* ---------- Validation limits ----------
     NOT OFFICIAL REQUIREMENTS. Checked against SRS v1.7 and the Prototype Design PDF: MR-FR-07 says
     only "optional photo or document attachments" and MR-FR-08 "validate mandatory fields and
     formatting". Neither document states a maximum file size, allowed file types, or a description
     length. The values below are working assumptions (file types JPG/JPEG/PNG/PDF come from the team's
     instruction, not from the SRS) and must be replaced when an approved limit exists.
     These checks are for user feedback only. The backend MUST validate file type, file size and
     field rules itself; never rely on this client-side validation for security or data integrity. */
  var DESC_MIN = 10, DESC_MAX = 1000;          // assumed
  var FILE_MAX_MB = 5;                          // assumed, NOT in the SRS
  var FILE_MAX = FILE_MAX_MB * 1024 * 1024;
  var FILE_EXT = ['jpg', 'jpeg', 'png', 'pdf']; // team instruction, NOT in the SRS

  var $ = function (id) { return document.getElementById(id); };
  var form = $('request-form'), alertBox = $('form-alert'), submitBtn = $('submit-btn');
  var fields = ['building', 'floor', 'room', 'equipmentName', 'suggestedCategory', 'description', 'priority', 'attachment'];
  var submitting = false;

  /* ---------- Build dynamic controls ---------- */
  var select = $('suggestedCategory');
  CATEGORIES.forEach(function (c) {
    var o = document.createElement('option'); o.value = c[0]; o.textContent = c[0]; select.appendChild(o);
  });
  select.addEventListener('change', function () {
    var hit = CATEGORIES.filter(function (c) { return c[0] === select.value; })[0];
    $('category-hint').textContent = hit ? 'Covers: ' + hit[1] + '. The manager confirms the final category.' : 'The manager confirms the final category.';
  });

  var seg = $('priority-options');
  PRIORITIES.forEach(function (p) {
    var l = document.createElement('label');
    var i = document.createElement('input'); i.type = 'radio'; i.name = 'suggestedPriority'; i.value = p;
    var s = document.createElement('span'); s.textContent = p;
    l.appendChild(i); l.appendChild(s); seg.appendChild(l);
  });
  var PRIO_HELP = {
    Critical: 'Immediate safety hazard or major disruption to essential activity.',
    High: 'Major teaching/lab equipment or service failure affecting scheduled activity.',
    Medium: 'Partial malfunction; activity can continue with inconvenience.',
    Low: 'Minor, non-urgent issue without material safety or operational impact.'
  };
  seg.addEventListener('change', function (e) {
    $('priority-hint').textContent = PRIO_HELP[e.target.value] + ' Final priority is set during review.';
  });
  // allow clearing an optional radio choice by clicking the selected one again
  seg.addEventListener('click', function (e) {
    if (e.target.tagName === 'INPUT' && e.target.dataset.was === '1') {
      e.target.checked = false; e.target.dataset.was = '0';
      $('priority-hint').textContent = 'Your suggestion only — the final priority is set during review.';
    } else if (e.target.tagName === 'INPUT') {
      seg.querySelectorAll('input').forEach(function (x) { x.dataset.was = '0'; });
      e.target.dataset.was = '1';
    }
  });

  var desc = $('description'), count = $('description-count');
  desc.addEventListener('input', function () {
    var n = desc.value.length;
    count.textContent = n + ' / ' + DESC_MAX;
    count.classList.toggle('over', n > DESC_MAX);
  });

  /* ---------- Errors ---------- */
  var ERR_ICON = '<i data-lucide="alert-circle"></i>';
  function setError(name, msg) {
    var box = $(name === 'suggestedCategory' ? 'suggestedCategory-err' : name + '-err');
    var input = name === 'priority' ? null : $(name);
    if (!box) return;
    if (msg) {
      box.innerHTML = ERR_ICON + '<span></span>';
      box.lastChild.textContent = msg;
      box.hidden = false;
      if (input) input.setAttribute('aria-invalid', 'true');
      if (window.lucide) lucide.createIcons();
    } else {
      box.hidden = true; box.textContent = '';
      if (input) input.removeAttribute('aria-invalid');
    }
  }
  function clearErrors() { fields.forEach(function (f) { setError(f, ''); }); alertBox.hidden = true; }
  function showAlert(title, text) {
    alertBox.innerHTML = '<strong></strong> <span></span>';
    alertBox.firstChild.textContent = title;
    alertBox.lastChild.textContent = text;
    alertBox.hidden = false;
    alertBox.focus();
    alertBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  // clear a field's error as the user fixes it
  fields.forEach(function (f) {
    var el = $(f); if (!el) return;
    el.addEventListener('input', function () { setError(f, ''); });
    el.addEventListener('change', function () { setError(f, ''); });
  });
  seg.addEventListener('change', function () { setError('priority', ''); });

  /* ---------- Client-side validation ---------- */
  function val(id) { return $(id).value.trim(); }
  function validate() {
    var e = {};
    if (!val('building')) e.building = 'Enter the building where the problem is.';
    if (!val('suggestedCategory')) e.suggestedCategory = 'Choose the category that fits best.';
    var d = val('description');
    if (!d) e.description = 'Describe the problem and how it affects use of the space.';
    else if (d.length < DESC_MIN) e.description = 'Please add more detail (at least ' + DESC_MIN + ' characters).';
    else if (d.length > DESC_MAX) e.description = 'Description is too long (maximum ' + DESC_MAX + ' characters).';
    var f = $('attachment').files[0];
    if (f) {
      var ext = (f.name.split('.').pop() || '').toLowerCase();
      if (FILE_EXT.indexOf(ext) < 0) e.attachment = 'Unsupported file type. Use JPG, JPEG, PNG or PDF.';
      else if (f.size === 0) e.attachment = 'This file is empty. Choose another file.';
      else if (f.size > FILE_MAX) e.attachment = 'File is too large. Maximum size is ' + FILE_MAX_MB + ' MB.';
    }
    return e;
  }

  /* ---------- Payload ---------- */
  function buildFormData() {
    // SRS class model (MaintenanceRequest.location: String) and MR-FR-03: building plus, where
    // applicable, floor and room/lab, combined into ONE string: "Building, Floor X, Room Y".
    function withPrefix(word, v) { return new RegExp('^' + word + '\\b', 'i').test(v) ? v : word + ' ' + v; }
    var parts = [val('building')];
    if (val('floor')) parts.push(withPrefix('Floor', val('floor')));
    if (val('room')) parts.push(withPrefix('Room', val('room')));
    var fd = new FormData();
    fd.append('location', parts.join(', '));
    fd.append('description', val('description'));
    fd.append('suggestedCategory', val('suggestedCategory'));
    if (val('equipmentName')) fd.append('equipmentName', val('equipmentName'));
    var p = form.querySelector('input[name="suggestedPriority"]:checked');
    if (p) fd.append('suggestedPriority', p.value);
    var f = $('attachment').files[0];
    if (f) fd.append('attachment', f);
    return fd;
  }

  /* ---------- Submission: MOCK and REAL are two separate functions ----------
     Both resolve to { status: <http code>, body: <json> }. Only one is chosen, once, below.
     The mock saves demo requests in this browser only. */

  // MOCK (demo only, used when ?mock=1): stores the request in browser localStorage.
  function submitMock(fd) {
    return new Promise(function (resolve, reject) {
      setTimeout(function () {
        try {
          var createdAt = new Date().toISOString();
          var request = window.UMMSDemoData.addRequest({
            title: fd.get('suggestedCategory') + ' maintenance request',
            category: fd.get('suggestedCategory'),
            location: fd.get('location'),
            description: fd.get('description'),
            priority: fd.get('suggestedPriority') || '',
            status: 'Pending Review',
            submittedAt: createdAt
          });
          resolve({ status: 201, body: { requestId: request.id, status: request.status, createdAt: request.submittedAt } });
        } catch (error) {
          reject(error);
        }
      }, 900);
    });
  }

  // REAL: calls the configured endpoint (assumptions listed at the top of this file).
  function submitReal(fd) {
    return fetch(API.createRequest, { method: 'POST', body: fd, credentials: 'include', headers: { 'Accept': 'application/json' } })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (b) { return { status: r.status, body: b }; });
      });
  }

  var apiCreate = USE_MOCK ? submitMock : submitReal;
  if (USE_MOCK && window.console) console.info('[UMMS] Create Request is in DEMO mode: nothing is sent to the server.');

  function setLoading(on) {
    submitting = on;
    submitBtn.disabled = on;
    submitBtn.classList.toggle('loading', on);
    submitBtn.querySelector('.btn__text').textContent = on ? 'Submitting…' : 'Submit request';
    var ic = submitBtn.querySelector('svg, i');
    if (ic) { ic.outerHTML = '<i data-lucide="' + (on ? 'loader-2' : 'send') + '"></i>'; if (window.lucide) lucide.createIcons(); }
    form.setAttribute('aria-busy', on ? 'true' : 'false');
  }

  function applyServerErrors(body) {
    // Accepts { errors: { field: "msg" } } or { message: "..." }
    var errs = body && body.errors, first = null, mapped = false;
    if (errs && typeof errs === 'object') {
      Object.keys(errs).forEach(function (k) {
        var key = k === 'location' ? 'building' : k;
        if (fields.indexOf(key) >= 0) { setError(key, String(errs[k])); mapped = true; first = first || key; }
      });
    }
    if (first && $(first)) $(first).focus();
    return mapped;
  }

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (submitting) return;
    clearErrors();
    var errs = validate(), keys = Object.keys(errs);
    if (keys.length) {
      keys.forEach(function (k) { setError(k, errs[k]); });
      showAlert('Please fix the highlighted fields.', keys.length + (keys.length === 1 ? ' field needs' : ' fields need') + ' attention.');
      var order = fields.filter(function (f) { return errs[f]; });
      if (order[0] && $(order[0])) $(order[0]).focus();
      return;
    }
    setLoading(true);
    apiCreate(buildFormData()).then(function (res) {
      setLoading(false);
      if (res.status === 201 || res.status === 200) return showSuccess(res.body);
      if (res.status === 401) { window.location.href = API.loginPage; return; }
      if (res.status === 400 || res.status === 422) {
        var mapped = applyServerErrors(res.body);
        showAlert('The server could not accept this request.', mapped ? 'Please correct the highlighted fields.' : (res.body.message || 'Please check your entries and try again.'));
        return;
      }
      if (res.status === 403) return showAlert('Not allowed.', (res.body && res.body.message) || 'Your account cannot submit requests.');
      showAlert('Something went wrong on our side.', 'Your entries are kept. Please try again in a moment.');
    }).catch(function () {
      setLoading(false);
      if (USE_MOCK) {
        showAlert('Could not save the demo request.', 'Check browser storage and try again. Your entries are kept.');
      } else {
        showAlert('Could not reach the server.', 'Check your connection and try again. Your entries are kept.');
      }
    });
  });

  /* ---------- Success ---------- */
  function showSuccess(body) {
    var id = (body && (body.requestId || body.id)) || '';
    $('success-id').textContent = id ? '#' + id : '';
    $('success-status').textContent = (body && body.status) || 'Pending Review';
    // Show the submission date only when the response provides one (never invent it in real mode).
    var oldDate = $('success-date'); if (oldDate) oldDate.remove();
    if (body && body.createdAt && !isNaN(new Date(body.createdAt))) {
      var p = document.createElement('p'); p.id = 'success-date';
      p.textContent = 'Submitted: ' + new Date(body.createdAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) + (USE_MOCK ? ' (demo time)' : '');
      $('success-status').parentNode.insertAdjacentElement('afterend', p);
    }
    $('go-details').href = id ? API.detailsPage + '?id=' + encodeURIComponent(id) : API.myRequestsPage;
    $('demo-note').hidden = !USE_MOCK;
    form.hidden = true; alertBox.hidden = true; $('demo-banner').hidden = true;
    $('success').hidden = false;
    if (window.lucide) lucide.createIcons();
    $('success').focus();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  $('new-another').addEventListener('click', function () {
    form.reset(); clearErrors();
    count.textContent = '0 / ' + DESC_MAX; count.classList.remove('over');
    $('category-hint').textContent = 'The manager confirms the final category.';
    $('priority-hint').textContent = 'Your suggestion only — the final priority is set during review.';
    $('success').hidden = true; form.hidden = false; $('demo-banner').hidden = !USE_MOCK; $('building').focus();
  });

  $('attachment-hint').textContent = FILE_EXT.map(function (x) { return x.toUpperCase(); }).join(', ') + '. Maximum ' + FILE_MAX_MB + ' MB.';
  if (USE_MOCK) $('demo-banner').hidden = false;
  if (window.lucide) lucide.createIcons();
})();
