// 文本内联指令 → SSML
//   自闭合：[pause] [pause:500ms] [pause:1.5s] [pause:strong]
//   成对：  [emphasis(:level)]…[/emphasis]  [rate:slow]…[/rate]  [pitch:+10Hz]…[/pitch]
//           [volume:loud]…[/volume]  [style:cheerful(,1.5)]…[/style]  [say-as:digits]…[/say-as]  [sub:别名]…[/sub]
// 未知、取值非法或未闭合的标记一律按普通文本处理（会被朗读），不报错。

const PAUSE_MAX_MS = 5000;
const MARKER_RE = /\[(\/?)([a-z][a-z-]*)(?::([^\[\]\n]{1,64}))?\]/g;

// XML文本转义函数
export function escapeXmlText(text) {
    return text
        .replace(/&/g, '&amp;')   // 必须首先处理 &
        .replace(/</g, '&lt;')    // 处理 <
        .replace(/>/g, '&gt;')    // 处理 >
        .replace(/"/g, '&quot;')  // 处理 "
        .replace(/'/g, '&apos;'); // 处理 '
}

const attr = escapeXmlText;
const oneOf = (list) => (v) => list.includes(v);

function prosody(name, test) {
    return (v) => (v !== undefined && test(v)) ? [`<prosody ${name}="${attr(v)}">`, '</prosody>'] : null;
}

// 成对标记：返回 [开标签, 闭标签]，取值非法返回 null
const SPANS = {
    emphasis: (v) => v === undefined ? ['<emphasis>', '</emphasis>']
        : oneOf(['reduced', 'moderate', 'strong', 'x-strong'])(v) ? [`<emphasis level="${v}">`, '</emphasis>'] : null,
    rate: prosody('rate', (v) => /^(x-slow|slow|medium|fast|x-fast|default|[+-]?\d{1,3}%)$/.test(v)),
    pitch: prosody('pitch', (v) => /^(x-low|low|medium|high|x-high|default|[+-]?\d{1,3}(Hz|%|st))$/.test(v)),
    volume: prosody('volume', (v) => /^(silent|x-soft|soft|medium|loud|x-loud|default|[+-]?\d{1,3}(dB|%))$/.test(v)),
    style: (v) => {
        const m = v && v.match(/^([a-z][a-z-]{0,39})(?:,(\d(?:\.\d{1,2})?))?$/);
        if (!m) return null;
        const degree = m[2] !== undefined ? Math.min(2, Math.max(0.01, parseFloat(m[2]))) : null;
        return [`<mstts:express-as style="${m[1]}"${degree !== null ? ` styledegree="${degree}"` : ''}>`, '</mstts:express-as>'];
    },
    'say-as': (v) => oneOf(['characters', 'spell-out', 'cardinal', 'number', 'ordinal', 'digits', 'fraction', 'date', 'time', 'telephone', 'address'])(v)
        ? [`<say-as interpret-as="${v}">`, '</say-as>'] : null,
    sub: (v) => v !== undefined && v.trim() ? [`<sub alias="${attr(v.trim())}">`, '</sub>'] : null
};

function pauseTag(v) {
    if (v === undefined) return '<break strength="medium"/>';
    if (oneOf(['none', 'x-weak', 'weak', 'medium', 'strong', 'x-strong'])(v)) return `<break strength="${v}"/>`;
    const m = v.match(/^(\d+(?:\.\d+)?)(ms|s)$/);
    if (!m) return null;
    const ms = Math.round(parseFloat(m[1]) * (m[2] === 's' ? 1000 : 1));
    return `<break time="${Math.min(ms, PAUSE_MAX_MS)}ms"/>`;
}

// 识别文本中的有效指令：{ start, end, kind: 'self'|'open'|'close', tag }
// 成对标记必须严格嵌套（闭标签只匹配栈顶），否则视为普通文本
export function scanMarkers(text) {
    const found = [];
    const stack = [];
    for (const m of text.matchAll(MARKER_RE)) {
        const [raw, slash, name, value] = m;
        const token = { start: m.index, end: m.index + raw.length };
        if (!slash && name === 'pause') {
            const tag = pauseTag(value);
            if (tag) found.push({ ...token, kind: 'self', tag });
        } else if (!slash && SPANS[name]) {
            const tags = SPANS[name](value);
            if (tags) stack.push({ ...token, kind: 'open', name, tag: tags[0], closeTag: tags[1] });
        } else if (slash && SPANS[name] && value === undefined && stack.length && stack[stack.length - 1].name === name) {
            const open = stack.pop();
            found.push(open, { ...token, kind: 'close', tag: open.closeTag });
        }
    }
    return found.sort((a, b) => a.start - b.start);
}

// 把含指令的文本渲染为 SSML 片段（纯文本部分已转义）
export function renderMarkers(text) {
    let out = '';
    let pos = 0;
    for (const t of scanMarkers(text)) {
        out += escapeXmlText(text.slice(pos, t.start)) + t.tag;
        pos = t.end;
    }
    return out + escapeXmlText(text.slice(pos));
}

// 按中文句末标点/换行切句，句末标点（。！？）保留在句子末尾以免丢失语气；不会切开成对指令的内部
export function splitSentences(text) {
    const tokens = scanMarkers(text);
    const sentences = [];
    let depth = 0;
    let ti = 0;
    let start = 0;
    for (let i = 0; i < text.length; i++) {
        while (ti < tokens.length && tokens[ti].start === i) {
            const t = tokens[ti++];
            if (t.kind === 'open') depth++;
            else if (t.kind === 'close') depth--;
        }
        if (depth === 0 && /[。！？\n]/.test(text[i])) {
            sentences.push(text.slice(start, text[i] === '\n' ? i : i + 1));
            start = i + 1;
        }
    }
    sentences.push(text.slice(start));
    return sentences;
}
