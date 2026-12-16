import { t, onLangChange } from './i18n.js';
import { $, toast, describeError, setBusy, fileDrop, formatSize } from './ui.js';
import { VOICE_GROUPS, SPEED, PITCH, STYLES, DEFAULTS, estimateChunks, MAX_CHUNKS, SSML_MAX_BYTES, SSML_EXAMPLE, TXT_MAX_BYTES } from './options.js';
import * as api from './api.js';
import * as player from './player.js';
import { initMarkerHelp } from './markers.js';

const MAX_HISTORY = 8;
const history = [];   // { url, peaks, text, meta }
let source = 'text';
let txt;

const icon = id => '<svg class="i"><use href="#i-' + id + '"/></svg>';

/* ---------- Voice & style selects ---------- */
function voiceLabel([, name, gender, extra], lang) {
    const g = t('gender.' + gender);
    if (lang === 'zh') return name + ' (' + g + '·' + t('trait.' + extra) + ')';
    return name + ' (' + g + (extra ? ', ' + extra : '') + ')';
}

function fillSelects() {
    const voice = $('#voice');
    const style = $('#style');
    const prevVoice = voice.value || DEFAULTS.voice;
    const prevStyle = style.value || DEFAULTS.style;

    voice.replaceChildren(...VOICE_GROUPS.map(({ lang, voices }) => {
        const og = document.createElement('optgroup');
        og.label = t('vlang.' + lang) + ' (' + voices.length + ')';
        for (const v of voices) og.append(new Option(voiceLabel(v, lang), v[0]));
        return og;
    }));
    style.replaceChildren(...STYLES.map(s => new Option(t('style.' + s), s)));
    voice.value = prevVoice;
    style.value = prevStyle;
    updateStyleNote();
}

function updateStyleNote() {
    $('#styleNote').hidden = $('#voice').value.startsWith('zh-') || $('#style').value === 'general';
}

function selectedVoiceName() {
    const v = $('#voice');
    return v.options[v.selectedIndex]?.text.replace(/\s*\(.*$/, '') || '';
}

/* ---------- Speed / pitch: presets + slider ---------- */
const fmtSpeed = v => Number(v).toFixed(2) + 'x';
const fmtPitch = v => (v >= 0 ? '+' : '') + Math.round(v) + 'Hz';
const fmtPitchPreset = v => (v > 0 ? '+' : '') + v + 'Hz';

function initRange(id, cfg, fmt, presetFmt) {
    const input = $('#' + id);
    const out = $('#' + id + 'Value');
    const presets = $('#' + id + 'Presets');
    Object.assign(input, { min: cfg.min, max: cfg.max, step: cfg.step });
    input.value = DEFAULTS[id];

    presets.replaceChildren(...cfg.presets.map(v => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'preset-btn';
        b.dataset.value = v;
        b.textContent = presetFmt(v);
        b.addEventListener('click', () => { input.value = v; sync(); });
        return b;
    }));

    function sync() {
        const v = parseFloat(input.value);
        out.textContent = fmt(v);
        input.style.setProperty('--pct', ((v - cfg.min) / (cfg.max - cfg.min)) * 100 + '%');
        input.setAttribute('aria-valuetext', fmt(v));
        for (const b of presets.children) b.setAttribute('aria-pressed', Math.abs(parseFloat(b.dataset.value) - v) < 1e-6);
    }
    input.addEventListener('input', sync);
    sync();
}

/* ---------- Input source: text / file / ssml ---------- */
function setSource(value) {
    source = value;
    $('#textSource').hidden = value !== 'text';
    $('#fileSource').hidden = value !== 'file';
    $('#ssmlSource').hidden = value !== 'ssml';
    $('#params').disabled = value === 'ssml';
}

function updateCount() {
    const n = $('#ttsText').value.trim().length;
    const el = $('#ttsCount');
    if (!n) { el.textContent = ''; return; }
    const chunks = estimateChunks(n);
    el.classList.toggle('over', chunks > MAX_CHUNKS);
    if (chunks > MAX_CHUNKS) el.textContent = t('tts.overLimit');
    else el.textContent = t('tts.count', { n }) + (chunks > 1 ? ' · ' + t('tts.segments', { c: chunks }) : '');
}

function ssmlBytes() { return new TextEncoder().encode($('#ssmlText').value).length; }

function updateSsmlCount() {
    const n = ssmlBytes();
    const el = $('#ssmlCount');
    el.textContent = n ? t('ssml.size', { n }) : '';
    el.classList.toggle('over', n > SSML_MAX_BYTES);
}

/* ---------- History ---------- */
function renderHistory(activeUrl) {
    $('#history').hidden = history.length < 2;
    $('#historyList').replaceChildren(...history.map((item, i) => {
        const li = document.createElement('li');
        li.classList.toggle('current', item.url === activeUrl);

        const play = document.createElement('button');
        play.type = 'button';
        play.className = 'icon-btn';
        play.setAttribute('aria-label', t('history.play') + ': ' + item.text);
        play.innerHTML = icon('play');
        play.addEventListener('click', async () => {
            await player.load(item.url, null, item.peaks);
            player.play();
            renderHistory(item.url);
        });

        const body = document.createElement('div');
        body.className = 'history-text';
        body.textContent = item.text;
        const meta = document.createElement('span');
        meta.className = 'history-meta';
        meta.textContent = item.meta;
        body.append(meta);

        const dl = document.createElement('a');
        dl.className = 'icon-btn';
        dl.href = item.url;
        dl.download = 'speech-' + (history.length - i) + '.mp3';
        dl.setAttribute('aria-label', t('tts.download'));
        dl.innerHTML = icon('download');

        li.append(play, body, dl);
        return li;
    }));
}

/* ---------- Submit ---------- */
async function submit(e) {
    e.preventDefault();
    const btn = $('#ttsSubmit');
    if (btn.disabled) return;

    const params = { voice: $('#voice').value, speed: $('#speed').value, pitch: $('#pitch').value, style: $('#style').value };
    const text = $('#ttsText').value;
    const ssml = $('#ssmlText').value;
    const file = txt.get();

    if (source === 'text' && !text.trim()) { toast(t('err.emptyText'), 'error'); $('#ttsText').focus(); return; }
    if (source === 'file' && !file) { toast(t('err.noTxt'), 'error'); return; }
    if (source === 'ssml' && !ssml.trim()) { toast(t('err.emptySsml'), 'error'); $('#ssmlText').focus(); return; }
    if (source === 'ssml' && ssmlBytes() > SSML_MAX_BYTES) { toast(t('err.ssmlSize'), 'error'); return; }

    const status = $('#ttsStatus');
    $('#ttsResult').hidden = false;
    status.className = 'status';
    if (source === 'text' && text.length > 3000) status.textContent = t('tts.loadingLong', { n: text.length });
    else if (source === 'file') status.textContent = t('tts.loadingFile', { name: file.name, size: formatSize(file.size) });
    else status.textContent = t('tts.loading');
    setBusy(btn, true, 'tts.generating', 'tts.generate');

    try {
        let response;
        if (source === 'text') {
            response = await api.speech({ input: text, voice: params.voice, speed: parseFloat(params.speed), pitch: params.pitch, style: params.style });
        } else if (source === 'ssml') {
            response = await api.speech({ ssml });
        } else {
            const fd = new FormData();
            fd.append('file', file);
            for (const [k, v] of Object.entries(params)) fd.append(k, v);
            response = await api.speech(fd);
        }
        // Long text arrives segment by segment: start playing as soon as the first one lands
        const blob = await player.playStream(response, () => { status.textContent = t('tts.streaming'); });
        const url = URL.createObjectURL(blob);
        status.textContent = '';
        const peaks = await player.finishStream(url, blob);

        let label, meta;
        if (source === 'ssml') {
            label = ssml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() || 'SSML';
            meta = 'SSML · ' + formatSize(ssmlBytes());
        } else if (source === 'file') {
            label = file.name;
            meta = selectedVoiceName() + ' · ' + formatSize(file.size);
        } else {
            label = text.trim();
            meta = selectedVoiceName() + ' · ' + t('history.chars', { n: label.length });
        }
        history.unshift({ url, peaks, text: label.slice(0, 80), meta });
        while (history.length > MAX_HISTORY) URL.revokeObjectURL(history.pop().url);
        renderHistory(url);

        toast(t('done.tts'));
        $('#playBtn').focus();
    } catch (err) {
        status.className = 'status error';
        status.textContent = describeError(err.message, 'err.ttsFailed');
    } finally {
        setBusy(btn, false, 'tts.generating', 'tts.generate');
    }
}

export function initTts() {
    fillSelects();
    initRange('speed', SPEED, fmtSpeed, v => (Number.isInteger(v) ? v.toFixed(1) : String(v)) + 'x');
    initRange('pitch', PITCH, fmtPitch, fmtPitchPreset);
    onLangChange(() => { fillSelects(); updateCount(); updateSsmlCount(); renderHistory($('#audio').src); });

    $('#voice').addEventListener('change', updateStyleNote);
    $('#style').addEventListener('change', updateStyleNote);
    document.querySelectorAll('input[name="ttsSource"]').forEach(r => r.addEventListener('change', () => setSource(r.value)));

    txt = fileDrop({
        zone: $('#txtDrop'), input: $('#txtInput'), chip: $('#txtChip'),
        validate: f => {
            if (!f.type.includes('text/') && !f.name.toLowerCase().endsWith('.txt')) return 'err.txtType';
            if (f.size > TXT_MAX_BYTES) return 'err.txtSize';
            return null;
        }
    });

    $('#ttsText').addEventListener('input', updateCount);
    $('#ssmlText').addEventListener('input', updateSsmlCount);
    $('#ssmlExampleBtn').addEventListener('click', () => {
        $('#ssmlText').value = SSML_EXAMPLE;
        updateSsmlCount();
        $('#ssmlText').focus();
    });

    $('#ttsForm').addEventListener('submit', submit);
    $('#ttsForm').addEventListener('keydown', e => {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); $('#ttsForm').requestSubmit(); }
    });

    initMarkerHelp($('#ttsText'), updateCount);
    player.initPlayer();
}

// Used by the transcription panel's "Read this aloud" button
export function useText(text) {
    document.querySelector('input[name="ttsSource"][value="text"]').checked = true;
    setSource('text');
    $('#ttsText').value = text;
    updateCount();
    $('#ttsText').focus();
}
