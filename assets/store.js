/* =========================================================
   Cloud store: MantleDB anonymous JSON + app data operations
   ========================================================= */
(function () {
  'use strict';
  const CFG = window.ASPIRASI_CONFIG;
  const C = window.Core;

  class ApiError extends Error {
    constructor(message, status, body) {
      super(message || 'Permintaan ke server gagal.');
      this.name = 'ApiError';
      this.status = status || 0;
      this.body = body || null;
    }
  }

  const state = {
    settings: null,
    events: null,
    stats: Object.create(null),
    votes: Object.create(null),
    loadedAt: 0,
    inflightSeed: null,
    inflightEvents: null,
    inflightVotes: Object.create(null)
  };

  const cleanPath = (path) => String(path || '').replace(/^\/+|\/+$/g, '').split('/').filter(Boolean).map(encodeURIComponent).join('/');
  const pathFromEntry = (entry) => String(entry && (entry.path || entry.key || entry.name) || '').replace(/^\/+/, '').replace(/^v2\/[^/]+\/[^/]+\//, '');
  const isObject = (value) => value && typeof value === 'object' && !Array.isArray(value);

  async function request(path, options) {
    const opts = Object.assign({ method: 'GET' }, options || {});
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), opts.timeoutMs || 14000);
    const headers = Object.assign({ Accept: 'application/json' }, opts.headers || {});
    let body = opts.body;
    if (body !== undefined && body !== null && typeof body !== 'string') {
      body = JSON.stringify(body);
      headers['Content-Type'] = 'application/json';
    }
    const url = CFG.cloudBase + '/' + cleanPath(path);
    try {
      const response = await fetch(url, {
        method: opts.method,
        headers: headers,
        body: body,
        cache: 'no-store',
        signal: controller.signal,
        mode: 'cors',
        credentials: 'omit'
      });
      const text = await response.text();
      let data = null;
      if (text) {
        try { data = JSON.parse(text); } catch (_err) { data = text; }
      }
      if (response.status === 404) return null;
      if (!response.ok) {
        let message = 'Server data menolak permintaan.';
        if (data && typeof data === 'object') message = data.error || data.message || message;
        else if (typeof data === 'string' && data.length < 220) message = data;
        if (response.status === 429) message = 'Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.';
        if (response.status === 413) message = 'Data terlalu besar untuk disimpan.';
        throw new ApiError(message, response.status, data);
      }
      return data;
    } catch (error) {
      if (error && error.name === 'AbortError') throw new ApiError('Server membutuhkan waktu terlalu lama. Periksa internet lalu coba lagi.', 0);
      if (error instanceof ApiError) throw error;
      throw new ApiError('Tidak bisa terhubung ke server data. Periksa internet lalu coba lagi.', 0);
    } finally {
      clearTimeout(timer);
    }
  }

  const Api = {
    get: (path) => request(path),
    async list() {
      const response = await fetch(CFG.cloudListUrl, { headers: { Accept: 'application/json' }, cache: 'no-store', mode: 'cors', credentials: 'omit' });
      if (!response.ok) throw new ApiError('Daftar data tidak bisa dimuat.', response.status);
      const data = await response.json();
      const entries = Array.isArray(data) ? data : (data.entries || data.files || data.data || []);
      return entries.map((entry) => typeof entry === 'string' ? { path: entry } : entry).filter((entry) => pathFromEntry(entry));
    },
    set: (path, value) => request(path, { method: 'POST', body: value }),
    patch: (path, value) => request(path, { method: 'PATCH', body: value }),
    remove: (path) => request(path, { method: 'DELETE' }),
    request: request
  };

  async function mapLimit(items, limit, worker, onProgress) {
    const results = new Array(items.length);
    let cursor = 0;
    let done = 0;
    const runners = new Array(Math.min(limit, items.length || 1)).fill(null).map(async () => {
      while (cursor < items.length) {
        const index = cursor;
        cursor += 1;
        try {
          results[index] = await worker(items[index], index);
        } catch (error) {
          results[index] = { __error: error, __input: items[index] };
        }
        done += 1;
        if (typeof onProgress === 'function') onProgress(done, items.length, items[index]);
      }
    });
    await Promise.all(runners);
    return results;
  }

  async function withRetry(worker, attempts) {
    const max = attempts || 2;
    let last;
    for (let attempt = 0; attempt <= max; attempt += 1) {
      try { return await worker(attempt); }
      catch (error) {
        last = error;
        if (attempt >= max || (error instanceof ApiError && error.status >= 400 && error.status < 500)) break;
        await C.sleep(420 * (attempt + 1));
      }
    }
    throw last;
  }

  const localVotes = {
    read() {
      try {
        const raw = localStorage.getItem(CFG.cacheKey + '_myvotes');
        const parsed = raw ? JSON.parse(raw) : {};
        return isObject(parsed) ? parsed : {};
      } catch (_err) { return {}; }
    },
    key(eventId, nis) { return String(eventId) + '::' + C.normalizeNis(nis); },
    get(eventId, nis) {
      const all = localVotes.read();
      return all[localVotes.key(eventId, nis)] || null;
    },
    set(vote) {
      try {
        const all = localVotes.read();
        all[localVotes.key(vote.eventId, vote.nis)] = { eventId: vote.eventId, nis: vote.nis, choice: vote.choice, createdAt: vote.createdAt };
        localStorage.setItem(CFG.cacheKey + '_myvotes', JSON.stringify(all));
      } catch (_err) { /* storage may be full or blocked */ }
    }
  };

  const defaultStats = (eventId) => ({ eventId: eventId, total: 0, bagus: 0, biasa: 0, kurang: 0, scoreSum: 0, updatedAt: null });

  function normalizeStats(raw, eventId) {
    const stats = defaultStats(eventId);
    if (!isObject(raw)) return stats;
    stats.bagus = Math.max(0, Number(raw.bagus) || 0);
    stats.biasa = Math.max(0, Number(raw.biasa) || 0);
    stats.kurang = Math.max(0, Number(raw.kurang) || 0);
    stats.total = stats.bagus + stats.biasa + stats.kurang;
    stats.scoreSum = stats.bagus * 3 + stats.biasa * 2 + stats.kurang;
    stats.updatedAt = raw.updatedAt || null;
    stats.eventId = eventId;
    return stats;
  }

  function normalizeEvent(raw) {
    if (!isObject(raw) || !raw.id) return null;
    return {
      id: String(raw.id),
      name: C.normalizeSpace(raw.name).slice(0, 90) || 'Acara tanpa nama',
      note: C.normalizeSpace(raw.note).slice(0, 180),
      status: raw.status === 'arsip' ? 'arsip' : 'aktif',
      createdAt: raw.createdAt || new Date().toISOString(),
      updatedAt: raw.updatedAt || raw.createdAt || new Date().toISOString(),
      archivedAt: raw.archivedAt || null
    };
  }

  function normalizeEventList(raw) {
    const list = Array.isArray(raw) ? raw : (Array.isArray(raw && raw.events) ? raw.events : []);
    return list.map(normalizeEvent).filter(Boolean).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  function normalizeVote(raw, fallback) {
    const source = isObject(raw) ? raw : fallback;
    if (!isObject(source) || !source.eventId || !source.nis) return null;
    const choice = CFG.choices[source.choice] ? source.choice : 'biasa';
    return {
      eventId: String(source.eventId),
      eventName: C.normalizeSpace(source.eventName) || 'Acara sekolah',
      nis: C.normalizeNis(source.nis),
      nama: C.normalizeName(source.nama) || 'Siswa',
      kelas: C.normalizeClass(source.kelas) || '—',
      choice: choice,
      score: CFG.choices[choice].score,
      deviceId: source.deviceId || '',
      createdAt: source.createdAt || new Date().toISOString(),
      updatedAt: source.updatedAt || source.createdAt || new Date().toISOString(),
      key: source.key || String(source.eventId) + '#' + C.normalizeNis(source.nis)
    };
  }

  const Data = {
    state,
    Api,
    ApiError,
    normalizeStats,
    normalizeVote,

    async ensureSeed(force) {
      if (!force && state.events && state.settings && (Date.now() - state.loadedAt) < 30000) return state;
      if (state.inflightSeed) return state.inflightSeed;
      state.inflightSeed = (async () => {
        let settings = null;
        let eventsRaw = null;
        try {
          const pair = await Promise.all([Api.get('settings'), Api.get('events')]);
          settings = pair[0];
          eventsRaw = pair[1];
        } catch (error) {
          if (!state.events) throw error;
          return state;
        }
        let events = normalizeEventList(eventsRaw);
        let settingsChanged = false;
        let eventsChanged = false;
        if (!settings || !isObject(settings)) {
          settings = { currentEventId: '', appName: CFG.appName, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
          settingsChanged = true;
        }
        const firstRun = !isObject(settings) || settings.seeded !== true;
        if (!events.length && firstRun) {
          const now = new Date().toISOString();
          events = [normalizeEvent({
            id: CFG.initialEvent.id,
            name: CFG.initialEvent.name,
            note: CFG.initialEvent.note,
            status: 'aktif',
            createdAt: now,
            updatedAt: now
          })];
          eventsChanged = true;
          settings.currentEventId = events[0].id;
          settingsChanged = true;
        }
        if (settings.seeded !== true) {
          settings = Object.assign({}, settings, { seeded: true });
          settingsChanged = true;
        }
        let active = events.find((event) => event.id === settings.currentEventId && event.status === 'aktif');
        if (!active) active = events.find((event) => event.status === 'aktif') || null;
        if (active && settings.currentEventId !== active.id) {
          settings.currentEventId = active.id;
          settingsChanged = true;
        }
        if (eventsChanged) await Api.set('events', events);
        if (settingsChanged) await Api.set('settings', settings);
        state.settings = settings;
        state.events = events;
        state.loadedAt = Date.now();
        return state;
      })().finally(() => { state.inflightSeed = null; });
      return state.inflightSeed;
    },

    async refresh() {
      state.loadedAt = 0;
      return Data.ensureSeed(true);
    },

    getSettings() {
      return state.settings || { currentEventId: '' };
    },

    getEvents() {
      return Array.isArray(state.events) ? state.events.slice() : [];
    },

    getActiveEvent() {
      if (!Array.isArray(state.events)) return null;
      const settings = Data.getSettings();
      const current = state.events.find((event) => event.id === settings.currentEventId && event.status === 'aktif');
      return current || state.events.find((event) => event.status === 'aktif') || null;
    },

    getEvent(id) {
      return (state.events || []).find((event) => event.id === id) || null;
    },

    async getStats(eventId) {
      if (!eventId) return defaultStats('');
      if (state.stats[eventId]) return state.stats[eventId];
      const raw = await withRetry(() => Api.get('stats/' + eventId), 1);
      const stats = normalizeStats(raw, eventId);
      state.stats[eventId] = stats;
      return stats;
    },

    async getVote(eventId, nis) {
      if (!eventId || !nis) return null;
      const nisNorm = C.normalizeNis(nis);
      const raw = await withRetry(() => Api.get('votes/' + eventId + '/' + nisNorm), 1);
      const vote = normalizeVote(raw, raw ? { eventId: eventId, nis: nisNorm } : null);
      if (vote) localVotes.set(vote);
      return vote;
    },

    getLocalVote(eventId, nis) {
      return localVotes.get(eventId, nis);
    },

    async submitVote(input) {
      const event = input.event;
      const nis = C.normalizeNis(input.nis);
      if (!event || event.status !== 'aktif') throw new ApiError('Voting untuk acara ini sudah ditutup.', 409);
      if (!nis) throw new ApiError('NIS wajib diisi.', 400);
      const existing = await Data.getVote(event.id, nis);
      if (existing) {
        return { duplicate: true, vote: existing, stats: await Data.getStats(event.id) };
      }
      const now = new Date().toISOString();
      const vote = {
        eventId: event.id,
        eventName: event.name,
        nis: nis,
        nama: C.normalizeName(input.nama).slice(0, 60),
        kelas: C.normalizeClass(input.kelas).slice(0, 24),
        choice: input.choice,
        score: CFG.choices[input.choice].score,
        deviceId: C.deviceId(),
        createdAt: now,
        updatedAt: now,
        key: event.id + '#' + nis
      };
      await withRetry(() => Api.set('votes/' + event.id + '/' + nis, vote), 1);
      let stats;
      let warning = '';
      try {
        const current = normalizeStats(await Api.get('stats/' + event.id), event.id);
        current[vote.choice] += 1;
        current.total = current.bagus + current.biasa + current.kurang;
        current.scoreSum = current.bagus * 3 + current.biasa * 2 + current.kurang;
        current.updatedAt = now;
        await withRetry(() => Api.set('stats/' + event.id, current), 1);
        state.stats[event.id] = current;
        stats = current;
      } catch (error) {
        stats = normalizeStats({}, event.id);
        stats[vote.choice] = 1;
        stats.total = 1;
        stats.scoreSum = vote.score;
        stats.updatedAt = now;
        warning = 'Suara tersimpan, tetapi angka sementara mungkin belum diperbarui. Panitia dapat menyegarkan rekap.';
      }
      localVotes.set(vote);
      return { duplicate: false, vote: vote, stats: stats, warning: warning };
    },

    async listVotePaths(eventId) {
      const entries = await withRetry(() => Api.list(), 1);
      const prefix = 'votes/' + eventId + '/';
      return entries.map(pathFromEntry).filter((path) => path.indexOf(prefix) === 0);
    },

    async loadVotes(eventId, options) {
      const opts = options || {};
      if (state.inflightVotes[eventId] && !opts.force) return state.inflightVotes[eventId];
      const promise = (async () => {
        const paths = await Data.listVotePaths(eventId);
        if (opts.onList) opts.onList(paths.length);
        if (!paths.length) return [];
        const results = await mapLimit(paths, 7, async (path) => {
          const raw = await withRetry(() => Api.get(path), 2);
          return normalizeVote(raw, null);
        }, (done, total) => { if (typeof opts.onProgress === 'function') opts.onProgress(done, total); });
        const byNis = new Map();
        results.forEach((vote) => {
          if (!vote) return;
          const key = C.normalizeNis(vote.nis);
          const previous = byNis.get(key);
          if (!previous || new Date(vote.createdAt) > new Date(previous.createdAt)) byNis.set(key, vote);
        });
        return Array.from(byNis.values()).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      })().finally(() => { delete state.inflightVotes[eventId]; });
      state.inflightVotes[eventId] = promise;
      return promise;
    },

    async resetVotes(eventId, onProgress) {
      const paths = await Data.listVotePaths(eventId);
      let failed = 0;
      if (paths.length) {
        await mapLimit(paths, 6, async (path) => {
          try { await Api.remove(path); } catch (_err) { failed += 1; }
        }, (done, total) => { if (typeof onProgress === 'function') onProgress(done, total); });
      }
      const zero = defaultStats(eventId);
      zero.updatedAt = new Date().toISOString();
      await withRetry(() => Api.set('stats/' + eventId, zero), 1);
      state.stats[eventId] = zero;
      if (failed) throw new ApiError(failed + ' suara gagal dihapus. Muat ulang lalu ulangi reset.', 500);
      return { removed: paths.length };
    },

    async recomputeStats(eventId, onProgress) {
      const votes = await Data.loadVotes(eventId, { force: true, onProgress: onProgress });
      const stats = defaultStats(eventId);
      votes.forEach((vote) => { if (stats[vote.choice] !== undefined) stats[vote.choice] += 1; });
      stats.total = stats.bagus + stats.biasa + stats.kurang;
      stats.scoreSum = stats.bagus * 3 + stats.biasa * 2 + stats.kurang;
      stats.updatedAt = new Date().toISOString();
      await Api.set('stats/' + eventId, stats);
      state.stats[eventId] = stats;
      return stats;
    },

    async createEvent(name, note) {
      await Data.ensureSeed();
      const cleanName = C.normalizeSpace(name).slice(0, 90);
      if (cleanName.length < 3) throw new ApiError('Nama acara minimal 3 karakter.', 400);
      const now = new Date().toISOString();
      const events = Data.getEvents().map((event) => event.status === 'aktif'
        ? Object.assign({}, event, { status: 'arsip', archivedAt: now, updatedAt: now })
        : event);
      const newEvent = {
        id: 'acara-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 900 + 100),
        name: cleanName,
        note: C.normalizeSpace(note).slice(0, 180),
        status: 'aktif',
        createdAt: now,
        updatedAt: now,
        archivedAt: null
      };
      events.unshift(newEvent);
      await Api.set('events', events);
      const settings = Object.assign({}, Data.getSettings(), { currentEventId: newEvent.id, updatedAt: now });
      await Api.set('settings', settings);
      await Api.set('stats/' + newEvent.id, defaultStats(newEvent.id)).catch(() => null);
      state.settings = settings;
      state.events = events;
      state.loadedAt = Date.now();
      Data.logAudit('buat acara', newEvent.name);
      return newEvent;
    },

    async activateEvent(eventId) {
      await Data.ensureSeed();
      const target = Data.getEvent(eventId);
      if (!target) throw new ApiError('Acara tidak ditemukan.', 404);
      const now = new Date().toISOString();
      const events = Data.getEvents().map((event) => {
        if (event.id === eventId) return Object.assign({}, event, { status: 'aktif', archivedAt: null, updatedAt: now });
        if (event.status === 'aktif') return Object.assign({}, event, { status: 'arsip', archivedAt: now, updatedAt: now });
        return event;
      });
      await Api.set('events', events);
      const settings = Object.assign({}, Data.getSettings(), { currentEventId: eventId, updatedAt: now });
      await Api.set('settings', settings);
      state.settings = settings;
      state.events = events;
      Data.logAudit('aktifkan acara', target.name);
      return Data.getEvent(eventId);
    },

    async renameEvent(eventId, name, note) {
      await Data.ensureSeed();
      const cleanName = C.normalizeSpace(name).slice(0, 90);
      if (cleanName.length < 3) throw new ApiError('Nama acara minimal 3 karakter.', 400);
      const target = Data.getEvent(eventId);
      if (!target) throw new ApiError('Acara tidak ditemukan.', 404);
      const now = new Date().toISOString();
      const events = Data.getEvents().map((event) => event.id === eventId
        ? Object.assign({}, event, { name: cleanName, note: note !== undefined ? C.normalizeSpace(note).slice(0, 180) : event.note, updatedAt: now })
        : event);
      await Api.set('events', events);
      state.events = events;
      const settings = Data.getSettings();
      if (settings.currentEventId === eventId) state.settings = Object.assign({}, settings, { updatedAt: now });
      Data.logAudit('ubah nama acara', cleanName);
      return Data.getEvent(eventId);
    },

    async deleteEvent(eventId) {
      await Data.ensureSeed();
      const target = Data.getEvent(eventId);
      if (!target) throw new ApiError('Acara tidak ditemukan.', 404);
      const paths = await Data.listVotePaths(eventId);
      let removed = 0;
      let failed = 0;
      if (paths.length) {
        await mapLimit(paths, 6, async (path) => {
          try { await Api.remove(path); removed += 1; } catch (_err) { failed += 1; }
        });
      }
      if (failed) throw new ApiError(failed + ' suara gagal dihapus. Muat ulang lalu ulangi hapus acara.', 500);
      await withRetry(() => Api.remove('stats/' + eventId), 1).catch(() => null);
      const now = new Date().toISOString();
      const events = Data.getEvents().filter((event) => event.id !== eventId);
      await Api.set('events', events);
      const settings = Data.getSettings();
      if (settings.currentEventId === eventId) {
        await Api.set('settings', Object.assign({}, settings, { currentEventId: '', updatedAt: now }));
        state.settings = Object.assign({}, settings, { currentEventId: '', updatedAt: now });
      }
      state.events = events;
      delete state.stats[eventId];
      delete state.votes[eventId];
      Data.logAudit('hapus acara', target.name + ' (' + removed + ' suara)');
      return { removed: removed, name: target.name };
    },

    async closeEvent(eventId) {
      await Data.ensureSeed();
      const target = Data.getEvent(eventId);
      if (!target) throw new ApiError('Acara tidak ditemukan.', 404);
      const now = new Date().toISOString();
      const events = Data.getEvents().map((event) => event.id === eventId
        ? Object.assign({}, event, { status: 'arsip', archivedAt: now, updatedAt: now })
        : event);
      await Api.set('events', events);
      let settings = Data.getSettings();
      if (settings.currentEventId === eventId) {
        settings = Object.assign({}, settings, { currentEventId: '', updatedAt: now });
        await Api.set('settings', settings);
        state.settings = settings;
      }
      state.events = events;
      Data.logAudit('tutup voting', target.name);
      return true;
    },

    async logAudit(action, detail) {
      try {
        const now = new Date().toISOString();
        let list = [];
        try {
          const raw = await Api.get('audit');
          if (Array.isArray(raw)) list = raw;
          else if (raw && Array.isArray(raw.entries)) list = raw.entries;
        } catch (_err) { /* optional */ }
        list.unshift({ action: action, detail: detail || '', at: now });
        await Api.set('audit', list.slice(0, 60));
      } catch (_err) { /* audit must never block admin actions */ }
    },

    async loadAllData(onProgress) {
      const entries = await withRetry(() => Api.list(), 1);
      const paths = entries.map(pathFromEntry).filter(Boolean);
      const votePaths = paths.filter((path) => path.indexOf('votes/') === 0);
      const statsPaths = paths.filter((path) => path.indexOf('stats/') === 0);
      await Data.ensureSeed(true);
      const events = Data.getEvents();
      const all = { events: events, settings: Data.getSettings(), stats: {}, votes: [], generatedAt: new Date().toISOString() };
      const totalWork = statsPaths.length + votePaths.length + 1;
      let done = 0;
      const tick = (label) => { done += 1; if (typeof onProgress === 'function') onProgress(done, totalWork, label); };
      await mapLimit(statsPaths, 6, async (path) => {
        const eventId = path.split('/')[1];
        const stats = normalizeStats(await Api.get(path), eventId);
        all.stats[eventId] = stats;
        tick('Membaca rekap ' + eventId);
      });
      await mapLimit(votePaths, 7, async (path) => {
        const vote = normalizeVote(await Api.get(path), null);
        if (vote) all.votes.push(vote);
        tick('Membaca suara');
      });
      all.votes.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
      events.forEach((event) => {
        if (!all.stats[event.id]) all.stats[event.id] = defaultStats(event.id);
      });
      if (typeof onProgress === 'function') onProgress(totalWork, totalWork, 'Selesai');
      return all;
    }
  };

  window.Store = { Data, Api, ApiError, defaultStats, normalizeStats, pathFromEntry };
})();
