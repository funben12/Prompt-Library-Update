    /* ============================================================================
       WORKSPACE: Model Adapter
       data-view="adapter" | openAdapterWorkspace() | initAdapterWorkspace()
       Rewrites a prompt to suit a different AI provider's conventions, using
       the same fixed provider list as Settings' config-provider-tabs. Pure
       client-side (callAI + existing POST /api/prompts), no schema changes.
       ============================================================================ */

    const _maState = {
        lastOutput: '',
        lastChanges: ''
    };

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

    window.openAdapterWorkspace = function() {
        if (!state.isPremium) {
            showPremiumModal();
            return;
        }
        $('#adapterWorkspace')?.classList.add('open');
        $$('.nav-item[data-view]').forEach(el =>
            el.classList.toggle('active', el.dataset.view === 'adapter'));
        setTimeout(() => $('#maPromptInput')?.focus(), 80);
    };

    function closeAdapterWorkspace() {
        $('#adapterWorkspace')?.classList.remove('open');
        $$('.nav-item[data-view]').forEach(el =>
            el.classList.toggle('active', el.dataset.view === 'library'));
    }

    async function _maRun() {
        const prompt = $('#maPromptInput')?.value?.trim();
        if (!prompt) {
            toast('Paste a prompt first', 'warning');
            return;
        }
        const provider = $('#maProviderSelect')?.value || 'openai';
        const providerLabel = MA_PROVIDER_LABELS[provider] || provider;
        const guidance = MA_PROVIDER_GUIDANCE[provider] || '';
        const sys = 'You are an expert prompt engineer specialising in adapting prompts between AI providers. Rewrite the given prompt to suit ' + providerLabel + '\'s known conventions and strengths. ' + guidance + ' Preserve the original intent, task, and any variables/placeholders exactly. Output ONLY the rewritten prompt, then a new line starting with "CHANGES:" followed by a short (2-4 sentence) explanation of what changed and why. No markdown fencing, no extra preamble.';
        const usr = 'Adapt this prompt for ' + providerLabel + ':\n\n"""\n' + prompt + '\n"""';
        const out = $('#maOutput');
        if (out) out.innerHTML = '<span class="hint">⏳ Adapting…</span>';
        const changesLabel = $('#maChangesLabel');
        const changesEl = $('#maChanges');
        if (changesLabel) changesLabel.hidden = true;
        if (changesEl) {
            changesEl.hidden = true;
            changesEl.textContent = '';
        }
        const actions = $('#maOutputActions');
        if (actions) actions.style.display = 'none';

        const result = await callAI(sys, usr, 1600);
        const changesMatch = result.match(/\bCHANGES:\s*([\s\S]*)$/i);
        const changes = changesMatch ? changesMatch[1].trim() : '';
        const adapted = changesMatch ? result.slice(0, result.lastIndexOf(changesMatch[0])).trim() : result.trim();

        if (out) out.textContent = adapted;
        _maState.lastOutput = adapted;
        _maState.lastChanges = changes;

        if (changes) {
            if (changesEl) {
                changesEl.textContent = changes;
                changesEl.hidden = false;
            }
            if (changesLabel) changesLabel.hidden = false;
        }
        if (actions) actions.style.display = 'flex';
        toast('Prompt adapted for ' + providerLabel, 'success');
    }

    function initAdapterWorkspace() {
        const ws = $('#adapterWorkspace');
        if (!ws) return;

        $('#maRunBtn')?.addEventListener('click', async function() {
            this.disabled = true;
            this.innerHTML = '<span class="material-symbols-outlined" style="animation:spin 1s linear infinite">progress_activity</span> Adapting…';
            try {
                await _maRun();
            } catch (err) {
                const out = $('#maOutput');
                if (out) out.innerHTML = '<span class="hint">Error: ' + escapeHtml(err.message) + '</span>';
                toast('Adaptation failed: ' + err.message, 'error');
            } finally {
                this.disabled = false;
                this.innerHTML = '<span class="material-symbols-outlined">sync_alt</span> Adapt Prompt';
            }
        });

        $('#maCopyBtn')?.addEventListener('click', async () => {
            const text = _maState.lastOutput || $('#maOutput')?.textContent?.trim();
            if (!text) return;
            if (await copyToClipboard(text)) toast('Prompt copied', 'success');
        });

        $('#maSaveBtn')?.addEventListener('click', async () => {
            if (!_maState.lastOutput) {
                toast('Adapt a prompt first', 'warning');
                return;
            }
            const providerLabel = MA_PROVIDER_LABELS[$('#maProviderSelect')?.value] || 'target provider';
            const title = (_maState.lastOutput.split(' ').slice(0, 6).join(' ') || 'Adapted prompt') + ' (' + providerLabel + ')';
            try {
                const result = await api('/prompts', {
                    method: 'POST',
                    body: {
                        title,
                        content: _maState.lastOutput,
                        description: 'Adapted for ' + providerLabel + ' via Model Adapter workspace',
                        categories: 'Prompt Engineering',
                        tags: 'adapted,' + ($('#maProviderSelect')?.value || ''),
                        notes: _maState.lastChanges || ''
                    }
                });
                await loadPrompts();
                await loadFilterOptions();
                toast('Saved: ' + title, 'success');
                closeAdapterWorkspace();
                if (result?.id) setTimeout(() => openDetail(result.id), 200);
            } catch {
                toast('Could not save', 'error');
            }
        });

        $('#closeAdapterBtn')?.addEventListener('click', closeAdapterWorkspace);
        ws.addEventListener('keydown', e => {
            if (e.key === 'Escape') closeAdapterWorkspace();
        });
    }

    /* ============================================================================
       WORKSPACE: Prompt Simplifier
       data-view="simplify" | openSimplifyWorkspace() | initSimplifyWorkspace()
       De-bloats an over-engineered or repetitive prompt: same behaviour, fewer
       words. Opposite axis from the Optimizer (which adds rigor/structure) --
       this only trims redundancy. Pure client-side (callAI + existing
       POST /api/prompts), no schema changes.
       ============================================================================ */

    const _simpState = {
        lastOutput: '',
        lastChanges: '',
        lastOriginal: ''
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

    function _simpWordCount(text) {
        return (text.trim().match(/\S+/g) || []).length;
    }

    window.openSimplifyWorkspace = function() {
        if (!state.isPremium) {
            showPremiumModal();
            return;
        }
        $('#simplifyWorkspace')?.classList.add('open');
        $$('.nav-item[data-view]').forEach(el =>
            el.classList.toggle('active', el.dataset.view === 'simplify'));
        setTimeout(() => $('#simpPromptInput')?.focus(), 80);
    };

    function closeSimplifyWorkspace() {
        $('#simplifyWorkspace')?.classList.remove('open');
        $$('.nav-item[data-view]').forEach(el =>
            el.classList.toggle('active', el.dataset.view === 'library'));
    }

    async function _simpRun() {
        const prompt = $('#simpPromptInput')?.value?.trim();
        if (!prompt) {
            toast('Paste a prompt first', 'warning');
            return;
        }
        const level = $('#simpLevelGroup .simp-level-btn.active')?.dataset.level || 'balanced';
        const levelLabel = SIMP_LEVEL_LABELS[level] || level;
        const guidance = SIMP_LEVEL_GUIDANCE[level] || '';
        const sys = 'You are an expert prompt engineer who specialises in compressing prompts without changing their behaviour. Shorten the given prompt so it produces the exact same behaviour, instructions, and constraints, using fewer words. ' + guidance + ' Do not add new instructions, do not change the meaning, and do not remove any constraint or requirement -- only cut redundancy and tighten wording. Preserve all variables/placeholders exactly. Output ONLY the simplified prompt, then a new line starting with "CHANGES:" followed by a short (1-3 sentence) summary of what was cut and why. No markdown fencing, no extra preamble.';
        const usr = 'Simplify this prompt (' + levelLabel + ' trim):\n\n"""\n' + prompt + '\n"""';
        const out = $('#simpOutput');
        if (out) out.innerHTML = '<span class="hint">\u23f3 Simplifying\u2026</span>';
        const changesLabel = $('#simpChangesLabel');
        const changesEl = $('#simpChanges');
        if (changesLabel) changesLabel.hidden = true;
        if (changesEl) {
            changesEl.hidden = true;
            changesEl.textContent = '';
        }
        const statsLabel = $('#simpStatsLabel');
        const statsEl = $('#simpStats');
        if (statsLabel) statsLabel.hidden = true;
        if (statsEl) {
            statsEl.hidden = true;
            statsEl.textContent = '';
        }
        const actions = $('#simpOutputActions');
        if (actions) actions.style.display = 'none';

        const result = await callAI(sys, usr, 1600);
        const changesMatch = result.match(/\bCHANGES:\s*([\s\S]*)$/i);
        const changes = changesMatch ? changesMatch[1].trim() : '';
        const simplified = changesMatch ? result.slice(0, result.lastIndexOf(changesMatch[0])).trim() : result.trim();

        if (out) out.textContent = simplified;
        _simpState.lastOutput = simplified;
        _simpState.lastChanges = changes;
        _simpState.lastOriginal = prompt;

        const beforeWords = _simpWordCount(prompt);
        const afterWords = _simpWordCount(simplified);
        const pctSaved = beforeWords > 0 ? Math.round((1 - (afterWords / beforeWords)) * 100) : 0;
        if (statsEl) {
            statsEl.textContent = beforeWords + ' words (' + prompt.length + ' chars) \u2192 ' + afterWords + ' words (' + simplified.length + ' chars) \u2014 ' +
                (pctSaved >= 0 ? pctSaved + '% shorter' : Math.abs(pctSaved) + '% longer');
            statsEl.hidden = false;
        }
        if (statsLabel) statsLabel.hidden = false;

        if (changes) {
            if (changesEl) {
                changesEl.textContent = changes;
                changesEl.hidden = false;
            }
            if (changesLabel) changesLabel.hidden = false;
        }
        if (actions) actions.style.display = 'flex';
        toast('Prompt simplified (' + levelLabel + ')', 'success');
    }

    function initSimplifyWorkspace() {
        const ws = $('#simplifyWorkspace');
        if (!ws) return;

        $$('#simpLevelGroup .simp-level-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                $$('#simpLevelGroup .simp-level-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
            });
        });

        $('#simpRunBtn')?.addEventListener('click', async function() {
            this.disabled = true;
            this.innerHTML = '<span class="material-symbols-outlined" style="animation:spin 1s linear infinite">progress_activity</span> Simplifying\u2026';
            try {
                await _simpRun();
            } catch (err) {
                const out = $('#simpOutput');
                if (out) out.innerHTML = '<span class="hint">Error: ' + escapeHtml(err.message) + '</span>';
                toast('Simplify failed: ' + err.message, 'error');
            } finally {
                this.disabled = false;
                this.innerHTML = '<span class="material-symbols-outlined">compress</span> Simplify';
            }
        });

        $('#simpCopyBtn')?.addEventListener('click', async () => {
            const text = _simpState.lastOutput || $('#simpOutput')?.textContent?.trim();
            if (!text) return;
            if (await copyToClipboard(text)) toast('Prompt copied', 'success');
        });

        $('#simpSaveBtn')?.addEventListener('click', async () => {
            if (!_simpState.lastOutput) {
                toast('Simplify a prompt first', 'warning');
                return;
            }
            const level = $('#simpLevelGroup .simp-level-btn.active')?.dataset.level || 'balanced';
            const title = (_simpState.lastOutput.split(' ').slice(0, 6).join(' ') || 'Simplified prompt') + ' (simplified)';
            try {
                const result = await api('/prompts', {
                    method: 'POST',
                    body: {
                        title,
                        content: _simpState.lastOutput,
                        description: 'Simplified (' + (SIMP_LEVEL_LABELS[level] || level) + ' trim) via Prompt Simplifier workspace',
                        categories: 'Prompt Engineering',
                        tags: 'simplified,' + level,
                        notes: _simpState.lastChanges || ''
                    }
                });
                await loadPrompts();
                await loadFilterOptions();
                toast('Saved: ' + title, 'success');
                closeSimplifyWorkspace();
                if (result?.id) setTimeout(() => openDetail(result.id), 200);
            } catch {
                toast('Could not save', 'error');
            }
        });

        $('#closeSimplifyBtn')?.addEventListener('click', closeSimplifyWorkspace);
        ws.addEventListener('keydown', e => {
            if (e.key === 'Escape') closeSimplifyWorkspace();
        });
    }

    /* ============================================================================
       WORKSPACE: Tone & Style Rewriter
       data-view="tone" | openToneWorkspace() | initToneWorkspace()
       Rewrites a prompt's tone/register (formal, casual, technical, etc.) while
       preserving its exact intent, instructions, and constraints -- distinct from
       the Optimizer (generic quality pass), Prompt Simplifier (removes cruft,
       same tone), and Model Adapter (rewrites for a different AI provider, not a
       human tone). Pure client-side (callAI + existing POST /api/prompts), no
       schema changes.
       ============================================================================ */

    const _toneState = {
        lastOutput: '',
        lastChanges: '',
        lastOriginal: '',
        lastTone: ''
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

    window.openToneWorkspace = function() {
        if (!state.isPremium) {
            showPremiumModal();
            return;
        }
        $('#toneWorkspace')?.classList.add('open');
        $$('.nav-item[data-view]').forEach(el =>
            el.classList.toggle('active', el.dataset.view === 'tone'));
        setTimeout(() => $('#tonePromptInput')?.focus(), 80);
    };

    function closeToneWorkspace() {
        $('#toneWorkspace')?.classList.remove('open');
        $$('.nav-item[data-view]').forEach(el =>
            el.classList.toggle('active', el.dataset.view === 'library'));
    }

    async function _toneRun() {
        const prompt = $('#tonePromptInput')?.value?.trim();
        if (!prompt) {
            toast('Paste a prompt first', 'warning');
            return;
        }
        const toneBtn = $('#tonePickerGroup .tone-btn.active');
        if (!toneBtn) {
            toast('Pick a tone first', 'warning');
            return;
        }
        const tone = toneBtn.dataset.tone;
        const toneLabel = TONE_LABELS[tone] || tone;
        const guidance = TONE_GUIDANCE[tone] || '';
        const sys = 'You are an expert prompt engineer who specialises in rewriting a prompt\'s tone and register without changing what it asks for. ' + guidance + ' Do not change the task, and do not add, remove, or reinterpret any instruction, constraint, required output format, or variable/placeholder -- only change the voice and phrasing. Preserve all variables/placeholders exactly. Output ONLY the rewritten prompt, then a new line starting with "CHANGES:" followed by a short (1-3 sentence) note describing what changed in tone. No markdown fencing, no extra preamble.';
        const usr = 'Rewrite this prompt in a ' + toneLabel + ' tone:\n\n"""\n' + prompt + '\n"""';
        const out = $('#toneOutput');
        if (out) out.innerHTML = '<span class="hint">\u23f3 Rewriting\u2026</span>';
        const changesLabel = $('#toneChangesLabel');
        const changesEl = $('#toneChanges');
        if (changesLabel) changesLabel.hidden = true;
        if (changesEl) {
            changesEl.hidden = true;
            changesEl.textContent = '';
        }
        const actions = $('#toneOutputActions');
        if (actions) actions.style.display = 'none';

        const result = await callAI(sys, usr, 1600);
        const changesMatch = result.match(/\bCHANGES:\s*([\s\S]*)$/i);
        const changes = changesMatch ? changesMatch[1].trim() : '';
        const rewritten = changesMatch ? result.slice(0, result.lastIndexOf(changesMatch[0])).trim() : result.trim();

        if (out) out.textContent = rewritten;
        _toneState.lastOutput = rewritten;
        _toneState.lastChanges = changes;
        _toneState.lastOriginal = prompt;
        _toneState.lastTone = tone;

        if (changes) {
            if (changesEl) {
                changesEl.textContent = changes;
                changesEl.hidden = false;
            }
            if (changesLabel) changesLabel.hidden = false;
        }
        if (actions) actions.style.display = 'flex';
        toast('Prompt rewritten (' + toneLabel + ')', 'success');
    }

    function initToneWorkspace() {
        const ws = $('#toneWorkspace');
        if (!ws) return;

        $$('#tonePickerGroup .tone-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                $$('#tonePickerGroup .tone-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
            });
        });

        $('#toneRunBtn')?.addEventListener('click', async function() {
            this.disabled = true;
            this.innerHTML = '<span class="material-symbols-outlined" style="animation:spin 1s linear infinite">progress_activity</span> Rewriting\u2026';
            try {
                await _toneRun();
            } catch (err) {
                const out = $('#toneOutput');
                if (out) out.innerHTML = '<span class="hint">Error: ' + escapeHtml(err.message) + '</span>';
                toast('Tone rewrite failed: ' + err.message, 'error');
            } finally {
                this.disabled = false;
                this.innerHTML = '<span class="material-symbols-outlined">tune</span> Rewrite';
            }
        });

        $('#toneCopyBtn')?.addEventListener('click', async () => {
            const text = _toneState.lastOutput || $('#toneOutput')?.textContent?.trim();
            if (!text) return;
            if (await copyToClipboard(text)) toast('Prompt copied', 'success');
        });

        $('#toneSaveBtn')?.addEventListener('click', async () => {
            if (!_toneState.lastOutput) {
                toast('Rewrite a prompt first', 'warning');
                return;
            }
            const toneLabel = TONE_LABELS[_toneState.lastTone] || _toneState.lastTone;
            const title = (_toneState.lastOutput.split(' ').slice(0, 6).join(' ') || 'Rewritten prompt') + ' (' + toneLabel + ')';
            try {
                const result = await api('/prompts', {
                    method: 'POST',
                    body: {
                        title,
                        content: _toneState.lastOutput,
                        description: 'Tone rewrite (' + toneLabel + ') via Tone & Style Rewriter workspace',
                        categories: 'Prompt Engineering',
                        tags: 'tone-rewrite,' + _toneState.lastTone,
                        notes: _toneState.lastChanges || ''
                    }
                });
                await loadPrompts();
                await loadFilterOptions();
                toast('Saved: ' + title, 'success');
                closeToneWorkspace();
                if (result?.id) setTimeout(() => openDetail(result.id), 200);
            } catch {
                toast('Could not save', 'error');
            }
        });
        $('#closeToneBtn')?.addEventListener('click', closeToneWorkspace);
        ws.addEventListener('keydown', e => {
            if (e.key === 'Escape') closeToneWorkspace();
        });
    }

    /* ============================================================================
       WORKSPACE: Prompt Translator
       data-view="translate" | openTranslateWorkspace() | initTranslateWorkspace()
       Translates a prompt's natural-language instructions into another human
       language while leaving [[var]] / {{var}} / {var} placeholders and markdown
       structure untouched -- distinct from Model Adapter (rewrites for a
       different AI provider's technical conventions, not a human language).
       Pure client-side (callAI + existing POST /api/prompts), no schema changes.
       Third of three new Refine workspaces.
       ============================================================================ */

    const _xlateState = {
        lastOutput: '',
        lastNotes: '',
        lastOriginal: '',
        lastLang: '',
        lastLangLabel: ''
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

    window.openTranslateWorkspace = function() {
        if (!state.isPremium) {
            showPremiumModal();
            return;
        }
        $('#translateWorkspace')?.classList.add('open');
        $$('.nav-item[data-view]').forEach(el =>
            el.classList.toggle('active', el.dataset.view === 'translate'));
        setTimeout(() => $('#translatePromptInput')?.focus(), 80);
    };

    function closeTranslateWorkspace() {
        $('#translateWorkspace')?.classList.remove('open');
        $$('.nav-item[data-view]').forEach(el =>
            el.classList.toggle('active', el.dataset.view === 'library'));
    }

    async function _xlateRun() {
        const prompt = $('#translatePromptInput')?.value?.trim();
        if (!prompt) {
            toast('Paste a prompt first', 'warning');
            return;
        }
        const langBtn = $('#translatePickerGroup .xlate-btn.active');
        if (!langBtn) {
            toast('Pick a target language first', 'warning');
            return;
        }
        const lang = langBtn.dataset.lang;
        const langLabel = XLATE_LANGUAGES[lang] || lang;
        const sys = 'You are an expert prompt engineer and translator who specialises in translating a prompt\'s natural-language instructions into another language while leaving the prompt\'s structure, formatting, and machine-readable placeholders completely untouched. Translate all natural-language instructions, descriptions, and explanatory text into ' + langLabel + '. Do NOT translate, modify, or reformat any placeholder token matching the pattern [[variable]], {{variable}}, or {variable} -- leave every such token exactly as written, in its original position, character-for-character. Preserve markdown formatting, structure, and line breaks exactly. Preserve the meaning and every instruction exactly -- only the language changes. Output ONLY the translated prompt, then a new line starting with "NOTES:" followed by a short (1-3 sentence) note listing which placeholders (if any) were detected and preserved untranslated, or stating that none were found. No markdown fencing, no extra preamble.';
        const usr = 'Translate this prompt into ' + langLabel + ':\n\n"""\n' + prompt + '\n"""';
        const out = $('#translateOutput');
        if (out) out.innerHTML = '<span class="hint">⏳ Translating…</span>';
        const notesLabel = $('#translateNotesLabel');
        const notesEl = $('#translateNotes');
        if (notesLabel) notesLabel.hidden = true;
        if (notesEl) {
            notesEl.hidden = true;
            notesEl.textContent = '';
        }
        const actions = $('#translateOutputActions');
        if (actions) actions.style.display = 'none';

        const result = await callAI(sys, usr, 1600);
        const notesMatch = result.match(/\bNOTES:\s*([\s\S]*)$/i);
        const notes = notesMatch ? notesMatch[1].trim() : '';
        const translated = notesMatch ? result.slice(0, result.lastIndexOf(notesMatch[0])).trim() : result.trim();

        if (out) out.textContent = translated;
        _xlateState.lastOutput = translated;
        _xlateState.lastNotes = notes;
        _xlateState.lastOriginal = prompt;
        _xlateState.lastLang = lang;
        _xlateState.lastLangLabel = langLabel;

        if (notes) {
            if (notesEl) {
                notesEl.textContent = notes;
                notesEl.hidden = false;
            }
            if (notesLabel) notesLabel.hidden = false;
        }
        if (actions) actions.style.display = 'flex';
        toast('Prompt translated (' + langLabel + ')', 'success');
    }

    function initTranslateWorkspace() {
        const ws = $('#translateWorkspace');
        if (!ws) return;

        $$('#translatePickerGroup .xlate-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                $$('#translatePickerGroup .xlate-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
            });
        });

        $('#translateRunBtn')?.addEventListener('click', async function() {
            this.disabled = true;
            this.innerHTML = '<span class="material-symbols-outlined" style="animation:spin 1s linear infinite">progress_activity</span> Translating…';
            try {
                await _xlateRun();
            } catch (err) {
                const out = $('#translateOutput');
                if (out) out.innerHTML = '<span class="hint">Error: ' + escapeHtml(err.message) + '</span>';
                toast('Translation failed: ' + err.message, 'error');
            } finally {
                this.disabled = false;
                this.innerHTML = '<span class="material-symbols-outlined">translate</span> Translate';
            }
        });

        $('#translateCopyBtn')?.addEventListener('click', async () => {
            const text = _xlateState.lastOutput || $('#translateOutput')?.textContent?.trim();
            if (!text) return;
            if (await copyToClipboard(text)) toast('Prompt copied', 'success');
        });

        $('#translateSaveBtn')?.addEventListener('click', async () => {
            if (!_xlateState.lastOutput) {
                toast('Translate a prompt first', 'warning');
                return;
            }
            const langLabel = _xlateState.lastLangLabel || _xlateState.lastLang;
            const title = (_xlateState.lastOutput.split(' ').slice(0, 6).join(' ') || 'Translated prompt') + ' (' + langLabel + ')';
            try {
                const result = await api('/prompts', {
                    method: 'POST',
                    body: {
                        title,
                        content: _xlateState.lastOutput,
                        description: 'Translated to ' + langLabel + ' via Prompt Translator workspace',
                        categories: 'Prompt Engineering',
                        tags: 'translated,' + _xlateState.lastLang,
                        notes: _xlateState.lastNotes || ''
                    }
                });
                await loadPrompts();
                await loadFilterOptions();
                toast('Saved: ' + title, 'success');
                closeTranslateWorkspace();
                if (result?.id) setTimeout(() => openDetail(result.id), 200);
            } catch {
                toast('Could not save', 'error');
            }
        });

        $('#closeTranslateBtn')?.addEventListener('click', closeTranslateWorkspace);
        ws.addEventListener('keydown', e => {
            if (e.key === 'Escape') closeTranslateWorkspace();
        });
    }

