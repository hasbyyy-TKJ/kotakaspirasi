/* =========================================================
   Aspirasi Siswa SMK WIRASABA — configuration
   Data votes disimpan di MantleDB (cloud JSON, tanpa akun).
   Kata sandi TIDAK ditulis sebagai teks biasa, hanya hash SHA-256.
   ========================================================= */
window.ASPIRASI_CONFIG = Object.freeze({
  appName: 'SMK WIRASABA',
  shortName: 'SMK WIRASABA',
  version: '1.0.0',
  build: '2026-12-04',

  // Cloud database publik milik aplikasi ini. Jangan diganti.
  cloudBase: 'https://mantledb.sh/v2/aspirasi-wb-2026-30672bcb6e1b',
  cloudListUrl: 'https://mantledb.sh/v2/list/aspirasi-wb-2026-30672bcb6e1b',
  cloudNamespace: 'aspirasi-wb-2026-30672bcb6e1b',

  // Spreadsheet tujuan milik sekolah.
  sheetUrl: 'https://docs.google.com/spreadsheets/d/1h6mGxYFARK4H4vKAt-78wEmomqDtUJniPII5Z54keRQ/edit',
  sheetName: 'DATA BASE SISWA SMK WIRASABA',

  // Opsional: URL Web App Apps Script untuk mode Google Sheets langsung.
  // Biarkan kosong untuk mode cloud JSON bawaan (tetap bisa ekspor Excel).
  appsScriptUrl: '',

  // Kunci sesi di browser.
  sessionKey: 'aspirasi_wb_session_v1',
  deviceKey: 'aspirasi_wb_device_v1',
  cacheKey: 'aspirasi_wb_cache_v1',
  sessionTtlMs: 8 * 60 * 60 * 1000,

  // Hash SHA-256 dari salt + kata sandi. Password asli tidak ada di source.
  pinSalt: 'fb6ace817d6d1b68',
  hashes: Object.freeze({
    user: '0b9add8d2c22cc878fe04933c4b1cb5e8c034cea20ae01ac3ef644bdd22fc6ef',
    admin: '1cf156deabc31ac0fd8eb2c8ced6219e4e9d4750d3c08452ca57a16afe76c011'
  }),

  initialEvent: Object.freeze({
    id: 'acara-awal-2026',
    name: 'Aspirasi Acara Sekolah',
    note: 'Penilaian siswa terhadap acara sekolah yang sedang berlangsung.'
  }),

  // Statistik yang dipakai untuk normalisasi data.
  choices: Object.freeze({
    bagus: Object.freeze({ key: 'bagus', label: 'Bagus', short: 'Bagus', score: 3, color: '#248d5b', soft: '#e4f5ec', icon: 'i-thumb-up', description: 'Acara seru, rapi, dan layak diulang.' }),
    biasa: Object.freeze({ key: 'biasa', label: 'Biasa aja', short: 'Biasa', score: 2, color: '#c48917', soft: '#fbf0d8', icon: 'i-minus', description: 'Sudah oke, tapi masih ada yang bisa lebih baik.' }),
    kurang: Object.freeze({ key: 'kurang', label: 'Kurang bagus', short: 'Kurang', score: 1, color: '#cc4b4b', soft: '#fae7e7', icon: 'i-thumb-down', description: 'Masih banyak hal yang perlu diperbaiki.' })
  }),
  choiceOrder: ['bagus', 'biasa', 'kurang'],

  supportName: 'Panitia Acara Sekolah',
  contactWhatsapp: '6283190500505',
  contactWhatsappLabel: '+62 831-9050-0505',
  contactMessage: 'Halo Panitia SMK WIRASABA, saya lupa kata sandi ruang aspirasi. Mohon bantuannya.',
  minNisLength: 9,
  maxNisLength: 24,
  adminPinLengthHint: 'Kata sandi admin dikelola panitia.'
});

/* Mode uji lokal: ?ns=namespace hanya berlaku di localhost/berkas lokal.
   Tidak mengubah data produksi saat situs diakses dari domain publik. */
(function () {
  'use strict';
  const local = location.protocol === 'file:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1' || location.hostname === '::1';
  if (!local) return;
  const params = new URLSearchParams(location.search || '');
  const ns = String(params.get('ns') || '').trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{5,78}[a-z0-9]$/.test(ns)) return;
  const base = window.ASPIRASI_CONFIG;
  window.ASPIRASI_CONFIG = Object.freeze(Object.assign({}, base, {
    cloudBase: 'https://mantledb.sh/v2/' + ns,
    cloudListUrl: 'https://mantledb.sh/v2/list/' + ns,
    cloudNamespace: ns
  }));
  try { sessionStorage.setItem('aspirasi_wb_local_ns', ns); } catch (_err) { /* ignore */ }
})();

