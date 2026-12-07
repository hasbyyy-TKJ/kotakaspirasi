/* Admin view shell */
(function () {
  'use strict';
  const CFG = window.ASPIRASI_CONFIG;
  const C = window.Core;
  const $ = C.$;
  const $$ = C.$$;
  const TAB_META = {
    overview: { title: 'Aspirasi sekolah, satu tempat.', mobile: 'Ringkasan', sub: 'Pantau suara, kelola acara, dan siapkan rekap dalam satu panel.' },
    events: { title: 'Kelola acara.', mobile: 'Acara', sub: 'Buat acara baru, ubah nama, dan tentukan acara yang sedang menerima suara.' },
    voters: { title: 'Siapa yang sudah bersuara.', mobile: 'Pemilih', sub: 'Lihat data siswa yang tercatat pada acara. Satu NIS, satu suara.' },
    export: { title: 'Bawa datanya keluar.', mobile: 'Ekspor', sub: 'Unduh rekap Excel lengkap atau buka spreadsheet sekolah.' }
  };
  function summaryCard(id, label, icon, accent, sub) {
    return '<div class="stat-card' + (accent ? ' accent' : '') + '">' +
      '<div class="stat-icon"><svg aria-hidden="true"><use href="#' + icon + '"></use></svg></div>' +
      '<div class="stat-label">' + C.escapeHTML(label) + '</div>' +
      '<div class="stat-value" id="admin-stat-' + id + '">—</div>' +
      '<div class="stat-sub" id="admin-stat-' + id + '-sub">' + C.escapeHTML(sub) + '</div>' +
    '</div>';
  }
  function mount() {
    const root = $('#admin-root');
    if (!root) return;
    const sheet = C.escapeAttr(CFG.sheetUrl);
    root.innerHTML =
      '<header class="appbar admin-appbar"><div class="wrap appbar-inner">' +
        '<a class="brand" href="#" id="admin-brand" aria-label="Kembali ke ringkasan admin"><span class="brand-mark"><img class="brand-logo" src="assets/logo.png?v=20261204p" alt="" width="42" height="42" decoding="async"></span><span class="brand-text"><span class="brand-name">SMK WIRASABA</span><span class="brand-sub">Panel Admin</span></span></a>' +
        '<div class="appbar-right"><span class="event-chip" id="admin-active-chip"><span class="dot"></span><span>Memuat acara...</span></span>' +
          '<a class="icon-btn" id="admin-top-sheet" href="' + sheet + '" target="_blank" rel="noopener noreferrer" aria-label="Buka Spreadsheet" title="Buka Spreadsheet"><svg aria-hidden="true"><use href="#i-sheet"></use></svg></a>' +
          '<button class="icon-btn" type="button" id="admin-top-logout" aria-label="Keluar dari panel admin" title="Keluar"><svg aria-hidden="true"><use href="#i-logout"></use></svg></button>' +
        '</div>' +
      '</div></header>' +
      '<div class="admin-shell wrap">' +
        '<aside class="admin-sidebar"><div class="admin-sidebar-inner">' +
          '<div class="side-brand"><span class="brand-mark"><img class="brand-logo" src="assets/logo.png?v=20261204p" alt="" width="38" height="38" decoding="async"></span><div><strong>Ruang Admin</strong><span>SMK WIRASABA</span></div></div>' +
          '<nav class="side-nav" aria-label="Navigasi admin">' +
            '<button type="button" data-admin-tab="overview" class="active"><svg aria-hidden="true"><use href="#i-chart"></use></svg>Ringkasan</button>' +
            '<button type="button" data-admin-tab="events"><svg aria-hidden="true"><use href="#i-calendar"></use></svg>Acara <span class="nav-count" id="admin-nav-event-count">0</span></button>' +
            '<button type="button" data-admin-tab="voters"><svg aria-hidden="true"><use href="#i-users"></use></svg>Pemilih</button>' +
            '<button type="button" data-admin-tab="export"><svg aria-hidden="true"><use href="#i-download"></use></svg>Ekspor</button>' +
          '</nav>' +
          '<div class="side-foot"><a class="sheet-link" href="' + sheet + '" target="_blank" rel="noopener noreferrer"><svg aria-hidden="true"><use href="#i-sheet"></use></svg><span>Buka Spreadsheet<br>DATA BASE SISWA SMK WIRASABA</span></a><button class="logout" type="button" id="admin-side-logout"><svg aria-hidden="true"><use href="#i-logout"></use></svg>Keluar dari panel</button></div>' +
        '</div></aside>' +
        '<div class="admin-main"><div class="admin-content">' +
          '<div class="admin-desktop-title"><div><span class="eyebrow">Sekolah · panel admin</span><h1 id="admin-page-title">' + TAB_META.overview.title + '</h1><p id="admin-page-sub">' + TAB_META.overview.sub + '</p></div><div class="row"><span class="pill" style="background:#fff"><span class="dot"></span>Data langsung</span><button class="icon-btn" type="button" data-admin-refresh aria-label="Muat ulang data" title="Muat ulang data"><svg aria-hidden="true"><use href="#i-refresh"></use></svg></button></div></div>' +
          '<div class="admin-mobile-head"><div><span class="eyebrow">Panel admin</span><h1 id="admin-mobile-title">' + TAB_META.overview.mobile + '</h1><p id="admin-mobile-sub">' + TAB_META.overview.sub + '</p></div><button class="icon-btn" type="button" data-admin-refresh aria-label="Muat ulang data"><svg aria-hidden="true"><use href="#i-refresh"></use></svg></button></div>' +

          '<section class="admin-tab is-active" data-admin-panel="overview" aria-label="Ringkasan">' +
            '<div class="summary-grid">' + summaryCard('total', 'Total suara', 'i-users', true, 'Memuat data') + summaryCard('active', 'Acara aktif', 'i-calendar', false, 'Memuat data') + summaryCard('positive', 'Respons bagus', 'i-thumb-up', false, 'Memuat data') + summaryCard('events', 'Semua acara', 'i-layers', false, 'Memuat data') + '</div>' +
            '<div class="active-event-card" id="admin-active-event"><div class="active-head"><div><span class="eyebrow on-dark">Acara aktif</span><h2>Memuat acara...</h2></div><span class="pill lime">Live</span></div><div class="active-body"><div class="active-total"><span class="num">—</span><span class="lbl">suara masuk total</span></div><div class="active-results"><div class="skeleton" style="height:10px;margin-bottom:10px"></div><div class="skeleton" style="height:10px;margin-bottom:10px"></div><div class="skeleton" style="height:10px"></div></div></div></div>' +
            '<div class="section-head"><div><h2>Acara terbaru</h2><p>Pantau dan kelola acara yang sudah dibuat.</p></div><button class="link-btn" type="button" data-admin-tab="events">Kelola semua acara</button></div>' +
            '<div class="event-list" id="admin-recent-events"><div class="skeleton skeleton-row"></div><div class="skeleton skeleton-row"></div></div>' +
            '<div class="export-note"><strong>Catatan data:</strong> setiap suara tercatat satu kali per NIS pada acara yang sama. Persentase dihitung langsung dari total suara yang masuk.</div>' +
          '</section>' +

          '<section class="admin-tab" data-admin-panel="events" aria-label="Acara">' +
            '<div class="create-card"><div class="row between wrap"><div><span class="eyebrow">Acara baru</span><h2>Buka voting untuk acara berikutnya.</h2><p>Acara yang sedang aktif akan otomatis diarsipkan. Suara lama tetap tersimpan.</p></div><span class="pill">1 acara aktif</span></div>' +
              '<form class="create-form" id="admin-create-form" novalidate><div class="field"><label for="new-event-name">Nama acara <span class="required" aria-hidden="true">*</span></label><input class="input" id="new-event-name" name="name" type="text" maxlength="90" placeholder="Contoh: Aspirasi Acara Sekolah" autocomplete="off" required><div class="field-error" id="create-name-error"></div></div>' +
                '<div class="field"><label for="new-event-note">Catatan <span class="opt">opsional</span></label><textarea class="input" id="new-event-note" name="note" maxlength="180" rows="2" placeholder="Keterangan singkat untuk acara ini"></textarea></div>' +
                '<div class="form-alert" id="create-error" role="alert"><svg aria-hidden="true"><use href="#i-alert"></use></svg><span id="create-error-text">Acara belum bisa dibuat.</span></div>' +
                '<div class="form-foot"><span class="small">Acara baru langsung aktif dan menerima suara siswa.</span><button class="btn dark" type="submit" id="admin-create-submit"><svg aria-hidden="true"><use href="#i-plus"></use></svg>Buat &amp; aktifkan</button></div>' +
              '</form></div>' +
            '<div class="section-head"><div><h2>Semua acara</h2><p><span id="admin-event-count">0</span> acara terdaftar, termasuk arsip.</p></div><span class="tag">Data tetap tersimpan</span></div>' +
            '<div class="event-list" id="admin-event-list"><div class="skeleton skeleton-row"></div><div class="skeleton skeleton-row"></div><div class="skeleton skeleton-row"></div></div>' +
          '</section>' +

          '<section class="admin-tab" data-admin-panel="voters" aria-label="Daftar pemilih">' +
            '<div class="admin-card"><div class="admin-card-pad"><div class="toolbar">' +
              '<div class="input-wrap with-icon" style="flex:1.2"><svg aria-hidden="true"><use href="#i-search"></use></svg><input class="input" id="voters-search" type="search" placeholder="Cari nama, NIS, atau kelas" autocomplete="off" aria-label="Cari pemilih"></div>' +
              '<select class="input" id="voters-event-select" aria-label="Pilih acara" style="max-width:230px"></select>' +
              '<button class="icon-btn" type="button" id="voters-refresh" aria-label="Muat ulang daftar pemilih" title="Muat ulang daftar"><svg aria-hidden="true"><use href="#i-refresh"></use></svg></button>' +
              '<button class="btn soft sm" type="button" id="voters-export"><svg aria-hidden="true"><use href="#i-download"></use></svg>Unduh</button>' +
            '</div><div class="voters-summary"><span class="count" id="voters-summary">Memuat daftar...</span><span class="tag">Satu NIS, satu suara</span></div>' +
            '<div id="voters-results"><div class="loading-block"><div class="skeleton skeleton-row"></div><div class="skeleton skeleton-row"></div><div class="skeleton skeleton-row"></div></div></div><div class="pagination" id="voters-pagination"></div></div></div>' +
            '<div class="export-note"><strong>Privasi:</strong> nama, NIS, dan kelas hanya digunakan untuk memastikan satu siswa memberi satu suara. Pilihan tidak ditampilkan ke siswa lain. Gunakan tombol unduh untuk mendapatkan daftar ini dalam Excel.</div>' +
          '</section>' +

          '<section class="admin-tab" data-admin-panel="export" aria-label="Ekspor dan integrasi">' +
            '<div class="export-grid">' +
              '<div class="export-card first"><div class="export-icon"><svg aria-hidden="true"><use href="#i-download"></use></svg></div><h3>Excel lengkap (.xlsx)</h3><p>Satu file berisi semua acara, semua suara, dan rekap persentase. Bisa langsung dibuka di Excel, Google Sheets, atau Numbers.</p><div class="export-note" style="margin-top:12px">Sheet: <strong>RINGKASAN</strong>, <strong>DATA_SISWA</strong>, <strong>VOTING</strong>, <strong>ACARA</strong>, <strong>REKAP</strong>.</div><button class="btn dark block" type="button" id="export-xlsx"><svg aria-hidden="true"><use href="#i-download"></use></svg>Unduh semua data</button><div class="sheet-status"><span class="dot"></span><span id="export-record-count">Menghitung catatan...</span></div></div>' +
              '<div class="export-card"><div class="export-icon sheet"><svg aria-hidden="true"><use href="#i-sheet"></use></svg></div><h3>Spreadsheet sekolah</h3><p>Buka spreadsheet <strong>DATA BASE SISWA SMK WIRASABA</strong>. Salin sheet dari file Excel ke spreadsheet ini.</p><a class="btn ghost sm" id="admin-sheet-main" href="' + sheet + '" target="_blank" rel="noopener noreferrer"><svg aria-hidden="true"><use href="#i-external"></use></svg>Buka Spreadsheet</a><button class="btn ghost sm" type="button" id="copy-sheet-url"><svg aria-hidden="true"><use href="#i-copy"></use></svg>Salin link</button><div class="sheet-status"><span class="dot"></span><span>Data tetap di cloud aplikasi</span></div></div>' +
              '<div class="export-card"><div class="export-icon script"><svg aria-hidden="true"><use href="#i-code"></use></svg></div><h3>Alur pengisian</h3><p>Ikuti panduan singkat untuk memindahkan hasil ekspor ke spreadsheet sekolah tanpa menghapus data lama.</p><button class="btn ghost sm" type="button" id="open-script-guide"><svg aria-hidden="true"><use href="#i-info"></use></svg>Buka panduan</button><div class="sheet-status"><span class="dot"></span><span>manual · 3 langkah</span></div></div>' +
            '</div>' +
            '<div class="admin-card" style="margin-top:18px"><div class="admin-card-pad"><div class="row between"><div><span class="eyebrow">Riwayat ekspor</span><h2 style="font-size:19px;margin-top:4px">Berkas terakhir</h2></div><span class="tag">Lokal di perangkat ini</span></div><div class="export-log" id="export-log"><div class="small muted">Belum ada ekspor dari perangkat ini.</div></div></div></div>' +
            '<div class="export-note"><strong>Kenapa data bisa masuk ke Excel?</strong> Aplikasi menyimpan setiap suara sebagai catatan cloud, lalu menyusun file .xlsx asli saat kamu menekan unduh. Tidak ada data yang ditempel manual ke dalam file — semuanya dibaca dari rekap acara yang sedang tersimpan.</div>' +
          '</section>' +

          '<div class="login-foot" style="padding-top:28px;padding-bottom:8px"><span>SMK WIRASABA · panel panitia.</span><span>Perubahan langsung tersimpan di data aplikasi.</span></div>' +
        '</div></div></div>' +
      '<nav class="admin-bottom-nav" aria-label="Navigasi admin seluler">' +
        '<button type="button" data-admin-tab="overview" class="active"><svg aria-hidden="true"><use href="#i-chart"></use></svg><span>Ringkasan</span></button>' +
        '<button type="button" data-admin-tab="events"><svg aria-hidden="true"><use href="#i-calendar"></use></svg><span>Acara</span></button>' +
        '<button type="button" data-admin-tab="voters"><svg aria-hidden="true"><use href="#i-users"></use></svg><span>Pemilih</span></button>' +
        '<button type="button" data-admin-tab="export"><svg aria-hidden="true"><use href="#i-download"></use></svg><span>Ekspor</span></button>' +
      '</nav>';
  }
  function setTab(tab) {
    const meta = TAB_META[tab] || TAB_META.overview;
    $$('[data-admin-panel]').forEach((panel) => {
      const active = panel.dataset.adminPanel === tab;
      panel.classList.toggle('is-active', active);
      panel.setAttribute('aria-hidden', active ? 'false' : 'true');
    });
    $$('[data-admin-tab]').forEach((button) => {
      if (button.classList.contains('link-btn')) return;
      const active = button.dataset.adminTab === tab;
      button.classList.toggle('active', active);
      button.setAttribute('aria-current', active ? 'page' : 'false');
    });
    const title = $('#admin-page-title');
    const sub = $('#admin-page-sub');
    const mobileTitle = $('#admin-mobile-title');
    const mobileSub = $('#admin-mobile-sub');
    if (title) title.textContent = meta.title;
    if (sub) sub.textContent = meta.sub;
    if (mobileTitle) mobileTitle.textContent = meta.mobile;
    if (mobileSub) mobileSub.textContent = meta.sub;
  }
  function setRefreshing(loading) {
    $$('[data-admin-refresh]').forEach((button) => { button.disabled = loading; button.classList.toggle('is-spinning', loading); });
  }
  function guideHTML() {
    return '<p class="small muted" style="line-height:1.7">File Excel yang diunduh memakai nama sheet yang sama dengan rekap sekolah, sehingga mudah dipindahkan ke spreadsheet.</p><div class="guide-steps">' +
      '<div class="guide-step"><span class="n">1</span><div><strong>Unduh Excel lengkap</strong>Di tab Ekspor, tekan “Unduh semua data”. File .xlsx berisi seluruh suara dan rekap.</div></div>' +
      '<div class="guide-step"><span class="n">2</span><div><strong>Buka spreadsheet sekolah</strong>Buka <em>DATA BASE SISWA SMK WIRASABA</em>, lalu pilih File → Import → Upload dan pilih file Excel tadi.</div></div>' +
      '<div class="guide-step"><span class="n">3</span><div><strong>Ganti atau tambah sheet</strong>Pilih “Replace spreadsheet” untuk rekap bersih, atau “Insert new sheets” bila ingin menyimpan data lama.</div></div></div>' +
      '<div class="guide-note"><strong>Kenapa tidak otomatis?</strong> Spreadsheet milik akun Google sekolah. Website tidak bisa menulis ke sana tanpa izin/login Google pemiliknya, jadi file disiapkan sebagai salinan resmi yang bisa langsung diimpor. Data aplikasi tetap tersimpan lengkap di cloud.</div>' +
      '<div class="divider"></div><p class="tiny muted">Tips: sheet <strong>VOTING</strong> adalah log mentah, <strong>DATA_SISWA</strong> berisi identitas pemilih, <strong>REKAP</strong> berisi persentase, dan <strong>ACARA</strong> berisi daftar acara.</p>';
  }
  window.AdminView = { mount, setTab, setRefreshing, guideHTML, TAB_META };
})();
