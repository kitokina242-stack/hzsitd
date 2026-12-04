(function () {
  'use strict';

  var API_BASE = 'https://letterportalbackend.onrender.com/api/v1';

  function getAuthToken() {
    try {
      var t = localStorage.getItem('hzsitd_token');
      if (t && !t.startsWith('mock-token-')) {
        return t;
      }
    } catch (e) {}
    return null;
  }

  async function apiRequest(path, options) {
    var token = getAuthToken();
    var headers = Object.assign(
      { 'Content-Type': 'application/json' },
      (options && options.headers) || {}
    );
    if (token) {
      headers.Authorization = 'Bearer ' + token;
    }
    var res = await fetch(API_BASE + path, Object.assign({}, options || {}, { headers: headers }));
    var json = null;
    try {
      json = await res.json();
    } catch (e) {}
    return { status: res.status, ok: res.ok, json: json };
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function setStatValue(statName, value) {
    var els = document.querySelectorAll('[data-live-stat="' + statName + '"]');
    els.forEach(function (el) {
      var num = Number(value);
      if (isNaN(num)) {
        el.textContent = '—';
        return;
      }
      el.setAttribute('data-target', String(num));
      // Remove any trailing static '+' sibling text node when showing exact live count
      var parent = el.parentElement;
      if (parent) {
        Array.from(parent.childNodes).forEach(function (node) {
          if (node.nodeType === 3 && node.textContent.trim() === '+') {
            node.textContent = '';
          }
        });
      }
      if (window.jQuery && window.hzsitdAnimateCounter) {
        window.hzsitdAnimateCounter(window.jQuery(el), num);
      } else {
        el.textContent = num.toLocaleString();
      }
    });
  }

  async function loadLiveMetrics() {
    // 1. Try optional public stats endpoint first
    try {
      var pub = await apiRequest('/public/stats');
      if (pub.ok && pub.json && pub.json.data) {
        var d = pub.json.data;
        if (d.directories != null) setStatValue('directories', d.directories);
        if (d.users != null) setStatValue('users', d.users);
        if (d.letters != null) setStatValue('letters', d.letters);
      }
    } catch (e) {}

    // 2. If signed in on this browser origin, fetch exact live totals from authenticated endpoints
    if (!getAuthToken()) {
      return;
    }

    try {
      var results = await Promise.all([
        apiRequest('/directories?limit=100'),
        apiRequest('/users?limit=1'),
        apiRequest('/letters?limit=1')
      ]);

      var dirRes = results[0];
      var usrRes = results[1];
      var ltrRes = results[2];

      if (dirRes.ok && dirRes.json) {
        var dirs = Array.isArray(dirRes.json.data) ? dirRes.json.data : [];
        var activeDirs = dirs.filter(function (d) { return d.is_active !== false; });
        var dirTotal = (dirRes.json.meta && typeof dirRes.json.meta.total === 'number')
          ? dirRes.json.meta.total
          : activeDirs.length;
        setStatValue('directories', dirTotal);
        renderLiveDirectories(activeDirs);
      }

      if (usrRes.ok && usrRes.json) {
        var userTotal = (usrRes.json.meta && typeof usrRes.json.meta.total === 'number')
          ? usrRes.json.meta.total
          : (Array.isArray(usrRes.json.data) ? usrRes.json.data.length : 0);
        setStatValue('users', userTotal);
      }

      if (ltrRes.ok && ltrRes.json) {
        var letterTotal = (ltrRes.json.meta && typeof ltrRes.json.meta.total === 'number')
          ? ltrRes.json.meta.total
          : (Array.isArray(ltrRes.json.data) ? ltrRes.json.data.length : 0);
        setStatValue('letters', letterTotal);
      }
    } catch (e) {
      console.warn('HZSITD live metrics fetch error:', e);
    }
  }

  function renderLiveDirectories(dirs) {
    var tabList = document.getElementById('pills-tab');
    if (!tabList || !Array.isArray(dirs) || dirs.length === 0) return;

    var tabButtons = tabList.querySelectorAll('button.nav-link');
    var listItems = tabList.querySelectorAll('li.nav-item');
    if (tabButtons.length === 0) return;

    // Update existing directory rows or replace cleanly with real directories from backend
    tabList.innerHTML = dirs.map(function (dir, idx) {
      var name = escapeHtml(dir.directory_name || dir.name || 'Directorate #' + dir.directory_id);
      var code = escapeHtml(dir.directory_code || dir.code || '');
      var desc = escapeHtml(
        dir.description ||
        ('Official HZSITD directorate (' + (code || 'DIR') + ') handling digital correspondence and departmental operations.')
      );
      var activeClass = idx === 0 ? ' active' : '';
      var tabId = 'dir-tab-' + (dir.directory_id || idx);
      return (
        '<li class="nav-item py-4 py-lg-8 border-top border-white border-opacity-10 d-flex align-items-center w-100" role="presentation">' +
          '<div class="row w-100 align-items-center gx-3">' +
            '<div class="col-lg-6 col-xxl-5">' +
              '<button class="nav-link fs-10 fw-bold py-1 px-0 border-0 rounded-0 flex-shrink-0' + activeClass + '" ' +
                'id="' + tabId + '" data-bs-toggle="tab" data-bs-target="#one" type="button" role="tab" aria-selected="' + (idx === 0 ? 'true' : 'false') + '">' +
                name + (code ? ' <span class="fs-5 text-primary ms-2">(' + code + ')</span>' : '') +
              '</button>' +
            '</div>' +
            '<div class="col-lg-6 col-xxl-7">' +
              '<p class="text-white text-opacity-70 mb-0">' + desc + '</p>' +
            '</div>' +
          '</div>' +
        '</li>'
      );
    }).join('');
  }

  async function loadLiveAnnouncements() {
    var container = document.getElementById('live-announcements-grid');
    if (!container) return;

    try {
      var res = await apiRequest('/public/announcements');
      if (res.status === 401 && getAuthToken()) {
        res = await apiRequest('/announcements');
      }
      if (!res.ok || !res.json) {
        if (res.status === 401) {
          container.innerHTML =
            '<div class="col-12"><div class="p-4 rounded-4 border bg-white text-dark">' +
            '<p class="mb-0 fs-5">Sign in via the <a href="/login" class="fw-bold text-dark text-decoration-underline">Staff Portal</a> to view live department announcements when public unauthenticated access is restricted by the server.</p>' +
            '</div></div>';
        }
        return;
      }

      var items = Array.isArray(res.json.data) ? res.json.data : [];
      if (items.length === 0) {
        container.innerHTML =
          '<div class="col-12"><div class="p-4 rounded-4 border bg-white text-dark">' +
          '<p class="mb-0 fs-5">No official announcements have been published on the backend yet.</p>' +
          '</div></div>';
        return;
      }

      container.innerHTML = items.slice(0, 6).map(function (item, idx) {
        var dateRaw = item.published_at || item.created_at;
        var dateLabel = dateRaw ? new Date(dateRaw).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
        var colClass = idx === 0 && container.dataset.layout === 'home' ? 'col-xl-6 mb-7 mb-xl-0' : (container.dataset.layout === 'home' ? 'col-md-6 col-xl-3 mb-7 mb-xl-0' : 'col-lg-6 mb-7');
        var imgIndex = (idx % 3) + 1;
        return (
          '<div class="' + colClass + '">' +
            '<div class="resources d-flex flex-column gap-6">' +
              '<div class="resources-img position-relative overflow-hidden d-block">' +
                '<img src="../assets/images/resources/resources-' + imgIndex + '.jpg" alt="' + escapeHtml(item.title) + '" class="img-fluid">' +
              '</div>' +
              '<div class="resources-details">' +
                '<p class="mb-0">' + escapeHtml(dateLabel) + '</p>' +
                '<h4 class="mb-1">' + escapeHtml(item.title) + '</h4>' +
                '<p class="mb-0 text-dark text-opacity-70 fs-5">' + escapeHtml(item.content || '') + '</p>' +
              '</div>' +
            '</div>' +
          '</div>'
        );
      }).join('');
    } catch (e) {
      console.warn('HZSITD live announcements fetch error:', e);
    }
  }

  async function loadLiveFaqs() {
    var accordion = document.getElementById('accordionFlushExample');
    if (!accordion) return;

    try {
      var res = await apiRequest('/public/faqs');
      if (res.status === 401 && getAuthToken()) {
        res = await apiRequest('/faqs');
      }
      if (!res.ok || !res.json) return;

      var items = Array.isArray(res.json.data) ? res.json.data : [];
      if (items.length === 0) {
        accordion.innerHTML =
          '<div class="p-4 border rounded-4 bg-light text-dark">' +
          '<p class="mb-0 fs-5">No public FAQs have been published on the backend yet. Administrators can publish FAQs under Website CMS &amp; Inquiries.</p>' +
          '</div>';
        return;
      }

      accordion.innerHTML = items.map(function (faq, idx) {
        var collapseId = 'live-faq-collapse-' + (faq.faq_id || idx);
        var isLast = idx === items.length - 1;
        return (
          '<div class="accordion-item' + (isLast ? ' border-bottom' : '') + '">' +
            '<h2 class="accordion-header">' +
              '<button class="accordion-button collapsed fs-8 fw-bold" type="button" data-bs-toggle="collapse" ' +
                'data-bs-target="#' + collapseId + '" aria-expanded="false" aria-controls="' + collapseId + '">' +
                escapeHtml(faq.question) +
              '</button>' +
            '</h2>' +
            '<div id="' + collapseId + '" class="accordion-collapse collapse" data-bs-parent="#accordionFlushExample">' +
              '<div class="accordion-body pt-0 fs-5 text-dark">' + escapeHtml(faq.answer) + '</div>' +
            '</div>' +
          '</div>'
        );
      }).join('');
    } catch (e) {
      console.warn('HZSITD live FAQs fetch error:', e);
    }
  }

  function wireContactForms() {
    var forms = document.querySelectorAll('.get-in-touch form');
    forms.forEach(function (form) {
      form.addEventListener('submit', async function (e) {
        e.preventDefault();
        var nameInput = form.querySelector('input[type="text"]');
        var emailInput = form.querySelector('input[type="email"]');
        var msgInput = form.querySelector('textarea');
        var submitBtn = form.querySelector('button[type="submit"]');

        var sender_name = nameInput ? nameInput.value.trim() : '';
        var sender_email = emailInput ? emailInput.value.trim() : '';
        var message = msgInput ? msgInput.value.trim() : '';

        var statusBox = form.querySelector('.hzsitd-form-status');
        if (!statusBox) {
          statusBox = document.createElement('div');
          statusBox.className = 'hzsitd-form-status fs-5 p-3 rounded-3';
          form.appendChild(statusBox);
        }

        if (!sender_name || !sender_email || !message) {
          statusBox.className = 'hzsitd-form-status fs-5 p-3 rounded-3 bg-danger bg-opacity-10 text-danger border border-danger';
          statusBox.textContent = 'Please complete your name, email address, and inquiry message.';
          return;
        }

        if (submitBtn) submitBtn.disabled = true;
        statusBox.className = 'hzsitd-form-status fs-5 p-3 rounded-3 bg-light text-dark border';
        statusBox.textContent = 'Submitting inquiry to HZSITD backend...';

        try {
          var res = await apiRequest('/public/contact-inquiries', {
            method: 'POST',
            body: JSON.stringify({
              sender_name: sender_name,
              sender_email: sender_email,
              subject: 'Website Inquiry from ' + sender_name,
              message: message
            })
          });

          if (res.ok) {
            statusBox.className = 'hzsitd-form-status fs-5 p-3 rounded-3 bg-success bg-opacity-10 text-success border border-success';
            statusBox.textContent = 'Your inquiry has been submitted and recorded on the department server.';
            form.reset();
          } else {
            var errMsg = (res.json && res.json.error && res.json.error.message) || 'Backend rejected inquiry submission (HTTP ' + res.status + ').';
            statusBox.className = 'hzsitd-form-status fs-5 p-3 rounded-3 bg-warning bg-opacity-10 text-dark border border-warning';
            statusBox.textContent = errMsg + ' You can also contact info@hzsitd.gov.et directly.';
          }
        } catch (err) {
          statusBox.className = 'hzsitd-form-status fs-5 p-3 rounded-3 bg-danger bg-opacity-10 text-danger border border-danger';
          statusBox.textContent = 'Unable to reach the backend server. Please email info@hzsitd.gov.et.';
        } finally {
          if (submitBtn) submitBtn.disabled = false;
        }
      });
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    loadLiveMetrics();
    loadLiveAnnouncements();
    loadLiveFaqs();
    wireContactForms();
  });
})();
