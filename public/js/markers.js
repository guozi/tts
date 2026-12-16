// Directive cheat sheet dialog. Clicking an example inserts it at the textarea cursor.
import { t, onLangChange } from './i18n.js';
import { $, toast } from './ui.js';

const SECTIONS = [
    ['marker.sec.pause', [
        ['[pause:500ms]', 'marker.pause.ms'], ['[pause:1.5s]', 'marker.pause.s'],
        ['[pause:strong]', 'marker.pause.strength'], ['[pause]', 'marker.pause.default']
    ]],
    ['marker.sec.emphasis', [['[emphasis:strong]…[/emphasis]', 'marker.emphasis']]],
    ['marker.sec.prosody', [
        ['[rate:slow]…[/rate]', 'marker.rate'], ['[pitch:+10Hz]…[/pitch]', 'marker.pitch'], ['[volume:loud]…[/volume]', 'marker.volume']
    ]],
    ['marker.sec.style', [['[style:cheerful]…[/style]', 'marker.style'], ['[style:sad,1.5]…[/style]', 'marker.styleDegree']]],
    ['marker.sec.sayas', [
        ['[say-as:digits]2024[/say-as]', 'marker.digits'], ['[say-as:telephone]13800138000[/say-as]', 'marker.tel'],
        ['[say-as:date]2024-01-01[/say-as]', 'marker.date'], ['[say-as:characters]ABC[/say-as]', 'marker.chars']
    ]],
    ['marker.sec.sub', [['[sub:北京]bj[/sub]', 'marker.sub']]],
    ['marker.example', [['大家好[pause:500ms]今天要讲[emphasis:strong]三件事[/emphasis]，[rate:slow]请仔细听[/rate]。', null]]]
];

function insertAtCursor(textarea, snippet) {
    const { selectionStart: s, selectionEnd: e, value } = textarea;
    const selected = value.slice(s, e);
    // Paired markers wrap the current selection, otherwise the "…" placeholder is kept
    const text = selected && snippet.includes('…') ? snippet.replace('…', selected) : snippet;
    textarea.value = value.slice(0, s) + text + value.slice(e);
    const caret = s + text.length;
    textarea.setSelectionRange(caret, caret);
}

function render(textarea, onInsert, dialog) {
    $('#markerSections').replaceChildren(...SECTIONS.map(([title, rows]) => {
        const sec = document.createElement('section');
        sec.className = 'marker-section';
        const h = document.createElement('h3');
        h.textContent = t(title);
        sec.append(h);
        for (const [code, desc] of rows) {
            const row = document.createElement('div');
            row.className = 'marker-row';
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'marker-code';
            btn.textContent = code;
            btn.addEventListener('click', () => {
                dialog.close();
                textarea.focus();
                insertAtCursor(textarea, code);
                onInsert();
                toast(t('marker.inserted'));
            });
            row.append(btn);
            if (desc) {
                const d = document.createElement('span');
                d.className = 'marker-desc';
                d.textContent = t(desc);
                row.append(d);
            } else {
                row.classList.add('example');
                row.style.gridTemplateColumns = '1fr';
            }
            sec.append(row);
        }
        return sec;
    }));
}

export function initMarkerHelp(textarea, onInsert) {
    const dialog = $('#markerDialog');
    render(textarea, onInsert, dialog);
    onLangChange(() => render(textarea, onInsert, dialog));
    $('#markerHelpBtn').addEventListener('click', () => dialog.showModal());
    $('#markerClose').addEventListener('click', () => dialog.close());
    // Click on backdrop closes
    dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
}
