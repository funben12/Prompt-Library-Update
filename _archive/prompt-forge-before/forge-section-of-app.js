       PROMPT FORGE WORKSPACE
       ============================================================================ */

    /* Framework definitions ---------------------------------------------------- */
    // Definitions live in static/forge-frameworks.js (shared with the phone app); custom ones are merged in at runtime
    const FORGE_FRAMEWORKS = Object.assign({}, window.PL_FORGE_FRAMEWORKS || {});

    /* Template presets --------------------------------------------------------- */
    const FORGE_TEMPLATES = [{
            label: 'Email',
            icon: 'mail',
            framework: 'rtf',
            values: {
                forgeRtfRole: 'You are an expert business communications specialist with 15 years of experience writing clear, persuasive professional emails.',
                forgeRtfTask: 'Write a professional email based on the following brief:\n\n[Describe your email goal here]',
                forgeRtfFormat: 'Subject line first, then the email body. Keep it under 200 words. End with a clear call to action.'
            }
        },
        {
            label: 'Code Review',
            icon: 'code',
            framework: 'risen',
            values: {
                forgeRiRole: 'You are a senior software engineer with expertise in code quality, security, and performance optimisation.',
                forgeRiInstructions: 'Review the following code and provide constructive feedback.\n\n[Paste your code here]',
                forgeRiSteps: '1. Identify bugs or logic errors.\n2. Flag security concerns.\n3. Suggest performance improvements.\n4. Note style or readability issues.',
                forgeRiEndGoal: 'The developer should be able to improve the code meaningfully based on your feedback.',
                forgeRiNarrowing: 'Be specific with line references. Do not rewrite the whole code — explain what to change and why.'
            }
        },
        {
            label: 'Summariser',
            icon: 'summarize',
            framework: 'rtf',
            values: {
                forgeRtfRole: 'You are a professional editor skilled at distilling complex documents into clear, accurate summaries.',
                forgeRtfTask: 'Summarise the following content:\n\n[Paste content here]',
                forgeRtfFormat: 'Return: a 2-sentence TL;DR, then 5 key bullet points. No padding, no filler.'
            }
        },
        {
            label: 'Brainstorm',
            icon: 'psychology',
            framework: 'costar',
            values: {
                forgeCoContext: 'I am working on [describe your project or problem] and need creative ideas.',
                forgeCoObjective: 'Generate 10 distinct, creative ideas for [your specific goal].',
                forgeCoStyle: 'Think laterally. Mix obvious and unconventional approaches. Prioritise variety over depth at this stage.',
                forgeCoAudience: 'Me — the person who will implement one of these ideas.',
                forgeCoResponse: 'Numbered list, one idea per line. For each: idea name in bold, then a 1-sentence explanation.'
            }
        },
        {
            label: 'Data Analyst',
            icon: 'analytics',
            framework: 'risen',
            values: {
                forgeRiRole: 'You are a senior data analyst with expertise in interpreting business data and translating findings into clear recommendations.',
                forgeRiInstructions: 'Analyse the following data and surface the most important insights.\n\n[Paste your data here]',
                forgeRiSteps: '1. Identify key trends and patterns.\n2. Highlight anomalies or outliers.\n3. Draw actionable conclusions.\n4. Suggest next steps.',
                forgeRiEndGoal: 'The business team should be able to make a decision based on your analysis.',
                forgeRiNarrowing: 'Focus on business impact. Avoid statistical jargon unless essential.'
            }
        },
        {
            label: 'Content',
            icon: 'edit_note',
            framework: 'costar',
            values: {
                forgeCoContext: 'I need to create [type of content] for [platform/channel].',
                forgeCoObjective: 'Write [content type] about [topic] that [desired outcome].',
                forgeCoStyle: 'Engaging, informative, and optimised for the target platform.',
                forgeCoAudience: '[Describe your target audience]',
                forgeCoResponse: 'Return the full piece, ready to publish. Include a title and any relevant subheadings.'
            }
        },
        {
            label: 'Job Description',
            icon: 'work',
            framework: 'rtf',
            values: {
                forgeRtfRole: 'You are a senior HR business partner and recruitment specialist with deep experience in writing compelling job descriptions.',
                forgeRtfTask: 'Write a job description for the following role:\n\n[Job title and key details]',
                forgeRtfFormat: 'Structure with: About the role, Key responsibilities, Required skills, Nice to have. Use concise bullet points and inclusive language.'
            }
        },
        {
            label: 'Social Media',
            icon: 'share',
            framework: 'costar',
            values: {
                forgeCoContext: 'I manage the social media presence for [brand/company] and need to post about [topic].',
                forgeCoObjective: 'Create a social media post that drives engagement and [specific call to action].',
                forgeCoStyle: 'Platform-native tone. Short sentences. Emojis only if appropriate.',
                forgeCoAudience: '[Describe the followers/customers]',
                forgeCoResponse: 'Return: the main post text, 5 relevant hashtags, and a suggested image description.'
            }
        },
        {
            label: 'Meeting Agenda',
            icon: 'event_note',
            framework: 'risen',
            values: {
                forgeRiRole: 'You are an executive assistant renowned for running efficient, productive meetings.',
                forgeRiInstructions: 'Create a meeting agenda for the following:\n\n[Meeting purpose and attendees]',
                forgeRiSteps: '1. Define the meeting objective.\n2. List topics in priority order.\n3. Assign a time slot to each topic.\n4. Add a decision or action required for each.',
                forgeRiEndGoal: 'Attendees should arrive prepared and the meeting should end with clear action items.',
                forgeRiNarrowing: 'Keep it to one page. Use a table format with Time, Topic, Lead, Desired Outcome.'
            }
        },
        {
            label: 'Product Description',
            icon: 'shopping_bag',
            framework: 'rtf',
            values: {
                forgeRtfRole: 'You are a senior copywriter specialising in e-commerce product descriptions that convert browsers into buyers.',
                forgeRtfTask: 'Write a product description for:\n\n[Product name and details]',
                forgeRtfFormat: 'Start with a one-line hook. Follow with 3-4 benefits (not just features). End with a subtle urgency or reassurance statement. 150 words max.'
            }
        },
        {
            label: 'Learning Plan',
            icon: 'school',
            framework: 'costar',
            values: {
                forgeCoContext: 'I want to learn [skill/topic] from scratch and have [X hours per week] available.',
                forgeCoObjective: 'Create a structured 4-week learning plan to achieve [specific goal].',
                forgeCoStyle: 'Practical and step-by-step. Focus on hands-on practice over theory.',
                forgeCoAudience: 'Me — a beginner but committed learner.',
                forgeCoResponse: 'Return: Week-by-week breakdown. For each week: focus area, 3 specific resources, 1 practical exercise, and a checkpoint question.'
            }
        }
    ];

    window.openForgeWorkspace = function() {
        $('#forgeWorkspace')?.classList.add('open');
        $$('.nav-item[data-view]').forEach(el =>
            el.classList.toggle('active', el.dataset.view === 'forge'));
        setTimeout(() => $('#forgeFields textarea')?.focus(), 80);
    };

    function closeForgeWorkspace() {
        $('#forgeWorkspace')?.classList.remove('open');
        $$('.nav-item[data-view]').forEach(el =>
            el.classList.toggle('active', el.dataset.view === 'library'));
    }

    function renderForgeFields() {
        const container = $('#forgeFields');
        if (!container) return;
        if (!FORGE_FRAMEWORKS[state.forgeFramework || 'custom']) state.forgeFramework = 'custom';
        const fw = state.forgeFramework || 'custom';
        const def = FORGE_FRAMEWORKS[fw];
        if (!def) return;

        container.innerHTML = def.fields.map(f => {
            const saved = escapeHtml(state.forgeFieldValues?.[f.id] || '');
            const req = f.required ? '<span class="req">*</span> ' : '';
            return `<div class="forge-section">
      <label class="forge-label">
        <span class="material-symbols-outlined">${f.icon}</span>
        ${f.label} ${req}<span class="forge-hint">${f.hint}</span>
      </label>
      <textarea id="${f.id}" class="forge-input" rows="${f.rows}"
        placeholder="${f.placeholder.replace(/"/g, '&quot;')}">${saved}</textarea>
    </div>`;
        }).join('');

        def.fields.forEach(f => {
            const el = $(`#${f.id}`);
            if (!el) return;
            el.addEventListener('input', e => {
                if (!state.forgeFieldValues) state.forgeFieldValues = {};
                state.forgeFieldValues[f.id] = e.target.value;
                updateForgeOutput();
            });
        });

        const fsel = $('#forgeFrameworkSelect');
        if (fsel && fsel.value !== (state.forgeFramework || 'custom')) fsel.value = state.forgeFramework || 'custom';
        updateForgeOutput();
    }

    function assembleForgePrompt() {
        const fw = state.forgeFramework || 'custom';
        const fmt = state.forgeOutputFormat || 'markdown';
        const def = FORGE_FRAMEWORKS[fw];
        if (!def) return '';

        const tone = ($('#forgeToneSelect')?.value || '').trim();
        const sections = [];

        def.fields.forEach(f => {
            const val = ($(`#${f.id}`)?.value || '').trim();
            if (val) sections.push({
                label: f.label,
                value: val
            });
        });

        const hasToneField = def.fields.some(f => f.label.toLowerCase() === 'tone');
        if (tone && !hasToneField) sections.push({
            label: 'Tone',
            value: tone
        });

        if (!sections.length) return '';

        if (fmt === 'markdown') {
            return sections.map(s => `## ${s.label}\n${s.value}`).join('\n\n');
        }
        if (fmt === 'plain') {
            return sections.map(s => s.value).join('\n\n');
        }
        if (fmt === 'xml') {
            const tag = l => l.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
            return sections.map(s => `<${tag(s.label)}>\n${s.value}\n</${tag(s.label)}>`).join('\n\n');
        }
        return '';
    }

    function getForgeCompleteness() {
        const fw = state.forgeFramework || 'custom';
        const def = FORGE_FRAMEWORKS[fw];
        if (!def) return 0;
        let totalW = 0,
            filledW = 0;
        def.fields.forEach(f => {
            const w = f.weight || 1;
            totalW += w;
            if (($(`#${f.id}`)?.value || '').trim()) filledW += w;
        });
        return totalW ? Math.round((filledW / totalW) * 100) : 0;
    }

    function updateForgeOutput() {
        const out = $('#forgeOutput');
        const charCount = $('#forgeCharCount');
        const tokenCount = $('#forgeTokenCount');
        const qualityBar = $('#forgeQualityBar');
        const qualityLabel = $('#forgeQualityLabel');
        if (!out) return;

        const assembled = assembleForgePrompt();
        if (!assembled) {
            out.innerHTML = '<span class="hint">Fill in the fields on the left — your assembled prompt appears here live.</span>';
            if (charCount) charCount.textContent = '0 chars';
            if (tokenCount) tokenCount.textContent = '~0 tokens';
            if (qualityBar) {
                qualityBar.style.width = '0%';
                qualityBar.className = 'forge-quality-bar';
            }
            if (qualityLabel) qualityLabel.textContent = 'Completeness: 0%';
            return;
        }

        out.textContent = assembled;
        if (charCount) charCount.textContent = assembled.length.toLocaleString() + ' chars';
        if (tokenCount) tokenCount.textContent = '~' + Math.round(assembled.length / 4).toLocaleString() + ' tokens';

        const pct = getForgeCompleteness();
        if (qualityBar) {
            qualityBar.style.width = pct + '%';
            qualityBar.className = 'forge-quality-bar' + (pct >= 75 ? ' forge-quality-bar--high' : pct >= 40 ? ' forge-quality-bar--mid' : '');
        }
        if (qualityLabel) qualityLabel.textContent = 'Completeness: ' + pct + '%';
    }

    /* Custom frameworks: saved in the settings table, shown first in the dropdown as "My frameworks" */
    let forgeCustom = [];
    const forgeMyKey = id => 'my_' + id;

    function applyForgeCustom() {
        Object.keys(FORGE_FRAMEWORKS).filter(k => k.startsWith('my_')).forEach(k => delete FORGE_FRAMEWORKS[k]);
        forgeCustom.forEach(f => {
            FORGE_FRAMEWORKS[forgeMyKey(f.id)] = {
                label: f.name, mine: true,
                fields: f.fields.map((x, i) => ({
                    id: 'forgeMy_' + f.id + '_' + i, label: x.label, icon: 'edit_note', hint: x.hint || '',
                    rows: i === 0 ? 4 : 2, weight: i === 0 ? 3 : 1, required: i === 0, placeholder: x.placeholder || ''
                }))
            };
        });
        const sel = $('#forgeFrameworkSelect');
        if (!sel) return;
        sel.querySelectorAll('[data-forge-my]').forEach(el => el.remove());
        const group = document.createElement('optgroup');
        group.label = 'My frameworks';
        group.dataset.forgeMy = '1';
        group.innerHTML = forgeCustom.map(f =>
            `<option value="${forgeMyKey(f.id)}">${escapeHtml(f.name)}: ${escapeHtml(f.fields.map(x => x.label).join(' · '))}</option>`
        ).join('') + '<option value="__newfw">+ New framework…</option>';
        sel.insertBefore(group, sel.firstChild);
        sel.value = state.forgeFramework || 'custom';
        const edit = $('#forgeFwEditBtn');
        if (edit) edit.hidden = !(state.forgeFramework || '').startsWith('my_');
    }

    async function loadForgeCustom() {
        try { forgeCustom = await api('/settings/forge-frameworks') || []; } catch (e) { forgeCustom = []; }
        applyForgeCustom();
    }

    async function saveForgeCustom(list) {
        forgeCustom = await api('/settings/forge-frameworks', { method: 'POST', body: { frameworks: list } });
        applyForgeCustom();
    }

    function forgeFwRow(f) {
        const row = document.createElement('div');
        row.className = 'ffw-row';
        row.innerHTML = `<input class="form-input ffw-label" maxlength="40" placeholder="Part name">
            <input class="form-input ffw-hint" maxlength="120" placeholder="What to write here (optional)">
            <button type="button" class="icon-btn ffw-del" aria-label="Remove part"><span class="material-symbols-outlined">close</span></button>`;
        row.querySelector('.ffw-label').value = f.label || '';
        row.querySelector('.ffw-label').placeholder = f.letter ? `${f.letter} is for…` : 'Part name';
        row.querySelector('.ffw-hint').value = f.hint || '';
        return row;
    }

    function openForgeFwModal(existing) {
        let modal = $('#forgeFwModal');
        if (!modal) {
            modal = document.createElement('div');
            modal.className = 'modal-overlay';
            modal.id = 'forgeFwModal';
            modal.setAttribute('role', 'dialog');
            modal.setAttribute('aria-modal', 'true');
            modal.innerHTML = `<div class="modal-box-sm">
              <div class="modal-header"><h3 id="forgeFwTitle">New framework</h3>
                <button class="icon-btn" data-ffw-close aria-label="Close"><span class="material-symbols-outlined">close</span></button></div>
              <form id="forgeFwForm"><div class="modal-body">
                <div class="form-group"><label class="form-label" for="forgeFwName">Name or acronym</label>
                  <input id="forgeFwName" class="form-input" maxlength="40" placeholder="e.g. SPARK" required></div>
                <div class="form-group"><label class="form-label">Parts</label>
                  <p class="ffw-note">Type an acronym and a row appears for each letter. The first part is the main instruction.</p>
                  <div id="forgeFwRows" class="ffw-rows"></div>
                  <button type="button" class="btn btn-ghost btn-xs" id="forgeFwAdd"><span class="material-symbols-outlined">add</span> Add part</button></div>
              </div>
              <div class="modal-footer"><button type="button" class="btn btn-ghost ffw-remove" id="forgeFwDelete" hidden>Delete</button>
                <button type="button" class="btn btn-ghost" data-ffw-close>Cancel</button>
                <button type="submit" class="btn btn-primary"><span class="material-symbols-outlined">check</span> Save framework</button></div></form></div>`;
            const toastBox = $('#toastContainer');
            toastBox ? toastBox.before(modal) : document.body.appendChild(modal);
            const rows = $('#forgeFwRows');
            const touched = () => [...rows.querySelectorAll('.ffw-label, .ffw-hint')].some(i => i.value.trim());
            // An acronym builds one row per letter until the person starts typing into the rows
            $('#forgeFwName').addEventListener('input', e => {
                if (modal.dataset.editing || touched()) return;
                const letters = e.target.value.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 12);
                rows.innerHTML = '';
                (letters.length > 1 && letters === e.target.value.trim().toUpperCase() ? [...letters] : ['']).forEach(l => rows.appendChild(forgeFwRow({ letter: l })));
            });
            $('#forgeFwAdd').addEventListener('click', () => {
                if (rows.children.length >= 12) return toast('Up to 12 parts', 'warning');
                rows.appendChild(forgeFwRow({}));
                rows.lastElementChild.querySelector('input').focus();
            });
            rows.addEventListener('click', e => {
                const b = e.target.closest('.ffw-del');
                if (b && rows.children.length > 1) b.closest('.ffw-row').remove();
            });
            modal.addEventListener('click', e => { if (e.target === modal || e.target.closest('[data-ffw-close]')) modal.classList.remove('active'); });
            modal.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); modal.classList.remove('active'); } });
            $('#forgeFwDelete').addEventListener('click', async () => {
                const id = modal.dataset.editing;
                if (!id || !confirm('Delete this framework? Prompts you already saved are not affected.')) return;
                try {
                    await saveForgeCustom(forgeCustom.filter(f => f.id !== id));
                    state.forgeFramework = 'custom';
                    renderForgeFields(); applyForgeCustom();
                    modal.classList.remove('active');
                    toast('Framework deleted', 'success');
                } catch (err) { toast('Could not delete the framework', 'error'); }
            });
            $('#forgeFwForm').addEventListener('submit', async e => {
                e.preventDefault();
                const name = $('#forgeFwName').value.trim();
                const fields = [...rows.querySelectorAll('.ffw-row')].map(r => ({
                    label: r.querySelector('.ffw-label').value.trim(), hint: r.querySelector('.ffw-hint').value.trim()
                })).filter(f => f.label);
                if (!name) return toast('Give the framework a name', 'warning');
                if (!fields.length) return toast('Name at least one part', 'warning');
                const editing = modal.dataset.editing;
                let id = editing || name.toLowerCase().replace(/[^a-z0-9]/g, '') || 'fw';
                if (!editing) { const base = id; let n = 2; while (forgeCustom.some(f => f.id === id)) id = base + n++; }
                const old = forgeCustom.find(f => f.id === editing);
                const item = { id, name, fields: fields.map((f, i) => Object.assign({}, old && old.fields[i] && old.fields[i].label === f.label ? old.fields[i] : {}, f)) };
                const list = editing ? forgeCustom.map(f => f.id === editing ? item : f) : forgeCustom.concat(item);
                if (list.length > 50) return toast('Up to 50 frameworks', 'warning');
                try {
                    await saveForgeCustom(list);
                    state.forgeFramework = forgeMyKey(id);
                    renderForgeFields(); applyForgeCustom();
                    modal.classList.remove('active');
                    toast(editing ? 'Framework updated' : 'Framework saved: ' + name, 'success');
                } catch (err) { toast('Could not save the framework', 'error'); }
            });
        }
        const rows = $('#forgeFwRows');
        rows.innerHTML = '';
        modal.dataset.editing = existing ? existing.id : '';
        $('#forgeFwTitle').textContent = existing ? 'Edit framework' : 'New framework';
        $('#forgeFwName').value = existing ? existing.name : '';
        $('#forgeFwDelete').hidden = !existing;
        (existing ? existing.fields : [{}]).forEach(f => rows.appendChild(forgeFwRow(f)));
        modal.classList.add('active');
        setTimeout(() => $('#forgeFwName').focus(), 60);
    }

    function initForgeWorkspace() {
        const ws = $('#forgeWorkspace');
        if (!ws) return;

        if (!state.forgeFramework) state.forgeFramework = 'custom';
        if (!state.forgeOutputFormat) state.forgeOutputFormat = 'markdown';
        if (!state.forgeFieldValues) state.forgeFieldValues = {};

        // Render template chips
        const chipsEl = $('#forgeTemplateChips');
        if (chipsEl) {
            chipsEl.innerHTML = FORGE_TEMPLATES.map((t, i) =>
                `<button class="forge-template-chip" data-tpl="${i}">` +
                `<span class="material-symbols-outlined">${t.icon}</span>${t.label}` +
                `</button>`
            ).join('');
            chipsEl.addEventListener('click', e => {
                const btn = e.target.closest('[data-tpl]');
                if (!btn) return;
                const t = FORGE_TEMPLATES[+btn.dataset.tpl];
                if (!t) return;
                state.forgeFramework = t.framework;
                state.forgeFieldValues = {
                    ...t.values
                };
                const fsel = $('#forgeFrameworkSelect');
                if (fsel) fsel.value = t.framework;
                renderForgeFields();
                toast('Template loaded — edit the placeholders', 'success');
            });
        }

        // Framework dropdown switching
        $('#forgeFrameworkSelect')?.addEventListener('change', e => {
            if (e.target.value === '__newfw') {
                e.target.value = state.forgeFramework || 'custom';
                return openForgeFwModal();
            }
            const currentDef = FORGE_FRAMEWORKS[state.forgeFramework || 'custom'];
            if (currentDef) {
                currentDef.fields.forEach(f => {
                    const el = $(`#${f.id}`);
                    if (el) {
                        if (!state.forgeFieldValues) state.forgeFieldValues = {};
                        state.forgeFieldValues[f.id] = el.value;
                    }
                });
            }
            state.forgeFramework = e.target.value;
            renderForgeFields();
            const edit = $('#forgeFwEditBtn');
            if (edit) edit.hidden = !state.forgeFramework.startsWith('my_');
        });

        // New and Edit buttons for custom frameworks sit beside the dropdown
        const fsel = $('#forgeFrameworkSelect');
        if (fsel && !$('#forgeFwNewBtn')) {
            fsel.insertAdjacentHTML('afterend',
                '<button type="button" class="btn btn-ghost btn-xs" id="forgeFwNewBtn" title="Make your own framework"><span class="material-symbols-outlined">add</span> New</button>' +
                '<button type="button" class="btn btn-ghost btn-xs" id="forgeFwEditBtn" hidden><span class="material-symbols-outlined">edit</span> Edit</button>');
            $('#forgeFwNewBtn').addEventListener('click', () => openForgeFwModal());
            $('#forgeFwEditBtn').addEventListener('click', () => {
                const f = forgeCustom.find(x => forgeMyKey(x.id) === state.forgeFramework);
                if (f) openForgeFwModal(f);
            });
        }
        loadForgeCustom();

        // Output format toggle
        $('#forgeFormatTabs')?.addEventListener('click', e => {
            const btn = e.target.closest('[data-format]');
            if (!btn) return;
            state.forgeOutputFormat = btn.dataset.format;
            $$('#forgeFormatTabs .forge-format-tab').forEach(t =>
                t.classList.toggle('active', t.dataset.format === btn.dataset.format));
            updateForgeOutput();
        });

        // Tone select
        $('#forgeToneSelect')?.addEventListener('change', updateForgeOutput);

        // Copy assembled prompt
        $('#forgeCopyBtn')?.addEventListener('click', async () => {
            const text = assembleForgePrompt();
            if (!text) {
                toast('Nothing to copy yet', 'warning');
                return;
            }
            const ok = await copyToClipboard(text);
            if (ok) toast('Prompt copied to clipboard', 'success');
        });

        // Clear all fields
        $('#forgeClearBtn')?.addEventListener('click', () => {
            state.forgeFieldValues = {};
            const def = FORGE_FRAMEWORKS[state.forgeFramework || 'custom'];
            if (def) def.fields.forEach(f => {
                const el = $(`#${f.id}`);
                if (el) el.value = '';
            });
            const ti = $('#forgeTitleInput');
            if (ti) ti.value = '';
            const ts = $('#forgeToneSelect');
            if (ts) ts.value = '';
            updateForgeOutput();
            toast('Cleared', 'success');
        });

        // Save assembled prompt to library
        $('#forgeSaveBtn')?.addEventListener('click', async () => {
            const text = assembleForgePrompt();
            if (!text) {
                toast('Add at least a task before saving', 'warning');
                return;
            }
            const title = ($('#forgeTitleInput')?.value || '').trim() ||
                'Forged prompt — ' + new Date().toLocaleDateString('en-GB');
            try {
                const result = await api('/prompts', {
                    method: 'POST',
                    body: {
                        title,
                        content: text,
                        description: 'Built with Prompt Forge',
                        categories: 'Prompt Engineering',
                        tags: 'forge'
                    }
                });
                await loadPrompts();
                await loadFilterOptions();
                toast('Saved to library: ' + title, 'success');
                closeForgeWorkspace();
                if (result && result.id) setTimeout(() => openDetail(result.id), 200);
            } catch (err) {
                toast('Could not save prompt', 'error');
            }
        });

        // Close
        $('#closeForgeBtn')?.addEventListener('click', closeForgeWorkspace);
        ws.addEventListener('keydown', e => {
            if (e.key === 'Escape') closeForgeWorkspace();
        });

        renderForgeFields();
    }

    /* ============================================================================
       PROMPT LAB WORKSPACE
