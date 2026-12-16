import { t } from './i18n.js';

export const $ = (sel, root = document) => root.querySelector(sel);

export function formatSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / 1024 / 1024).toFixed(1) + ' MB';
}

export function toast(message, type = 'info') {
    const el = document.createElement('div');
    el.className = 'toast' + (type === 'error' ? ' error' : '');
    el.textContent = message;
    $('#toasts').append(el);
    setTimeout(() => el.remove(), type === 'error' ? 5000 : 2800);
}

// Map raw backend messages to friendlier, translated hints where we recognise them
export function describeError(message, failKey) {
    if (message.includes('Too many subrequests')) return t('err.subrequests');
    if (message.includes('频率') || message.includes('429')) return t('err.rate');
    return t(failKey, { msg: message });
}

// Toggle a submit button's busy state; label key is re-applied on language change via data-i18n
export function setBusy(button, busy, busyKey, idleKey) {
    const label = button.querySelector('.btn-label');
    button.disabled = busy;
    button.classList.toggle('busy', busy);
    label.dataset.i18n = busy ? busyKey : idleKey;
    label.textContent = t(label.dataset.i18n);
}

/**
 * Wire a dropzone + hidden file input + chip. `validate(file)` returns an i18n error key or null.
 * Returns { get(), clear() }.
 */
export function fileDrop({ zone, input, chip, validate, onChange = () => {} }) {
    let file = null;

    function set(f) {
        const err = validate(f);
        if (err) { toast(t(err), 'error'); return; }
        file = f;
        $('.file-chip-name', chip).textContent = f.name;
        $('.file-chip-size', chip).textContent = formatSize(f.size);
        zone.hidden = true;
        chip.hidden = false;
        onChange(file);
    }

    function clear() {
        file = null;
        input.value = '';
        chip.hidden = true;
        zone.hidden = false;
        onChange(null);
    }

    zone.addEventListener('click', () => input.click());
    zone.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); }
    });
    input.addEventListener('change', () => { if (input.files[0]) set(input.files[0]); });
    zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('dragover'); });
    zone.addEventListener('dragleave', () => zone.classList.remove('dragover'));
    zone.addEventListener('drop', e => {
        e.preventDefault();
        zone.classList.remove('dragover');
        if (e.dataTransfer.files[0]) set(e.dataTransfer.files[0]);
    });
    $('button', chip).addEventListener('click', () => { clear(); zone.focus(); });

    return { get: () => file, clear };
}

// Theme: follows the system until the user picks one explicitly
export function initTheme() {
    const btn = $('#themeToggle');
    btn.addEventListener('click', () => {
        const root = document.documentElement;
        const isDark = root.dataset.theme
            ? root.dataset.theme === 'dark'
            : matchMedia('(prefers-color-scheme: dark)').matches;
        root.dataset.theme = isDark ? 'light' : 'dark';
        try { localStorage.setItem('voicecraft-theme', root.dataset.theme); } catch {}
        document.dispatchEvent(new Event('themechange'));
    });
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => document.dispatchEvent(new Event('themechange')));
}
