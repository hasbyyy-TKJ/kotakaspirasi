/* Admin event actions: rename, close, activate, recompute, reset */
(function () {
  'use strict';
  const C = window.Core;
  const S = window.Store;
  const $ = C.$;
  const app = () => window.AdminApp;

  async function reload(message) {
    if (message) C.UI.toast(message, 'success', 3400);
    await app().loadData();
    if (app().state.tab === 'voters' && window.AdminVoters) window.AdminVoters.ensure(false);
  }

  function rename(event) {
    if (!app().ensureAdmin()) return;
    let form;
    let submit;
    const modal = C.UI.modal({
      title: 'Ubah nama acara',
      description: 'Nama baru langsung muncul untuk siswa tanpa menghapus suara yang sudah masuk.',
      content: '<form id="admin-rename-form" novalidate><div class="field"><label for="rename-name">Nama acara <span class="required">*</span></label><input class="input" id="rename-name" type="text" maxlength="90" value="' + C.escapeAttr(event.name) + '" data-autofocus required><div class="field-error" id="rename-error"></div></div>' +
        '<div class="field" style="margin-top:14px"><label for="rename-note">Catatan <span class="opt">opsional</span></label><textarea class="input" id="rename-note" maxlength="180" rows="2">' + C.escapeHTML(event.note || '') + '</textarea></div>' +
        '<div class="log-row" style="margin-top:16px"><span>Dibuat ' + C.formatDate(event.createdAt) + '</span><strong>' + (event.status === 'aktif' ? 'Sedang aktif' : 'Arsip') + '</strong></div></form>',
      actions: [
        { label: 'Batal', kind: 'ghost' },
        { label: 'Simpan nama', kind: 'dark', close: false }
      ],
      onOpen: (root, close) => {
        form = $('#admin-rename-form', root);
        submit = root.querySelector('[data-modal-action="1"]');
        const nameInput = $('#rename-name', root);
        const error = $('#rename-error', root);
        const doSave = async () => {
          const name = C.normalizeSpace(nameInput.value);
          if (name.length < 3) {
            error.textContent = 'Nama acara minimal 3 karakter.';
            nameInput.setAttribute('aria-invalid', 'true');
            nameInput.focus();
            return;
          }
          C.UI.setLoading(submit, true, 'Menyimpan...');
          try {
            await S.Data.renameEvent(event.id, name, $('#rename-note', root).value);
            close();
            await reload('Nama acara sudah diperbarui.');
          } catch (err) {
            error.textContent = err && err.message ? err.message : 'Nama belum bisa disimpan.';
            C.UI.toast(error.textContent, 'error');
          } finally {
            C.UI.setLoading(submit, false);
          }
        };
        submit.addEventListener('click', (clickEvent) => { clickEvent.preventDefault(); clickEvent.stopImmediatePropagation(); doSave(); });
        form.addEventListener('submit', (submitEvent) => { submitEvent.preventDefault(); doSave(); });
        nameInput.addEventListener('input', () => { error.textContent = ''; nameInput.setAttribute('aria-invalid', 'false'); });
      }
    });
    return modal;
  }

  async function close(event) {
    if (!app().ensureAdmin()) return;
    const isCurrent = app().state.active && app().state.active.id === event.id;
    const ok = await C.UI.confirm({
      title: 'Tutup voting acara ini?',
      description: 'Siswa tidak bisa lagi mengirim suara baru setelah ditutup.',
      message: '“' + event.name + '” akan dipindahkan ke arsip. Semua suara dan daftar pemilih tetap aman dan bisa diunduh.',
      note: isCurrent ? 'Tidak akan ada acara aktif setelah ini sampai kamu membuat atau mengaktifkan acara lain.' : '',
      confirmText: 'Ya, tutup voting',
      cancelText: 'Batal',
      tone: 'danger'
    });
    if (!ok) return;
    try {
      C.UI.toast('Menutup voting...', 'success', 1400);
      await S.Data.closeEvent(event.id);
      if (app().state.votes[event.id]) delete app().state.votes[event.id];
      await reload('Voting acara ditutup dan diarsipkan.');
    } catch (error) {
      C.UI.toast(error && error.message ? error.message : 'Voting belum bisa ditutup.', 'error');
    }
  }

  async function activate(event) {
    if (!app().ensureAdmin()) return;
    const current = app().state.active;
    const ok = await C.UI.confirm({
      title: 'Aktifkan acara ini?',
      description: 'Acara akan menerima suara siswa. Satu NIS tetap hanya bisa memberi satu suara pada acara ini.',
      message: '“' + event.name + '” akan dibuka kembali.' + (current && current.id !== event.id ? ' Acara yang sedang aktif, “' + current.name + '”, akan diarsipkan.' : ''),
      confirmText: 'Ya, aktifkan',
      cancelText: 'Batal'
    });
    if (!ok) return;
    try {
      await S.Data.activateEvent(event.id);
      await reload('Acara sekarang aktif dan menerima suara.');
    } catch (error) {
      C.UI.toast(error && error.message ? error.message : 'Acara belum bisa diaktifkan.', 'error');
    }
  }

  function remove(event) {
    if (!app().ensureAdmin()) return;
    let input;
    let submit;
    let error;
    const isCurrent = app().state.active && app().state.active.id === event.id;
    C.UI.modal({
      title: 'Hapus acara permanen?',
      description: 'Acara beserta seluruh suara dan rinciannya akan dihapus dari aplikasi.',
      content: '<div class="modal-icon danger" style="margin-bottom:14px"><svg aria-hidden="true"><use href="#i-alert"></use></svg></div>' +
        '<p class="small muted" style="line-height:1.65">Kamu akan menghapus <strong>' + C.formatNumber((app().state.stats[event.id] || {}).total || 0) + ' suara</strong> dan acara “' + C.escapeHTML(event.name) + '” secara permanen.</p>' +
        (isCurrent ? '<p class="small muted" style="line-height:1.65;margin-top:8px">Acara ini sedang aktif. Setelah dihapus, siswa tidak bisa memberi suara sampai kamu membuat atau mengaktifkan acara lain.</p>' : '') +
        '<div class="danger-note">Tindakan ini tidak bisa dibatalkan. Ketik <strong>HAPUS</strong> untuk mengonfirmasi.</div>' +
        '<div class="field" style="margin-top:15px"><label for="delete-confirm">Konfirmasi</label><input class="input" id="delete-confirm" type="text" autocomplete="off" autocapitalize="characters" placeholder="Ketik HAPUS" data-autofocus><div class="field-error" id="delete-error"></div></div>',
      actions: [
        { label: 'Batal', kind: 'ghost' },
        { label: 'Hapus acara', kind: 'danger', close: false }
      ],
      onOpen: (root, close) => {
        input = $('#delete-confirm', root);
        error = $('#delete-error', root);
        submit = root.querySelector('[data-modal-action="1"]');
        const check = () => {
          const valid = input.value.trim().toUpperCase() === 'HAPUS';
          submit.disabled = !valid;
          if (valid) error.textContent = '';
          return valid;
        };
        input.addEventListener('input', check);
        check();
        const doRemove = async () => {
          if (!check()) { error.textContent = 'Ketik HAPUS dengan benar untuk melanjutkan.'; input.focus(); return; }
          close();
          const progress = C.UI.progress('Menghapus acara...', 'Menghapus suara dan rincian acara. Jangan tutup halaman.');
          try {
            const result = await S.Data.deleteEvent(event.id);
            const nextEvents = S.Data.getEvents();
            const current = app();
            current.state.events = nextEvents;
            current.state.active = S.Data.getActiveEvent();
            delete current.state.stats[event.id];
            delete current.state.votes[event.id];
            if (current.state.selectedEventId === event.id) {
              current.state.selectedEventId = (current.state.active && current.state.active.id) || (nextEvents[0] && nextEvents[0].id) || '';
            }
            current.renderAll();
            progress.finish('Acara dihapus: ' + C.formatNumber(result.removed) + ' suara dibersihkan.');
            await reload('Acara “' + result.name + '” sudah dihapus permanen.');
            setTimeout(() => progress.close(), 1400);
          } catch (err) {
            progress.close();
            C.UI.toast(err && err.message ? err.message : 'Acara belum bisa dihapus.', 'error', 6000);
          }
        };
        submit.addEventListener('click', (clickEvent) => { clickEvent.preventDefault(); clickEvent.stopImmediatePropagation(); doRemove(); });
        input.addEventListener('keydown', (eventKey) => { if (eventKey.key === 'Enter') { eventKey.preventDefault(); doRemove(); } });
      }
    });
  }

  async function recompute(event) {
    if (!app().ensureAdmin()) return;
    const ok = await C.UI.confirm({
      title: 'Hitung ulang rekap?',
      description: 'Angka rekap akan disusun kembali dari seluruh catatan suara yang tersimpan.',
      message: 'Gunakan ini jika persentase terlihat tidak sesuai. Proses membaca semua suara bisa memakan waktu beberapa detik.',
      confirmText: 'Hitung ulang',
      cancelText: 'Batal'
    });
    if (!ok) return;
    const progress = C.UI.progress('Menghitung ulang rekap...', 'Membaca catatan suara dan menyusun persentase baru.');
    try {
      const stats = await S.Data.recomputeStats(event.id, (done, total, label) => {
        progress.update(done, total, label || 'Membaca suara...');
      });
      progress.finish('Rekap selesai: ' + C.formatNumber(stats.total) + ' suara dihitung.');
      app().state.stats[event.id] = stats;
      await reload();
      C.UI.toast('Rekap acara sudah dihitung ulang.', 'success');
      setTimeout(() => progress.close(), 1600);
    } catch (error) {
      progress.close();
      C.UI.toast(error && error.message ? error.message : 'Rekap belum bisa dihitung ulang.', 'error');
    }
  }

  function reset(event) {
    if (!app().ensureAdmin()) return;
    let input;
    let submit;
    let error;
    C.UI.modal({
      title: 'Reset semua suara?',
      description: 'Tindakan ini menghapus catatan suara untuk acara yang dipilih.',
      content: '<div class="modal-icon danger" style="margin-bottom:14px"><svg aria-hidden="true"><use href="#i-alert"></use></svg></div>' +
        '<p class="small muted" style="line-height:1.65">Kamu akan menghapus <strong>' + C.formatNumber((app().state.stats[event.id] || {}).total || 0) + ' suara</strong> dari “' + C.escapeHTML(event.name) + '”. Daftar pemilih dan file yang sudah diekspor tidak bisa dikembalikan dari aplikasi.</p>' +
        '<div class="danger-note">Tindakan ini tidak bisa dibatalkan. Ketik <strong>HAPUS</strong> untuk mengonfirmasi.</div>' +
        '<div class="field" style="margin-top:15px"><label for="reset-confirm">Konfirmasi</label><input class="input" id="reset-confirm" type="text" autocomplete="off" autocapitalize="characters" placeholder="Ketik HAPUS" data-autofocus><div class="field-error" id="reset-error"></div></div>',
      actions: [
        { label: 'Batal', kind: 'ghost' },
        { label: 'Hapus semua suara', kind: 'danger', close: false }
      ],
      onOpen: (root, close) => {
        input = $('#reset-confirm', root);
        error = $('#reset-error', root);
        submit = root.querySelector('[data-modal-action="1"]');
        const check = () => {
          const valid = input.value.trim().toUpperCase() === 'HAPUS';
          submit.disabled = !valid;
          if (valid) error.textContent = '';
          return valid;
        };
        input.addEventListener('input', check);
        check();
        const doReset = async () => {
          if (!check()) { error.textContent = 'Ketik HAPUS dengan benar untuk melanjutkan.'; input.focus(); return; }
          close();
          const progress = C.UI.progress('Menghapus suara...', 'Menghapus catatan suara acara ini. Jangan tutup halaman.');
          try {
            const result = await S.Data.resetVotes(event.id, (done, total) => progress.update(done, total, 'Menghapus ' + done + ' dari ' + total + ' suara...'));
            app().state.stats[event.id] = S.defaultStats(event.id);
            delete app().state.votes[event.id];
            S.Data.state.stats[event.id] = S.defaultStats(event.id);
            progress.finish('Selesai: ' + C.formatNumber(result.removed) + ' suara dihapus.');
            await reload('Suara acara sudah direset.');
            C.UI.toast('Voting acara sekarang kosong dan siap menerima suara baru.', 'success', 4000);
            setTimeout(() => progress.close(), 1400);
          } catch (err) {
            progress.close();
            C.UI.toast(err && err.message ? err.message : 'Reset belum berhasil sepenuhnya.', 'error', 6000);
          }
        };
        submit.addEventListener('click', (clickEvent) => { clickEvent.preventDefault(); clickEvent.stopImmediatePropagation(); doReset(); });
        input.addEventListener('keydown', (eventKey) => { if (eventKey.key === 'Enter') { eventKey.preventDefault(); doReset(); } });
      }
    });
  }

  window.AdminActions = { rename, close, activate, recompute, reset, remove };
})();
