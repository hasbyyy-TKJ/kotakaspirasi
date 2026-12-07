/* Admin rendering helpers */
(function () {
  'use strict';
  const CFG = window.ASPIRASI_CONFIG;
  const C = window.Core;
  const $ = C.$;
  const $$ = C.$$;
  const eventTotal = (s) => Number(s && s.total) || 0;
  const setText = (sel, value) => { const el = $(sel); if (el) el.textContent = value; };
  function barRows(stats) {
    return CFG.choiceOrder.map((key) => {
      const choice = CFG.choices[key];
      const value = Number(stats[key]) || 0;
      const pct = stats.total ? (value / stats.total) * 100 : 0;
      return '<div class="active-bar-row"><span>' + C.escapeHTML(choice.short) + '</span><span class="active-bar"><i style="--c:' + choice.color + ';width:' + pct.toFixed(2) + '%"></i></span><b>' + C.formatPercent(pct) + '</b></div>';
    }).join('');
  }
  function eventActionButtons(event) {
    const actions = [];
    actions.push('<button class="icon-btn" type="button" data-event-action="voters" data-event-id="' + C.escapeAttr(event.id) + '" aria-label="Lihat pemilih" title="Lihat pemilih"><svg aria-hidden="true"><use href="#i-users"></use></svg></button>');
    if (event.status === 'aktif') actions.push('<button class="icon-btn" type="button" data-event-action="close" data-event-id="' + C.escapeAttr(event.id) + '" aria-label="Tutup voting" title="Tutup voting"><svg aria-hidden="true"><use href="#i-archive"></use></svg></button>');
    else actions.push('<button class="icon-btn" type="button" data-event-action="activate" data-event-id="' + C.escapeAttr(event.id) + '" aria-label="Aktifkan acara" title="Aktifkan acara"><svg aria-hidden="true"><use href="#i-play"></use></svg></button>');
    actions.push('<button class="icon-btn" type="button" data-event-action="rename" data-event-id="' + C.escapeAttr(event.id) + '" aria-label="Ubah nama acara" title="Ubah nama"><svg aria-hidden="true"><use href="#i-edit"></use></svg></button>');
    actions.push('<button class="icon-btn" type="button" data-event-action="reset" data-event-id="' + C.escapeAttr(event.id) + '" aria-label="Reset suara acara" title="Reset suara" style="color:var(--danger)"><svg aria-hidden="true"><use href="#i-trash"></use></svg></button>');
    actions.push('<button class="icon-btn" type="button" data-event-action="delete" data-event-id="' + C.escapeAttr(event.id) + '" aria-label="Hapus acara" title="Hapus acara" style="color:var(--danger)"><svg aria-hidden="true"><use href="#i-x"></use></svg></button>');
    return actions.join('');
  }
  function eventRow(event, stats, compact) {
    stats = stats || { total: 0, bagus: 0, biasa: 0, kurang: 0 };
    const total = eventTotal(stats);
    const positive = stats.total ? (stats.bagus / stats.total) * 100 : 0;
    return '<article class="event-row" data-event-id="' + C.escapeAttr(event.id) + '">' +
      '<div class="event-row-main"><div class="event-row-title"><strong>' + C.escapeHTML(event.name) + '</strong>' + (event.status === 'aktif' ? '<span class="pill lime" style="padding:4px 7px;font-size:8px">Aktif</span>' : '<span class="tag">Arsip</span>') + '</div>' +
        '<div class="event-row-meta"><span><svg aria-hidden="true"><use href="#i-calendar"></use></svg>' + C.formatDate(event.createdAt) + '</span><span><svg aria-hidden="true"><use href="#i-users"></use></svg>' + C.formatNumber(total) + ' suara</span><span><svg aria-hidden="true"><use href="#i-chart"></use></svg>' + C.formatPercent(positive) + ' bagus</span></div></div>' +
      '<div class="event-row-actions">' + eventActionButtons(event) + '</div>' +
      (!compact ? '<div class="vote-mini">' + CFG.choiceOrder.map((key) => { const choice = CFG.choices[key]; const count = Number(stats[key]) || 0; const pct = stats.total ? (count / stats.total) * 100 : 0; return '<div class="vote-mini-item"><div class="label">' + C.escapeHTML(choice.short) + '</div><div class="val" style="color:' + choice.color + '">' + C.formatPercent(pct) + '<small>' + C.formatNumber(count) + '</small></div></div>'; }).join('') + '</div>' : '') +
    '</article>';
  }
  function renderStats(events, stats, active) {
    let totalVotes = 0, totalBagus = 0;
    events.forEach((event) => { const s = stats[event.id] || {}; totalVotes += Number(s.total) || 0; totalBagus += Number(s.bagus) || 0; });
    const positive = totalVotes ? (totalBagus / totalVotes) * 100 : 0;
    const archived = events.filter((event) => event.status === 'arsip').length;
    setText('#admin-stat-total', C.formatNumber(totalVotes));
    setText('#admin-stat-total-sub', totalVotes ? 'Dari ' + events.length + ' acara' : 'Belum ada suara masuk');
    setText('#admin-stat-active', active ? '1' : '0');
    setText('#admin-stat-active-sub', active ? 'Voting sedang berjalan' : 'Tidak ada voting aktif');
    setText('#admin-stat-positive', C.formatPercent(positive));
    setText('#admin-stat-positive-sub', totalVotes ? C.formatNumber(totalBagus) + ' dari ' + C.formatNumber(totalVotes) + ' suara' : 'Menunggu suara pertama');
    setText('#admin-stat-events', C.formatNumber(events.length));
    setText('#admin-stat-events-sub', archived + ' acara diarsipkan');
    setText('#admin-nav-event-count', String(events.length));
  }
  function renderActive(active, stats) {
    const host = $('#admin-active-event');
    if (!host) return;
    if (!active) {
      host.innerHTML = '<div class="active-head"><div><span class="eyebrow on-dark">Acara aktif</span><h2>Belum ada voting yang berjalan.</h2></div><span class="pill amber">Ditutup</span></div><p class="active-empty">Buat acara baru untuk membuka ruang aspirasi. Siswa bisa langsung menilai setelah acara diaktifkan.</p><div class="active-actions" style="border-top:0;padding-top:0;margin-top:4px"><button class="btn primary sm" type="button" data-admin-goto="events"><svg aria-hidden="true"><use href="#i-plus"></use></svg>Buat acara baru</button></div>';
      return;
    }
    const s = stats || { total: 0, bagus: 0, biasa: 0, kurang: 0 };
    const total = Number(s.total) || 0;
    const positive = total ? (s.bagus / total) * 100 : 0;
    const updated = s.updatedAt ? 'Diperbarui ' + C.timeAgo(s.updatedAt) : 'Menunggu suara pertama';
    host.innerHTML = '<div class="active-head"><div><span class="eyebrow on-dark">Acara aktif</span><h2>' + C.escapeHTML(active.name) + '</h2><div class="active-meta"><span><svg aria-hidden="true"><use href="#i-calendar"></use></svg>' + C.formatDate(active.createdAt) + '</span><span><svg aria-hidden="true"><use href="#i-users"></use></svg>' + C.formatNumber(total) + ' suara</span><span><svg aria-hidden="true"><use href="#i-clock"></use></svg>' + updated + '</span></div></div><span class="pill orange">Voting terbuka</span></div>' +
      '<div class="active-body"><div class="active-total"><span class="num">' + C.formatNumber(total) + '</span><span class="lbl">suara masuk · ' + C.formatPercent(positive) + ' bagus</span></div><div class="active-results">' + barRows(s) + '</div></div>' +
      '<div class="active-actions"><button class="btn primary sm" type="button" data-admin-goto="voters" data-event-id="' + C.escapeAttr(active.id) + '"><svg aria-hidden="true"><use href="#i-users"></use></svg>Lihat pemilih</button><button class="btn ghost-light sm" type="button" data-event-action="rename" data-event-id="' + C.escapeAttr(active.id) + '"><svg aria-hidden="true"><use href="#i-edit"></use></svg>Ubah nama</button><button class="btn ghost-light sm" type="button" data-event-action="recompute" data-event-id="' + C.escapeAttr(active.id) + '"><svg aria-hidden="true"><use href="#i-refresh"></use></svg>Hitung ulang</button><button class="btn danger sm" type="button" data-event-action="close" data-event-id="' + C.escapeAttr(active.id) + '" style="background:transparent;color:#ffb1b1;border-color:rgba(255,255,255,.2)"><svg aria-hidden="true"><use href="#i-archive"></use></svg>Tutup voting</button></div>';
  }
  function renderEventLists(events, stats, active) {
    const allHost = $('#admin-event-list');
    const recentHost = $('#admin-recent-events');
    setText('#admin-event-count', String(events.length));
    if (allHost) allHost.innerHTML = events.length ? events.map((event) => eventRow(event, stats[event.id], false)).join('') : '<div class="empty-mini"><strong>Belum ada acara.</strong>Buat acara pertama lewat formulir di atas.</div>';
    if (recentHost) recentHost.innerHTML = events.length ? events.slice(0, 3).map((event) => eventRow(event, stats[event.id], true)).join('') : '<div class="empty-mini"><strong>Belum ada acara.</strong>Mulai dengan membuat acara baru.</div>';
    const chip = $('#admin-active-chip');
    if (chip) chip.innerHTML = '<span class="dot"></span><span>' + C.escapeHTML(active ? active.name : 'Belum ada acara aktif') + '</span>';
  }
  function renderVoters(event, votes, stats, query, page, pageSize) {
    const host = $('#voters-results');
    const summary = $('#voters-summary');
    const search = C.normalizeSpace(query).toLowerCase();
    const all = (votes || []).slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    const filtered = search ? all.filter((vote) => [vote.nama, vote.nis, vote.kelas, vote.choice].join(' ').toLowerCase().indexOf(search) !== -1) : all;
    const total = Number(stats && stats.total) || filtered.length;
    if (summary) summary.innerHTML = '<strong>' + C.formatNumber(filtered.length) + '</strong> pemilih ditemukan' + (search ? ' · filter “' + C.escapeHTML(query) + '”' : '') + ' · total ' + C.formatNumber(total) + ' suara';
    if (!host) return { filtered: filtered, totalPages: 1, page: 1 };
    if (!event) { host.innerHTML = '<div class="empty-mini"><strong>Belum ada acara.</strong>Buat acara terlebih dahulu.</div>'; return { filtered: [], totalPages: 1, page: 1 }; }
    if (!filtered.length) {
      host.innerHTML = '<div class="empty-state" style="padding:38px 16px"><div class="empty-icon"><svg aria-hidden="true"><use href="#i-users"></use></svg></div><h2 style="font-size:21px">' + (search ? 'Tidak ada yang cocok.' : 'Belum ada pemilih.') + '</h2><p>' + (search ? 'Coba kata kunci lain atau hapus pencarian.' : 'Suara siswa untuk acara ini akan muncul di sini secara otomatis.') + '</p></div>';
      const pag = $('#voters-pagination'); if (pag) pag.innerHTML = '';
      return { filtered: filtered, totalPages: 1, page: 1 };
    }
    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    const current = C.clamp(page, 1, totalPages);
    const start = (current - 1) * pageSize;
    const slice = filtered.slice(start, start + pageSize);
    const tableRows = slice.map((vote, index) => {
      const choice = CFG.choices[vote.choice] || CFG.choices.biasa;
      return '<tr><td class="num">' + (start + index + 1) + '</td><td><div class="who"><span class="voter-avatar">' + C.escapeHTML(C.initials(vote.nama)) + '</span><strong>' + C.escapeHTML(vote.nama) + '</strong></div></td><td class="num">' + C.escapeHTML(vote.nis) + '</td><td>' + C.escapeHTML(vote.kelas) + '</td><td><span class="voter-choice ' + choice.key + '">' + C.escapeHTML(choice.label) + '</span></td><td class="small muted">' + C.formatDateTime(vote.createdAt) + '</td></tr>';
    }).join('');
    const cards = slice.map((vote) => {
      const choice = CFG.choices[vote.choice] || CFG.choices.biasa;
      return '<div class="voter-row"><span class="voter-avatar">' + C.escapeHTML(C.initials(vote.nama)) + '</span><div class="voter-main"><strong>' + C.escapeHTML(vote.nama) + '</strong><span>' + C.escapeHTML(vote.nis) + ' · ' + C.escapeHTML(vote.kelas) + ' · ' + C.formatDateTime(vote.createdAt) + '</span></div><span class="voter-choice ' + choice.key + '">' + C.escapeHTML(choice.label) + '</span></div>';
    }).join('');
    host.innerHTML = '<div class="voter-table-wrap"><table class="voter-table"><thead><tr><th>No</th><th>Nama siswa</th><th>NIS</th><th>Kelas</th><th>Pilihan</th><th>Waktu</th></tr></thead><tbody>' + tableRows + '</tbody></table></div><div class="voter-list">' + cards + '</div>';
    const pag = $('#voters-pagination');
    if (pag) pag.innerHTML = '<button class="btn ghost sm" type="button" data-voters-page="prev"' + (current <= 1 ? ' disabled' : '') + '>Sebelumnya</button><span>' + (start + 1) + '–' + Math.min(start + pageSize, filtered.length) + ' dari ' + filtered.length + '</span><button class="btn ghost sm" type="button" data-voters-page="next"' + (current >= totalPages ? ' disabled' : '') + '>Berikutnya</button>';
    return { filtered: filtered, totalPages: totalPages, page: current };
  }
  function renderVoterOptions(events, selectedId) {
    const select = $('#voters-event-select');
    if (!select) return;
    if (!events.length) { select.innerHTML = '<option value="">Belum ada acara</option>'; select.disabled = true; return; }
    select.disabled = false;
    select.innerHTML = events.map((event) => '<option value="' + C.escapeAttr(event.id) + '"' + (event.id === selectedId ? ' selected' : '') + '>' + C.escapeHTML(event.name) + (event.status === 'aktif' ? ' · aktif' : ' · arsip') + '</option>').join('');
  }
  function renderVotersLoading() {
    const host = $('#voters-results');
    if (host) host.innerHTML = '<div class="loading-block"><div class="skeleton skeleton-row"></div><div class="skeleton skeleton-row"></div><div class="skeleton skeleton-row"></div><div class="skeleton skeleton-row"></div></div>';
    const pag = $('#voters-pagination'); if (pag) pag.innerHTML = '';
  }
  function renderExportLog(entries) {
    const host = $('#export-log');
    if (!host) return;
    if (!entries || !entries.length) { host.innerHTML = '<div class="small muted">Belum ada ekspor dari perangkat ini.</div>'; return; }
    host.innerHTML = entries.slice(0, 4).map((entry) => '<div class="log-row"><span>' + C.formatDateTime(entry.at) + ' · ' + C.escapeHTML(entry.scope || 'Semua data') + '</span><strong>' + C.formatNumber(entry.votes) + ' suara</strong></div>').join('');
  }
  function setExportCounts(counts) {
    setText('#export-record-count', counts ? C.formatNumber(counts.votes) + ' suara · ' + C.formatNumber(counts.events) + ' acara siap diekspor' : 'Menghitung catatan...');
  }
  window.AdminRender = { barRows, eventRow, renderStats, renderActive, renderEventLists, renderVoters, renderVoterOptions, renderVotersLoading, renderExportLog, setExportCounts };
})();
