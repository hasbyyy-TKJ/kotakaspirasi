/* =========================================================
   Student experience: login, identity, voting, results
   ========================================================= */
(function () {
  'use strict';
  const CFG = window.ASPIRASI_CONFIG;
  const C = window.Core;
  const S = window.Store;
  const $ = C.$;
  const $$ = C.$$;

  function contactWhatsappUrl() {
    return 'https://wa.me/' + CFG.contactWhatsapp + '?text=' + encodeURIComponent(CFG.contactMessage || '');
  }

  const userState = {
    event: null,
    stats: null,
    vote: null,
    identity: null,
    duplicate: false,
    busy: false,
    started: false
  };
  const IDENTITY_KEY = CFG.cacheKey + '_identity';

  const identityMemory = {
    read() {
      try {
        const raw = sessionStorage.getItem(IDENTITY_KEY);
        if (!raw) return null;
        const item = JSON.parse(raw);
        if (!item || !item.nis || !item.nama || !item.kelas) return null;
        return { nis: C.normalizeNis(item.nis), nama: C.normalizeName(item.nama), kelas: C.normalizeClass(item.kelas) };
      } catch (_err) { return null; }
    },
    write(identity) {
      try { sessionStorage.setItem(IDENTITY_KEY, JSON.stringify(identity)); } catch (_err) { /* ignore */ }
    },
    clear() {
      try { sessionStorage.removeItem(IDENTITY_KEY); } catch (_err) { /* ignore */ }
    }
  };

  function showLogin() {
    userState.started = false;
    userState.event = null;
    userState.vote = null;
    userState.stats = null;
    userState.duplicate = false;
    C.Auth.clear();
    resetLogin();
    C.UI.showScreen('login');
  }

  function resetLogin() {
    const form = $('#login-form');
    const input = $('#login-password');
    const button = $('#login-submit');
    if (form) form.reset();
    if (input) { input.setAttribute('aria-invalid', 'false'); input.value = ''; }
    if (button) {
      button.disabled = false;
      if (button.dataset.originalHtml) {
        button.innerHTML = button.dataset.originalHtml;
        delete button.dataset.originalHtml;
      }
    }
    $('#login-error').classList.remove('show');
    setPasswordVisible(false);
  }

  function setLoginError(message) {
    const box = $('#login-error');
    const text = $('#login-error-text');
    if (!box || !text) return;
    text.textContent = message || 'Kata sandi tidak sesuai. Coba lagi.';
    box.classList.add('show');
    const input = $('#login-password');
    if (input) { input.setAttribute('aria-invalid', 'true'); input.focus({ preventScroll: false }); input.select(); }
  }

  function setPasswordVisible(visible) {
    const input = $('#login-password');
    const button = $('#toggle-password');
    if (!input || !button) return;
    input.type = visible ? 'text' : 'password';
    button.setAttribute('aria-label', visible ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi');
    button.setAttribute('aria-pressed', visible ? 'true' : 'false');
    const use = button.querySelector('use');
    if (use) use.setAttribute('href', visible ? '#i-eye-off' : '#i-eye');
  }

  async function handleLogin(event) {
    event.preventDefault();
    if (userState.busy) return;
    const form = $('#login-form');
    const input = $('#login-password');
    const button = $('#login-submit');
    const pin = input.value;
    $('#login-error').classList.remove('show');
    input.setAttribute('aria-invalid', 'false');
    if (!pin) {
      setLoginError('Masukkan kata sandi terlebih dahulu.');
      return;
    }
    userState.busy = true;
    C.UI.setLoading(button, true, 'Memeriksa...');
    try {
      const role = await C.Auth.verify(pin);
      if (!role) {
        setLoginError('Kata sandi tidak sesuai. Periksa lagi atau hubungi panitia.');
        return;
      }
      C.Auth.set(role);
      form.reset();
      if (role === 'admin') {
        if (!window.AdminApp) throw new Error('Dashboard belum siap.');
        await window.AdminApp.start();
      } else {
        await startUser();
      }
    } catch (error) {
      setLoginError('Terjadi kendala saat memeriksa kata sandi. Coba lagi.');
    } finally {
      userState.busy = false;
      C.UI.setLoading(button, false);
    }
  }

  function setSteps(active) {
    $$('#user-steps .step').forEach((step) => {
      const number = Number(step.dataset.step);
      const num = $('.num', step);
      step.classList.toggle('active', number === active);
      step.classList.toggle('done', number < active);
      if (num) {
        if (number < active) num.innerHTML = '<svg aria-hidden="true"><use href="#i-check"></use></svg>';
        else num.textContent = String(number);
      }
      if (number === active) step.setAttribute('aria-current', 'step');
      else step.removeAttribute('aria-current');
    });
  }

  function showStep(name) {
    const mapping = { identity: 1, vote: 2, result: 3 };
    ['identity', 'vote', 'result'].forEach((key) => {
      const node = $('#user-step-' + key);
      if (node) node.hidden = key !== name;
    });
    const empty = $('#user-empty');
    if (empty) empty.hidden = true;
    setSteps(mapping[name] || 1);
  }

  function showEmpty(message) {
    ['identity', 'vote', 'result'].forEach((key) => {
      const node = $('#user-step-' + key);
      if (node) node.hidden = true;
    });
    const empty = $('#user-empty');
    if (!empty) return;
    empty.hidden = false;
    if (message) {
      const paragraph = $('p', empty);
      if (paragraph) paragraph.textContent = message;
    }
  }

  function renderEvent(event, stats) {
    if (!event) return;
    $('#user-event-chip').innerHTML = '<span class="dot"></span><span>' + C.escapeHTML(event.name) + '</span>';
    $('#user-event-title').textContent = event.name;
    $('#user-event-date').textContent = 'Dibuka ' + C.formatDate(event.createdAt);
    const total = stats ? stats.total : 0;
    $('#user-event-total').textContent = C.formatNumber(total) + ' suara masuk';
  }

  function renderIdentity(identity) {
    if (!identity) {
      const card = $('#verify-identity');
      if (card) card.hidden = true;
      return;
    }
    const card = $('#verify-identity');
    if (card) card.hidden = false;
    $('#verify-avatar').textContent = C.initials(identity.nama);
    $('#verify-name').textContent = identity.nama;
    $('#verify-meta').textContent = identity.nis + ' · ' + identity.kelas;
  }

  function fillIdentityForm(identity) {
    if (!identity) return;
    $('#student-nis').value = identity.nis;
    $('#student-name').value = identity.nama;
    $('#student-class').value = identity.kelas;
  }

  function readIdentityForm() {
    return {
      nis: C.normalizeNis($('#student-nis').value),
      nama: C.normalizeName($('#student-name').value),
      kelas: C.normalizeClass($('#student-class').value)
    };
  }

  function clearFieldErrors() {
    [['#nis-error', '#student-nis'], ['#name-error', '#student-name'], ['#class-error', '#student-class']].forEach((pair) => {
      const errorEl = $(pair[0]);
      const input = $(pair[1]);
      if (errorEl) errorEl.textContent = '';
      if (input) input.setAttribute('aria-invalid', 'false');
    });
  }

  function fieldError(errorSelector, inputSelector, message) {
    const errorEl = $(errorSelector);
    const input = $(inputSelector);
    if (errorEl) errorEl.textContent = message;
    if (input) {
      input.setAttribute('aria-invalid', 'true');
      if (document.activeElement !== input) input.focus({ preventScroll: false });
    }
  }

  function validateIdentity(identity) {
    clearFieldErrors();
    if (!identity.nis) { fieldError('#nis-error', '#student-nis', 'NIS wajib diisi.'); return false; }
    if (identity.nis.length < CFG.minNisLength) { fieldError('#nis-error', '#student-nis', 'NIS minimal ' + CFG.minNisLength + ' karakter.'); return false; }
    if (identity.nis.length > CFG.maxNisLength) { fieldError('#nis-error', '#student-nis', 'NIS terlalu panjang.'); return false; }
    if (!/^[A-Z0-9._-]+$/.test(identity.nis)) { fieldError('#nis-error', '#student-nis', 'NIS hanya boleh berisi huruf, angka, titik, atau tanda hubung.'); return false; }
    if (!identity.nama) { fieldError('#name-error', '#student-name', 'Nama wajib diisi.'); return false; }
    if (identity.nama.length < 2) { fieldError('#name-error', '#student-name', 'Nama terlalu pendek.'); return false; }
    if (!identity.kelas) { fieldError('#class-error', '#student-class', 'Kelas wajib diisi.'); return false; }
    if (identity.kelas.length < 2) { fieldError('#class-error', '#student-class', 'Kelas terlalu pendek.'); return false; }
    return true;
  }

  async function loadUserEvent() {
    await S.Data.ensureSeed();
    const event = S.Data.getActiveEvent();
    if (!event) {
      userState.event = null;
      showEmpty('Panitia belum membuka voting baru. Silakan coba lagi nanti atau hubungi panitia acara sekolah.');
      $('#user-event-title').textContent = 'Belum ada acara aktif';
      $('#user-event-date').textContent = 'Tunggu informasi dari panitia';
      $('#user-event-total').textContent = '0 suara masuk';
      $('#user-event-chip').innerHTML = '<span class="dot"></span><span>Belum ada acara</span>';
      return null;
    }
    userState.event = event;
    const stats = await S.Data.getStats(event.id).catch(() => S.defaultStats(event.id));
    userState.stats = stats;
    renderEvent(event, stats);
    return event;
  }

  async function onIdentitySubmit(event) {
    event.preventDefault();
    if (userState.busy) return;
    const identity = readIdentityForm();
    if (!validateIdentity(identity)) return;
    const button = $('#identity-submit');
    userState.busy = true;
    C.UI.setLoading(button, true, 'Memeriksa NIS...');
    try {
      if (!userState.event) await loadUserEvent();
      if (!userState.event) throw new Error('Belum ada acara aktif.');
      const existing = await S.Data.getVote(userState.event.id, identity.nis);
      identityMemory.write(identity);
      userState.identity = identity;
      fillIdentityForm(identity);
      renderIdentity(identity);
      if (existing) {
        userState.vote = existing;
        userState.duplicate = true;
        const latestStats = await S.Data.getStats(userState.event.id).catch(() => userState.stats);
        userState.stats = latestStats || S.defaultStats(userState.event.id);
        showResult(existing, true);
        C.UI.toast('NIS ini sudah tercatat memberi suara untuk acara ini.', 'error', 5200);
        return;
      }
      showStep('vote');
      setSelectedChoice(null);
      C.UI.toast('Data tersimpan. Sekarang pilih penilaianmu.', 'success', 2800);
    } catch (error) {
      C.UI.toast(error && error.message ? error.message : 'Tidak bisa memeriksa NIS. Coba lagi.', 'error');
    } finally {
      userState.busy = false;
      C.UI.setLoading(button, false);
    }
  }

  function setSelectedChoice(choice) {
    $$('#vote-form input[name="choice"]').forEach((input) => { input.checked = input.value === choice; });
    $$('#vote-form .choice').forEach((label) => {
      label.classList.toggle('selected', label.dataset.choice === choice);
      label.classList.remove('selected');
      if (label.dataset.choice === choice) {
        void label.offsetWidth;
        label.classList.add('selected');
      }
    });
    const submit = $('#vote-submit');
    if (submit) submit.disabled = !choice || userState.busy;
    $('#vote-error').hidden = true;
  }

  async function onVoteSubmit(event) {
    event.preventDefault();
    if (userState.busy) return;
    const selected = $('#vote-form input[name="choice"]:checked');
    if (!selected) {
      $('#vote-error').hidden = false;
      $('#vote-error').scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (!userState.identity || !userState.event) {
      C.UI.toast('Data identitas belum lengkap. Ulangi langkah pertama.', 'error');
      showStep('identity');
      return;
    }
    const button = $('#vote-submit');
    userState.busy = true;
    C.UI.setLoading(button, true, 'Mengirim suara...');
    $$('#vote-form input[name="choice"]').forEach((input) => { input.disabled = true; });
    try {
      const result = await S.Data.submitVote({
        event: userState.event,
        nis: userState.identity.nis,
        nama: userState.identity.nama,
        kelas: userState.identity.kelas,
        choice: selected.value
      });
      userState.vote = result.vote;
      userState.duplicate = !!result.duplicate;
      userState.stats = result.stats || S.defaultStats(userState.event.id);
      showResult(result.vote, !!result.duplicate);
      if (result.warning) C.UI.toast(result.warning, 'error', 6000);
      else if (result.duplicate) C.UI.toast('Suara untuk NIS ini sudah tercatat sebelumnya.', 'success', 3600);
      else C.UI.toast('Suaramu berhasil dicatat. Terima kasih!', 'success', 3600);
    } catch (error) {
      C.UI.toast(error && error.message ? error.message : 'Suara belum terkirim. Coba lagi.', 'error', 6000);
      $$('#vote-form input[name="choice"]').forEach((input) => { input.disabled = false; });
    } finally {
      userState.busy = false;
      C.UI.setLoading(button, false);
      if (userState.vote) {
        $$('#vote-form input[name="choice"]').forEach((input) => { input.disabled = true; });
      }
    }
  }

  function ensureResultDOM() {
    return $('#user-step-result');
  }

  function showResult(vote, duplicate) {
    if (!vote) return;
    if (!userState.event) return;
    const chosen = CFG.choices[vote.choice] || CFG.choices.biasa;
    const duplicateFlag = !!duplicate || userState.duplicate;
    const hero = ensureResultDOM();
    const title = $('.success-hero h1', hero);
    const subtitle = $('.success-hero p', hero);
    if (title) title.textContent = duplicateFlag ? 'Suara untuk NIS ini sudah tercatat.' : 'Suara kamu sudah sampai.';
    if (subtitle) subtitle.textContent = duplicateFlag
      ? 'Satu NIS hanya bisa memberi satu suara per acara. Hasil di bawah tetap bisa kamu lihat.'
      : 'Terima kasih sudah menilai. Hasil di bawah diperbarui dari suara seluruh siswa untuk acara ini.';
    $('#chosen-recap').innerHTML = '<span class="choice-icon" style="--choice:' + chosen.color + '"><svg aria-hidden="true"><use href="#' + chosen.icon + '"></use></svg></span>' +
      '<span>Pilihanmu: <strong>' + C.escapeHTML(chosen.label) + '</strong></span>' +
      '<span class="tag">' + (duplicateFlag ? 'Sudah tercatat' : 'Tercatat') + '</span>';
    showStep('result');
    renderResults(vote);
    setTimeout(() => {
      const card = $('.result-card');
      if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
  }

  function renderResults(vote) {
    if (!userState.event) return;
    const stats = userState.stats || S.defaultStats(userState.event.id);
    const total = stats.total || 0;
    const counts = {};
    CFG.choiceOrder.forEach((key) => { counts[key] = stats[key] || 0; });
    const percentages = {};
    CFG.choiceOrder.forEach((key) => { percentages[key] = total ? (counts[key] / total) * 100 : 0; });
    const p1 = percentages.bagus;
    const p2 = percentages.biasa;
    const donut = $('#user-donut');
    donut.classList.toggle('donut-empty', total === 0);
    donut.style.setProperty('--p1', p1.toFixed(3));
    donut.style.setProperty('--p2', p2.toFixed(3));
    $('#user-total').textContent = C.formatNumber(total);
    $('#user-total-2').textContent = C.formatNumber(total);
    $('#user-last-vote').textContent = 'Suaramu: ' + C.formatDateTime(vote.createdAt);
    const bars = $('#user-result-bars');
    if (!total) {
      bars.innerHTML = '<div class="result-empty-note">Belum ada suara lain. Suaramu akan menjadi yang pertama.</div>';
    } else {
      bars.innerHTML = CFG.choiceOrder.map((key) => {
        const choice = CFG.choices[key];
        const pct = percentages[key];
        return '<div class="result-bar-row">' +
          '<div class="result-bar-top">' +
            '<span class="result-bar-label"><span class="result-dot" style="--c:' + choice.color + '"></span>' + C.escapeHTML(choice.label) + (vote.choice === key ? '<span class="your-tag">Kamu</span>' : '') + '</span>' +
            '<span class="result-bar-value">' + C.formatPercent(pct) + '<small>' + C.formatNumber(counts[key]) + ' suara</small></span>' +
          '</div>' +
          '<div class="result-track"><div class="result-fill" style="--c:' + choice.color + ';width:' + pct.toFixed(2) + '%"></div></div>' +
        '</div>';
      }).join('');
    }
    $('#result-updated').textContent = stats.updatedAt ? 'Diperbarui ' + C.timeAgo(stats.updatedAt) : 'Data terbaru';
    $('#user-event-total').textContent = C.formatNumber(total) + ' suara masuk';
    $('#user-event-title').textContent = userState.event.name;
    renderEvent(userState.event, stats);
    renderIdentity(userState.identity);
  }

  async function refreshResults(button) {
    if (!userState.event || userState.busy) return;
    userState.busy = true;
    C.UI.setLoading(button, true, 'Memuat...');
    try {
      const raw = await S.Api.get('stats/' + userState.event.id);
      userState.stats = S.normalizeStats(raw, userState.event.id);
      S.Data.state.stats[userState.event.id] = userState.stats;
      renderResults(userState.vote || { choice: 'bagus', createdAt: new Date().toISOString() });
      C.UI.toast('Hasil terbaru sudah dimuat.', 'success', 2400);
    } catch (error) {
      C.UI.toast(error && error.message ? error.message : 'Hasil belum bisa dimuat. Coba lagi.', 'error');
    } finally {
      userState.busy = false;
      C.UI.setLoading(button, false);
    }
  }

  async function startUser() {
    userState.started = true;
    userState.busy = false;
    C.UI.showScreen('user');
    $('#user-step-vote').hidden = true;
    $('#user-step-result').hidden = true;
    $('#user-empty').hidden = true;
    setSteps(1);
    try {
      await loadUserEvent();
    } catch (error) {
      showEmpty('Tidak bisa memuat acara. Periksa internet lalu coba lagi.');
      C.UI.toast(error && error.message ? error.message : 'Gagal memuat data acara.', 'error');
      return;
    }
    if (!userState.event) return;
    const identity = identityMemory.read();
    if (!identity) {
      showStep('identity');
      renderIdentity(null);
      return;
    }
    userState.identity = identity;
    fillIdentityForm(identity);
    renderIdentity(identity);
    try {
      const existing = await S.Data.getVote(userState.event.id, identity.nis);
      if (existing) {
        userState.vote = existing;
        userState.duplicate = true;
        userState.stats = await S.Data.getStats(userState.event.id).catch(() => userState.stats);
        showResult(existing, true);
        return;
      }
      showStep('vote');
    } catch (error) {
      showStep('vote');
      C.UI.toast('Koneksi bermasalah saat memeriksa suara lama. Kamu tetap bisa memilih, sistem akan mencegah suara ganda.', 'error', 6000);
    }
  }

  function logoutUser(showToast) {
    identityMemory.clear();
    userState.identity = null;
    userState.vote = null;
    userState.event = null;
    userState.stats = null;
    userState.duplicate = false;
    $('#user-step-vote').hidden = true;
    $('#user-step-result').hidden = true;
    $('#user-step-identity').hidden = false;
    $('#identity-form').reset();
    renderIdentity(null);
    showLogin();
    if (showToast) C.UI.toast('Kamu sudah keluar dari ruang aspirasi.', 'success');
  }

  function openHelp() {
    const waHref = contactWhatsappUrl();
    C.UI.modal({
      title: 'Butuh kata sandi?',
      description: 'Akses ruang aspirasi diberikan oleh panitia SMK WIRASABA.',
      content: '<p class="small muted" style="line-height:1.7">Kata sandi siswa dibagikan saat acara berlangsung. Jika kamu lupa atau belum menerimanya, hubungi panitia melalui WhatsApp. Panitia akan memastikan data dan aksesmu sesuai.</p>' +
        '<a class="contact-card" href="' + C.escapeAttr(waHref) + '" target="_blank" rel="noopener noreferrer" aria-label="Hubungi panitia SMK WIRASABA melalui WhatsApp">' +
          '<span class="contact-icon">' + C.icon('i-whatsapp') + '</span>' +
          '<span class="contact-copy"><strong>' + C.escapeHTML(CFG.contactWhatsappLabel) + '</strong><span>Chat panitia via WhatsApp</span></span>' +
          '<span class="contact-arrow">' + C.icon('i-arrow') + '</span>' +
        '</a>' +
        '<div class="login-note" style="margin-top:16px;padding-top:16px"><svg aria-hidden="true"><use href="#i-shield"></use></svg><div><strong>Jangan bagikan kata sandi.</strong> Akses ini hanya untuk siswa yang mengikuti acara.</div></div>',
      actions: [
        { label: 'Tutup', kind: 'ghost' },
        { label: 'Hubungi panitia', kind: 'dark', href: waHref, external: true, icon: 'i-whatsapp' }
      ]
    });
  }

  function bindEvents() {
    $('#login-form').addEventListener('submit', handleLogin);
    $('#toggle-password').addEventListener('click', () => {
      setPasswordVisible($('#login-password').type === 'password');
    });
    $('#login-password').addEventListener('input', () => {
      $('#login-error').classList.remove('show');
      $('#login-password').setAttribute('aria-invalid', 'false');
    });
    $('#login-help-link').addEventListener('click', (event) => { event.preventDefault(); openHelp(); });
    $('#forgot-password').addEventListener('click', (event) => { event.preventDefault(); openHelp(); });
    $('#identity-form').addEventListener('submit', onIdentitySubmit);
    ['#student-nis', '#student-name', '#student-class'].forEach((selector) => {
      $(selector).addEventListener('input', () => {
        const errorMap = { '#student-nis': '#nis-error', '#student-name': '#name-error', '#student-class': '#class-error' };
        const errorEl = $(errorMap[selector]);
        if (errorEl) errorEl.textContent = '';
        $(selector).setAttribute('aria-invalid', 'false');
      });
    });
    $('#student-nis').addEventListener('blur', () => {
      const input = $('#student-nis');
      if (input.value) input.value = C.normalizeNis(input.value);
    });
    $('#vote-form').addEventListener('change', (event) => {
      if (event.target && event.target.name === 'choice') setSelectedChoice(event.target.value);
    });
    $('#vote-form').addEventListener('submit', onVoteSubmit);
    $('#refresh-results').addEventListener('click', (event) => refreshResults(event.currentTarget));
    $('#result-logout').addEventListener('click', () => logoutUser(true));
    $('#user-logout').addEventListener('click', () => logoutUser(true));
    $('#verify-edit').addEventListener('click', () => {
      if (userState.vote) {
        C.UI.toast('Identitas tidak bisa diubah setelah suara tercatat.', 'error');
        return;
      }
      showStep('identity');
      $('#student-nis').focus();
    });
    $('#empty-retry').addEventListener('click', async (event) => {
      const button = event.currentTarget;
      C.UI.setLoading(button, true, 'Memuat...');
      try {
        await startUser();
      } finally {
        C.UI.setLoading(button, false);
      }
    });
    const scrollButton = $('#scroll-top');
    window.addEventListener('scroll', () => {
      scrollButton.classList.toggle('show', window.scrollY > 520);
    }, { passive: true });
    scrollButton.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  }

  function bootstrap() {
    bindEvents();
    const session = C.Auth.get();
    if (!session) {
      C.UI.showScreen('login');
      return;
    }
    if (session.role === 'admin') {
      if (window.AdminApp) window.AdminApp.start();
      else C.UI.showScreen('login');
      return;
    }
    startUser().catch((error) => {
      C.UI.showScreen('login');
      C.UI.toast(error && error.message ? error.message : 'Sesi tidak bisa dilanjutkan. Silakan masuk lagi.', 'error');
    });
  }

  window.UserApp = {
    start: startUser,
    logout: logoutUser,
    showLogin: showLogin,
    state: userState
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootstrap);
  else bootstrap();
})();
