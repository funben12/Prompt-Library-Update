/* Rewrite workspace [PRO].
   One screen for the four jobs that used to be separate tools: Shorten (was Prompt Simplifier), Change tone (was Tone & Style Rewriter),
   Translate (was Prompt Translator) and Adapt for an AI (was Model Adapter). Same prompts to the AI, same options, same save format.
   Self contained: builds #rewriteWorkspace, sends one prompt per run through window.PLBridge.callAI, saves through window.PL_libraryBridge.
   Keeps only its last choices in localStorage (pl.rewrite.v1). No schema change.
   Exposes window.openRewriteWorkspace(mode), window.PL_closeRewrite, window.PL_rewrite (hint, guess, modes), window.__rw (tests).
   The old opener names (openAdapterWorkspace, openSimplifyWorkspace, openToneWorkspace, openTranslateWorkspace) still work and open the matching mode. */
(function () {
    'use strict';

    const ROOT_ID = 'rewriteWorkspace';
    const KEY = 'pl.rewrite.v1';
    const MODE_ORDER = ['shorten', 'tone', 'translate', 'adapt'];

    const $ = (sel, el) => (el || document).querySelector(sel);
    const $$ = (sel, el) => Array.from((el || document).querySelectorAll(sel));
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const ms = (name, cls) => '<span class="material-symbols-outlined' + (cls ? ' ' + cls : '') + '" aria-hidden="true">' + name + '</span>';
    const toast = (msg, kind) => { if (window.PL_toast) window.PL_toast(msg, kind || 'info'); };
    const words = t => (String(t || '').trim().match(/\S+/g) || []).length;
    const fmt = n => Number(n || 0).toLocaleString('en-GB');

    /* ---------- the four jobs, copied word for word from the retired tools ---------- */
    const MA_PROVIDER_LABELS = {
        openai: 'OpenAI',
        anthropic: 'Anthropic',
        gemini: 'Gemini',
        openrouter: 'Open Router',
        mistral: 'Mistral',
        groq: 'Groq',
        deepseek: 'DeepSeek',
        xai: 'xAI (Grok)',
        cohere: 'Cohere',
        perplexity: 'Perplexity',
        azure_openai: 'Azure OpenAI',
        meta_llama: 'Meta (Llama)',
        amazon_bedrock: 'Amazon Bedrock',
        together_ai: 'Together AI',
        fireworks_ai: 'Fireworks AI'
    };

    const MA_PROVIDER_GUIDANCE = {
        openai: 'OpenAI models respond best to clear system/user role separation, explicit step-by-step instructions, and delimiter-fenced sections (e.g. triple quotes or markdown headers) separating context from task.',
        anthropic: 'Anthropic (Claude) models respond well to XML-tag structuring (e.g. <context>, <task>, <format>) and benefit from explicit reasoning space (e.g. a <thinking> section) before the final answer.',
        gemini: 'Gemini models respond well to very explicit, numbered step lists and unambiguous formatting instructions rather than implied structure.',
        openrouter: 'Open Router routes to many different underlying models, so behaviour varies by model — favour explicit output-format constraints and self-contained instructions rather than relying on any one model\'s quirks.',
        mistral: 'Mistral models respond well to concise, direct instructions with explicit formatting constraints and minimal ambiguity.',
        groq: 'Groq-hosted open models benefit from explicit output-format constraints and simple, unambiguous phrasing since behaviour varies by underlying model.',
        deepseek: 'DeepSeek models respond well to explicit step-by-step reasoning instructions and a clear separation between context and task.',
        xai: 'xAI (Grok) models respond well to direct, conversational instructions with explicit constraints on tone and format.',
        cohere: 'Cohere models respond well to clearly labelled sections (preamble, task, format) and explicit output constraints.',
        perplexity: 'Perplexity models are tuned for research/search-grounded answers — favour explicit instructions to cite sources and keep the query separate from formatting requirements.',
        azure_openai: 'Azure OpenAI runs OpenAI models, so favour the same conventions: clear system/user role separation, explicit step-by-step instructions, and delimiter-fenced sections.',
        meta_llama: 'Meta Llama models respond well to clearly delimited sections, explicit output-format constraints, and simple direct phrasing over implied context.',
        amazon_bedrock: 'Amazon Bedrock hosts multiple underlying model families, so behaviour varies by model — favour explicit, self-contained instructions and clear output-format constraints rather than relying on any single model family’s quirks.',
        together_ai: 'Together AI hosts many open models, so behaviour varies by model — favour explicit output-format constraints and simple, unambiguous phrasing.',
        fireworks_ai: 'Fireworks AI hosts many open models optimised for speed, so favour concise, direct instructions with explicit output-format constraints.'
    };

    const SIMP_LEVEL_LABELS = {
        light: 'Light',
        balanced: 'Balanced',
        aggressive: 'Aggressive'
    };

    const SIMP_LEVEL_GUIDANCE = {
        light: 'Trim only obvious redundancy, filler words, and repeated instructions -- keep the structure and most of the detail intact. Aim for a modest reduction.',
        balanced: 'Cut redundant phrasing, merge overlapping instructions, and tighten wording throughout while keeping every distinct instruction, constraint, and example. Aim for a noticeable reduction without losing any behaviour.',
        aggressive: 'Cut as much as possible -- remove all redundancy, merge every overlapping instruction, drop unnecessary explanation, and use the fewest words that still fully preserve the exact behaviour, instructions, and constraints. Aim for a large reduction.'
    };

    const TONE_LABELS = {
        formal: 'Formal',
        casual: 'Casual',
        friendly: 'Friendly',
        technical: 'Technical',
        persuasive: 'Persuasive',
        direct: 'Concise & Direct',
        playful: 'Playful'
    };

    const TONE_GUIDANCE = {
        formal: 'Rewrite in a formal, professional register -- precise word choice, no contractions, no slang, measured sentence structure.',
        casual: 'Rewrite in a casual, conversational register -- contractions are fine, relaxed sentence structure, natural everyday phrasing.',
        friendly: 'Rewrite in a warm, friendly register -- approachable and encouraging in tone, like a helpful colleague, without becoming informal or losing precision.',
        technical: 'Rewrite in a technical, precise register -- exact terminology, unambiguous phrasing, written for a technically literate reader.',
        persuasive: 'Rewrite in a persuasive, confident register -- compelling and direct language that motivates action, without adding new claims or instructions.',
        direct: 'Rewrite in a concise, direct register -- strip softening language and hedging, use short direct sentences, get straight to the instruction.',
        playful: 'Rewrite in a playful, light register -- inject personality and a bit of wit, while keeping every instruction clear and unambiguous.'
    };

    const XLATE_LANGUAGES = {
        es: 'Spanish',
        fr: 'French',
        de: 'German',
        pt: 'Portuguese',
        it: 'Italian',
        ja: 'Japanese',
        zh: 'Chinese (Simplified)',
        ko: 'Korean',
        ar: 'Arabic',
        hi: 'Hindi',
        ru: 'Russian'
    };

    const LEVEL_HINT = {
        light: 'Trims filler and repeats. Structure and detail stay.',
        balanced: 'Merges overlapping instructions and tightens wording. Nothing distinct is lost.',
        aggressive: 'Cuts as far as it can. Behaviour stays identical.'
    };

    const MODES = {
        shorten: {
            label: 'Shorten', icon: 'compress', line: 'Same behaviour, fewer words',
            cta: 'Shorten prompt', busy: 'Shortening', done: 'Shortened',
            ph: 'Paste the long or repetitive prompt here.',
            empty: 'Paste a prompt, choose how much to trim, and the shorter version appears here with the word count before and after.',
            notes: 'What was cut'
        },
        tone: {
            label: 'Change tone', icon: 'tune', line: 'New voice, same instructions',
            cta: 'Rewrite in this tone', busy: 'Rewriting', done: 'Rewritten',
            ph: 'Paste the prompt whose voice you want to change.',
            empty: 'Paste a prompt, pick a tone, and the rewritten version appears here. Every instruction and constraint stays; only the voice changes.',
            notes: 'What changed in tone'
        },
        translate: {
            label: 'Translate', icon: 'translate', line: 'Another language, blanks untouched',
            cta: 'Translate prompt', busy: 'Translating', done: 'Translated',
            ph: 'Paste the prompt you want to translate.',
            empty: 'Paste a prompt, pick a language, and the translation appears here. Blanks such as {{name}} are left exactly as written.',
            notes: 'Blanks found and kept'
        },
        adapt: {
            label: 'Adapt for an AI', icon: 'sync_alt', line: 'Suit another provider',
            cta: 'Adapt prompt', busy: 'Adapting', done: 'Adapted',
            ph: 'Paste the prompt as it is written today.',
            empty: 'Paste a prompt, choose the AI it is for, and the adapted version appears here with a short note on what changed.',
            notes: 'What changed'
        }
    };
    // Words that point at one job. Used by the workspace finder so "translate this" or "make it shorter" lands on the right tab.
    const HINTS = {
        shorten: 'shorten short shorter trim condense compress reduce fewer simplify simplifier debloat cut concise words length',
        tone: 'tone style voice register formal casual friendly technical persuasive playful direct warmer softer professional',
        translate: 'translate translation translator language french german spanish portuguese italian japanese chinese korean arabic hindi russian localise localize',
        adapt: 'adapt adapter provider model openai chatgpt gpt anthropic claude gemini mistral groq deepseek grok cohere perplexity azure llama bedrock together fireworks convert'
    };
    function guess(text) {
        const toks = String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter(Boolean);
        let best = null, bestN = 0;
        MODE_ORDER.forEach(m => {
            const set = HINTS[m].split(' ');
            const n = toks.filter(t => set.some(h => h === t || (t.length >= 5 && h.indexOf(t.slice(0, 5)) === 0))).length;
            if (n > bestN) { best = m; bestN = n; }
        });
        return best;
    }

    /* ---------- state ---------- */
    function loadPrefs() {
        let p = null;
        try { p = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { p = null; }
        p = p && typeof p === 'object' ? p : {};
        return {
            mode: MODES[p.mode] ? p.mode : 'shorten',
            level: SIMP_LEVEL_LABELS[p.level] ? p.level : 'balanced',
            tone: TONE_LABELS[p.tone] ? p.tone : '',
            lang: XLATE_LANGUAGES[p.lang] ? p.lang : '',
            provider: MA_PROVIDER_LABELS[p.provider] ? p.provider : 'openai'
        };
    }
    const prefs = loadPrefs();
    function savePrefs() { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch (e) { /* the choices are a convenience */ } }

    // One result slot per job, so switching tabs never loses work.
    const slots = {};
    MODE_ORDER.forEach(m => { slots[m] = { phase: 'idle' }; });
    let root = null, opener = null, pendingMode = null, keyChecked = false, hasKey = true;

    const premium = () => document.body.classList.contains('is-premium');
    function refreshKey() {
        try { hasKey = !!(window.PL_ai && window.PL_ai.info().hasKey); } catch (e) { hasKey = true; }
        if (root) renderKeyBanner();
    }

    /* ---------- markup ---------- */
    function chipsHtml(map, current, attr) {
        return Object.keys(map).map(k => '<button type="button" class="rw-chip' + (k === current ? ' on' : '') + '" data-' + attr + '="' + esc(k) + '" aria-pressed="' + (k === current) + '">' + esc(map[k]) + '</button>').join('');
    }
    function optionsHtml() {
        return '' +
            '<div class="rw-opt" data-opts="shorten" role="tabpanel" aria-labelledby="rwTab-shorten">' +
                '<div class="rw-label" id="rwLevelLabel">How much to trim</div>' +
                '<div class="rw-seg" role="group" aria-labelledby="rwLevelLabel">' + Object.keys(SIMP_LEVEL_LABELS).map(k =>
                    '<button type="button" class="rw-seg-btn' + (k === prefs.level ? ' on' : '') + '" data-level="' + k + '" aria-pressed="' + (k === prefs.level) + '">' + esc(SIMP_LEVEL_LABELS[k]) + '</button>').join('') + '</div>' +
                '<p class="rw-hint" id="rwLevelHint"></p>' +
            '</div>' +
            '<div class="rw-opt" data-opts="tone" role="tabpanel" aria-labelledby="rwTab-tone" hidden>' +
                '<div class="rw-label" id="rwToneLabel">Rewrite it as</div>' +
                '<div class="rw-chips" role="group" aria-labelledby="rwToneLabel">' + chipsHtml(TONE_LABELS, prefs.tone, 'tone') + '</div>' +
                '<p class="rw-hint">Every instruction and constraint stays. Only the voice changes.</p>' +
            '</div>' +
            '<div class="rw-opt" data-opts="translate" role="tabpanel" aria-labelledby="rwTab-translate" hidden>' +
                '<div class="rw-label" id="rwLangLabel">Translate into</div>' +
                '<div class="rw-chips" role="group" aria-labelledby="rwLangLabel">' + chipsHtml(XLATE_LANGUAGES, prefs.lang, 'lang') + '</div>' +
                '<p class="rw-hint">Blanks such as [[name]], {{name}} and {name} are left exactly as written.</p>' +
            '</div>' +
            '<div class="rw-opt" data-opts="adapt" role="tabpanel" aria-labelledby="rwTab-adapt" hidden>' +
                '<label class="rw-label" for="rwProvider">Write it for</label>' +
                '<select id="rwProvider" class="rw-select">' + Object.keys(MA_PROVIDER_LABELS).map(k => '<option value="' + k + '"' + (k === prefs.provider ? ' selected' : '') + '>' + esc(MA_PROVIDER_LABELS[k]) + '</option>').join('') + '</select>' +
                '<p class="rw-hint" id="rwProviderHint"></p>' +
            '</div>';
    }
    function build() {
        const el = document.createElement('div');
        el.id = ROOT_ID;
        el.setAttribute('role', 'dialog');
        el.setAttribute('aria-modal', 'true');
        el.setAttribute('aria-label', 'Rewrite');
        el.tabIndex = -1;
        el.innerHTML = '' +
            '<div class="ws-header">' +
                '<div class="ws-header-left">' + ms('edit_note', 'ws-header-icon') +
                    '<div><h2 class="ws-title">Rewrite</h2><p class="ws-subtitle">Shorten it, change its tone, translate it or adapt it for another AI.</p></div></div>' +
                '<div class="ws-header-actions">' +
                    '<button type="button" class="btn btn-ghost btn-sm" data-ctx-pick="last" data-ctx-default="#rwInput" title="Context Bank: insert a saved context block at the cursor">' + ms('database') + ' Context</button>' +
                    '<button type="button" class="icon-btn" id="rwClose" aria-label="Close Rewrite">' + ms('close') + '</button>' +
                '</div>' +
            '</div>' +
            '<div class="rw-modes" role="tablist" aria-label="What to do with the prompt">' +
                MODE_ORDER.map(m => '<button type="button" class="rw-mode" role="tab" id="rwTab-' + m + '" data-mode="' + m + '" aria-selected="false" tabindex="-1">' + ms(MODES[m].icon) +
                    '<span class="rw-mode-t"><b>' + esc(MODES[m].label) + '</b><small>' + esc(MODES[m].line) + '</small></span></button>').join('') +
                '<span class="rw-ink" aria-hidden="true"></span>' +
            '</div>' +
            '<div class="rw-body">' +
                '<section class="rw-pane rw-in" aria-label="Your prompt">' +
                    '<div class="rw-row"><label class="rw-label" for="rwInput">Your prompt</label><span class="rw-count" id="rwCount" aria-live="off">0 words</span></div>' +
                    '<textarea id="rwInput" class="rw-input" spellcheck="false" aria-describedby="rwCount"></textarea>' +
                    '<div class="rw-opts">' + optionsHtml() + '</div>' +
                    '<div class="rw-run"><button type="button" class="btn btn-accent rw-go" id="rwGo"></button><span class="rw-keys"><kbd>Ctrl</kbd> <kbd>Enter</kbd></span></div>' +
                '</section>' +
                '<section class="rw-pane rw-out" aria-label="Result">' +
                    '<div class="rw-key" id="rwKey" hidden></div>' +
                    '<div class="rw-result" id="rwResult" aria-live="polite"></div>' +
                '</section>' +
            '</div>';
        return el;
    }

    /* ---------- render ---------- */
    function setInk() {
        const tab = $('.rw-mode[aria-selected="true"]', root), ink = $('.rw-ink', root);
        if (!tab || !ink) return;
        ink.style.width = tab.offsetWidth + 'px';
        ink.style.transform = 'translateX(' + tab.offsetLeft + 'px)';
    }
    function renderKeyBanner() {
        const k = $('#rwKey', root);
        if (!k) return;
        if (hasKey) { k.hidden = true; k.innerHTML = ''; return; }
        k.hidden = false;
        k.innerHTML = ms('key') + '<div class="rw-key-t"><b>Rewrite needs an AI key.</b><span>Add one in Settings, then come back. Your prompt is kept.</span></div>' +
            '<button type="button" class="btn btn-accent btn-sm" id="rwKeyBtn">' + ms('settings') + ' Open Settings</button>';
    }
    function updateCount() {
        const t = $('#rwInput', root).value;
        $('#rwCount', root).textContent = fmt(words(t)) + (words(t) === 1 ? ' word' : ' words') + ' \u00b7 ' + fmt(t.length) + ' characters';
    }
    function renderHints() {
        $('#rwLevelHint', root).textContent = LEVEL_HINT[prefs.level];
        $('#rwProviderHint', root).textContent = MA_PROVIDER_GUIDANCE[prefs.provider] || '';
    }
    function missingChoice() {
        if (prefs.mode === 'tone' && !prefs.tone) return 'Pick a tone first.';
        if (prefs.mode === 'translate' && !prefs.lang) return 'Pick a language first.';
        return '';
    }
    function renderGo() {
        const m = MODES[prefs.mode], s = slots[prefs.mode], go = $('#rwGo', root);
        const busy = s.phase === 'working';
        go.disabled = busy;
        go.innerHTML = busy ? ms('progress_activity', 'rw-spin') + ' ' + esc(m.busy) + '\u2026' : ms(m.icon) + ' ' + esc(m.cta);
    }
    function statsHtml(s) {
        const a = words(s.original), b = words(s.output);
        const pct = a > 0 ? Math.round((1 - b / a) * 100) : 0;
        const delta = s.mode === 'shorten'
            ? '<span class="rw-delta ' + (pct >= 0 ? 'good' : 'bad') + '">' + (pct >= 0 ? pct + '% shorter' : Math.abs(pct) + '% longer') + '</span>'
            : '<span class="rw-delta">' + (b === a ? 'Same length' : (b > a ? '+' : '\u2212') + fmt(Math.abs(b - a)) + ' words') + '</span>';
        return '<div class="rw-stats"><span><small>Before</small><em><b>' + fmt(a) + '</b> words</em></span><span class="rw-arrow" aria-hidden="true">' + ms('arrow_forward') + '</span><span><small>After</small><em><b>' + fmt(b) + '</b> words</em></span>' + delta + '</div>';
    }
    function renderResult() {
        const box = $('#rwResult', root), m = MODES[prefs.mode], s = slots[prefs.mode];
        let h = '';
        if (s.phase === 'working') {
            h = '<div class="rw-head"><span class="rw-label">Result</span></div><div class="rw-wait" role="status"><span class="rw-sr">' + esc(m.busy) + '</span><i></i><i></i><i></i><i></i><i class="short"></i></div>';
        } else if (s.phase === 'error') {
            h = '<div class="rw-head"><span class="rw-label">Result</span></div><div class="rw-err" role="alert">' + ms('error') + '<div><b>That did not work.</b><span>' + esc(s.error) + '</span></div></div>';
        } else if (s.phase === 'done') {
            const stale = $('#rwInput', root).value.trim() !== s.original;
            h = '<div class="rw-head"><span class="rw-label">Result</span>' + (stale ? '<span class="rw-stale">Your prompt has changed since this result</span>' : '') + '</div>' +
                '<div class="rw-text" id="rwText" tabindex="0">' + esc(s.output) + '</div>' +
                statsHtml(s) +
                (s.notes ? '<div class="rw-note"><div class="rw-label">' + esc(m.notes) + '</div><p>' + esc(s.notes) + '</p></div>' : '') +
                '<div class="rw-actions"><button type="button" class="btn btn-ghost" id="rwCopy">' + ms('content_copy') + ' Copy</button>' +
                '<button type="button" class="btn btn-accent" id="rwSave">' + ms('save') + ' Save to Library</button>' +
                '<button type="button" class="btn btn-ghost" id="rwAgain" title="Put this result in the prompt box so you can rewrite it again, in any tab">' + ms('replay') + ' Use as my prompt</button></div>';
        } else {
            h = '<div class="rw-head"><span class="rw-label">Result</span></div><div class="rw-empty">' + ms(m.icon) + '<p>' + esc(m.empty) + '</p></div>';
        }
        box.innerHTML = h;
        box.dataset.phase = s.phase;
    }
    function showMode(mode, opts) {
        if (!MODES[mode]) return;
        prefs.mode = mode; savePrefs();
        $$('.rw-mode', root).forEach(b => { const on = b.dataset.mode === mode; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; });
        $$('.rw-opt', root).forEach(p => { p.hidden = p.dataset.opts !== mode; });
        $('#rwInput', root).placeholder = MODES[mode].ph;
        const act = $('.rw-opt[data-opts="' + mode + '"]', root);
        act.classList.remove('rw-enter'); void act.offsetWidth; act.classList.add('rw-enter');
        renderHints(); renderGo(); renderResult(); setInk();
        if (opts && opts.focusTab) $('#rwTab-' + mode, root).focus();
    }

    /* ---------- running ---------- */
    async function run() {
        const mode = prefs.mode, m = MODES[mode], s = slots[mode];
        if (s.phase === 'working') return;
        const input = $('#rwInput', root);
        const prompt = input.value.trim();
        if (!prompt) { toast('Paste a prompt first', 'warning'); input.focus(); return; }
        const need = missingChoice();
        if (need) { toast(need, 'warning'); const first = $('.rw-opt[data-opts="' + mode + '"] .rw-chip', root); if (first) first.focus(); return; }
        refreshKey();
        if (!hasKey) { const b = $('#rwKey', root); b.classList.remove('nudge'); void b.offsetWidth; b.classList.add('nudge'); const kb = $('#rwKeyBtn', root); if (kb) kb.focus(); return; }

        let sys, usr, label, marker = 'CHANGES';
        if (mode === 'shorten') {
            label = SIMP_LEVEL_LABELS[prefs.level];
            sys = 'You are an expert prompt engineer who specialises in compressing prompts without changing their behaviour. Shorten the given prompt so it produces the exact same behaviour, instructions, and constraints, using fewer words. ' + SIMP_LEVEL_GUIDANCE[prefs.level] + ' Do not add new instructions, do not change the meaning, and do not remove any constraint or requirement -- only cut redundancy and tighten wording. Preserve all variables/placeholders exactly. Output ONLY the simplified prompt, then a new line starting with "CHANGES:" followed by a short (1-3 sentence) summary of what was cut and why. No markdown fencing, no extra preamble.';
            usr = 'Simplify this prompt (' + label + ' trim):\n\n"""\n' + prompt + '\n"""';
        } else if (mode === 'tone') {
            label = TONE_LABELS[prefs.tone];
            sys = 'You are an expert prompt engineer who specialises in rewriting a prompt\'s tone and register without changing what it asks for. ' + TONE_GUIDANCE[prefs.tone] + ' Do not change the task, and do not add, remove, or reinterpret any instruction, constraint, required output format, or variable/placeholder -- only change the voice and phrasing. Preserve all variables/placeholders exactly. Output ONLY the rewritten prompt, then a new line starting with "CHANGES:" followed by a short (1-3 sentence) note describing what changed in tone. No markdown fencing, no extra preamble.';
            usr = 'Rewrite this prompt in a ' + label + ' tone:\n\n"""\n' + prompt + '\n"""';
        } else if (mode === 'translate') {
            label = XLATE_LANGUAGES[prefs.lang]; marker = 'NOTES';
            sys = 'You are an expert prompt engineer and translator who specialises in translating a prompt\'s natural-language instructions into another language while leaving the prompt\'s structure, formatting, and machine-readable placeholders completely untouched. Translate all natural-language instructions, descriptions, and explanatory text into ' + label + '. Do NOT translate, modify, or reformat any placeholder token matching the pattern [[variable]], {{variable}}, or {variable} -- leave every such token exactly as written, in its original position, character-for-character. Preserve markdown formatting, structure, and line breaks exactly. Preserve the meaning and every instruction exactly -- only the language changes. Output ONLY the translated prompt, then a new line starting with "NOTES:" followed by a short (1-3 sentence) note listing which placeholders (if any) were detected and preserved untranslated, or stating that none were found. No markdown fencing, no extra preamble.';
            usr = 'Translate this prompt into ' + label + ':\n\n"""\n' + prompt + '\n"""';
        } else {
            label = MA_PROVIDER_LABELS[prefs.provider];
            sys = 'You are an expert prompt engineer specialising in adapting prompts between AI providers. Rewrite the given prompt to suit ' + label + '\'s known conventions and strengths. ' + (MA_PROVIDER_GUIDANCE[prefs.provider] || '') + ' Preserve the original intent, task, and any variables/placeholders exactly. Output ONLY the rewritten prompt, then a new line starting with "CHANGES:" followed by a short (2-4 sentence) explanation of what changed and why. No markdown fencing, no extra preamble.';
            usr = 'Adapt this prompt for ' + label + ':\n\n"""\n' + prompt + '\n"""';
        }
        const snap = { mode, level: prefs.level, tone: prefs.tone, lang: prefs.lang, provider: prefs.provider, label };
        slots[mode] = { phase: 'working' };
        if (prefs.mode === mode) { renderGo(); renderResult(); }
        try {
            const bridge = window.PLBridge;
            if (!bridge || typeof bridge.callAI !== 'function') throw new Error('The AI connection is not ready yet. Try again in a moment.');
            const result = await bridge.callAI(sys, usr, 1600);
            const rx = new RegExp('\\b' + marker + ':\\s*([\\s\\S]*)$', 'i');
            const hit = result.match(rx);
            const notes = hit ? hit[1].trim() : '';
            const output = hit ? result.slice(0, result.lastIndexOf(hit[0])).trim() : result.trim();
            if (!output) throw new Error('The AI sent back an empty reply. Try again.');
            slots[mode] = Object.assign({ phase: 'done', output, notes, original: prompt }, snap);
            toast(m.done + ' (' + label + ')', 'success');
        } catch (err) {
            slots[mode] = { phase: 'error', error: String((err && err.message) || err) };
            if (/api key/i.test(slots[mode].error)) { hasKey = false; renderKeyBanner(); }
        }
        if (root && prefs.mode === mode) { renderGo(); renderResult(); const t = $('#rwText', root); if (t) t.scrollIntoView({ block: 'nearest' }); }
        else if (root) renderGo();
    }

    async function copyText(text) {
        if (!text) return false;
        try {
            if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(text);
            else {
                const ta = document.createElement('textarea');
                ta.value = text; ta.style.cssText = 'position:fixed;left:-9999px;top:-9999px';
                document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
            }
            return true;
        } catch (e) { return false; }
    }
    async function save() {
        const s = slots[prefs.mode];
        const B = window.PL_libraryBridge;
        if (s.phase !== 'done' || !B) { toast('Run a rewrite first', 'warning'); return; }
        const head = s.output.split(' ').slice(0, 6).join(' ');
        const spec = {
            shorten: { title: (head || 'Simplified prompt') + ' (simplified)', description: 'Simplified (' + s.label + ' trim) via Rewrite workspace', tags: 'simplified,' + s.level },
            tone: { title: (head || 'Rewritten prompt') + ' (' + s.label + ')', description: 'Tone rewrite (' + s.label + ') via Rewrite workspace', tags: 'tone-rewrite,' + s.tone },
            translate: { title: (head || 'Translated prompt') + ' (' + s.label + ')', description: 'Translated to ' + s.label + ' via Rewrite workspace', tags: 'translated,' + s.lang },
            adapt: { title: (head || 'Adapted prompt') + ' (' + s.label + ')', description: 'Adapted for ' + s.label + ' via Rewrite workspace', tags: 'adapted,' + s.provider }
        }[s.mode];
        try {
            const res = await B.api('/prompts', { method: 'POST', body: { title: spec.title, content: s.output, description: spec.description, categories: 'Prompt Engineering', tags: spec.tags, notes: s.notes || '' } });
            await B.loadPrompts();
            await B.loadFilterOptions();
            toast('Saved: ' + spec.title, 'success');
            close();
            if (res && res.id) setTimeout(() => B.openDetail(res.id), 200);
        } catch (e) { toast('Could not save', 'error'); }
    }

    /* ---------- events ---------- */
    function wire() {
        root.addEventListener('click', async e => {
            const t = e.target;
            const mode = t.closest('.rw-mode');
            if (mode) { showMode(mode.dataset.mode); return; }
            if (t.closest('#rwClose')) { close(); return; }
            if (t.closest('#rwGo')) { run(); return; }
            if (t.closest('#rwKeyBtn')) { close(); if (typeof window.openSettingsWorkspace === 'function') window.openSettingsWorkspace('ai'); return; }
            const lv = t.closest('[data-level]');
            if (lv) { prefs.level = lv.dataset.level; savePrefs(); $$('[data-level]', root).forEach(b => { const on = b === lv; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); renderHints(); return; }
            const pick = t.closest('[data-tone],[data-lang]');
            if (pick) {
                const k = pick.dataset.tone ? 'tone' : 'lang';
                prefs[k] = pick.dataset[k]; savePrefs();
                $$('[data-' + k + ']', root).forEach(b => { const on = b === pick; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
                return;
            }
            if (t.closest('#rwCopy')) { if (await copyText(slots[prefs.mode].output)) { const b = $('#rwCopy', root); if (b) { b.classList.add('done'); b.innerHTML = ms('check') + ' Copied'; setTimeout(() => { if (b.isConnected) { b.classList.remove('done'); b.innerHTML = ms('content_copy') + ' Copy'; } }, 1400); } toast('Prompt copied', 'success'); } else toast('Could not copy', 'error'); return; }
            if (t.closest('#rwSave')) { save(); return; }
            if (t.closest('#rwAgain')) {
                const s = slots[prefs.mode];
                if (s.phase !== 'done') return;
                const input = $('#rwInput', root);
                input.value = s.output; updateCount(); renderResult(); input.focus();
                toast('Result moved into the prompt box. Pick a tab to carry on.', 'info');
            }
        });
        root.addEventListener('change', e => {
            if (e.target.id === 'rwProvider') { prefs.provider = e.target.value; savePrefs(); renderHints(); }
        });
        root.addEventListener('input', e => {
            if (e.target.id !== 'rwInput') return;
            updateCount();
            const s = slots[prefs.mode];
            if (s.phase === 'done') { const stale = $('.rw-stale', root), isStale = e.target.value.trim() !== s.original; if (isStale !== !!stale) renderResult(); }
        });
        root.addEventListener('keydown', e => {
            if (e.key === 'Escape') { if (!e.defaultPrevented) close(); return; }
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); run(); return; }
            const tab = e.target.closest && e.target.closest('.rw-mode');
            if (tab && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
                e.preventDefault();
                const i = MODE_ORDER.indexOf(tab.dataset.mode);
                const n = e.key === 'Home' ? 0 : e.key === 'End' ? MODE_ORDER.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + MODE_ORDER.length) % MODE_ORDER.length;
                showMode(MODE_ORDER[n], { focusTab: true });
            }
        });
        window.addEventListener('resize', () => { if (isOpen()) setInk(); });
        window.addEventListener('focus', () => { if (isOpen()) refreshKey(); });
    }

    function ensure() {
        if (root && root.isConnected) return;
        root = document.getElementById(ROOT_ID);
        if (!root) { root = build(); document.body.appendChild(root); wire(); }
    }
    const isOpen = () => !!root && root.classList.contains('open');

    function open(mode) {
        if (!premium()) {
            if (typeof window.openSettingsWorkspace === 'function') window.openSettingsWorkspace('licence');
            return;
        }
        if (typeof mode !== 'string' || !MODES[mode]) mode = pendingMode || loadPrefs().mode;
        pendingMode = null;
        if (!isOpen()) opener = document.activeElement;
        ensure();
        refreshKey();
        updateCount();
        showMode(mode, { enter: true });
        root.classList.add('open');
        document.querySelectorAll('.nav-item[data-view]').forEach(el => el.classList.toggle('active', el.dataset.view === 'rewrite'));
        setInk();
        requestAnimationFrame(() => { setInk(); const i = $('#rwInput', root); if (i) i.focus({ preventScroll: true }); });
    }
    function close() {
        if (!root) return;
        root.classList.remove('open');
        document.querySelectorAll('.nav-item[data-view]').forEach(el => el.classList.toggle('active', el.dataset.view === 'library'));
        if (opener && opener.isConnected && typeof opener.focus === 'function') { try { opener.focus({ preventScroll: true }); } catch (e) { /* focus is a courtesy */ } }
        opener = null;
    }

    window.openRewriteWorkspace = open;
    window.PL_closeRewrite = close;
    // The old tool names still work and open the matching tab.
    window.openSimplifyWorkspace = () => window.openRewriteWorkspace('shorten');
    window.openToneWorkspace = () => window.openRewriteWorkspace('tone');
    window.openTranslateWorkspace = () => window.openRewriteWorkspace('translate');
    window.openAdapterWorkspace = () => window.openRewriteWorkspace('adapt');
    window.PL_rewrite = {
        modes: MODE_ORDER.slice(),
        guess,
        // The next open lands on this tab. Used by the workspace finder.
        hint(mode) { pendingMode = MODES[mode] ? mode : null; }
    };
    Object.defineProperty(window, '__rw', { configurable: true, get: () => ({ prefs, slots, run, guess, show: showMode, root: () => root }) });
    const init = () => { try { ensure(); } catch (e) { console.warn('Rewrite root failed:', e); } };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
