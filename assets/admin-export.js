/* Admin export and Google Sheets help */
(function () {
  'use strict';
  const CFG = window.ASPIRASI_CONFIG;
  const C = window.Core;
  const S = window.Store;
  const X = window.XLSXExport;
  const $ = C.$;
  const app = () => window.AdminApp;
  const LOG_KEY = CFG.cacheKey + '_exports';

  function readLog() {
    try { return JSON.parse(localStorage.getItem(LOG_KEY) || '[]') || []; } catch (_err) { return []; }
  }

  function addLog(scope, votes) {
    try {
      const entries = readLog();
      entries.unshift({ at: new Date().toISOString(), scope: scope, votes: Number(votes) || 0 });
      localStorage.setItem(LOG_KEY, JSON.stringify(entries.slice(0, 8)));
    } catch (_err) { /* storage may be full */ }
    if (window.AdminRender) window.AdminRender.renderExportLog(readLog());
  }

  async function downloadAll(button) {
    if (!app().ensureAdmin()) return;
    if (button) C.UI.setLoading(button, true, 'Menyiapkan...');
    const progress = C.UI.progress('Menyiapkan file Excel...', 'Membaca semua acara dan catatan suara dari cloud.');
    try {
      const payload = await S.Data.loadAllData((done, total, label) => {
        progress.update(done, total, label || 'Membaca data...');
      });
      progress.update(1, 1, 'Menyusun file .xlsx...');
      const result = X.downloadXlsx({
        events: payload.events,
        votes: payload.votes,
        settings: payload.settings,
        generatedAt: payload.generatedAt
      });
      addLog('Semua data · ' + result.filename, payload.votes.length);
      progress.finish('File siap: ' + result.filename);
      C.UI.toast('File Excel lengkap sedang diunduh.', 'success', 4000);
      setTimeout(() => progress.close(), 1700);
    } catch (error) {
      progress.close();
      C.UI.toast(error && error.message ? error.message : 'File Excel belum bisa dibuat.', 'error', 6000);
    } finally {
      if (button) C.UI.setLoading(button, false);
    }
  }

  function downloadEvent(eventId) {
    const event = app().state.events.find((item) => item.id === eventId);
    if (!event) { C.UI.toast('Acara tidak ditemukan.', 'error'); return; }
    const votes = (window.AdminVoters && window.AdminVoters.getVotes()) || [];
    try {
      const result = X.downloadXlsx({
        events: [event],
        votes: votes,
        generatedAt: new Date().toISOString()
      });
      addLog('Acara: ' + event.name, votes.length);
      C.UI.toast('File Excel acara sedang diunduh (' + C.formatNumber(votes.length) + ' suara).', 'success', 4000);
      return result;
    } catch (error) {
      C.UI.toast(error && error.message ? error.message : 'File Excel acara belum bisa dibuat.', 'error', 6000);
    }
  }

  async function copySheet() {
    try {
      await navigator.clipboard.writeText(CFG.sheetUrl);
      C.UI.toast('Link spreadsheet disalin.', 'success', 2400);
    } catch (_err) {
      const area = document.createElement('textarea');
      area.value = CFG.sheetUrl;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      try {
        document.execCommand('copy');
        C.UI.toast('Link spreadsheet disalin.', 'success', 2400);
      } catch (fallbackError) {
        C.UI.toast('Link: ' + CFG.sheetUrl, 'success', 7000);
      }
      area.remove();
    }
  }

  function openGuide() {
    C.UI.modal({
      title: 'Mengisi spreadsheet sekolah',
      description: 'Tiga langkah singkat, tanpa menghapus data lama.',
      wide: true,
      content: window.AdminView.guideHTML(),
      actions: [
        { label: 'Tutup', kind: 'ghost' },
        { label: 'Buka Spreadsheet', kind: 'soft', href: CFG.sheetUrl, external: true },
        { label: 'Unduh Excel', kind: 'dark', onClick: () => downloadAll(null) }
      ]
    });
  }

  function bind() {
    const all = $('#export-xlsx');
    if (all && !all.dataset.bound) {
      all.dataset.bound = '1';
      all.addEventListener('click', () => downloadAll(all));
    }
    const copy = $('#copy-sheet-url');
    if (copy && !copy.dataset.bound) {
      copy.dataset.bound = '1';
      copy.addEventListener('click', copySheet);
    }
    const guide = $('#open-script-guide');
    if (guide && !guide.dataset.bound) {
      guide.dataset.bound = '1';
      guide.addEventListener('click', openGuide);
    }
  }

  window.AdminExport = { bind, downloadAll, downloadEvent, copySheet, openGuide, readLog };
})();
