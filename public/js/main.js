import { LANGS, initLang, setLang, getLang } from './i18n.js';
import { $, initTheme } from './ui.js';
import { initTts, useText } from './tts.js';
import { initTranscription } from './transcription.js';

// Mode tabs (WAI-ARIA tabs pattern: arrow keys move between tabs)
function initTabs() {
    const tabs = [...document.querySelectorAll('[role="tab"]')];
    const select = tab => {
        for (const t of tabs) {
            const on = t === tab;
            t.setAttribute('aria-selected', on);
            t.tabIndex = on ? 0 : -1;
            document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
        }
    };
    tabs.forEach((tab, i) => {
        tab.addEventListener('click', () => select(tab));
        tab.addEventListener('keydown', e => {
            const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
            if (!d) return;
            const next = tabs[(i + d + tabs.length) % tabs.length];
            select(next);
            next.focus();
        });
    });
    return id => select(document.getElementById(id));
}

function initLangPicker() {
    const sel = $('#langSelect');
    sel.replaceChildren(...LANGS.map(([code, name]) => new Option(name, code)));
    sel.value = getLang();
    sel.addEventListener('change', () => setLang(sel.value));
}

initTheme();
const selectTab = initTabs();
initTts();
initTranscription({
    onReadAloud: text => { selectTab('tab-tts'); useText(text); }
});
initLang();
initLangPicker();
