import { t } from './i18n.js';
import { $, toast, describeError, setBusy, fileDrop, formatSize } from './ui.js';
import { AUDIO_MAX_BYTES, AUDIO_EXT, AUDIO_TYPES } from './options.js';
import * as api from './api.js';

let audio;

// Buttons contain an icon + a label <span>; only the label changes
function setLabel(btn, key) {
    const label = btn.querySelector('span');
    label.dataset.i18n = key;
    label.textContent = t(key);
}

async function submit(e) {
    e.preventDefault();
    const btn = $('#sttSubmit');
    if (btn.disabled) return;

    const file = audio.get();
    const custom = document.querySelector('input[name="tokenOption"]:checked').value === 'custom';
    const token = $('#tokenInput').value.trim();

    if (!file) { toast(t('err.noAudio'), 'error'); $('#audioDrop').focus(); return; }
    if (custom && !token) { toast(t('err.noToken'), 'error'); $('#tokenInput').focus(); return; }

    const status = $('#sttStatus');
    $('#sttResult').hidden = false;
    $('#sttOutput').hidden = true;
    status.className = 'status';
    status.textContent = t('stt.loading', { name: file.name, size: formatSize(file.size) });
    setBusy(btn, true, 'stt.submitting', 'stt.submit');

    try {
        const fd = new FormData();
        fd.append('file', file);
        if (custom) fd.append('token', token);
        const result = await api.transcribe(fd);

        const out = $('#sttText');
        out.value = result.text || '';
        out.readOnly = true;
        setLabel($('#editBtn'), 'stt.edit');
        status.textContent = '';
        $('#sttOutput').hidden = false;
        toast(t('done.stt'));
    } catch (err) {
        status.className = 'status error';
        status.textContent = describeError(err.message, 'err.sttFailed');
    } finally {
        setBusy(btn, false, 'stt.submitting', 'stt.submit');
    }
}

async function copy() {
    const text = $('#sttText').value;
    try {
        await navigator.clipboard.writeText(text);
    } catch {
        // Fallback for non-secure contexts
        $('#sttText').select();
        if (!document.execCommand('copy')) { toast(t('err.copy'), 'error'); return; }
    }
    const btn = $('#copyBtn');
    setLabel(btn, 'stt.copied');
    toast(t('stt.copied'));
    setTimeout(() => setLabel(btn, 'stt.copy'), 2000);
}

function toggleEdit() {
    const out = $('#sttText');
    out.readOnly = !out.readOnly;
    setLabel($('#editBtn'), out.readOnly ? 'stt.edit' : 'stt.save');
    if (!out.readOnly) out.focus();
}

export function initTranscription({ onReadAloud }) {
    audio = fileDrop({
        zone: $('#audioDrop'), input: $('#audioInput'), chip: $('#audioChip'),
        validate: f => {
            const ok = AUDIO_TYPES.some(type => f.type.includes(type)) || AUDIO_EXT.test(f.name);
            if (!ok) return 'err.audioType';
            if (f.size > AUDIO_MAX_BYTES) return 'err.audioSize';
            return null;
        }
    });

    document.querySelectorAll('input[name="tokenOption"]').forEach(r => r.addEventListener('change', () => {
        const custom = r.value === 'custom';
        $('#tokenInput').hidden = !custom;
        if (custom) $('#tokenInput').focus();
        else $('#tokenInput').value = '';
    }));

    $('#sttForm').addEventListener('submit', submit);
    $('#copyBtn').addEventListener('click', copy);
    $('#editBtn').addEventListener('click', toggleEdit);
    $('#toTtsBtn').addEventListener('click', () => {
        const text = $('#sttText').value;
        if (!text.trim()) { toast(t('err.emptyResult'), 'error'); return; }
        onReadAloud(text);
    });
}
