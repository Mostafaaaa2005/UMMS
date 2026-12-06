(function () {
  'use strict';

  var STORAGE_KEY = 'umms_demo_requests';
  var SEED_REQUESTS = [
    {
      id: 'MR-1048', title: 'Water leak near the library entrance', category: 'Plumbing',
      location: 'Central Library, ground floor entrance',
      description: 'Water is pooling below the drinking fountain near the main entrance.',
      submittedAt: '2026-12-05T00:00:00.000Z', priority: 'High', status: 'Pending Review', updates: []
    },
    {
      id: 'MR-1041', title: 'Air conditioning not cooling', category: 'HVAC',
      location: 'Engineering Building, Room 204',
      description: 'The air conditioning runs during lectures, but the room stays warm.',
      submittedAt: '2026-12-02T00:00:00.000Z', status: 'Clarification Required',
      updates: [
        { status: 'Clarification Required', date: '2026-12-03T00:00:00.000Z', note: 'Please confirm which unit in the room is affected.' }
      ]
    },
    {
      id: 'MR-1037', title: 'Flickering lights in the study hall', category: 'Electrical',
      location: 'Student Center, second-floor study hall',
      description: 'Several lights flicker above the desks by the windows.',
      submittedAt: '2026-11-29T00:00:00.000Z', status: 'Accepted',
      updates: [
        { status: 'Accepted', date: '2026-12-01T00:00:00.000Z', note: 'Campus Operations approved the request for maintenance.' }
      ]
    },
    {
      id: 'MR-1023', title: 'Loose handle on classroom door', category: 'Carpentry',
      location: 'Science Building, Lab 12',
      description: 'The door handle moves freely and is difficult to use.',
      submittedAt: '2026-11-20T00:00:00.000Z', status: 'Completed',
      updates: [
        { status: 'Accepted', date: '2026-11-21T00:00:00.000Z' },
        { status: 'Completed', date: '2026-11-24T00:00:00.000Z', note: 'The repair was verified and the request was closed.' }
      ]
    },
    {
      id: 'MR-1019', title: 'Leaking tap in the chemistry lab', category: 'Plumbing',
      location: 'Science Building, Lab 8',
      description: 'The tap by the lab entrance drips continuously.',
      submittedAt: '2026-11-16T00:00:00.000Z', status: 'Rejected',
      updates: [
        { status: 'Rejected', date: '2026-11-17T00:00:00.000Z', note: 'This issue is already tracked under a request for the same tap.' }
      ]
    },
    {
      id: 'MR-1050', title: 'Ceiling lights keep flickering', category: 'Electrical',
      location: 'Building C, Room 204',
      description: 'Ceiling lights keep flickering during lectures.',
      submittedAt: '2026-12-04T09:15:00.000Z', status: 'Pending Review', updates: []
    },
    {
      id: 'MR-1043', title: 'Air conditioning leak near study desks', category: 'HVAC & Ventilation',
      location: 'Library, Floor 2',
      description: 'Air conditioning is leaking water near the study desks.',
      submittedAt: '2026-12-02T13:40:00.000Z', status: 'Clarification Required',
      updates: [
        { status: 'Clarification Required', date: '2026-12-03T00:00:00.000Z', note: 'Please confirm which unit is leaking.' }
      ]
    },
    {
      id: 'MR-1051', title: 'Projector does not turn on', category: 'IT & Classroom Equipment',
      location: 'Building A, Lab 3',
      description: 'Projector does not turn on.',
      submittedAt: '2026-11-28T08:05:00.000Z', status: 'Accepted',
      updates: [
        { status: 'Accepted', date: '2026-11-29T00:00:00.000Z', note: 'The request was accepted for maintenance.' }
      ]
    },
    {
      id: 'MR-1029', title: 'Faucet will not stop dripping', category: 'Plumbing & Water',
      location: 'Building B, Ground floor restroom',
      description: 'Faucet will not stop dripping.',
      submittedAt: '2026-11-20T11:30:00.000Z', status: 'Completed',
      updates: [
        { status: 'Completed', date: '2026-11-22T00:00:00.000Z', note: 'The faucet was repaired.' }
      ]
    },
    {
      id: 'MR-1021', title: 'Two chairs have broken legs', category: 'Furniture & Fixtures',
      location: 'Building C, Room 110',
      description: 'Two chairs have broken legs.',
      submittedAt: '2026-11-12T10:00:00.000Z', status: 'Completed',
      updates: [
        { status: 'Completed', date: '2026-11-14T00:00:00.000Z', note: 'The chairs were repaired.' }
      ]
    },
    {
      id: 'MR-1016', title: 'Floor stays wet after cleaning', category: 'Cleaning & General Facilities',
      location: 'Cafeteria entrance',
      description: 'Floor stays wet after cleaning.',
      submittedAt: '2026-11-05T15:20:00.000Z', status: 'Rejected',
      updates: [
        { status: 'Rejected', date: '2026-11-06T00:00:00.000Z', note: 'The cleaning schedule was reviewed; no maintenance work is needed.' }
      ]
    }
  ];

  function getRequests() {
    var stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === null) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(SEED_REQUESTS));
      return SEED_REQUESTS.slice();
    }

    var requests = JSON.parse(stored);
    if (!Array.isArray(requests)) throw new Error('Stored UMMS demo requests are invalid.');
    return requests;
  }

  function addRequest(request) {
    if (!request || !request.title || !request.category || !request.location ||
        !request.description || !request.submittedAt) {
      throw new Error('A demo request is missing required fields.');
    }

    var requests = getRequests();
    var nextId = Date.now();
    while (requests.some(function (item) {
      return item.id === 'MR-' + nextId.toString(36).toUpperCase();
    })) nextId++;
    var created = Object.assign({}, request, {
      id: 'MR-' + nextId.toString(36).toUpperCase(),
      status: request.status || 'Pending Review',
      updates: request.updates || []
    });
    requests.push(created);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(requests));
    return created;
  }

  window.UMMSDemoData = {
    getRequests: getRequests,
    addRequest: addRequest
  };
})();
