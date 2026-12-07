/* Admin voter list */
(function () {
  'use strict';
  const C = window.Core;
  const S = window.Store;
  const Render = window.AdminRender;
  const $ = C.$;
  const pageSize = 20;
  const vstate = { bound: false, query: '', page: 1, loading: false };
  const app = () => window.AdminApp;

  function events() { return app().state.events; }
  function selectedId() { return app().state.selectedEventId; }
  function selectedEvent() { return events().find((event) => event.id === selectedId()) || null; }
  function cache() { return app().state.votes; }
  function currentVotes() { return cache()[selectedId()] || null; }

  function syncOptions() {
    const selected = selectedEvent();
    Render.renderVoterOptions(events(), selected ? selected.id : '');
  }

  function renderCurrent() {
    const event = selectedEvent();
    const votes = currentVotes();
    if (!event) {
      Render.renderVoters(null, [], null, '', 1, pageSize);
      return;
    }
    if (!votes) return;
    const result = Render.renderVoters(event, votes, app().state.stats[event.id], vstate.query, vstate.page, pageSize);
    vstate.page = result.page || 1;
  }

  async function load(force) {
    const event = selectedEvent();
    if (!event || vstate.loading) return currentVotes();
    vstate.loading = true;
    Render.renderVotersLoading();
    const summary = $('#voters-summary');
    if (summary) summary.textContent = 'Memuat daftar pemilih...';
    try {
      const votes = await S.Data.loadVotes(event.id, {
        force: !!force,
        onList: (count) => {
          if (summary) summary.textContent = count ? 'Membaca ' + count + ' catatan suara...' : 'Belum ada suara.';
        },
        onProgress: (done, total) => {
          if (summary) summary.textContent = 'Membaca ' + done + ' dari ' + total + ' catatan suara...';
        }
      });
      cache()[event.id] = votes;
      renderCurrent();
      return votes;
    } catch (error) {
      const host = $('#voters-results');
      if (host) host.innerHTML = '<div class="empty-mini"><strong>Daftar belum bisa dimuat.</strong>' + C.escapeHTML(error && error.message ? error.message : 'Periksa internet lalu coba lagi.') + '</div>';
      C.UI.toast(error && error.message ? error.message : 'Daftar pemilih gagal dimuat.', 'error');
      return null;
    } finally {
      vstate.loading = false;
    }
  }

  function ensure(force) {
    const event = selectedEvent();
    syncOptions();
    if (!event) {
      Render.renderVoters(null, [], null, '', 1, pageSize);
      return Promise.resolve([]);
    }
    if (currentVotes() && !force) {
      renderCurrent();
      return Promise.resolve(currentVotes());
    }
    return load(force);
  }

  function open() {
    bind();
    const appState = app().state;
    if (!events().length) {
      syncOptions();
      Render.renderVoters(null, [], null, '', 1, pageSize);
      return;
    }
    if (!selectedEvent()) {
      appState.selectedEventId = (appState.active && appState.active.id) || events()[0].id;
    }
    syncOptions();
    vstate.query = $('#voters-search').value || '';
    vstate.page = 1;
    ensure(false);
  }

  function onDataChanged() {
    const current = selectedId();
    const appState = app().state;
    if (!current || !events().some((event) => event.id === current)) {
      appState.selectedEventId = (appState.active && appState.active.id) || (events()[0] && events()[0].id) || '';
    }
    syncOptions();
    if (app().state.tab === 'voters' && currentVotes()) renderCurrent();
  }

  async function refresh(button) {
    if (vstate.loading) return;
    if (button) { button.disabled = true; button.classList.add('is-spinning'); }
    try { await ensure(true); }
    finally { if (button) { button.disabled = false; button.classList.remove('is-spinning'); } }
  }

  async function exportCurrent(button) {
    if (!window.AdminExport) return;
    const event = selectedEvent();
    if (!event) { C.UI.toast('Belum ada acara untuk diekspor.', 'error'); return; }
    if (button) { button.disabled = true; button.classList.add('is-loading'); }
    try {
      if (!currentVotes()) await load(false);
      if (currentVotes()) window.AdminExport.downloadEvent(event.id);
    } finally {
      if (button) { button.disabled = false; button.classList.remove('is-loading'); }
    }
  }

  function bind() {
    if (vstate.bound) return;
    vstate.bound = true;
    $('#voters-search').addEventListener('input', C.debounce((event) => {
      vstate.query = event.target.value;
      vstate.page = 1;
      renderCurrent();
    }, 180));
    $('#voters-event-select').addEventListener('change', (event) => {
      app().state.selectedEventId = event.target.value;
      vstate.query = '';
      $('#voters-search').value = '';
      vstate.page = 1;
      ensure(false);
    });
    $('#voters-refresh').addEventListener('click', (event) => refresh(event.currentTarget));
    $('#voters-export').addEventListener('click', (event) => exportCurrent(event.currentTarget));
    $('#voters-pagination').addEventListener('click', (event) => {
      const button = event.target.closest('[data-voters-page]');
      if (!button) return;
      if (button.dataset.votersPage === 'prev') vstate.page = Math.max(1, vstate.page - 1);
      else vstate.page += 1;
      renderCurrent();
    });
  }

  window.AdminVoters = {
    bind, open, ensure, onDataChanged, updateSummary: renderCurrent, getVotes: currentVotes, state: vstate
  };
})();
