/* Prompt Builder Pro: Block Studio and Your Blocks.
   Users design their own blocks: inputs, outputs, settings, instructions, and whole agent or team blocks.
   Saved blocks live in the database (component_blocks, category "yours") so they also appear in the Component Library.
   This file loads right after the engine and before builder-pro.js. It only extends the engine's shared BLOCKS, LIBRARY
   and CATEGORIES objects and never assigns to the engine's exports. */
(function () {
    "use strict";
    const PB = window.PLBuilder;
    if (!PB || window.PLBlockStudio) return;
    const PE = PB.engine, BLOCKS = PE.BLOCKS, LIBRARY = PE.LIBRARY, CATEGORIES = PE.CATEGORIES;
    const CACHE = "prompt-builder-pro.custom-blocks.v2", LEGACY = "prompt-builder-pro.custom-blocks.v1", PREFIX = "user_block_";
    const TOKEN = /\{\{\s*(input|output|setting)\s*:\s*([\w.-]+)\s*\}\}/g;
    // {{inputs}} and {{outputs}} list every port this copy shows with what is wired to it. {{input_count}} and {{output_count}} are the numbers.
    const GROUP = /\{\{\s*(inputs|outputs|input_count|output_count)\s*\}\}/g;

    const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const slug = s => String(s || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 32);
    const toast = (m, k) => { if (window.PL_toast) window.PL_toast(m, k || "info"); };
    const clone = o => JSON.parse(JSON.stringify(o));
    const ms = (name, cls) => `<span class="material-symbols-outlined${cls ? " " + cls : ""}" aria-hidden="true">${name}</span>`;
    const listOf = a => a.length > 1 ? a.slice(0, -1).join(", ") + " and " + a[a.length - 1] : a[0] || "";

    const PORT_TYPES = [["text", "Text"], ["prompt", "Prompt"], ["list", "List"], ["json", "Data (JSON)"], ["number", "Number"], ["flag", "Yes or no"]];
    const SETTING_TYPES = [["text", "Short text"], ["textarea", "Long text"], ["number", "Number"], ["select", "Dropdown"]];
    const ROLES = [
        { id: "standard", name: "Standard block", icon: "widgets", line: "Adds its text to a section of the prompt, like a role or a rule." },
        { id: "worker", name: "Agent", icon: "smart_toy", line: "One team member with one job. Wire it to other agents." },
        { id: "reviewer", name: "Reviewer", icon: "fact_check", line: "Checks work, then sends it back or decides." },
        { id: "coordinator", name: "Team coordinator", icon: "hub", line: "Briefs a team of agents you choose, one per output." }
    ];
    const ICON_SET = ["widgets", "smart_toy", "psychology", "travel_explore", "edit_note", "fact_check", "balance", "hub", "forum", "rule", "bolt", "lightbulb", "shield", "translate", "code", "analytics", "inventory_2", "support_agent", "auto_awesome", "tune", "splitscreen", "call_merge"];
    const SECTIONS = PE.SECTIONS.filter(s => s.id !== "agents");
    const SECTION_IDS = SECTIONS.map(s => s.id);

    /* ---------------- definitions ---------------- */
    let defs = [];
    let teams = [];
    let plainRows = [];
    const TEAMS = "prompt-builder-pro.teams.v1";
    const typeLabel = t => (PORT_TYPES.find(x => x[0] === t) || PORT_TYPES[0])[1];

    function uniqueIds(list) {
        const seen = new Set();
        list.forEach(item => {
            let id = item.id || "item", n = 2;
            while (seen.has(id)) id = (item.id || "item") + "_" + n++;
            item.id = id;
            seen.add(id);
        });
        return list;
    }
    function portsOf(list) {
        return uniqueIds((Array.isArray(list) ? list : []).map(p => {
            const label = String(p && p.label || "").trim().slice(0, 40);
            if (!label) return null;
            return { id: slug(p.id || label) || "port", label, type: PORT_TYPES.some(t => t[0] === p.type) ? p.type : "text", desc: String(p.desc || "").trim().slice(0, 160), required: !!p.required };
        }).filter(Boolean));
    }
    function settingsOf(list) {
        return uniqueIds((Array.isArray(list) ? list : []).map(s => {
            const label = String(s && s.label || "").trim().slice(0, 40);
            if (!label) return null;
            const type = SETTING_TYPES.some(t => t[0] === s.type) ? s.type : "text";
            const options = type === "select" ? (Array.isArray(s.options) ? s.options : String(s.options || "").split(",")).map(o => String(o).trim()).filter(Boolean).slice(0, 24) : [];
            let def = s.defaultValue == null ? "" : String(s.defaultValue);
            if (type === "select" && options.length && !options.includes(def)) def = options[0];
            return { id: slug(s.id || label) || "setting", label, type, defaultValue: def, options };
        }).filter(Boolean));
    }
    // Adjustable counts. A side is either fixed rows or one named group of 1 to DYN_LIMIT ports whose number each copy chooses.
    const DYN_LIMIT = 12;
    function dynSide(x, fallbackName) {
        if (!x || typeof x !== "object") return null;
        const num = (v, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? n : d; };
        const min = Math.max(1, Math.min(DYN_LIMIT, num(x.min, 1)));
        const max = Math.max(min, Math.min(DYN_LIMIT, num(x.max, 4)));
        const count = Math.max(min, Math.min(max, num(x.count, min)));
        return { name: String(x.name || fallbackName).trim().slice(0, 30) || fallbackName, type: PORT_TYPES.some(t => t[0] === x.type) ? x.type : "text", min, max, count };
    }
    // Every port the group could ever show. Ids stay in_1, in_2 and so on, so renaming the group never breaks a wire.
    const genPorts = (prefix, g) => Array.from({ length: g.max }, (_, i) => ({ id: prefix + "_" + (i + 1), label: g.name + " " + (i + 1), type: g.type, desc: "", required: false }));
    // The ports one copy shows: all of the fixed ones, or the first n of an adjustable group.
    function activePorts(d, config) {
        const c = config || {}, dy = d.dynamic || {};
        const pick = (list, g, key) => {
            if (!g) return list;
            const n = Math.round(Number(c[key]));
            return list.slice(0, Number.isFinite(n) ? Math.max(g.min, Math.min(g.max, n)) : g.count);
        };
        return { inputs: pick(d.inputs, dy.inputs, "inputCount"), outputs: pick(d.outputs, dy.outputs, "outputCount") };
    }
    // Any saved shape (older versions included) comes back as one clean definition, or null.
    function normalise(raw) {
        if (!raw || typeof raw !== "object") return null;
        const label = String(raw.label || "").trim().slice(0, 60);
        if (!label) return null;
        const role = ROLES.some(r => r.id === raw.role) ? raw.role : raw.category === "agents" ? "worker" : "standard";
        const d = {
            schema: 2, kind: "builder-block", type: String(raw.type || ""), label,
            hint: String(raw.hint || "").trim().slice(0, 120), about: String(raw.about || "").trim().slice(0, 400),
            icon: ICON_SET.includes(raw.icon) ? raw.icon : role === "standard" ? "widgets" : "smart_toy",
            role, section: SECTION_IDS.includes(raw.section) ? raw.section : "instructions",
            inputs: portsOf(raw.inputs), outputs: portsOf(raw.outputs), settings: settingsOf(raw.settings),
            template: String(raw.template != null ? raw.template : "").slice(0, 8000), roster: {}
        };
        const dyIn = dynSide(raw.dynamic && raw.dynamic.inputs, "Input");
        const dyOut = role === "coordinator" ? null : dynSide(raw.dynamic && raw.dynamic.outputs, "Output");
        if (dyIn || dyOut) {
            d.dynamic = { inputs: dyIn, outputs: dyOut };
            if (dyIn) d.inputs = genPorts("in", dyIn);
            if (dyOut) d.outputs = genPorts("out", dyOut);
        }
        if (!/^[A-Za-z0-9_]+$/.test(d.type)) d.type = PREFIX + (slug(label) || "block") + "_" + Date.now().toString(36);
        if (role === "coordinator" && raw.roster && typeof raw.roster === "object") {
            d.outputs.forEach(o => { if (typeof raw.roster[o.id] === "string" && raw.roster[o.id]) d.roster[o.id] = raw.roster[o.id]; });
        }
        if (raw.dbId) d.dbId = raw.dbId;
        return d;
    }

    function toBlock(d) {
        const agent = d.role !== "standard";
        const fields = [{ key: "content", label: agent ? "Agent instructions" : "Instructions", type: "textarea", rows: 8, placeholder: "" }];
        const defaults = { title: d.label, content: d.template };
        d.settings.forEach(s => {
            fields.push({ key: "setting_" + s.id, label: s.label, type: s.type, options: s.options, rows: 3, placeholder: "" });
            defaults["setting_" + s.id] = s.type === "number" && s.defaultValue !== "" && !isNaN(Number(s.defaultValue)) ? Number(s.defaultValue) : s.defaultValue;
        });
        const dy = d.dynamic || {};
        const counts = [];
        const dynBlock = {};
        [["inputs", "inputCount", "Number of inputs"], ["outputs", "outputCount", "Number of outputs"]].forEach(([side, key, label]) => {
            const g = dy[side];
            if (!g) return;
            counts.push({ key, label, type: "count", min: g.min, max: g.max, def: g.count });
            defaults[key] = g.count;
            dynBlock[side] = { key, min: g.min, max: g.max, def: g.count };
        });
        fields.unshift(...counts);
        const ins = d.inputs.map(p => ({ id: p.id, label: p.label, type: p.type, desc: p.desc, required: p.required }));
        const outs = d.outputs.map(p => ({ id: p.id, label: p.label, type: p.type, desc: p.desc }));
        const roleName = (ROLES.find(r => r.id === d.role) || ROLES[0]).name.toLowerCase();
        return {
            type: d.type, label: d.label, hint: d.hint || "Your own " + roleName,
            about: d.about || `Your own ${roleName}. ${ins.length ? "It takes in " + listOf(ins.map(p => p.label)) + "." : "It has no inputs, so it only feeds other blocks."} ${outs.length ? "It hands out " + listOf(outs.map(p => p.label)) + "." : ""}`.trim(),
            use: [
                ins.length ? "Wire into: " + ins.map(p => p.label + (p.desc ? " (" + p.desc + ")" : "")).join("; ") + "." : "Wire its output into any block that needs it.",
                dy.inputs || dy.outputs ? "Use the + and - controls in its settings to choose how many " + (dy.inputs && dy.outputs ? "inputs and outputs" : dy.inputs ? "inputs" : "outputs") + " this copy has." : "Fill in the settings below to change how it behaves. Each copy on the canvas keeps its own settings.",
                "Use the pencil in Your Blocks to change the design. Copies already on the canvas keep their own text."
            ],
            category: agent ? "agents" : "yours", kind: agent ? d.role : "custom", glyph: "", section: agent ? "agents" : d.section,
            inputs: ins.length ? ins : false, outputs: outs.length ? outs : [{ id: "out", label: "Next" }],
            fields, defaults, customBlock: true, icon: d.icon, def: d,
            dynamic: Object.keys(dynBlock).length ? dynBlock : undefined
        };
    }

    function register(raw) {
        const d = normalise(raw);
        if (!d) return null;
        const b = toBlock(d);
        BLOCKS[d.type] = b;
        const i = LIBRARY.findIndex(x => x.type === d.type);
        if (i < 0) LIBRARY.push(b); else LIBRARY[i] = b;
        const k = defs.findIndex(x => x.type === d.type);
        if (k < 0) defs.push(d); else defs[k] = d;
        syncSpawn();
        return d;
    }
    function unregister(type) {
        delete BLOCKS[type];
        const i = LIBRARY.findIndex(x => x.type === type);
        if (i >= 0) LIBRARY.splice(i, 1);
        defs = defs.filter(x => x.type !== type);
        syncSpawn();
    }
    if (!CATEGORIES.some(c => c.id === "yours")) CATEGORIES.unshift({ id: "yours", label: "Your Blocks", chip: "Yours" });

    // A team coordinator lists the agent each output briefs, so "Add its agents and wire them" works for it too.
    function syncSpawn() {
        const spawn = window.PLBuilderSpawn = window.PLBuilderSpawn || {};
        defs.forEach(d => {
            delete spawn[d.type];
            if (d.role !== "coordinator") return;
            const map = {};
            d.outputs.forEach(o => {
                const t = d.roster && d.roster[o.id];
                if (!t || !BLOCKS[t] || t === d.type) return;
                const ins = BLOCKS[t].inputs;
                map[o.id] = [t, Array.isArray(ins) && ins[0] ? ins[0].id : "in"];
            });
            if (Object.keys(map).length) spawn[d.type] = map;
        });
    }

    /* ---------------- compiling ---------------- */
    // Tokens are resolved on a copy of the nodes, so the text stored on the canvas never changes.
    function resolve(d, config, io, samples) {
        const c = config || {}, ins = (io && io.ins) || [], outs = (io && io.outs) || [];
        const act = activePorts(d, c);
        const lines = (list, found, word) => list.map(p => {
            const hit = [...new Set(found.filter(e => e.port === p.id).map(e => e[word]))];
            return `- ${p.label}${p.desc ? " (" + p.desc + ")" : ""}${samples && word === "from" ? ", given under INPUTS" : hit.length ? ", " + word + " " + listOf(hit) : ", nothing connected"}`;
        }).join("\n");
        return String(c.content == null ? "" : c.content).replace(TOKEN, (m, kind, key) => {
            if (kind === "setting") {
                const s = d.settings.find(x => x.id === key);
                if (!s) return m;
                const v = c["setting_" + key];
                return String(v === undefined || v === "" ? s.defaultValue : v);
            }
            if (kind === "input") {
                const p = d.inputs.find(x => x.id === key);
                if (!p) return m;
                if (!act.inputs.includes(p)) return `the "${p.label}" (not in use on this copy)`;
                if (samples) return `the "${p.label}" given under INPUTS`;
                const from = ins.filter(e => e.port === key).map(e => e.from);
                return from.length ? `the "${p.label}" supplied by ${listOf([...new Set(from)])}` : `the "${p.label}" (nothing is connected to it yet)`;
            }
            const p = d.outputs.find(x => x.id === key);
            return p ? `"${p.label}"` : m;
        }).replace(GROUP, (m, word) => {
            if (word === "inputs") return lines(act.inputs, ins, "from") || "(no inputs)";
            if (word === "outputs") return lines(act.outputs, outs, "to") || "(no outputs)";
            return String(word === "input_count" ? act.inputs.length : act.outputs.length);
        });
    }
    function prepare(nodes, edges) {
        const byId = new Map(nodes.map(n => [n.id, n]));
        return nodes.map(n => {
            const b = BLOCKS[n.type];
            if (!b || !b.customBlock) return n;
            const ins = (edges || []).filter(e => e.to === n.id).map(e => {
                const src = byId.get(e.from);
                return { port: e.toPort || "in", from: src ? PE.titleOf(src) : "" };
            }).filter(e => e.from);
            const outs = (edges || []).filter(e => e.from === n.id).map(e => {
                const tgt = byId.get(e.to);
                return { port: e.fromPort, to: tgt ? PE.titleOf(tgt) : "" };
            }).filter(e => e.to);
            const content = resolve(b.def, n.config, { ins, outs });
            return Object.assign({}, n, { config: Object.assign({}, n.config, { content }) });
        });
    }
    // Component Library text: tokens become [blanks], the same convention the library already uses.
    function plainBody(d) {
        return d.template.replace(TOKEN, (m, kind, key) => {
            const list = kind === "input" ? d.inputs : kind === "output" ? d.outputs : d.settings;
            const p = list.find(x => x.id === key);
            if (!p) return m;
            return kind === "setting" && p.defaultValue ? p.defaultValue : "[" + p.label + "]";
        }).replace(GROUP, (m, word) => (word === "inputs" ? "[inputs]" : word === "outputs" ? "[outputs]" : String(activePorts(d, {})[word === "input_count" ? "inputs" : "outputs"].length))).trim();
    }

    /* ---------------- storage ---------------- */
    function readCache() {
        try {
            const raw = JSON.parse(localStorage.getItem(CACHE) || localStorage.getItem(LEGACY) || "[]");
            return Array.isArray(raw) ? raw : [];
        } catch (e) { return []; }
    }
    function writeCache() {
        try { localStorage.setItem(CACHE, JSON.stringify(defs)); localStorage.setItem(TEAMS, JSON.stringify(teams)); } catch (e) { /* the database copy still holds */ }
    }
    function readTeamCache() {
        try {
            const raw = JSON.parse(localStorage.getItem(TEAMS) || "[]");
            return Array.isArray(raw) ? raw : [];
        } catch (e) { return []; }
    }
    // A team block is a saved canvas: every block and wire, stored with keys instead of canvas ids.
    function registerTeam(raw) {
        if (!raw || raw.kind !== "builder-team" || !raw.id || !Array.isArray(raw.nodes) || !Array.isArray(raw.edges)) return null;
        const t = {
            schema: 1, kind: "builder-team", id: String(raw.id), label: String(raw.label || "Team").slice(0, 60), hint: String(raw.hint || "").slice(0, 120),
            nodes: raw.nodes.filter(n => n && n.key && n.type).slice(0, 500).map(n => ({ key: String(n.key), type: String(n.type), x: Number(n.x) || 0, y: Number(n.y) || 0, config: n.config && typeof n.config === "object" ? n.config : {} })),
            edges: raw.edges.filter(e => e && e.from && e.to && e.fromPort).map(e => ({ from: String(e.from), fromPort: String(e.fromPort), to: String(e.to), toPort: String(e.toPort || "in") })),
            text: String(raw.text || "")
        };
        t.size = t.nodes.length;
        if (!t.size) return null;
        if (raw.dbId) t.dbId = raw.dbId;
        const i = teams.findIndex(x => x.id === t.id);
        if (i < 0) teams.push(t); else teams[i] = t;
        return t;
    }
    const http = (url, opt) => fetch(url, Object.assign({ credentials: "same-origin", headers: { "Content-Type": "application/json" } }, opt));
    function payload(d) {
        const def = clone(d);
        delete def.dbId;
        if (d.kind === "builder-team") {
            delete def.text;
            return { name: d.label, category: "yours", body: d.text || d.label, description: d.hint || "", definition: def };
        }
        return { name: d.label, category: "yours", body: plainBody(d) || d.label, description: d.hint || "", definition: def };
    }
    async function dbSave(d) {
        const res = d.dbId
            ? await http("/api/components/" + d.dbId, { method: "PUT", body: JSON.stringify(payload(d)) })
            : await http("/api/components", { method: "POST", body: JSON.stringify(payload(d)) });
        if (!res.ok) throw new Error("save " + res.status);
        const row = await res.json();
        d.dbId = row.id;
        return row;
    }
    async function dbDelete(d) {
        if (!d.dbId) return;
        const res = await http("/api/components/" + d.dbId, { method: "DELETE" });
        if (!res.ok) throw new Error("delete " + res.status);
    }
    // The Component Library lists what is in Your Blocks, so it needs the plain text version of each block.
    function publish() {
        const rows = defs.map(d => ({ label: d.label, text: plainBody(d) || d.label, icon: d.icon, def: d.type }))
            .concat(teams.map(t => ({ label: t.label, text: t.text || t.label, icon: "groups", def: "" })), plainRows);
        window.__plYoursRows = rows;
        if (typeof window.PL_setYourBlocks === "function") window.PL_setYourBlocks(rows);
    }
    function refreshHost() {
        const host = window.__pb;
        return host && host.refreshBlocks ? host.refreshBlocks() : 0;
    }

    // Starter Your Block, saved once per install. A flag stops it coming back if you delete it.
    const SEED_FLAG = "builder_seed_template", SEED_LOCAL = "prompt-builder-pro.seed.template.v1";
    const SEED_TEMPLATE = {
        type: "user_block_template", label: "Template", icon: "edit_note", role: "standard", section: "instructions",
        hint: "A reusable skeleton with fill-in slots",
        about: "A reusable prompt skeleton. Fill in each setting, or wire context into it, and it adds the finished template to the prompt.",
        inputs: [{ id: "details_in", label: "Details in", desc: "Anything the template should draw on" }],
        outputs: [{ id: "next", label: "Next" }],
        settings: [
            { id: "template_name", label: "Template name", type: "text", defaultValue: "[template name]" },
            { id: "purpose", label: "Purpose", type: "text", defaultValue: "[what this template produces]" },
            { id: "use_when", label: "Use when", type: "text", defaultValue: "[the situation it suits]" },
            { id: "inputs_to_fill", label: "Inputs to fill in", type: "textarea", defaultValue: "- [input 1]\n- [input 2]\n- [input 3]" },
            { id: "structure", label: "Structure", type: "textarea", defaultValue: "1. [section 1]\n2. [section 2]\n3. [section 3]" },
            { id: "rules", label: "Rules", type: "textarea", defaultValue: "- [rule 1]\n- [rule 2]" },
            { id: "output_format", label: "Output", type: "text", defaultValue: "[format and length]" }
        ],
        template: "Template: {{setting:template_name}}\n\nPurpose: {{setting:purpose}}\nUse when: {{setting:use_when}}\n\nInputs to fill in:\n{{setting:inputs_to_fill}}\n\nStructure:\n{{setting:structure}}\n\nRules:\n{{setting:rules}}\n\nOutput: {{setting:output_format}}"
    };
    async function seedTemplate() {
        try { if (window.PL_prefs && window.PL_prefs.ready) await window.PL_prefs.ready; } catch (e) { /* the local flag still applies */ }
        let done = false;
        try { done = !!(window.PL_prefs && window.PL_prefs.get(SEED_FLAG)) || localStorage.getItem(SEED_LOCAL) === "1"; } catch (e) { /* storage blocked */ }
        if (done) return;
        const mark = () => {
            try { if (window.PL_prefs) window.PL_prefs.set(SEED_FLAG, true); } catch (e) { /* ignore */ }
            try { localStorage.setItem(SEED_LOCAL, "1"); } catch (e) { /* ignore */ }
        };
        if (defs.some(d => d.type === SEED_TEMPLATE.type)) return mark();
        const d = normalise(clone(SEED_TEMPLATE));
        try { await dbSave(d); register(d); mark(); } catch (e) { /* the database was unreachable: try again next launch */ }
    }

    async function load() {
        let rows = null;
        try {
            const res = await http("/api/components");
            if (res.ok) rows = await res.json();
        } catch (e) { /* offline: the cached copy is used */ }
        if (!Array.isArray(rows)) return false;
        const local = defs.slice(), localTeams = teams.slice();
        const fromDb = [], teamsDb = [];
        plainRows = [];
        rows.forEach(r => {
            const def = r.definition;
            if (def && def.kind === "builder-block" && def.type) fromDb.push(Object.assign({}, def, { dbId: r.id }));
            else if (def && def.kind === "builder-team" && def.id) teamsDb.push(Object.assign({}, def, { dbId: r.id, text: r.body }));
            else plainRows.push({ label: r.name, text: r.body, icon: "widgets", def: "" });
        });
        fromDb.forEach(register);
        teamsDb.forEach(registerTeam);
        const known = new Set(fromDb.map(d => d.type)), knownTeams = new Set(teamsDb.map(t => t.id));
        // Blocks that exist only on this device (an older version, or saved while the database was unreachable) move into the database.
        for (const d of local) {
            if (known.has(d.type)) continue;
            const copy = Object.assign({}, d, { dbId: undefined });
            try { await dbSave(copy); register(copy); } catch (e) { register(d); }
        }
        for (const t of localTeams) {
            if (knownTeams.has(t.id)) continue;
            const copy = Object.assign({}, t, { dbId: undefined });
            try { await dbSave(copy); registerTeam(copy); } catch (e) { registerTeam(t); }
        }
        await seedTemplate();
        writeCache();
        publish();
        return true;
    }

    // Cached blocks register at once, so a saved flow never loses its custom blocks while the database is read.
    readCache().forEach(register);
    readTeamCache().forEach(registerTeam);
    const ready = Promise.race([
        load().catch(() => false),
        new Promise(resolveTimer => setTimeout(() => resolveTimer(false), 4000))
    ]).then(ok => { if (ok) refreshHost(); publish(); return ok; });

    /* ---------------- starters ---------------- */
    const STARTERS = [
        {
            id: "blank", name: "Blank block", icon: "widgets", line: "A standard block with one input and one output.",
            def: { role: "standard", icon: "widgets", section: "instructions", inputs: [{ label: "Context in" }], outputs: [{ label: "Next" }], settings: [], template: "" }
        },
        {
            id: "agent", name: "Agent", icon: "smart_toy", line: "A specialist with a task in and a result out.",
            def: {
                role: "worker", icon: "smart_toy", label: "", hint: "",
                inputs: [{ id: "task", label: "Task in", desc: "What the agent has to do" }, { id: "context", label: "Context in", desc: "Background it may use" }],
                outputs: [{ label: "Result" }, { label: "Notes", desc: "Assumptions and open questions" }],
                settings: [{ label: "Specialism", type: "text", defaultValue: "domain expert" }],
                template: "Work as a {{setting:specialism}}. Use only {{input:task}} and {{input:context}}. Give a clear {{output:result}} first, then your {{output:notes}}: any assumption you made and anything you could not answer."
            }
        },
        {
            id: "reviewer", name: "Reviewer", icon: "fact_check", line: "Checks work against criteria and sends feedback.",
            def: {
                role: "reviewer", icon: "fact_check",
                inputs: [{ label: "Work in", desc: "The draft to check" }, { label: "Criteria", desc: "What good looks like" }],
                outputs: [{ label: "Verdict" }, { label: "Feedback", desc: "What to change" }],
                settings: [{ label: "Strictness", type: "select", options: ["lenient", "balanced", "strict"], defaultValue: "balanced" }],
                template: "Check {{input:work_in}} against {{input:criteria}}. Be {{setting:strictness}}. Give a {{output:verdict}} of pass or revise, then list each issue in {{output:feedback}} with one concrete fix."
            }
        },
        {
            id: "tracks", name: "Parallel tracks", icon: "splitscreen", line: "Adjustable inputs and outputs, run at once.",
            def: {
                role: "standard", icon: "splitscreen", section: "workflow", inputs: [], outputs: [], settings: [],
                dynamic: { inputs: { name: "Track in", type: "text", min: 2, max: 6, count: 2 }, outputs: { name: "Track out", type: "text", min: 2, max: 6, count: 2 } },
                template: "Run these {{input_count}} tracks in parallel, at the same time and independently of each other. Do not let one track change the result of another.\nInputs:\n{{inputs}}\nOutputs:\n{{outputs}}\nTrack n takes input n and produces output n."
            }
        },
        {
            id: "merge", name: "Merge", icon: "call_merge", line: "Adjustable inputs, one merged output.",
            def: {
                role: "standard", icon: "call_merge", section: "workflow", inputs: [], outputs: [{ label: "Merged" }],
                settings: [{ label: "Method", type: "select", options: ["combine everything", "reconcile conflicts", "keep the best parts"], defaultValue: "reconcile conflicts" }],
                dynamic: { inputs: { name: "Input", type: "text", min: 2, max: 8, count: 3 }, outputs: null },
                template: "Merge these {{input_count}} inputs into one output, {{output:merged}}. Method: {{setting:method}}.\n{{inputs}}\nKeep what agrees and name anything that conflicts."
            }
        },
        {
            id: "team", name: "Team coordinator", icon: "hub", line: "Briefs a Planner, Researcher, Writer and Critic, one per output.",
            def: {
                role: "coordinator", icon: "hub",
                inputs: [{ label: "Task in" }, { label: "Context in" }],
                outputs: [{ label: "Planner brief" }, { label: "Researcher brief" }, { label: "Writer brief" }, { label: "Review brief" }],
                roster: { planner_brief: "agent_planner", researcher_brief: "agent_researcher", writer_brief: "agent_writer", review_brief: "agent_critic" },
                settings: [{ label: "Rounds", type: "number", defaultValue: "2" }],
                template: "Run this team for up to {{setting:rounds}} rounds. Give each agent only the part of {{input:task_in}} it needs. Brief the Planner first, then the Researcher, then the Writer, and finish with the Critic."
            }
        },
        {
            id: "splitter", name: "Splitter", icon: "call_split", line: "Takes 1 to 2 inputs and splits them into up to 12 outputs.",
            def: {
                role: "standard", icon: "call_split", section: "workflow", inputs: [], outputs: [],
                settings: [{ label: "Split by", type: "select", options: ["topic", "step", "audience", "theme", "size"], defaultValue: "topic" }],
                dynamic: { inputs: { name: "Source in", type: "text", min: 1, max: 2, count: 1 }, outputs: { name: "Part out", type: "text", min: 1, max: 12, count: 3 } },
                template: "Split the source into {{output_count}} separate parts, divided by {{setting:split_by}}. Treat the {{input_count}} input(s) as one source, in order.\nSource:\n{{inputs}}\nParts:\n{{outputs}}\nEvery part must stand on its own, together the parts must cover all of the source, and no part may repeat another. Part n goes to output n."
            }
        },
        {
            id: "router", name: "Router", icon: "alt_route", line: "Sends a request down the one route that fits best.",
            def: {
                role: "standard", icon: "alt_route", section: "workflow",
                inputs: [{ label: "Request in", desc: "What needs routing" }, { label: "Rules", desc: "How to choose a route" }],
                outputs: [],
                settings: [{ label: "If no match", type: "select", options: ["use the first route", "use the last route", "ask for clarification"], defaultValue: "ask for clarification" }],
                dynamic: { inputs: null, outputs: { name: "Route", type: "text", min: 2, max: 8, count: 3 } },
                template: "Read {{input:request_in}} and choose the one route that fits it best, using {{input:rules}}. Send the request down that route only and leave the other routes empty. If no route fits, {{setting:if_no_match}}.\nThere are {{output_count}} routes:\n{{outputs}}"
            }
        },
        {
            id: "summariser", name: "Summariser", icon: "summarize", line: "Long text in, a short summary and key points out.",
            def: {
                role: "standard", icon: "summarize", section: "instructions",
                inputs: [{ label: "Text in", desc: "The material to summarise" }],
                outputs: [{ label: "Summary" }, { label: "Key points", type: "list" }],
                settings: [
                    { label: "Length", type: "select", options: ["one line", "short paragraph", "half a page"], defaultValue: "short paragraph" },
                    { label: "Audience", type: "text", defaultValue: "a busy reader" }
                ],
                template: "Summarise {{input:text_in}} for {{setting:audience}}. Write the {{output:summary}} as {{setting:length}}, then list the {{output:key_points}}, each as a single sentence. Add nothing that is not in the source."
            }
        },
        {
            id: "rewriter", name: "Rewriter", icon: "edit_note", line: "Rewrites text to a tone and style guide.",
            def: {
                role: "standard", icon: "edit_note", section: "instructions",
                inputs: [{ label: "Text in", desc: "The draft to rewrite" }, { label: "Style guide", desc: "Voice and rules to follow" }],
                outputs: [{ label: "Rewrite" }, { label: "Changes", desc: "What changed and why" }],
                settings: [
                    { label: "Tone", type: "text", defaultValue: "clear and direct" },
                    { label: "Mode", type: "select", options: ["keep the meaning exactly", "tighten", "expand"], defaultValue: "keep the meaning exactly" }
                ],
                template: "Rewrite {{input:text_in}} in a {{setting:tone}} tone, following {{input:style_guide}}. Mode: {{setting:mode}}. Give the {{output:rewrite}}, then a short {{output:changes}} list."
            }
        },
        {
            id: "extractor", name: "Extractor", icon: "data_object", line: "Pulls named fields out of a source as structured data.",
            def: {
                role: "standard", icon: "data_object", section: "instructions",
                inputs: [{ label: "Source in", desc: "The text to read" }, { label: "Fields", desc: "What to pull out" }],
                outputs: [{ label: "Data", type: "json" }, { label: "Gaps", desc: "Fields the source does not answer" }],
                settings: [{ label: "Missing value", type: "select", options: ["null", "not stated", "leave out"], defaultValue: "not stated" }],
                template: "From {{input:source_in}}, pull out each item named in {{input:fields}} and return them as {{output:data}}. Where the source does not say, use {{setting:missing_value}} and name the field in {{output:gaps}}. Do not guess."
            }
        },
        {
            id: "prompt_improver", name: "Prompt Improver", icon: "auto_awesome", line: "Turns a draft prompt into a clearer, more useful one.",
            def: {
                role: "standard", icon: "auto_awesome", section: "instructions",
                inputs: [{ label: "Draft prompt", type: "prompt", desc: "The prompt to improve" }, { label: "Context", desc: "Goals and constraints to preserve" }],
                outputs: [{ label: "Improved prompt", type: "prompt" }, { label: "Changes", type: "list", desc: "What changed and why" }],
                settings: [{ label: "Detail level", type: "select", options: ["concise", "balanced", "detailed"], defaultValue: "balanced" }],
                template: "Improve {{input:draft_prompt}} using {{input:context}}. Preserve the original intent and constraints; do not invent missing facts. Use a {{setting:detail_level}} level of detail. Return {{output:improved_prompt}}, then list the main {{output:changes}} and any unresolved questions."
            }
        },
        {
            id: "task_planner", name: "Task Planner", icon: "rule", line: "Turns a goal into practical steps and milestones.",
            def: {
                role: "standard", icon: "rule", section: "instructions",
                inputs: [{ label: "Goal", desc: "What needs to be achieved" }, { label: "Constraints", desc: "Resources, deadlines and limits" }],
                outputs: [{ label: "Steps", type: "list" }, { label: "Milestones", type: "list" }],
                settings: [{ label: "Plan detail", type: "select", options: ["overview", "practical", "detailed"], defaultValue: "practical" }],
                template: "Plan how to achieve {{input:goal}} within {{input:constraints}}. Use a {{setting:plan_detail}} level of detail. Provide ordered {{output:steps}} and measurable {{output:milestones}}. Identify dependencies and assumptions; do not invent dates or resources."
            }
        },
        {
            id: "brainstormer", name: "Brainstormer", icon: "lightbulb", line: "Generates varied ideas for a topic.",
            def: {
                role: "standard", icon: "lightbulb", section: "instructions",
                inputs: [{ label: "Topic", desc: "The subject or problem" }, { label: "Context", desc: "Audience, aims and limits" }],
                outputs: [{ label: "Ideas", type: "list" }],
                settings: [{ label: "Number of ideas", type: "number", defaultValue: "5" }, { label: "Style", type: "select", options: ["practical", "balanced", "experimental"], defaultValue: "balanced" }],
                template: "Brainstorm {{setting:number_of_ideas}} distinct ideas for {{input:topic}}, considering {{input:context}}. Aim for a {{setting:style}} style. Return {{output:ideas}} with a short explanation of each; avoid repeating the same idea."
            }
        },
        {
            id: "question_generator", name: "Question Generator", icon: "forum", line: "Creates useful questions for a topic or brief.",
            def: {
                role: "standard", icon: "forum", section: "instructions",
                inputs: [{ label: "Topic", desc: "The subject to explore" }, { label: "Context", desc: "Purpose and audience" }],
                outputs: [{ label: "Questions", type: "list" }],
                settings: [{ label: "Number of questions", type: "number", defaultValue: "5" }, { label: "Question type", type: "select", options: ["research", "interview", "clarification"], defaultValue: "research" }],
                template: "Create {{setting:number_of_questions}} useful {{setting:question_type}} questions about {{input:topic}}, using {{input:context}}. Return {{output:questions}} as a numbered list. Make each question distinct and open-ended where appropriate."
            }
        },
        {
            id: "test_case_designer", name: "Test Case Designer", icon: "fact_check", line: "Designs normal, edge and failure test cases.",
            def: {
                role: "standard", icon: "fact_check", section: "instructions",
                inputs: [{ label: "Requirement", desc: "What the system should do" }, { label: "Context", desc: "Relevant rules and constraints" }],
                outputs: [{ label: "Test cases", type: "list" }, { label: "Gaps", type: "list" }],
                settings: [{ label: "Detail level", type: "select", options: ["concise", "standard", "detailed"], defaultValue: "standard" }],
                template: "Design {{setting:detail_level}} test cases for {{input:requirement}} using {{input:context}}. Cover normal behaviour, edge cases and failures. In {{output:test_cases}}, include setup or inputs, actions and expected results. List unclear requirements and assumptions in {{output:gaps}}; do not claim tests were run."
            }
        },
        {
            id: "guardrails", name: "Guardrails", icon: "shield", line: "Creates clear rules and boundaries for a task.",
            def: {
                role: "standard", icon: "shield", section: "instructions",
                inputs: [{ label: "Task", desc: "The task the rules apply to" }, { label: "Constraints", desc: "Required boundaries and priorities" }],
                outputs: [{ label: "Rules", type: "list" }, { label: "Open questions", type: "list" }],
                settings: [{ label: "Rule style", type: "select", options: ["concise", "specific", "detailed"], defaultValue: "specific" }],
                template: "Write {{setting:rule_style}} guardrails for {{input:task}} using {{input:constraints}}. Return {{output:rules}} as actionable dos and don'ts, including how to handle missing information. List contradictions or missing details in {{output:open_questions}} rather than guessing."
            }
        },
        {
            id: "creative_brief", name: "Creative Brief", icon: "auto_awesome", line: "Shapes an idea into a brief for artwork, music or writing.",
            def: {
                role: "standard", icon: "auto_awesome", section: "instructions",
                inputs: [{ label: "Idea", desc: "The concept or starting point" }, { label: "Context", desc: "Audience, inspiration and constraints" }],
                outputs: [{ label: "Brief" }, { label: "Open questions", type: "list" }],
                settings: [{ label: "Medium", type: "select", options: ["artwork", "music", "writing", "other"], defaultValue: "artwork" }, { label: "Style", type: "text", defaultValue: "open to exploration" }],
                template: "Develop {{input:idea}} into a creative brief for {{setting:medium}}, using {{input:context}} and the style {{setting:style}}. In {{output:brief}}, cover the purpose, audience, mood, key elements and constraints. Put unspecified decisions in {{output:open_questions}} rather than presenting them as facts."
            }
        },
        {
            id: "comparer", name: "Comparer", icon: "compare_arrows", line: "Adjustable options in, a comparison and a pick out.",
            def: {
                role: "standard", icon: "compare_arrows", section: "instructions",
                inputs: [], outputs: [{ label: "Comparison" }, { label: "Recommendation" }],
                settings: [{ label: "Criteria", type: "text", defaultValue: "cost, effort and risk" }],
                dynamic: { inputs: { name: "Option", type: "text", min: 2, max: 8, count: 3 }, outputs: null },
                template: "Compare these {{input_count}} options against {{setting:criteria}}.\n{{inputs}}\nGive the {{output:comparison}} with one row per option, then a {{output:recommendation}} that names one option and the main reason. Say so if the options are too close to call."
            }
        }
    ];

    /* ---------------- studio ---------------- */
    let root = null, S = null, opener = null, discardTimer = null, deleteTimer = null;
    const $ = (sel, r) => (r || root).querySelector(sel);
    const $$ = (sel, r) => [...(r || root).querySelectorAll(sel)];
    const isOpen = () => !!root && !root.hidden;

    // lock = keys are pinned, as they are on a saved block (tokens and wires depend on them). New blocks let a key follow its name until it is edited.
    function working(def, lock) {
        const d = clone(def);
        const wrap = (list, withAgent) => (list || []).map(p => {
            const item = Object.assign({}, p, { _k: lock || p.id !== slug(p.label) });
            if (withAgent) item.agent = (def.roster || {})[p.id] || "";
            return item;
        });
        d.inputs = wrap(d.inputs); d.outputs = wrap(d.outputs, true);
        d.settings = (d.settings || []).map(s => Object.assign({}, s, { _k: lock || s.id !== slug(s.label), optionsText: (s.options || []).join(", ") }));
        const dy = def.dynamic || {};
        d.dynamic = { inputs: dy.inputs ? clone(dy.inputs) : null, outputs: dy.outputs ? clone(dy.outputs) : null };
        // A side that is adjustable keeps no rows of its own: its ports are generated. Fixed rows are kept hidden if the user switches back.
        if (d.dynamic.inputs) d.inputs = [];
        if (d.dynamic.outputs) d.outputs = [];
        return d;
    }
    function fresh(starterId) {
        const st = STARTERS.find(x => x.id === starterId) || STARTERS[0];
        const base = Object.assign({ label: "", hint: "", about: "", icon: "widgets", role: "standard", section: "instructions", inputs: [], outputs: [], settings: [], template: "", roster: {}, dynamic: null }, clone(st.def));
        base.inputs = base.inputs.map(p => Object.assign({ type: "text", desc: "" }, p, { id: slug(p.id || p.label) }));
        base.outputs = base.outputs.map(p => Object.assign({ type: "text", desc: "" }, p, { id: slug(p.id || p.label) }));
        base.settings = base.settings.map(s => Object.assign({ type: "text", defaultValue: "", options: [] }, s, { id: slug(s.id || s.label) }));
        const w = working(base, false);
        w.outputs.forEach(o => { o.agent = base.roster[o.id] || ""; });
        return w;
    }
    function collect(preview) {
        const d = S.def;
        const raw = {
            type: S.mode === "edit" ? S.type : "", label: d.label || (preview ? "Untitled block" : ""), hint: d.hint, about: d.about, icon: d.icon, role: d.role, section: d.section,
            template: d.template, dbId: S.dbId,
            inputs: d.inputs.map(p => ({ id: p.id, label: p.label, type: p.type, desc: p.desc, required: !!p.required })),
            outputs: d.outputs.map(p => ({ id: p.id, label: p.label, type: p.type, desc: p.desc })),
            settings: d.settings.map(s => ({ id: s.id, label: s.label, type: s.type, defaultValue: s.defaultValue, options: s.optionsText })),
            roster: {},
            dynamic: { inputs: d.dynamic && d.dynamic.inputs, outputs: d.role === "coordinator" ? null : d.dynamic && d.dynamic.outputs }
        };
        if (d.role === "coordinator") d.outputs.forEach(o => { if (o.agent && String(o.label).trim()) raw.roster[slug(o.id || o.label)] = o.agent; });
        return normalise(raw);
    }
    function validate() {
        const d = S.def, errors = [], warns = [], infos = [];
        if (!d.label.trim()) errors.push("Give the block a name.");
        [["inputs", "input"], ["outputs", "output"], ["settings", "setting"]].forEach(([k, name]) => {
            const seen = new Set();
            d[k].filter(p => String(p.label).trim()).forEach(p => {
                const id = slug(p.id || p.label);
                if (seen.has(id)) errors.push(`Two ${name}s share the key "${id}". Keys must be different.`);
                seen.add(id);
            });
        });
        d.settings.filter(s => String(s.label).trim() && s.type === "select").forEach(s => {
            if (String(s.optionsText || "").split(",").map(x => x.trim()).filter(Boolean).length < 2) errors.push(`The dropdown "${s.label}" needs at least two options, separated by commas.`);
        });
        const gen = (side, prefix, rows) => (d.dynamic && d.dynamic[side] ? genPorts(prefix, dynSide(d.dynamic[side], "Port")).map(p => p.id) : rows.filter(p => String(p.label).trim()).map(p => slug(p.id || p.label)));
        const keys = { input: new Set(gen("inputs", "in", d.inputs)), output: new Set(gen("outputs", "out", d.outputs)), setting: new Set(d.settings.filter(p => String(p.label).trim()).map(p => slug(p.id || p.label))) };
        const used = new Set();
        let m; const re = new RegExp(TOKEN.source, "g");
        while ((m = re.exec(d.template))) {
            used.add(m[1] + ":" + m[2]);
            if (!keys[m[1]].has(m[2])) warns.push(`${m[0]} does not match any ${m[1]} key, so it will print as written.`);
        }
        if (!d.template.trim()) warns.push("There are no instructions yet, so this block would print nothing.");
        if (d.role !== "standard" && !keys.input.size) warns.push("This agent has no inputs, so nothing can brief it.");
        if (d.role !== "standard" && !keys.output.size) infos.push("With no outputs the block gets one output called Next.");
        if (d.role === "coordinator" && !d.outputs.some(o => o.agent)) infos.push("Choose an agent for each output to enable Add its agents and wire them.");
        if (S.mode === "edit" && S.origDyn) {
            ["inputs", "outputs"].forEach(side => {
                if (!!(d.dynamic && d.dynamic[side]) !== S.origDyn[side]) infos.push(`Changing the ${side} between fixed and adjustable renames their ports, so wires already connected to them on a canvas are taken off.`);
            });
        }
        [...(d.dynamic && d.dynamic.inputs ? [] : keys.input)].filter(k => !used.has("input:" + k)).slice(0, 3).forEach(k => infos.push(`The input "${k}" is not used in the instructions. That is fine if you only want it as a connection.`));
        return { errors, warns, infos };
    }

    function build() {
        root = document.createElement("div");
        root.id = "pbp-block-studio";
        root.className = "pbp-st";
        root.hidden = true;
        root.setAttribute("role", "dialog");
        root.setAttribute("aria-modal", "true");
        root.setAttribute("aria-labelledby", "pbp-st-title");
        root.innerHTML = `
        <div class="pbp-st-shell">
            <header class="pbp-st-top">
                <div class="pbp-st-crumb">${ms("widgets")}<span class="pbp-st-eyebrow">Prompt Builder Pro</span><span class="pbp-st-sep">/</span><span>Block studio</span></div>
                <div class="pbp-st-top-actions">
                    <button type="button" class="btn" data-st="duplicate" id="pbp-st-duplicate" hidden>${ms("content_copy")}<span>Duplicate</span></button>
                    <button type="button" class="btn" data-st="export" id="pbp-st-export" hidden>${ms("download")}<span>Export</span></button>
                    <button type="button" class="btn" data-st="cancel" id="pbp-st-cancel">Cancel</button>
                    <button type="button" class="btn btn-accent" data-st="save" id="pbp-st-save">${ms("save")}<span>Save to Your Blocks</span></button>
                </div>
            </header>
            <div class="pbp-st-body">
                <div class="pbp-st-form" id="pbp-st-form">
                    <div class="pbp-st-head"><span class="pbp-st-label" id="pbp-st-mode">New block</span><h2 id="pbp-st-title">Design your own block</h2><p id="pbp-st-sub">Decide what it takes in, what it hands out and what it tells the model. Once saved it sits at the top of the block library and in the Component Library under Your Blocks.</p></div>
                    <section class="pbp-st-card pbp-st-starters" id="pbp-st-starters" aria-label="Starting point">
                        <div class="pbp-st-card-head"><b>Start from</b><span>Describe what you want, pick the nearest shape, or import blocks from a file. Every part can be changed.</span><button type="button" class="btn pbp-btn-xs" data-st="import">${ms("upload")}<span>Import file</span></button></div>
                        <div class="pbp-st-draft">
                            <label for="pbp-st-draft-text">Describe it and let AI draft it</label>
                            <div class="pbp-st-draft-row"><textarea class="form-textarea" id="pbp-st-draft-text" rows="2" maxlength="1500" placeholder="A reviewer that checks a contract clause against our playbook and says which parts to renegotiate"></textarea><button type="button" class="btn btn-accent" data-st="draft" id="pbp-st-draft-btn">${ms("auto_awesome")}<span>Draft with AI</span></button></div>
                            <p class="pbp-st-note" id="pbp-st-draft-note"></p>
                        </div>
                        <div class="pbp-st-starter-grid" id="pbp-st-starter-grid"></div>
                    </section>
                    <section class="pbp-st-card" aria-label="Identity">
                        <div class="pbp-st-card-head"><b>What it is</b><span>Name it, say what it does, choose how it behaves in a prompt.</span></div>
                        <div class="pbp-st-grid2">
                            <div class="pbp-st-field"><label for="pbp-st-name">Block name</label><input class="form-input" id="pbp-st-name" data-top="label" maxlength="60" autocomplete="off" placeholder="Fact Checker"></div>
                            <div class="pbp-st-field"><label for="pbp-st-hint">Short description</label><input class="form-input" id="pbp-st-hint" data-top="hint" maxlength="120" autocomplete="off" placeholder="Checks each claim against the sources"></div>
                        </div>
                        <div class="pbp-st-field"><span class="pbp-st-flabel">Kind of block</span><div class="pbp-st-roles" id="pbp-st-roles" role="radiogroup" aria-label="Kind of block"></div></div>
                        <div class="pbp-st-grid2">
                            <div class="pbp-st-field" id="pbp-st-section-field"><label for="pbp-st-section">Prompt section</label><select class="form-input" id="pbp-st-section" data-top="section">${SECTIONS.map(s => `<option value="${s.id}">${esc(s.title)}</option>`).join("")}</select></div>
                            <div class="pbp-st-field"><span class="pbp-st-flabel">Icon</span><div class="pbp-st-icons" id="pbp-st-icons" role="group" aria-label="Icon"></div></div>
                        </div>
                    </section>
                    <section class="pbp-st-card" aria-label="Inputs"><div class="pbp-st-card-head"><b>Inputs</b><span>What this block takes in. Each one becomes a connection point on its left.</span><button type="button" class="btn pbp-btn-xs" data-st="add" data-kind="inputs">${ms("add")}<span>Add input</span></button></div><div class="pbp-st-modebar" id="pbp-st-inputs-mode"></div><div class="pbp-st-rows" id="pbp-st-inputs"></div></section>
                    <section class="pbp-st-card" aria-label="Outputs"><div class="pbp-st-card-head"><b>Outputs</b><span id="pbp-st-out-sub">What this block hands to the next one. Each becomes a connection point on its right.</span><button type="button" class="btn pbp-btn-xs" data-st="add" data-kind="outputs">${ms("add")}<span>Add output</span></button></div><div class="pbp-st-modebar" id="pbp-st-outputs-mode"></div><div class="pbp-st-rows" id="pbp-st-outputs"></div></section>
                    <section class="pbp-st-card" aria-label="Settings"><div class="pbp-st-card-head"><b>Settings</b><span>Controls the user adjusts on each copy, such as a tone or a number of rounds.</span><button type="button" class="btn pbp-btn-xs" data-st="add" data-kind="settings">${ms("add")}<span>Add setting</span></button></div><div class="pbp-st-rows" id="pbp-st-settings"></div></section>
                    <section class="pbp-st-card" aria-label="Instructions">
                        <div class="pbp-st-card-head"><b>Instructions</b><span>The text this block adds to the compiled prompt. Select a chip to insert a token.</span></div>
                        <div class="pbp-st-tokens" id="pbp-st-tokens" aria-label="Insert a token"></div>
                        <textarea class="form-textarea pbp-st-template" id="pbp-st-template" data-top="template" rows="9" spellcheck="false" placeholder="Describe what this block does. Use {{input:key}}, {{setting:key}} and {{output:key}} to refer to its parts."></textarea>
                    </section>
                </div>
                <aside class="pbp-st-side" aria-label="Live preview">
                    <div class="pbp-st-side-inner">
                        <span class="pbp-st-label">Live preview</span>
                        <div id="pbp-st-node"></div>
                        <span class="pbp-st-label">Compiled text, not yet wired</span>
                        <pre class="pbp-st-out" id="pbp-st-out"></pre>
                        <span class="pbp-st-label">Checks</span>
                        <ul class="pbp-st-checks" id="pbp-st-checks"></ul>
                        <div class="pbp-st-try" id="pbp-st-try">
                            <span class="pbp-st-label">Try it</span>
                            <p class="pbp-st-note">Run the block once on sample inputs with your own AI key. One request, only when you press the button.</p>
                            <div class="pbp-st-try-inputs" id="pbp-st-try-inputs"></div>
                            <button type="button" class="btn pbp-btn-xs" data-st="try" id="pbp-st-try-btn">${ms("play_arrow")}<span>Run once</span></button>
                            <pre class="pbp-st-out" id="pbp-st-try-out" hidden></pre>
                        </div>
                        <div class="pbp-st-danger" id="pbp-st-danger" hidden><span class="pbp-st-label">Remove this block</span><p id="pbp-st-usage"></p><button type="button" class="btn btn-danger btn-sm" data-st="delete" id="pbp-st-delete">${ms("delete")}<span>Delete block</span></button></div>
                    </div>
                </aside>
            </div>
        </div>`;
        document.body.appendChild(root);
        root.addEventListener("click", onClick);
        root.addEventListener("input", onInput);
        root.addEventListener("change", onInput);
        root.addEventListener("keydown", onKey);
    }

    function rowHtml(kind, p, i) {
        const dt = (f, label, html, cls) => `<div class="pbp-st-field ${cls || ""}"><label>${label}</label>${html}</div>`;
        const inp = (f, v, extra) => `<input class="form-input" data-f="${f}" value="${esc(v)}" autocomplete="off" ${extra || ""}>`;
        if (kind === "settings") {
            const sel = `<select class="form-input" data-f="type">${SETTING_TYPES.map(t => `<option value="${t[0]}" ${p.type === t[0] ? "selected" : ""}>${t[1]}</option>`).join("")}</select>`;
            return `<div class="pbp-st-row pbp-st-row-setting" data-kind="settings" data-i="${i}">
                ${dt("label", "Name", inp("label", p.label, 'maxlength="40" placeholder="Number of rounds" aria-label="Setting name"'), "pbp-st-c-name")}
                ${dt("id", "Key", inp("id", p.id, 'maxlength="32" placeholder="rounds" aria-label="Setting key"').replace('class="form-input"', 'class="form-input pbp-mono"'), "pbp-st-c-key")}
                ${dt("type", "Type", sel, "pbp-st-c-type")}
                ${dt("defaultValue", "Default", inp("defaultValue", p.defaultValue, 'maxlength="200" aria-label="Default value"'), "pbp-st-c-def")}
                ${p.type === "select" ? dt("optionsText", "Options, comma separated", inp("optionsText", p.optionsText, 'placeholder="short, medium, long" aria-label="Dropdown options"'), "pbp-st-c-wide") : ""}
                <button type="button" class="pbp-st-x" data-st="remove" aria-label="Remove setting">${ms("close")}</button>
            </div>`;
        }
        const sel = `<select class="form-input" data-f="type">${PORT_TYPES.map(t => `<option value="${t[0]}" ${p.type === t[0] ? "selected" : ""}>${t[1]}</option>`).join("")}</select>`;
        const agents = kind === "outputs" && S.def.role === "coordinator" ? `<div class="pbp-st-field pbp-st-c-wide"><label>Briefs this agent</label><select class="form-input" data-f="agent"><option value="">None, leave it open</option>${agentChoices().map(b => `<option value="${b.type}" ${p.agent === b.type ? "selected" : ""}>${esc(b.label)}</option>`).join("")}</select></div>` : "";
        const one = kind === "inputs" ? "input" : "output";
        const req = kind === "inputs" ? `<label class="pbp-st-req"><input type="checkbox" data-f="required" ${p.required ? "checked" : ""}><span>Required</span></label>` : "";
        return `<div class="pbp-st-row" data-kind="${kind}" data-i="${i}">
            ${dt("label", "Name", inp("label", p.label, `maxlength="40" placeholder="${kind === "inputs" ? "Task brief" : "Final result"}" aria-label="${one} name"`), "pbp-st-c-name")}
            ${dt("id", "Key", inp("id", p.id, `maxlength="32" placeholder="${kind === "inputs" ? "task_brief" : "final_result"}" aria-label="${one} key"`).replace('class="form-input"', 'class="form-input pbp-mono"'), "pbp-st-c-key")}
            ${dt("type", "Type", sel, "pbp-st-c-type")}
            ${dt("desc", "What goes here", inp("desc", p.desc, `maxlength="160" placeholder="${kind === "inputs" ? "The job to be done" : "What this hands on"}" aria-label="${one} description"`), "pbp-st-c-wide")}
            ${agents}${req}
            <button type="button" class="pbp-st-x" data-st="remove" aria-label="Remove ${one}">${ms("close")}</button>
        </div>`;
    }
    function agentChoices() {
        return LIBRARY.filter(b => b.category === "agents" && b.type !== S.type).sort((a, b) => String(a.label).localeCompare(String(b.label)));
    }
    const emptyRow = kind => kind === "settings" ? { label: "", id: "", type: "text", defaultValue: "", options: [], optionsText: "", _k: false } : { label: "", id: "", type: "text", desc: "", agent: "", required: false, _k: false };

    // Fixed ports (rows) or an adjustable group, for the inputs or the outputs.
    function dynHtml(side, g, locked) {
        const num = (f, label, v, min, max) => `<div class="pbp-st-field"><label>${label}</label><input class="form-input pbp-mono" type="number" min="${min}" max="${max}" data-dyn="${side}:${f}" value="${esc(v)}"></div>`;
        const one = side === "inputs" ? "Input" : "Output";
        const seg = `<div class="pbp-st-seg" role="radiogroup" aria-label="${one} ports"><button type="button" role="radio" data-st="dyn" data-kind="${side}" data-on="0" aria-checked="${!g}">Fixed ports</button><button type="button" role="radio" data-st="dyn" data-kind="${side}" data-on="1" aria-checked="${!!g}" ${locked ? "disabled title=\"A team coordinator needs a fixed output for each agent\"" : ""}>Adjustable count</button></div>`;
        if (!g) return { seg, form: "" };
        return { seg, form: `<div class="pbp-st-dyn">
            <div class="pbp-st-field pbp-st-dyn-name"><label>Port name</label><input class="form-input" data-dyn="${side}:name" maxlength="30" value="${esc(g.name)}" placeholder="${one}" autocomplete="off"></div>
            <div class="pbp-st-field"><label>Type</label><select class="form-input" data-dyn="${side}:type">${PORT_TYPES.map(t => `<option value="${t[0]}" ${g.type === t[0] ? "selected" : ""}>${t[1]}</option>`).join("")}</select></div>
            ${num("min", "Fewest", g.min, 1, DYN_LIMIT)}${num("count", "Starts with", g.count, g.min, g.max)}${num("max", "Most", g.max, 1, DYN_LIMIT)}
            <p class="pbp-st-note pbp-st-dyn-note">Each copy of the block gets + and - controls for this, from ${g.min} to ${g.max}. Ports are named ${esc(g.name)} 1, ${esc(g.name)} 2 and so on. Use {{${side}}} for the list and {{${side === "inputs" ? "input" : "output"}_count}} for the number.</p>
        </div>` };
    }
    function renderLists() {
        ["inputs", "outputs", "settings"].forEach(k => {
            const box = $("#pbp-st-" + k);
            const list = S.def[k];
            if (k !== "settings") {
                const g = S.def.dynamic && S.def.dynamic[k];
                const add = root.querySelector(`[data-st=add][data-kind="${k}"]`);
                if (add) add.hidden = !!g;
                const locked = k === "outputs" && S.def.role === "coordinator";
                const parts = dynHtml(k, g, locked);
                $("#pbp-st-" + k + "-mode").innerHTML = parts.seg;
                if (g) { box.innerHTML = parts.form; return; }
                box.innerHTML = (list.length ? list.map((p, i) => rowHtml(k, p, i)).join("") : `<p class="pbp-st-none">${k === "inputs" ? "No inputs. The block only feeds other blocks." : "No outputs. It will get a single output called Next."}</p>`);
                return;
            }
            box.innerHTML = list.length ? list.map((p, i) => rowHtml(k, p, i)).join("") : `<p class="pbp-st-none">${k === "inputs" ? "No inputs. The block only feeds other blocks." : k === "outputs" ? "No outputs. It will get a single output called Next." : "No settings. Every copy behaves the same."}</p>`;
        });
        $("#pbp-st-out-sub").textContent = S.def.role === "coordinator" ? "Each output is a brief for one agent. Choose the agent it briefs and the studio can add and wire the team for you." : "What this block hands to the next one. Each becomes a connection point on its right.";
        renderTokens();
        renderTry();
    }
    function renderTop() {
        const d = S.def;
        $("#pbp-st-name").value = d.label;
        $("#pbp-st-hint").value = d.hint;
        $("#pbp-st-section").value = d.section;
        $("#pbp-st-template").value = d.template;
        $("#pbp-st-roles").innerHTML = ROLES.map(r => `<button type="button" role="radio" class="pbp-st-role" data-st="role" data-role="${r.id}" aria-checked="${d.role === r.id}">${ms(r.icon)}<b>${r.name}</b><span>${r.line}</span></button>`).join("");
        $("#pbp-st-icons").innerHTML = ICON_SET.map(n => `<button type="button" class="pbp-st-icon" data-st="icon" data-icon="${n}" aria-pressed="${d.icon === n}" aria-label="${n.replace(/_/g, " ")}">${ms(n)}</button>`).join("");
        $("#pbp-st-section-field").hidden = d.role !== "standard";
    }
    function renderTokens() {
        const d = S.def, chips = [];
        const dy = d.dynamic || {};
        if (dy.inputs) chips.push(["list", "inputs", "all inputs, listed"], ["list", "input_count", "number of inputs"]);
        else {
            d.inputs.filter(p => String(p.label).trim()).forEach(p => chips.push(["input", slug(p.id || p.label), p.label]));
            if (d.inputs.some(p => String(p.label).trim())) chips.push(["list", "inputs", "all inputs, listed"]);
        }
        if (dy.outputs) chips.push(["list", "outputs", "all outputs, listed"], ["list", "output_count", "number of outputs"]);
        else {
            d.outputs.filter(p => String(p.label).trim()).forEach(p => chips.push(["output", slug(p.id || p.label), p.label]));
            if (d.outputs.some(p => String(p.label).trim())) chips.push(["list", "outputs", "all outputs, listed"]);
        }
        d.settings.filter(p => String(p.label).trim()).forEach(p => chips.push(["setting", slug(p.id || p.label), p.label]));
        $("#pbp-st-tokens").innerHTML = chips.length ? chips.map(([k, id, label]) => { const tok = k === "list" ? `{{${id}}}` : `{{${k}:${id}}}`; return `<button type="button" class="pbp-st-chip" data-st="token" data-token="${tok}" data-kind="${k}" title="Insert ${tok}"><i>${k === "list" ? "all" : k}</i>${esc(label)}</button>`; }).join("") : `<span class="pbp-st-none">Add an input, output or setting to get tokens you can insert here.</span>`;
    }
    function renderStarters() {
        $("#pbp-st-starters").hidden = S.mode === "edit";
        $("#pbp-st-starter-grid").innerHTML = STARTERS.map(s => `<button type="button" class="pbp-st-starter" data-st="starter" data-starter="${s.id}">${ms(s.icon)}<b>${s.name}</b><span>${s.line}</span></button>`).join("");
    }
    function renderPreview() {
        const d = S.def;
        const clean = collect(true);
        const role = (ROLES.find(r => r.id === d.role) || ROLES[0]).name;
        const shown = clean ? activePorts(clean, {}) : { inputs: [], outputs: [] };
        const ins = shown.inputs, outs = shown.outputs;
        const dyn = clean && clean.dynamic ? ["inputs", "outputs"].filter(sd => clean.dynamic[sd]).map(sd => `${sd} ${clean.dynamic[sd].min} to ${clean.dynamic[sd].max}`) : [];
        const named = list => list.map(p => `<div class="pbp-st-port"><span class="pbp-st-dot"></span><span>${esc(p.label)}${p.required ? " *" : ""}</span>${p.type !== "text" ? `<i>${typeLabel(p.type)}</i>` : ""}</div>`).join("");
        $("#pbp-st-node").innerHTML = `<div class="pbp-st-nodecard" data-agent="${d.role !== "standard"}">
            <div class="pbp-st-nodehead"><span class="pbp-st-glyph">${ms(d.icon)}</span><div><b>${esc(d.label.trim() || "Untitled block")}</b><span>${esc(role)}${d.role === "standard" ? ", " + esc((SECTIONS.find(s => s.id === d.section) || {}).title || "") : ""}</span></div></div>
            ${d.hint.trim() ? `<p class="pbp-st-nodehint">${esc(d.hint.trim())}</p>` : ""}
            ${dyn.length ? `<p class="pbp-st-nodehint pbp-st-adj">${ms("tune")}Adjustable: ${esc(dyn.join(", "))}</p>` : ""}
            <div class="pbp-st-nodeports"><div>${ins.length ? named(ins) : `<span class="pbp-st-none">No inputs</span>`}</div><div class="pbp-st-out-col">${outs.length ? named(outs) : `<span class="pbp-st-none">Next</span>`}</div></div>
            ${clean && clean.settings.length ? `<div class="pbp-st-nodeset">${clean.settings.map(s => `<span>${esc(s.label)}: <b>${esc(s.defaultValue || "-")}</b></span>`).join("")}</div>` : ""}
        </div>`;
        if (clean) {
            const cfg = { content: clean.template };
            clean.settings.forEach(s => { cfg["setting_" + s.id] = s.defaultValue; });
            $("#pbp-st-out").textContent = resolve(clean, cfg, null).trim() || "Nothing yet. Write the instructions on the left.";
        } else $("#pbp-st-out").textContent = "Nothing yet.";
        const v = validate();
        const items = [...v.errors.map(t => ["error", t]), ...v.warns.map(t => ["warn", t]), ...v.infos.map(t => ["info", t])];
        $("#pbp-st-checks").innerHTML = items.length ? items.map(([k, t]) => `<li data-level="${k}">${ms(k === "error" ? "error" : k === "warn" ? "warning" : "info")}<span>${esc(t)}</span></li>`).join("") : `<li data-level="ok">${ms("check_circle")}<span>No problems found.</span></li>`;
    }
    function renderAll() { renderTop(); renderStarters(); renderLists(); renderPreview(); }

    function setDirty() { S.dirty = true; }
    function onInput(e) {
        const t = e.target;
        if (t.dataset && t.dataset.key) { S.samples[t.dataset.key] = t.value; return; }
        if (t.id === "pbp-st-draft-text") return;
        if (t.dataset && t.dataset.dyn) {
            const [side, f] = t.dataset.dyn.split(":"), g = S.def.dynamic && S.def.dynamic[side];
            if (!g) return;
            g[f] = f === "name" || f === "type" ? t.value : t.value === "" ? "" : Number(t.value);
            setDirty();
            // Numbers are corrected once the field is left, so typing is never fought.
            if (e.type === "change") { S.def.dynamic[side] = dynSide(g, side === "inputs" ? "Input" : "Output"); renderLists(); }
            renderPreview();
            return;
        }
        if (t.dataset.top) {
            S.def[t.dataset.top] = t.value;
            setDirty();
            if (t.dataset.top === "template") { renderPreview(); return; }
            renderPreview();
            return;
        }
        const row = t.closest && t.closest(".pbp-st-row");
        if (row && t.dataset.f) {
            const list = S.def[row.dataset.kind], item = list[+row.dataset.i], f = t.dataset.f;
            if (!item) return;
            if (f === "id") {
                item.id = t.value.toLowerCase().replace(/[^a-z0-9_]/g, "_").slice(0, 32);
                item._k = true;
            } else {
                item[f] = t.type === "checkbox" ? t.checked : t.value;
                if (f === "label" && !item._k) {
                    item.id = slug(t.value);
                    const key = row.querySelector('[data-f="id"]');
                    if (key) key.value = item.id;
                }
            }
            setDirty();
            if (f === "type" && row.dataset.kind === "settings") { renderLists(); }
            else if (f === "label" || f === "id") renderTokens();
            if (e.type === "change" && row.dataset.kind === "inputs" && (f === "label" || f === "id")) renderTry();
            renderPreview();
        }
    }
    function insertToken(token) {
        const ta = $("#pbp-st-template");
        const a = ta.selectionStart == null ? ta.value.length : ta.selectionStart, b = ta.selectionEnd == null ? a : ta.selectionEnd;
        ta.value = ta.value.slice(0, a) + token + ta.value.slice(b);
        const at = a + token.length;
        ta.focus();
        ta.setSelectionRange(at, at);
        S.def.template = ta.value;
        setDirty();
        renderPreview();
    }
    function onClick(e) {
        const t = e.target.closest("[data-st]");
        if (!t) return;
        const act = t.dataset.st;
        if (act === "cancel") return cancel();
        if (act === "save") return save();
        if (act === "delete") return confirmDelete();
        if (act === "duplicate") return duplicate();
        if (act === "export") return exportBlocks([S.type]);
        if (act === "import") return pickFile();
        if (act === "draft") return draft();
        if (act === "try") return tryIt();
        if (act === "token") return insertToken(t.dataset.token);
        if (act === "icon") { S.def.icon = t.dataset.icon; setDirty(); renderTop(); return renderPreview(); }
        if (act === "dyn") {
            const side = t.dataset.kind;
            S.keep = S.keep || {};
            if (t.dataset.on === "1") S.def.dynamic[side] = S.keep[side] || { name: side === "inputs" ? "Input" : "Output", type: "text", min: 2, max: 4, count: 2 };
            else { S.keep[side] = S.def.dynamic[side]; S.def.dynamic[side] = null; }
            setDirty();
            renderLists();
            return renderPreview();
        }
        if (act === "role") {
            S.def.role = t.dataset.role;
            if (S.def.role === "coordinator" && S.def.dynamic && S.def.dynamic.outputs) { S.keep = S.keep || {}; S.keep.outputs = S.def.dynamic.outputs; S.def.dynamic.outputs = null; toast("A team coordinator needs a fixed output for each agent, so its outputs are fixed.", "info"); }
            if (S.def.role !== "standard" && S.def.icon === "widgets") S.def.icon = ROLES.find(r => r.id === S.def.role).icon;
            setDirty();
            renderTop(); renderLists(); return renderPreview();
        }
        if (act === "starter") {
            const keep = { label: S.def.label, hint: S.def.hint };
            S.def = fresh(t.dataset.starter);
            S.def.label = S.def.label || keep.label; S.def.hint = S.def.hint || keep.hint;
            setDirty();
            renderAll();
            return $("#pbp-st-name").focus();
        }
        if (act === "add") {
            const k = t.dataset.kind;
            S.def[k].push(emptyRow(k));
            setDirty();
            renderLists();
            const last = $$(`#pbp-st-${k} .pbp-st-row`).pop();
            if (last) last.querySelector("input").focus();
            return renderPreview();
        }
        if (act === "remove") {
            const row = t.closest(".pbp-st-row");
            S.def[row.dataset.kind].splice(+row.dataset.i, 1);
            setDirty();
            renderLists();
            return renderPreview();
        }
    }
    function onKey(e) {
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cancel(); }
        else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); save(); }
    }

    function open(type) {
        if (!root) build();
        const def = type ? defs.find(d => d.type === type) : null;
        if (type && !def) return toast("That block could not be found.", "error");
        opener = document.activeElement;
        S = { mode: def ? "edit" : "create", type: def ? def.type : "", dbId: def ? def.dbId : undefined, dirty: false, samples: {}, origDyn: def ? { inputs: !!(def.dynamic && def.dynamic.inputs), outputs: !!(def.dynamic && def.dynamic.outputs) } : null, def: def ? working(def, true) : fresh("blank") };
        clearTimeout(discardTimer); clearTimeout(deleteTimer);
        $("#pbp-st-cancel").textContent = "Cancel";
        $("#pbp-st-delete").querySelector("span:last-child").textContent = "Delete block";
        $("#pbp-st-mode").textContent = def ? "Edit block" : "New block";
        $("#pbp-st-title").textContent = def ? def.label : "Design your own block";
        $("#pbp-st-sub").textContent = def ? "Changes apply to the block library and to new copies. Copies already on the canvas keep their own text and settings." : "Decide what it takes in, what it hands out and what it tells the model. Once saved it sits at the top of the block library and in the Component Library under Your Blocks.";
        const danger = $("#pbp-st-danger");
        danger.hidden = !def;
        $("#pbp-st-duplicate").hidden = !def;
        $("#pbp-st-export").hidden = !def;
        $("#pbp-st-draft-text").value = "";
        $("#pbp-st-draft-note").textContent = DRAFT_NOTE;
        $("#pbp-st-try-out").hidden = true;
        if (def) {
            const used = window.__pb && window.__pb.usageOf ? window.__pb.usageOf(def.type) : 0;
            $("#pbp-st-usage").textContent = used ? `${used} cop${used === 1 ? "y is" : "ies are"} on the canvas now. Deleting removes ${used === 1 ? "it" : "them"} from the canvas too.` : "Deleting removes it from Your Blocks and from the Component Library. Saved flows that use it lose those blocks.";
        }
        renderAll();
        root.hidden = false;
        document.body.classList.add("pbp-st-lock");
        $("#pbp-st-form").scrollTop = 0;
        $("#pbp-st-name").focus();
    }
    function close() {
        if (!root) return;
        root.hidden = true;
        document.body.classList.remove("pbp-st-lock");
        clearTimeout(discardTimer); clearTimeout(deleteTimer);
        if (opener && opener.isConnected && opener.focus) opener.focus({ preventScroll: true });
        opener = null; S = null;
    }
    function cancel() {
        if (S && S.dirty && !S.discard) {
            S.discard = true;
            const b = $("#pbp-st-cancel");
            b.textContent = "Discard changes?";
            discardTimer = setTimeout(() => { if (S) { S.discard = false; b.textContent = "Cancel"; } }, 4000);
            return;
        }
        close();
    }
    async function save() {
        const v = validate();
        if (v.errors.length) {
            toast(v.errors[0], "warning");
            const bad = v.errors[0].startsWith("Give") ? $("#pbp-st-name") : null;
            if (bad) bad.focus();
            return;
        }
        const def = collect();
        if (!def) return toast("Give the block a name.", "warning");
        const prev = defs.find(d => d.type === def.type);
        if (prev && prev.dbId) def.dbId = prev.dbId;
        const btn = $("#pbp-st-save");
        btn.disabled = true;
        let synced = true;
        try { await dbSave(def); } catch (e) { synced = false; console.warn("Block Studio: the database save failed.", e); }
        register(def);
        writeCache();
        publish();
        const edit = S.mode === "edit";
        btn.disabled = false;
        close();
        const lost = refreshHost();
        if (!synced) toast("Saved on this device only. The database could not be reached, so it will sync the next time Prompt Builder Pro opens.", "warning");
        else toast(edit ? `${def.label} updated.` : `${def.label} saved to Your Blocks.`, "success");
        if (lost) toast(`${lost} item${lost === 1 ? "" : "s"} on the canvas used ports that no longer exist and ${lost === 1 ? "was" : "were"} removed.`, "info");
    }
    function confirmDelete() {
        const b = $("#pbp-st-delete"), label = b.querySelector("span:last-child");
        if (!S.confirmDelete) {
            S.confirmDelete = true;
            label.textContent = "Press again to delete";
            deleteTimer = setTimeout(() => { if (S) { S.confirmDelete = false; label.textContent = "Delete block"; } }, 4000);
            return;
        }
        remove();
    }
    async function remove() {
        const d = defs.find(x => x.type === S.type);
        if (!d) return close();
        try { await dbDelete(d); } catch (e) { return toast("The database could not delete this block. Nothing was removed.", "error"); }
        const name = d.label;
        unregister(d.type);
        writeCache();
        publish();
        close();
        refreshHost();
        toast(`${name} deleted.`, "success");
    }

    /* ---------------- checks on the canvas ---------------- */
    // Port types only warn when two typed ports clearly disagree. Text goes with anything.
    const compatible = (a, b) => a === b || a === "text" || b === "text";
    function diagnose(nodes, edges) {
        const out = [], byId = new Map(nodes.map(n => [n.id, n])), list = edges || [];
        const wired = new Set();
        list.forEach(e => { wired.add(e.from); wired.add(e.to); });
        nodes.forEach(n => {
            const b = BLOCKS[n.type];
            if (!b || !b.customBlock || !wired.has(n.id)) return;
            activePorts(b.def, n.config).inputs.filter(p => p.required).forEach(p => {
                if (!list.some(e => e.to === n.id && (e.toPort || "in") === p.id)) {
                    out.push({ level: "warning", code: "required_input", message: `"${PE.titleOf(n)}": the required input "${p.label}" has nothing connected to it.`, nodeId: n.id });
                }
            });
        });
        list.forEach(e => {
            const a = byId.get(e.from), t = byId.get(e.to);
            const ba = a && BLOCKS[a.type], bt = t && BLOCKS[t.type];
            if (!ba || !bt || !ba.customBlock || !bt.customBlock) return;
            const fp = activePorts(ba.def, a.config).outputs.find(p => p.id === e.fromPort), tp = activePorts(bt.def, t.config).inputs.find(p => p.id === (e.toPort || "in"));
            if (fp && tp && !compatible(fp.type, tp.type)) {
                out.push({ level: "warning", code: "port_type", message: `"${PE.titleOf(a)}" hands out ${typeLabel(fp.type)} (${fp.label}), but "${PE.titleOf(t)}" expects ${typeLabel(tp.type)} (${tp.label}).`, nodeId: t.id, edgeId: e.id });
            }
        });
        return out;
    }

    /* ---------------- duplicate, export, import ---------------- */
    function duplicate() {
        const src = S && S.mode === "edit" ? defs.find(d => d.type === S.type) : null;
        if (!src) return;
        const w = working(src, true);
        w.label = (src.label.slice(0, 54) + " copy").trim();
        S = { mode: "create", type: "", dbId: undefined, dirty: true, samples: {}, def: w };
        $("#pbp-st-mode").textContent = "New block, copied";
        $("#pbp-st-title").textContent = "Copy of " + src.label;
        $("#pbp-st-sub").textContent = "A new block with the same design. Change what you like, then save it as its own block.";
        $("#pbp-st-danger").hidden = true;
        $("#pbp-st-duplicate").hidden = true;
        $("#pbp-st-export").hidden = true;
        renderAll();
        $("#pbp-st-name").focus();
        $("#pbp-st-name").select();
    }
    function saveFile(name, text, message) {
        const blob = new Blob([text], { type: "application/json" });
        if (typeof window.PL_saveBlob === "function") { window.PL_saveBlob(blob, name, message); return; }
        const url = URL.createObjectURL(blob), a = document.createElement("a");
        a.href = url; a.download = name;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
        toast(message, "success");
    }
    function exportBlocks(types) {
        const one = types && types.length;
        const list = (one ? defs.filter(d => types.includes(d.type)) : defs).map(d => { const c = clone(d); delete c.dbId; return c; });
        const group = one ? [] : teams.map(t => { const c = clone(t); delete c.dbId; return c; });
        if (!list.length && !group.length) return toast("There is nothing to export yet.", "info");
        const name = one && list[0] ? (slug(list[0].label) || "block") + ".block.json" : "your-blocks.json";
        const count = list.length + group.length;
        saveFile(name, JSON.stringify({ type: "prompt-builder-blocks", version: 1, blocks: list, teams: group }, null, 2), count === 1 ? "Block exported" : count + " items exported");
    }
    async function importText(text) {
        let data;
        try { data = JSON.parse(text); } catch (e) { return toast("That file is not valid JSON.", "error"); }
        if (!data || data.type !== "prompt-builder-blocks" || !Array.isArray(data.blocks)) return toast("That file is not a Prompt Builder block export.", "error");
        const swap = new Map();
        let added = 0, skipped = 0, n = 0;
        // Every block comes in as a new copy with its own type, so an import can never overwrite one you already have.
        for (const raw of data.blocks.slice(0, 200)) {
            const copy = Object.assign({}, raw, { dbId: undefined });
            const oldType = String(raw && raw.type || "");
            if (defs.some(x => x.label === copy.label)) copy.label = String(copy.label || "").slice(0, 49) + " (imported)";
            copy.type = "";
            const d = normalise(copy);
            if (!d) { skipped++; continue; }
            d.type = PREFIX + (slug(d.label) || "block") + "_" + Date.now().toString(36) + (n++).toString(36);
            try { await dbSave(d); } catch (e) { /* kept on this device and synced later */ }
            register(d);
            if (oldType) swap.set(oldType, d.type);
            added++;
        }
        for (const raw of (Array.isArray(data.teams) ? data.teams : []).slice(0, 100)) {
            const copy = Object.assign({}, raw, { dbId: undefined, id: "team_" + (slug(raw && raw.label) || "team") + "_" + Date.now().toString(36) + (n++).toString(36) });
            if (Array.isArray(copy.nodes)) copy.nodes = copy.nodes.map(x => Object.assign({}, x, { type: swap.get(x && x.type) || (x && x.type) }));
            if (teams.some(x => x.label === copy.label)) copy.label = String(copy.label || "").slice(0, 49) + " (imported)";
            const t = registerTeam(copy);
            if (!t) { skipped++; continue; }
            try { await dbSave(t); } catch (e) { /* kept on this device and synced later */ }
            added++;
        }
        writeCache();
        publish();
        refreshHost();
        toast(added ? `${added} imported into Your Blocks.${skipped ? " " + skipped + " skipped." : ""}` : "Nothing could be imported from that file.", added ? "success" : "warning");
    }
    function pickFile() {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = ".json,application/json";
        input.onchange = () => {
            const f = input.files && input.files[0];
            if (!f) return;
            if (f.size > 2000000) return toast("That file is too large to import.", "error");
            const r = new FileReader();
            r.onload = () => importText(String(r.result || ""));
            r.readAsText(f);
        };
        input.click();
    }

    /* ---------------- draft with AI, try it ---------------- */
    const DRAFT_NOTE = "One request, sent only when you press the button. You review every part before saving.";
    function parseJson(raw) {
        const text = String(raw || "").replace(/```(?:json)?/gi, "");
        const a = text.indexOf("{"), b = text.lastIndexOf("}");
        if (a < 0 || b <= a) throw new Error("The reply was not a block design.");
        return JSON.parse(text.slice(a, b + 1));
    }
    async function draft() {
        const ask = $("#pbp-st-draft-text").value.trim(), note = $("#pbp-st-draft-note"), btn = $("#pbp-st-draft-btn");
        if (!ask) { note.textContent = "Describe the block first."; return; }
        const ai = window.PL_ai;
        if (!ai || !ai.info().hasKey) { note.textContent = "Add an API key in Settings to use this."; return; }
        const agents = LIBRARY.filter(b => b.category === "agents" && !b.customBlock).map(b => b.type + " = " + b.label).join("; ");
        const system = "You design reusable blocks for a prompt builder. Reply with one JSON object only. Shape: "
            + '{"label":"","hint":"one short line","role":"standard|worker|reviewer|coordinator","section":"' + SECTION_IDS.join("|") + '","icon":"' + ICON_SET.join("|") + '",'
            + '"inputs":[{"label":"","type":"text|prompt|list|json|number|flag","desc":"","required":true}],'
            + '"outputs":[{"label":"","type":"text|prompt|list|json|number|flag","desc":"","agent":"only for a coordinator"}],'
            + '"settings":[{"label":"","type":"text|textarea|number|select","defaultValue":"","options":["only for select"]}],"template":""}. '
            + "Use worker for an agent that does a job, reviewer for one that checks work, coordinator for one that briefs other agents, standard for plain prompt text. "
            + "The template is the instruction text the block adds to a prompt. Refer to parts with {{input:key}}, {{setting:key}} and {{output:key}}, where key is the label in lower case with each run of other characters replaced by one underscore. "
            + 'Optionally add "dynamic":{"inputs":{"name":"","type":"text","min":2,"max":6,"count":2},"outputs":{"name":"","type":"text","min":2,"max":6,"count":2}} when the number of inputs or outputs should be adjustable on each copy, for example parallel tracks or a merge. For an adjustable side, leave that side out of inputs or outputs, list its ports in the template with {{inputs}} or {{outputs}} and use {{input_count}} or {{output_count}} for the number. Never make a coordinator\'s outputs adjustable. '
            + "At most 4 inputs, 4 outputs and 4 settings. For a coordinator, give each output an agent chosen only from: " + agents + ". Keep every text short and concrete.";
        btn.disabled = true;
        note.textContent = "Drafting...";
        try {
            const obj = parseJson(await ai.ask(system, ask.slice(0, 1500), 1800));
            const roster = {};
            (Array.isArray(obj.outputs) ? obj.outputs : []).forEach(o => { if (o && o.agent && BLOCKS[o.agent] && BLOCKS[o.agent].category === "agents") roster[slug(o.label)] = o.agent; });
            const d = normalise(Object.assign({}, obj, { type: "", roster, role: obj.role }));
            if (!d) throw new Error("The reply had no block name.");
            S.def = working(d, false);
            S.dirty = true;
            renderAll();
            $("#pbp-st-draft-note").textContent = "Draft ready. Read each part, change what you like, then save.";
            $("#pbp-st-form").scrollTop = 0;
        } catch (err) {
            note.textContent = "Could not draft: " + ((err && err.message) || "unknown error");
        } finally { btn.disabled = false; }
    }
    function renderTry() {
        const box = $("#pbp-st-try-inputs");
        if (!box) return;
        const cl = collect(true);
        const ins = cl ? activePorts(cl, {}).inputs : [];
        box.innerHTML = ins.length ? ins.map(p => {
            const k = p.id;
            return `<div class="pbp-st-field"><label for="pbp-st-s-${k}">Sample for ${esc(p.label)}</label><textarea class="form-textarea" id="pbp-st-s-${k}" data-key="${k}" rows="2" placeholder="${esc(p.desc || "Paste a realistic example")}">${esc(S.samples[k] || "")}</textarea></div>`;
        }).join("") : `<p class="pbp-st-none">This block has no inputs, so it runs on its instructions alone.</p>`;
    }
    async function tryIt() {
        const out = $("#pbp-st-try-out"), btn = $("#pbp-st-try-btn");
        const fn = window.PLBridge && window.PLBridge.callAI;
        out.hidden = false;
        if (typeof fn !== "function") { out.textContent = "AI is not available in this build."; return; }
        if (window.PL_ai && !window.PL_ai.info().hasKey) { out.textContent = "Add an API key in Settings to run a block."; return; }
        const def = collect(true);
        if (!def.template.trim()) { out.textContent = "Write the instructions first, then run the block."; return; }
        const cfg = { content: def.template };
        def.settings.forEach(x => { cfg["setting_" + x.id] = x.defaultValue; });
        const live = activePorts(def, {});
        const given = live.inputs.map(p => "### " + p.label + "\n" + ((S.samples[p.id] || "").trim() || "(empty)")).join("\n\n");
        const outs = live.outputs.length ? live.outputs.map(p => p.label).join(", ") : "one answer";
        const system = "You are running one reusable prompt block once, as a test. Follow its instructions using only what is given under INPUTS. Reply with one section per output, each headed with the output's name. If something needed is missing or empty, say what is missing instead of inventing it.";
        const user = "BLOCK INSTRUCTIONS:\n" + resolve(def, cfg, null, true).trim() + "\n\nINPUTS:\n" + (given || "(none)") + "\n\nOUTPUTS TO PRODUCE: " + outs;
        btn.disabled = true;
        out.textContent = "Running...";
        try {
            const answer = await fn(system, user, 1200);
            out.textContent = String(answer || "").trim() || "The model returned nothing.";
        } catch (err) {
            out.textContent = "Could not run: " + ((err && err.message) || "unknown error");
        } finally { btn.disabled = false; }
    }

    /* ---------------- team blocks: a saved canvas ---------------- */
    let teamDlg = null, teamDelete = { id: "", at: 0 };
    function openTeamDialog() {
        const host = window.__pb;
        if (!host || !host.state.nodes.length) return toast("The canvas is empty. Build a team first.", "info");
        const clean = PE.sanitizeGraph(host.state.nodes, host.state.edges);
        if (!clean.nodes.length) return toast("There is nothing valid on the canvas to save.", "info");
        if (!teamDlg) {
            teamDlg = document.createElement("div");
            teamDlg.id = "pbp-team-dialog";
            teamDlg.hidden = true;
            teamDlg.setAttribute("role", "dialog");
            teamDlg.setAttribute("aria-modal", "true");
            teamDlg.setAttribute("aria-labelledby", "pbp-tm-title");
            teamDlg.innerHTML = `<div class="pbp-tm-card">
                <span class="pbp-tm-label">Team block</span>
                <h3 id="pbp-tm-title">Save this canvas as a team block</h3>
                <p id="pbp-tm-sum"></p>
                <label for="pbp-tm-name">Name</label><input class="form-input" id="pbp-tm-name" maxlength="60" autocomplete="off" placeholder="Review loop">
                <label for="pbp-tm-hint">Short description</label><input class="form-input" id="pbp-tm-hint" maxlength="120" autocomplete="off" placeholder="Writer and critic with a two round loop">
                <div class="pbp-tm-actions"><button type="button" class="btn" data-tm="cancel">Cancel</button><button type="button" class="btn btn-accent" data-tm="save">${ms("save")}<span>Save to Your Blocks</span></button></div>
            </div>`;
            document.body.appendChild(teamDlg);
            teamDlg.addEventListener("click", e => {
                const b = e.target.closest("[data-tm]");
                if (e.target === teamDlg || (b && b.dataset.tm === "cancel")) teamDlg.hidden = true;
                else if (b && b.dataset.tm === "save") saveTeam();
            });
            teamDlg.addEventListener("keydown", e => {
                if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); teamDlg.hidden = true; }
                else if (e.key === "Enter" && e.target.tagName === "INPUT") { e.preventDefault(); saveTeam(); }
            });
        }
        const agents = clean.nodes.filter(n => BLOCKS[n.type] && BLOCKS[n.type].category === "agents").length;
        teamDlg.querySelector("#pbp-tm-sum").textContent = `${clean.nodes.length} block${clean.nodes.length === 1 ? "" : "s"}, ${clean.edges.length} wire${clean.edges.length === 1 ? "" : "s"}${agents ? ", " + agents + " agent" + (agents === 1 ? "" : "s") : ""}. Placing it later adds them all, already wired.`;
        teamDlg.querySelector("#pbp-tm-name").value = String(host.state.title || "").slice(0, 60);
        teamDlg.querySelector("#pbp-tm-hint").value = "";
        teamDlg.hidden = false;
        teamDlg.querySelector("#pbp-tm-name").focus();
    }
    async function saveTeam() {
        const host = window.__pb, name = teamDlg.querySelector("#pbp-tm-name").value.trim(), hint = teamDlg.querySelector("#pbp-tm-hint").value.trim();
        if (!name) { toast("Give the team block a name.", "warning"); teamDlg.querySelector("#pbp-tm-name").focus(); return; }
        const clean = PE.sanitizeGraph(host.state.nodes, host.state.edges);
        const keyOf = new Map(clean.nodes.map((n, i) => [n.id, "n" + (i + 1)]));
        const minX = Math.min(...clean.nodes.map(n => n.x)), minY = Math.min(...clean.nodes.map(n => n.y));
        let text = "";
        try { text = PE.compilePrompt(prepare(clean.nodes, clean.edges), clean.edges, { format: "markdown", order: "canonical", sample: false, title: name }).text; } catch (e) { /* the text is only for the Component Library */ }
        const t = registerTeam({
            kind: "builder-team", id: "team_" + (slug(name) || "team") + "_" + Date.now().toString(36), label: name, hint, text: text || name,
            nodes: clean.nodes.map(n => ({ key: keyOf.get(n.id), type: n.type, x: n.x - minX, y: n.y - minY, config: clone(n.config || {}) })),
            edges: clean.edges.map(e => ({ from: keyOf.get(e.from), fromPort: e.fromPort, to: keyOf.get(e.to), toPort: e.toPort || "in" }))
        });
        if (!t) return toast("The team block could not be saved.", "error");
        let synced = true;
        try { await dbSave(t); } catch (e) { synced = false; }
        writeCache();
        publish();
        teamDlg.hidden = true;
        refreshHost();
        toast(synced ? `${name} saved to Your Blocks.` : "Saved on this device only. The database could not be reached, so it will sync the next time Prompt Builder Pro opens.", synced ? "success" : "warning");
    }
    function placeTeam(id) {
        const t = teams.find(x => x.id === id), host = window.__pb;
        if (!t || !host || !host.placeGraph) return;
        const placed = host.placeGraph(t.nodes, t.edges);
        if (placed) toast(`${t.label} placed: ${placed} block${placed === 1 ? "" : "s"}, already wired.`, "success");
    }
    async function removeTeam(id) {
        const t = teams.find(x => x.id === id);
        if (!t) return;
        const now = Date.now();
        if (teamDelete.id !== id || now - teamDelete.at > 4000) {
            teamDelete = { id, at: now };
            toast(`Press delete again within a few seconds to remove ${t.label}.`, "info");
            return;
        }
        try { await dbDelete(t); } catch (e) { return toast("The database could not delete this team block. Nothing was removed.", "error"); }
        teams = teams.filter(x => x.id !== id);
        teamDelete = { id: "", at: 0 };
        writeCache();
        publish();
        refreshHost();
        toast(`${t.label} deleted.`, "success");
    }

    document.addEventListener("keydown", e => {
        if (e.key === "Escape" && isOpen() && !root.contains(e.target)) cancel();
    });

    window.PLBlockStudio = {
        open: type => { try { open(type || null); } catch (err) { console.error("Block Studio failed to open:", err); toast("The block studio could not open. Check the application console for details.", "error"); } },
        close, isOpen, prepare, ready, diagnose, exportBlocks, importFile: pickFile,
        openTeamDialog, placeTeam, removeTeam,
        teams: () => teams.map(t => ({ id: t.id, label: t.label, hint: t.hint, size: t.size })),
        list: () => defs.map(d => clone(d)),
        reload: () => load().then(ok => { if (ok) refreshHost(); return ok; })
    };
})();
