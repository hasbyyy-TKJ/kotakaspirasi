/* =========================================================
   Core: utilities, authentication, UI primitives
   ========================================================= */
(function () {
  'use strict';
  const CFG = window.ASPIRASI_CONFIG;
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  const icon = (name, cls) => '<svg class="' + (cls || '') + '" aria-hidden="true"><use href="#' + name + '"></use></svg>';
  const escapeHTML = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const escapeAttr = escapeHTML;
  const normalizeSpace = (value) => String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
  const normalizeNis = (value) => normalizeSpace(value).replace(/\s+/g, '').toUpperCase();
  const normalizeName = (value) => normalizeSpace(value).replace(/\s+/g, ' ');
  const normalizeClass = (value) => normalizeSpace(value).toUpperCase();
  const safeText = (value, max) => {
    const text = normalizeSpace(value);
    return max ? text.slice(0, max) : text;
  };
  const titleCase = (value) => normalizeName(value).toLowerCase().replace(/(^|[\s'-])([a-z\u00c0-\u024f])/g, (m, prefix, letter) => prefix + letter.toUpperCase());
  const initials = (name) => {
    const parts = normalizeName(name).split(' ').filter(Boolean);
    if (!parts.length) return 'SW';
    return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
  };
  const clamp = (n, min, max) => Math.min(Math.max(n, min), max);
  const formatNumber = (n) => new Intl.NumberFormat('id-ID').format(Number(n) || 0);
  const percent = (part, total) => (total > 0 ? Math.round((part / total) * 1000) / 10 : 0);
  const formatPercent = (value) => {
    const n = Number(value) || 0;
    return (Number.isInteger(n) ? n : n.toFixed(1)).toString().replace('.', ',') + '%';
  };
  const formatDate = (value, opts) => {
    if (!value) return '—';
    const date = value instanceof Date ? value : new Date(value);
    if (isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat('id-ID', Object.assign({ day: 'numeric', month: 'long', year: 'numeric' }, opts || {})).format(date);
  };
  const formatDateTime = (value) => {
    if (!value) return '—';
    const date = value instanceof Date ? value : new Date(value);
    if (isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(date).replace('.', ':');
  };
  const formatTime = (value) => {
    if (!value) return '—';
    const date = value instanceof Date ? value : new Date(value);
    if (isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' }).format(date).replace('.', ':');
  };
  const timeAgo = (value) => {
    if (!value) return '—';
    const date = new Date(value);
    if (isNaN(date.getTime())) return '—';
    const diff = Math.max(0, Date.now() - date.getTime());
    if (diff < 45000) return 'baru saja';
    if (diff < 3600000) return Math.floor(diff / 60000) + ' menit lalu';
    if (diff < 86400000) return Math.floor(diff / 3600000) + ' jam lalu';
    if (diff < 604800000) return Math.floor(diff / 86400000) + ' hari lalu';
    return formatDate(date);
  };
  const debounce = (fn, wait) => {
    let timer;
    return function () {
      const args = arguments;
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), wait);
    };
  };
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const randomId = (prefix) => {
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    return (prefix || 'id') + '-' + Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
  };
  const deviceId = () => {
    try {
      let id = localStorage.getItem(CFG.deviceKey);
      if (!id || !/^[A-Za-z0-9_-]{8,64}$/.test(id)) {
        id = randomId('dev');
        localStorage.setItem(CFG.deviceKey, id);
      }
      return id;
    } catch (_err) {
      return 'sess-' + randomId('x').slice(2);
    }
  };

  const toHex = (buffer) => Array.from(new Uint8Array(buffer)).map((b) => b.toString(16).padStart(2, '0')).join('');
  const sha256 = async (text) => {
    if (!window.crypto || !window.crypto.subtle) throw new Error('Browser tidak mendukung pemeriksaan kata sandi.');
    const data = new TextEncoder().encode(text);
    const digest = await window.crypto.subtle.digest('SHA-256', data);
    return toHex(digest);
  };
  const hashPin = (pin) => sha256(CFG.pinSalt + ':' + pin);
  const constantTimeEqual = (a, b) => {
    const left = String(a || '');
    const right = String(b || '');
    let diff = left.length ^ right.length;
    const length = Math.max(left.length, right.length);
    for (let i = 0; i < length; i += 1) diff |= (left.charCodeAt(i) || 0) ^ (right.charCodeAt(i) || 0);
    return diff === 0;
  };

  const Auth = {
    async verify(pin) {
      const normalized = String(pin == null ? '' : pin);
      if (!normalized) return null;
      const digest = await hashPin(normalized);
      if (constantTimeEqual(digest, CFG.hashes.admin)) return 'admin';
      if (constantTimeEqual(digest, CFG.hashes.user)) return 'user';
      return null;
    },
    set(role) {
      const now = Date.now();
      const session = { role: role, issuedAt: now, expiresAt: now + CFG.sessionTtlMs };
      try { sessionStorage.setItem(CFG.sessionKey, JSON.stringify(session)); } catch (_err) { /* ignore */ }
      return session;
    },
    get() {
      try {
        const raw = sessionStorage.getItem(CFG.sessionKey);
        if (!raw) return null;
        const session = JSON.parse(raw);
        if (!session || !['user', 'admin'].includes(session.role)) throw new Error('invalid');
        if (!session.expiresAt || session.expiresAt < Date.now()) {
          sessionStorage.removeItem(CFG.sessionKey);
          return null;
        }
        return session;
      } catch (_err) {
        try { sessionStorage.removeItem(CFG.sessionKey); } catch (_e) { /* ignore */ }
        return null;
      }
    },
    clear() {
      try { sessionStorage.removeItem(CFG.sessionKey); } catch (_err) { /* ignore */ }
    }
  };

  const UI = {
    toast(message, type, timeout) {
      const root = $('#toast-root');
      if (!root) return;
      const el = document.createElement('div');
      el.className = 'toast ' + (type === 'error' ? 'error' : 'success');
      el.setAttribute('role', type === 'error' ? 'alert' : 'status');
      el.innerHTML = icon(type === 'error' ? 'i-alert' : 'i-check') + '<span>' + escapeHTML(message) + '</span>';
      root.appendChild(el);
      const life = timeout || (type === 'error' ? 5200 : 3400);
      setTimeout(() => {
        el.classList.add('leaving');
        setTimeout(() => el.remove(), 260);
      }, life);
    },
    setLoading(button, loading, label) {
      if (!button) return;
      if (loading) {
        if (!button.dataset.originalHtml) button.dataset.originalHtml = button.innerHTML;
        button.classList.add('is-loading');
        button.disabled = true;
        button.innerHTML = '<span class="spinner light"></span><span>' + escapeHTML(label || 'Memproses...') + '</span>';
      } else {
        button.classList.remove('is-loading');
        button.disabled = false;
        if (button.dataset.originalHtml) {
          button.innerHTML = button.dataset.originalHtml;
          delete button.dataset.originalHtml;
        }
      }
    },
    showScreen(name) {
      const target = $('#screen-' + name);
      if (!target) return;
      $$('.screen').forEach((screen) => {
        const active = screen === target;
        screen.classList.toggle('is-active', active);
        screen.setAttribute('aria-hidden', active ? 'false' : 'true');
      });
      document.body.classList.toggle('admin-page', name === 'admin');
      window.scrollTo({ top: 0, behavior: 'auto' });
      const heading = target.querySelector('h1, h2');
      if (heading) {
        heading.setAttribute('tabindex', '-1');
        setTimeout(() => heading.focus({ preventScroll: true }), 60);
      }
    },
    modal(options) {
      const root = $('#modal-root');
      const opts = options || {};
      const actions = (opts.actions || []).map((action, index) => {
        if (action.href) {
          return '<a class="btn ' + (action.kind || 'ghost') + '" href="' + escapeAttr(action.href) + '"' + (action.external ? ' target="_blank" rel="noopener noreferrer"' : '') + '>' + (action.icon ? icon(action.icon) : '') + escapeHTML(action.label) + '</a>';
        }
        return '<button class="btn ' + (action.kind || 'ghost') + '" type="button" data-modal-action="' + index + '">' + (action.icon ? icon(action.icon) : '') + escapeHTML(action.label) + '</button>';
      }).join('');
      const bodyContent = (opts.content || '') + (actions ? '<div class="modal-foot">' + actions + '</div>' : '');
      const content = bodyContent ? '<div class="modal-body">' + bodyContent + '</div>' : '';
      root.innerHTML =
        '<div class="modal-backdrop" data-modal-close="1"></div>' +
        '<div class="modal-wrap">' +
          '<div class="modal' + (opts.wide ? ' wide' : '') + '" role="dialog" aria-modal="true" aria-labelledby="modal-title">' +
            '<div class="modal-head">' +
              '<div><h2 id="modal-title">' + escapeHTML(opts.title || '') + '</h2>' + (opts.description ? '<p>' + escapeHTML(opts.description) + '</p>' : '') + '</div>' +
              '<button class="icon-btn modal-close" type="button" data-modal-close="1" aria-label="Tutup dialog">' + icon('i-x') + '</button>' +
            '</div>' +
            content +
          '</div>' +
        '</div>';
      root.classList.add('open');
      root.setAttribute('aria-hidden', 'false');
      document.body.classList.add('no-scroll');
      const modal = $('.modal', root);
      let previousFocus = document.activeElement;

      const close = () => {
        root.classList.remove('open');
        root.setAttribute('aria-hidden', 'true');
        document.body.classList.remove('no-scroll');
        root.innerHTML = '';
        if (previousFocus && previousFocus.focus) previousFocus.focus({ preventScroll: true });
        document.removeEventListener('keydown', onKeydown);
        if (typeof opts.onClose === 'function') opts.onClose();
      };
      const onKeydown = (event) => {
        if (event.key === 'Escape') { event.preventDefault(); close(); return; }
        if (event.key === 'Tab') {
          const focusables = $$('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])', modal).filter((el) => el.offsetParent !== null);
          if (!focusables.length) return;
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
          else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
        }
      };
      document.addEventListener('keydown', onKeydown);
      $$('[data-modal-close]', root).forEach((el) => el.addEventListener('click', close));
      $$('[data-modal-action]', root).forEach((btn) => {
        btn.addEventListener('click', async () => {
          const action = (opts.actions || [])[Number(btn.dataset.modalAction)];
          if (!action) return;
          if (action.close === false) {
            if (typeof action.onClick === 'function') await action.onClick({ btn, close });
            return;
          }
          if (typeof action.onClick === 'function') {
            const result = action.onClick({ btn, close });
            if (result === false) return;
            if (result && typeof result.then === 'function') await result;
          }
          close();
        });
      });
      if (typeof opts.onOpen === 'function') opts.onOpen(root, close);
      setTimeout(() => {
        const autofocus = $('[data-autofocus]', root) || $('input, select, textarea, button', modal);
        if (autofocus) autofocus.focus({ preventScroll: true });
      }, 80);
      return { close: close, root: root };
    },
    confirm(options) {
      const opts = options || {};
      return new Promise((resolve) => {
        let settled = false;
        const done = (value) => { if (!settled) { settled = true; resolve(value); } };
        const dialog = UI.modal({
          title: opts.title || 'Konfirmasi',
          description: opts.description || '',
          content: (opts.icon ? '<div class="modal-icon ' + (opts.tone === 'danger' ? 'danger' : '') + '">' + icon(opts.icon) + '</div>' : '') + (opts.message ? '<p class="small muted">' + escapeHTML(opts.message) + '</p>' : '') + (opts.html || '') + (opts.note ? '<div class="danger-note">' + escapeHTML(opts.note) + '</div>' : ''),
          actions: [
            { label: opts.cancelText || 'Batal', kind: 'ghost', onClick: () => done(false) },
            { label: opts.confirmText || 'Ya, lanjutkan', kind: opts.tone === 'danger' ? 'danger' : 'dark', onClick: () => done(true) }
          ],
          onClose: () => done(false)
        });
        if (opts.afterOpen) opts.afterOpen(dialog);
      });
    },
    progress(title, description) {
      const root = $('#progress-overlay');
      root.innerHTML =
        '<div class="progress-card" role="status" aria-live="polite">' +
          '<h3>' + escapeHTML(title || 'Memproses data...') + '</h3>' +
          '<p>' + escapeHTML(description || 'Mohon tunggu, jangan tutup halaman ini.') + '</p>' +
          '<div class="progress-track" aria-hidden="true"><i id="progress-bar"></i></div>' +
          '<div class="progress-count"><span id="progress-label">Menyiapkan...</span><span id="progress-value">0%</span></div>' +
          '<button class="btn ghost sm block" type="button" id="progress-close" hidden>Tutup</button>' +
        '</div>';
      root.classList.add('open');
      root.setAttribute('aria-hidden', 'false');
      document.body.classList.add('no-scroll');
      let closed = false;
      return {
        update(done, total, label) {
          if (closed) return;
          const pct = total > 0 ? Math.round((done / total) * 100) : 0;
          const bar = $('#progress-bar');
          const value = $('#progress-value');
          const text = $('#progress-label');
          if (bar) bar.style.width = clamp(pct, 0, 100) + '%';
          if (value) value.textContent = pct + '%';
          if (text) text.textContent = label || (done + ' dari ' + total);
        },
        finish(label) {
          this.update(1, 1, label || 'Selesai');
          const btn = $('#progress-close');
          if (btn) { btn.hidden = false; btn.addEventListener('click', () => this.close()); }
        },
        close() {
          if (closed) return;
          closed = true;
          root.classList.remove('open');
          root.setAttribute('aria-hidden', 'true');
          document.body.classList.remove('no-scroll');
          root.innerHTML = '';
        }
      };
    },
    empty(container, title, message) {
      if (!container) return;
      container.innerHTML = '<div class="empty-mini"><strong>' + escapeHTML(title || 'Belum ada data') + '</strong>' + escapeHTML(message || '') + '</div>';
    }
  };

  const Helpers = {
    $, $$, icon, escapeHTML, escapeAttr, normalizeSpace, normalizeNis, normalizeName, normalizeClass, safeText, titleCase,
    initials, clamp, formatNumber, percent, formatPercent, formatDate, formatDateTime, formatTime, timeAgo, debounce,
    sleep, randomId, deviceId, sha256, hashPin, constantTimeEqual, Auth, UI
  };
  window.Core = Helpers;
})();
