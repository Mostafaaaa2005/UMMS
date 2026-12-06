const statuses = {
  'Pending Review': 'pending',
  'Clarification Required': 'clarification',
  Accepted: 'accepted',
  Rejected: 'rejected',
  Completed: 'completed'
};

const demoRequests = window.UMMSDemoData.getRequests();

const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'
});
const byId = (id) => document.getElementById(id);

function createElement(tag, value, className) {
  const element = document.createElement(tag);
  element.textContent = value;
  if (className) element.className = className;
  return element;
}

function dateLabel(value) {
  const time = createElement('time', dateFormat.format(new Date(value)));
  time.dateTime = value;
  return time;
}

function statusBadge(status) {
  const badge = createElement('span', status, 'badge');
  if (Object.hasOwn(statuses, status)) badge.classList.add(statuses[status]);
  return badge;
}

function addCell(row, ...content) {
  row.insertCell().append(...content);
}

function renderList(tableBody) {
  const search = byId('search');
  const statusFilter = byId('status-filter');

  for (const status of Object.keys(statuses)) {
    statusFilter.add(new Option(status, status));
  }

  function updateResults() {
    const term = search.value.trim().toLowerCase();
    const matchingRequests = demoRequests.filter((request) => {
      const searchableText = [request.id, request.title, request.category].join(' ').toLowerCase();
      return searchableText.includes(term) && (!statusFilter.value || request.status === statusFilter.value);
    });

    tableBody.replaceChildren();
    for (const request of matchingRequests) {
      const row = tableBody.insertRow();
      const link = createElement('a', 'View →', 'view-link');
      link.href = 'request-details.html?id=' + encodeURIComponent(request.id);
      link.setAttribute('aria-label', 'View request ' + request.id);

      addCell(row, createElement('span', request.id, 'reference'));
      addCell(row, createElement('span', request.title, 'issue-name'), createElement('span', request.category, 'category'));
      addCell(row, dateLabel(request.submittedAt));
      addCell(row, statusBadge(request.status));
      addCell(row, link);
    }
    byId('result-count').textContent = matchingRequests.length + ' of ' + demoRequests.length + ' requests';
    byId('empty-list').hidden = matchingRequests.length > 0;
  }

  search.addEventListener('input', updateResults);
  statusFilter.addEventListener('change', updateResults);
  window.addEventListener('pageshow', updateResults);
  updateResults();
}

function renderDetails() {
  const id = new URLSearchParams(window.location.search).get('id');
  const request = demoRequests.find((item) => item.id === id);

  if (!request) {
    byId('missing-request').hidden = false;
    return;
  }

  document.title = request.id + ' | Campus Operations';
  byId('request-id').textContent = request.id;
  byId('request-title').textContent = request.title;
  byId('request-location').textContent = request.location;
  byId('request-description').textContent = request.description;
  byId('request-category').textContent = request.category;
  byId('request-date').append(dateLabel(request.submittedAt));
  byId('request-status').replaceWith(statusBadge(request.status));

  if (request.priority) {
    byId('request-priority').textContent = request.priority;
    byId('priority-field').hidden = false;
  }

  const initialEvent = {
    status: 'Pending Review', date: request.submittedAt, note: 'Request submitted.'
  };
  const history = [initialEvent, ...(request.updates || [])];
  for (const event of history.reverse()) {
    const entry = document.createElement('li');
    entry.append(createElement('strong', event.status), dateLabel(event.date));
    if (event.note) entry.append(createElement('p', event.note));
    byId('timeline').append(entry);
  }

  byId('request-content').hidden = false;
}

const requestList = byId('request-list');
if (requestList) renderList(requestList);
if (byId('details')) renderDetails();
