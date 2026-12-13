import { icon, esc, h } from './util.js';

const toastRoot = () => document.getElementById('toasts');
const modalRoot = () => document.getElementById('modal-root');

let toastCount = 0;

export function toast(options = {}) {
  const root = toastRoot();
  if (!root) return;
  const type = options.type || 'info';
  const el = h(`
    <div class="toast toast-${esc(type)}" role="status">
      <div class="toast-icon">${icon(options.icon || 'sparkles', 20)}</div>
      <div class="toast-copy">
        ${options.title ? `<strong>${esc(options.title)}</strong>` : ''}
        <span>${esc(options.message || '')}</span>
        ${options.action ? `<button class="toast-action" type="button">${esc(options.action.label)}</button>` : ''}
      </div>
      <button class="toast-close" aria-label="Dismiss">${icon('x', 16)}</button>
      <div class="toast-timer" style="animation-duration:${options.timeout || 5200}ms"></div>
    </div>
  `);
  const remove = () => {
    if (!el.isConnected) return;
    el.classList.add('toast-out');
    setTimeout(() => el.remove(), 220);
  };
  const timeout = options.timeout || 5200;
  const timer = setTimeout(remove, timeout);
  el.querySelector('.toast-close').addEventListener('click', () => {
    clearTimeout(timer);
    remove();
  });
  const actionBtn = el.querySelector('.toast-action');
  if (actionBtn && options.action) {
    actionBtn.addEventListener('click', () => {
      clearTimeout(timer);
      remove();
      if (options.action.href) {
        location.hash = options.action.href.replace(/^#/, '');
      } else if (typeof options.action.onClick === 'function') {
        options.action.onClick();
      }
    });
  }
  root.appendChild(el);
  toastCount += 1;
  while (root.children.length > 4) {
    clearTimeout(timer);
    root.firstElementChild?.remove();
  }
  if (options.sound !== false) {
    import('./sound.js').then(({ sound }) => sound.play(type === 'error' ? 'error' : type === 'success' ? 'notify' : 'message')).catch(() => {});
  }
  return { remove, el };
}

export function notifyError(err, fallback = 'Something went wrong.') {
  const message = err?.message || (typeof err === 'string' ? err : fallback);
  toast({ type: 'error', title: 'Oops', message, icon: 'x' });
}

export function notifySuccess(title, message, iconName = 'check') {
  toast({ type: 'success', title, message, icon: iconName });
}

const stack = [];

export function showModal(options = {}) {
  const root = modalRoot();
  if (!root) return null;
  const size = options.size || 'md';
  const overlay = h(`
    <div class="modal-overlay ${options.className || ''}" role="dialog" aria-modal="true">
      <div class="modal-card modal-${esc(size)}">
        ${
          options.title !== false
            ? `<header class="modal-head">
                <div>
                  <h2>${esc(options.title || '')}</h2>
                  ${options.subtitle ? `<p>${esc(options.subtitle)}</p>` : ''}
                </div>
                ${options.dismissible === false ? '' : `<button class="icon-btn modal-close" aria-label="Close">${icon('x', 18)}</button>`}
              </header>`
            : ''
        }
        <div class="modal-body"></div>
      </div>
    </div>
  `);
  const body = overlay.querySelector('.modal-body');
  if (options.content instanceof Node) body.appendChild(options.content);
  else body.innerHTML = options.content || '';

  const close = (reason = 'close') => {
    if (!overlay.isConnected) return;
    overlay.classList.add('modal-out');
    setTimeout(() => overlay.remove(), 170);
    const idx = stack.findIndex((m) => m.overlay === overlay);
    if (idx >= 0) stack.splice(idx, 1);
    document.removeEventListener('keydown', onKey);
    setTimeout(() => {
      try {
        options.onClose?.(reason);
      } catch (err) {
        console.error(err);
      }
    }, 0);
  };
  const onKey = (e) => {
    if (e.key === 'Escape' && options.dismissible !== false && stack[stack.length - 1]?.overlay === overlay) {
      e.preventDefault();
      close('escape');
    }
  };
  overlay.querySelector('.modal-close')?.addEventListener('click', () => close('button'));
  if (options.dismissible !== false) {
    overlay.addEventListener('mousedown', (e) => {
      if (e.target === overlay) close('backdrop');
    });
  }
  document.addEventListener('keydown', onKey);
  root.appendChild(overlay);
  stack.push({ overlay, close });
  requestAnimationFrame(() => overlay.classList.add('modal-in'));
  setTimeout(() => overlay.querySelector('button, input, a')?.focus(), 60);
  try {
    options.onMount?.({ root: overlay, body, close });
  } catch (err) {
    console.error(err);
  }
  return { overlay, body, close };
}

export function closeTopModal() {
  const top = stack[stack.length - 1];
  if (top) top.close('stack');
}

export function confirmModal(options = {}) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      modal?.close('choice');
      resolve(value);
    };
    const modal = showModal({
      title: options.title || 'Are you sure?',
      subtitle: options.subtitle || '',
      size: 'sm',
      content: `
        <div class="confirm-copy">${esc(options.message || '')}</div>
        <div class="modal-actions">
          <button class="btn ghost" data-choice="cancel">${esc(options.cancelLabel || 'Cancel')}</button>
          <button class="btn ${options.danger ? 'danger' : 'primary'}" data-choice="confirm">${esc(options.confirmLabel || 'Confirm')}</button>
        </div>
      `,
      onMount: ({ body }) => {
        body.querySelector('[data-choice="cancel"]').addEventListener('click', () => finish(false));
        body.querySelector('[data-choice="confirm"]').addEventListener('click', () => finish(true));
      },
      onClose: () => {
        if (!settled) {
          settled = true;
          resolve(false);
        }
      }
    });
  });
}

export function promptModal(options = {}) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      modal?.close('submit');
      resolve(value);
    };
    const modal = showModal({
      title: options.title || 'Enter a value',
      subtitle: options.subtitle || '',
      size: 'sm',
      content: `
        <form class="prompt-form">
          <label>${esc(options.label || '')}
            <input class="input" name="value" type="${esc(options.type || 'text')}" placeholder="${esc(options.placeholder || '')}" value="${esc(options.value || '')}" autocomplete="off" ${options.maxlength ? `maxlength="${options.maxlength}"` : ''} />
          </label>
          <div class="modal-actions">
            <button class="btn ghost" type="button" data-cancel>${esc(options.cancelLabel || 'Cancel')}</button>
            <button class="btn primary" type="submit">${esc(options.submitLabel || 'Continue')}</button>
          </div>
        </form>
      `,
      onMount: ({ body }) => {
        const form = body.querySelector('form');
        const input = body.querySelector('input');
        body.querySelector('[data-cancel]').addEventListener('click', () => finish(null));
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          const value = input.value.trim();
          if (options.required && !value) {
            input.classList.add('shake');
            setTimeout(() => input.classList.remove('shake'), 400);
            return;
          }
          finish(value);
        });
        setTimeout(() => input.focus(), 80);
      },
      onClose: () => {
        if (!settled) {
          settled = true;
          resolve(null);
        }
      }
    });
  });
}

export function emptyState({ iconName = 'sparkles', title = 'Nothing here yet', text = '', action = '' } = {}) {
  return `<div class="empty-state">
    <div class="empty-icon">${icon(iconName, 30)}</div>
    <h3>${esc(title)}</h3>
    ${text ? `<p>${esc(text)}</p>` : ''}
    ${action || ''}
  </div>`;
}

export function loadingState(text = 'Loading…') {
  return `<div class="loading-state"><span class="spinner"></span><span>${esc(text)}</span></div>`;
}

export function typingDots() {
  return '<span class="typing"><i></i><i></i><i></i></span>';
}

export function setButtonLoading(button, loading, label) {
  if (!button) return;
  if (loading) {
    button.dataset.original = button.innerHTML;
    button.disabled = true;
    button.innerHTML = `<span class="spinner spinner-sm"></span>${label ? `<span>${esc(label)}</span>` : ''}`;
  } else {
    button.disabled = false;
    if (button.dataset.original) button.innerHTML = button.dataset.original;
    delete button.dataset.original;
  }
}

export function progressBar(percent, className = '') {
  return `<div class="progress ${className}"><span style="width:${Math.max(0, Math.min(100, percent))}%"></span></div>`;
}
