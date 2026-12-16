// Audio player with a decoded waveform (played portion in accent colour). Click/drag/arrow keys to seek.
import { t } from './i18n.js';
import { $ } from './ui.js';

const BARS = 96;
let peaks = null;

const audio = () => $('#audio');
const canvas = () => $('#waveCanvas');

function fmt(sec) {
    if (!isFinite(sec)) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return m + ':' + String(s).padStart(2, '0');
}

async function computePeaks(blob) {
    try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        const ctx = new Ctx();
        const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
        ctx.close();
        const data = buf.getChannelData(0);
        const step = Math.floor(data.length / BARS) || 1;
        const out = [];
        for (let i = 0; i < BARS; i++) {
            let max = 0;
            for (let j = i * step, end = Math.min(j + step, data.length); j < end; j++) {
                const v = Math.abs(data[j]);
                if (v > max) max = v;
            }
            out.push(max);
        }
        const top = Math.max(...out) || 1;
        return out.map(v => Math.max(0.06, v / top));
    } catch {
        // Decoding unsupported: fall back to a flat bar so seeking still works
        return new Array(BARS).fill(0.3);
    }
}

function draw() {
    const c = canvas();
    if (!c || !peaks) return;
    const dpr = window.devicePixelRatio || 1;
    const w = c.clientWidth;
    const h = c.clientHeight;
    if (!w) return;
    c.width = w * dpr;
    c.height = h * dpr;
    const ctx = c.getContext('2d');
    ctx.scale(dpr, dpr);
    const styles = getComputedStyle(document.documentElement);
    const played = styles.getPropertyValue('--primary').trim();
    const idle = styles.getPropertyValue('--wave-idle').trim();
    const a = audio();
    const progress = isFinite(a.duration) && a.duration ? a.currentTime / a.duration : 0;
    const gap = 2;
    const barW = Math.max(1, (w - gap * (BARS - 1)) / BARS);
    for (let i = 0; i < BARS; i++) {
        const bh = Math.max(3, peaks[i] * (h - 4));
        const x = i * (barW + gap);
        ctx.fillStyle = (i + 0.5) / BARS <= progress ? played : idle;
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(x, (h - bh) / 2, barW, bh, barW / 2) : ctx.rect(x, (h - bh) / 2, barW, bh);
        ctx.fill();
    }
}

function update() {
    const a = audio();
    const wave = $('#wave');
    const pct = isFinite(a.duration) && a.duration ? Math.round((a.currentTime / a.duration) * 100) : 0;
    wave.setAttribute('aria-valuenow', pct);
    wave.setAttribute('aria-valuetext', fmt(a.currentTime) + ' / ' + fmt(a.duration));
    $('#playTime').textContent = a.paused || !a.currentTime ? fmt(a.duration) : fmt(a.currentTime);
    draw();
}

function setPlayingUi() {
    const playing = !audio().paused;
    const btn = $('#playBtn');
    btn.classList.toggle('playing', playing);
    btn.dataset.i18nLabel = playing ? 'player.pause' : 'player.play';
    btn.setAttribute('aria-label', t(btn.dataset.i18nLabel));
}

export function initPlayer() {
    const a = audio();
    const wave = $('#wave');
    let raf = 0;
    const tick = () => { update(); raf = requestAnimationFrame(tick); };

    $('#playBtn').addEventListener('click', () => (a.paused ? a.play() : a.pause()));
    a.addEventListener('play', () => { setPlayingUi(); cancelAnimationFrame(raf); tick(); });
    a.addEventListener('pause', () => { setPlayingUi(); cancelAnimationFrame(raf); update(); });
    a.addEventListener('ended', () => { setPlayingUi(); cancelAnimationFrame(raf); update(); });
    a.addEventListener('loadedmetadata', update);

    const seekTo = clientX => {
        const r = wave.getBoundingClientRect();
        if (isFinite(a.duration) && a.duration) a.currentTime = Math.min(1, Math.max(0, (clientX - r.left) / r.width)) * a.duration;
        update();
    };
    wave.addEventListener('pointerdown', e => {
        wave.setPointerCapture(e.pointerId);
        seekTo(e.clientX);
        const move = ev => seekTo(ev.clientX);
        wave.addEventListener('pointermove', move);
        wave.addEventListener('pointerup', () => wave.removeEventListener('pointermove', move), { once: true });
    });
    wave.addEventListener('keydown', e => {
        if (!isFinite(a.duration) || !a.duration) return;
        const step = { ArrowLeft: -5, ArrowRight: 5, Home: -Infinity, End: Infinity }[e.key];
        if (step === undefined) return;
        e.preventDefault();
        a.currentTime = Math.min(a.duration, Math.max(0, a.currentTime + step));
        update();
    });

    new ResizeObserver(draw).observe(wave);
    document.addEventListener('themechange', () => requestAnimationFrame(draw));
}

// Play an MP3 response while it is still downloading (MediaSource), then resolve with the full Blob.
// Browsers without MSE support for audio/mpeg (e.g. iOS Safari) just download it fully first.
export async function playStream(response, onFirstChunk = () => {}) {
    const a = audio();
    const reader = response.body.getReader();
    const parts = [];
    const MS = window.MediaSource;

    if (!MS || !MS.isTypeSupported('audio/mpeg')) {
        for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            if (!parts.length) onFirstChunk();
            parts.push(value);
        }
        return new Blob(parts, { type: 'audio/mpeg' });
    }

    const ms = new MS();
    a.pause();
    a.src = URL.createObjectURL(ms);
    await new Promise(resolve => ms.addEventListener('sourceopen', resolve, { once: true }));
    const sb = ms.addSourceBuffer('audio/mpeg');
    const append = buf => new Promise((resolve, reject) => {
        sb.addEventListener('updateend', resolve, { once: true });
        sb.addEventListener('error', reject, { once: true });
        sb.appendBuffer(buf);
    });

    try {
        for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            parts.push(value);
            await append(value);
            if (parts.length === 1) {
                // Placeholder waveform until the full audio can be decoded
                peaks = new Array(BARS).fill(0.15);
                $('#ttsPlayer').hidden = false;
                onFirstChunk();
                a.play().catch(() => {});
            }
            update();
        }
        if (ms.readyState === 'open') ms.endOfStream();
    } catch (err) {
        if (ms.readyState === 'open') ms.endOfStream('network');
        throw err;
    }
    return new Blob(parts, { type: 'audio/mpeg' });
}

// After streaming finishes: point the download link at the full file and draw the real waveform,
// without interrupting playback.
export async function finishStream(url, blob) {
    $('#downloadBtn').href = url;
    $('#ttsPlayer').hidden = false;
    peaks = await computePeaks(blob);
    update();
    return peaks;
}

// Load a blob into the player. `peaksCache` lets history items reuse computed peaks.
export async function load(url, blob, cached) {
    const a = audio();
    a.pause();
    a.src = url;
    $('#downloadBtn').href = url;
    $('#ttsPlayer').hidden = false;
    peaks = cached || await computePeaks(blob);
    update();
    return peaks;
}

export function play() { audio().play().catch(() => {}); }
