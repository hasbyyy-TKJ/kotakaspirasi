/* Admin controller: data, tabs, events, refresh */
(function () {
  'use strict';
  const CFG = window.ASPIRASI_CONFIG;
  const C = window.Core;
  const S = window.Store;
  const View = window.AdminView;
  const Render = window.AdminRender;
  const $ = C.$;
  const $$ = C.$$;

  const state = {
    started: false,
    bound: false,
    tab: 'overview',
    events: [],
    active: null,
    stats: {},
    votes: Object.create(null),
    selectedEventId: '',
    refreshing: false,
    statsLoading: false,
    pollTimer: null,
    lastRefresh: 0
  };

  const totalVotes = () => state.events.reduce((sum, event) => sum + (Number((state.stats[event.id] || {}).total) || 0), 0);
  const selectedEvent = () => state.events.find((event) => event.id === state.selectedEventId) || null;

  function ensureAdmin() {
    const session = C.Auth.get();
    if (!session || session.role !== 'admin') {
      C.UI.toast('Sesi admin sudah berakhir. Silakan masuk kembali.', 'error');
      if (window.UserApp) window.UserApp.showLogin();
      return false;
    }
    return true;
  }

  function showFormError(message) {
    const box = $('#create-error');
    const text = $('#create-error-text');
    if (text) text.textContent = message || 'Acara belum bisa dibuat.';
    if (box) box.classList.add('show');
  }

  function clearFormError() {
    const box = $('#create-error');
    if (box) box.classList.remove('show');
    const nameError = $('#create-name-error');
    if (nameError) nameError.textContent = '';
    const input = $('#new-event-name');
    if (input) input.setAttribute('aria-invalid', 'false');
  }

  async function fetchStats(eventId) {
    try {
      const raw = await S.Api.get('stats/' + eventId);
      const stats = S.normalizeStats(raw, eventId);
      S.Data.state.stats[eventId] = stats;
      return stats;
    } catch (_error) {
      return state.stats[eventId] || S.defaultStats(eventId);
    }
  }

  async function loadAllStats() {
    state.statsLoading = true;
    const results = {};
    const queue = state.events.slice();
    const workers = new Array(Math.min(5, queue.length || 1)).fill(null).map(async () => {
      while (queue.length) {
        const event = queue.shift();
        results[event.id] = await fetchStats(event.id);
      }
    });
    await Promise.all(workers);
    state.events.forEach((event) => {
      if (!results[event.id]) results[event.id] = state.stats[event.id] || S.defaultStats(event.id);
    });
    state.stats = results;
    state.statsLoading = false;
  }

  function renderAll() {
    Render.renderStats(state.events, state.stats, state.active);
    Render.renderActive(state.active, state.active ? state.stats[state.active.id] : null);
    Render.renderEventLists(state.events, state.stats, state.active);
    Render.renderVoterOptions(state.events, state.selectedEventId);
    Render.setExportCounts({ votes: totalVotes(), events: state.events.length });
    Render.renderExportLog(readExportLog());
  }

  function readExportLog() {
    try { return JSON.parse(localStorage.getItem(CFG.cacheKey + '_exports') || '[]') || []; } catch (_err) { return []; }
  }

  async function loadData(options) {
    const opts = options || {};
    if (state.refreshing) return;
    if (!ensureAdmin()) return;
    state.refreshing = true;
    View.setRefreshing(true);
    try {
      await S.Data.refresh();
      state.events = S.Data.getEvents();
      state.active = S.Data.getActiveEvent();
      await loadAllStats();
      if (!state.active && state.events.length) state.active = null;
      if (!state.selectedEventId || !state.events.some((event) => event.id === state.selectedEventId)) {
        state.selectedEventId = (state.active && state.active.id) || (state.events[0] && state.events[0].id) || '';
      }
      renderAll();
      state.lastRefresh = Date.now();
      if (window.AdminVoters) window.AdminVoters.onDataChanged();
      if (opts.toast) C.UI.toast('Data terbaru sudah dimuat.', 'success', 2400);
    } catch (error) {
      C.UI.toast(error && error.message ? error.message : 'Data belum bisa dimuat.', 'error', 5600);
      if (!state.events.length) View.showError(error && error.message);
    } finally {
      state.refreshing = false;
      View.setRefreshing(false);
    }
  }

  function setTab(tab, options) {
    const opts = options || {};
    state.tab = tab || 'overview';
    View.setTab(state.tab);
    if (state.tab === 'voters') {
      if (opts.eventId && state.events.some((event) => event.id === opts.eventId)) state.selectedEventId = opts.eventId;
      if (window.AdminVoters) window.AdminVoters.open();
    }
    if (state.tab === 'events') setTimeout(() => { const input = $('#new-event-name'); if (input && !opts.noFocus) input.focus({ preventScroll: true }); }, 160);
  }

  async function refreshButton() {
    if (state.refreshing) return;
    await loadData({ toast: true });
    if (state.tab === 'voters' && window.AdminVoters) window.AdminVoters.ensure(true);
  }

  async function handleCreate(event) {
    event.preventDefault();
    if (!ensureAdmin()) return;
    clearFormError();
    const nameInput = $('#new-event-name');
    const noteInput = $('#new-event-note');
    const button = $('#admin-create-submit');
    const name = C.normalizeSpace(nameInput.value);
    if (name.length < 3) {
      nameInput.setAttribute('aria-invalid', 'true');
      $('#create-name-error').textContent = 'Nama acara minimal 3 karakter.';
      nameInput.focus();
      return;
    }
    if (name.length > 90) {
      nameInput.setAttribute('aria-invalid', 'true');
      $('#create-name-error').textContent = 'Nama acara maksimal 90 karakter.';
      nameInput.focus();
      return;
    }
    const active = state.active;
    if (active) {
      const ok = await C.UI.confirm({
        title: 'Aktifkan acara baru?',
        description: 'Acara yang sedang aktif akan diarsipkan.',
        message: '“' + active.name + '” akan ditutup untuk voting baru, tetapi semua suara dan daftar pemilihnya tetap tersimpan. Acara baru langsung menerima suara siswa.',
        confirmText: 'Ya, buat & aktifkan',
        cancelText: 'Periksa lagi'
      });
      if (!ok) return;
    }
    C.UI.setLoading(button, true, 'Membuat acara...');
    try {
      await S.Data.createEvent(name, noteInput.value);
      C.UI.toast('Acara baru dibuat dan langsung aktif.', 'success', 3400);
      nameInput.value = '';
      noteInput.value = '';
      await loadData();
      setTab('events', { noFocus: true });
      setTimeout(() => nameInput.focus({ preventScroll: true }), 180);
    } catch (error) {
      showFormError(error && error.message ? error.message : 'Acara belum bisa dibuat.');
      C.UI.toast(error && error.message ? error.message : 'Acara belum bisa dibuat.', 'error');
    } finally {
      C.UI.setLoading(button, false);
    }
  }

  async function openVoters(eventId) {
    if (eventId) state.selectedEventId = eventId;
    setTab('voters', { eventId: eventId });
  }

  function handleDelegateClick(event) {
    const tabButton = event.target.closest('[data-admin-tab]');
    if (tabButton) {
      event.preventDefault();
      if (tabButton.id === 'admin-brand') { setTab('overview'); return; }
      setTab(tabButton.dataset.adminTab);
      return;
    }
    const brand = event.target.closest('#admin-brand');
    if (brand) { event.preventDefault(); setTab('overview'); return; }
    const goto = event.target.closest('[data-admin-goto]');
    if (goto) {
      event.preventDefault();
      if (goto.dataset.adminGoto === 'voters') openVoters(goto.dataset.eventId || state.selectedEventId);
      else setTab(goto.dataset.adminGoto);
      return;
    }
    const action = event.target.closest('[data-event-action]');
    if (action) {
      event.preventDefault();
      const eventId = action.dataset.eventId;
      const item = state.events.find((e) => e.id === eventId);
      if (!item || !window.AdminActions) return;
      const kind = action.dataset.eventAction;
      if (kind === 'voters') openVoters(item.id);
      else if (kind === 'rename') window.AdminActions.rename(item);
      else if (kind === 'activate') window.AdminActions.activate(item);
      else if (kind === 'close') window.AdminActions.close(item);
      else if (kind === 'recompute') window.AdminActions.recompute(item);
      else if (kind === 'reset') window.AdminActions.reset(item);
      else if (kind === 'delete') window.AdminActions.remove(item);
    }
  }

  function handleLogout() {
    C.UI.confirm({
      title: 'Keluar dari panel admin?',
      description: 'Sesi admin di tab ini akan diakhiri.',
      message: 'Data tetap tersimpan. Kamu perlu memasukkan kata sandi lagi untuk masuk.',
      confirmText: 'Keluar',
      cancelText: 'Tetap di sini',
      tone: 'danger'
    }).then((ok) => {
      if (!ok) return;
      stopPolling();
      state.started = false;
      C.Auth.clear();
      if (window.UserApp) window.UserApp.showLogin();
      C.UI.toast('Kamu sudah keluar dari panel admin.', 'success');
    });
  }

  function startPolling() {
    stopPolling();
    state.pollTimer = setInterval(async () => {
      if (document.hidden || !state.started || state.refreshing) return;
      if (!document.querySelector('#screen-admin.is-active')) return;
      if (!state.active) return;
      try {
        const raw = await S.Api.get('stats/' + state.active.id);
        const stats = S.normalizeStats(raw, state.active.id);
        state.stats[state.active.id] = stats;
        S.Data.state.stats[state.active.id] = stats;
        Render.renderStats(state.events, state.stats, state.active);
        Render.renderActive(state.active, stats);
        Render.setExportCounts({ votes: totalVotes(), events: state.events.length });
        if (state.tab === 'voters' && state.selectedEventId === state.active.id && window.AdminVoters) window.AdminVoters.updateSummary();
      } catch (_error) { /* polling must stay silent */ }
    }, 20000);
  }

  function stopPolling() {
    if (state.pollTimer) { clearInterval(state.pollTimer); state.pollTimer = null; }
  }

  function bind() {
    if (state.bound) return;
    state.bound = true;
    document.addEventListener('click', handleDelegateClick);
    document.addEventListener('click', (event) => {
      const refresh = event.target.closest('[data-admin-refresh]');
      if (refresh) { event.preventDefault(); refreshButton(); }
    });
    ['#admin-top-logout', '#admin-side-logout'].forEach((selector) => {
      const button = $(selector);
      if (button) button.addEventListener('click', handleLogout);
    });
    $('#admin-create-form').addEventListener('submit', handleCreate);
    $('#new-event-name').addEventListener('input', () => {
      clearFormError();
      $('#create-name-error').textContent = '';
      $('#new-event-name').setAttribute('aria-invalid', 'false');
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && state.started && state.tab === 'overview' && Date.now() - state.lastRefresh > 20000) {
        S.Api.get('stats/' + (state.active ? state.active.id : '')).then((raw) => {
          if (!state.active) return;
          const stats = S.normalizeStats(raw, state.active.id);
          state.stats[state.active.id] = stats;
          S.Data.state.stats[state.active.id] = stats;
          Render.renderStats(state.events, state.stats, state.active);
          Render.renderActive(state.active, stats);
        }).catch(() => {});
      }
    });
  }

  async function start() {
    if (!ensureAdmin()) return;
    if (!document.querySelector('#screen-admin .admin-shell')) View.mount();
    bind();
    state.started = true;
    C.UI.showScreen('admin');
    setTab(state.tab || 'overview');
    if (window.AdminVoters) window.AdminVoters.bind();
    if (window.AdminExport) window.AdminExport.bind();
    startPolling();
    await loadData();
  }

  window.AdminApp = {
    start: start,
    stop: stopPolling,
    state: state,
    setTab: setTab,
    loadData: loadData,
    ensureAdmin: ensureAdmin,
    selectedEvent: selectedEvent,
    totalVotes: totalVotes,
    readExportLog: readExportLog,
    renderAll: renderAll
  };
})();
