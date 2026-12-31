/* Share Check: looks for keys, passwords and personal details in a file before it is saved.
   Runs only in this window. Nothing is sent anywhere, stored or logged.
   Engine first (no DOM, tested in node), dialog after. */
(function (root) {
    'use strict';

    var PLACEHOLDER = /^(?:your|xxx|x+$|\*+$|\.+$|example|sample|dummy|placeholder|changeme|change[-_ ]me|none$|null$|undefined$|true$|false$|redacted|removed|hidden|[<\[{$%#])/i;
    var FAKE_DOMAIN = /(?:^|\.)(?:example\.(?:com|org|net)|test\.com|domain\.com|email\.com|yourcompany\.com|company\.com|mydomain\.com|localhost)$/i;
    var FAKE_LOCAL = /^(?:your|you|name|email|user|username|someone|example|test|foo|bar|me|firstname|lastname)(?:[._-].*)?$/i;

    function luhn(d) {
        var sum = 0, alt = false;
        for (var i = d.length - 1; i >= 0; i--) {
            var n = d.charCodeAt(i) - 48;
            if (alt) { n *= 2; if (n > 9) n -= 9; }
            sum += n; alt = !alt;
        }
        return sum % 10 === 0;
    }
    function digitsOf(s) { return s.replace(/\D/g, ''); }

    // Each rule: id, label (also used in the replacement), group (secret | personal), on (ticked by default), re, pick (capture group), ok (extra test).
    var RULES = [
        { id: 'privkey', label: 'Private key', group: 'secret', on: true,
          re: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]{0,4000}?(?:-----END [A-Z ]*PRIVATE KEY-----|(?![\s\S]))/g },
        { id: 'anthropic', label: 'API key', group: 'secret', on: true, re: /\bsk-ant-[A-Za-z0-9_-]{20,}/g },
        { id: 'openai', label: 'API key', group: 'secret', on: true, re: /\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{32,}/g },
        { id: 'github', label: 'API key', group: 'secret', on: true, re: /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})/g },
        { id: 'aws', label: 'API key', group: 'secret', on: true, re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g },
        { id: 'google', label: 'API key', group: 'secret', on: true, re: /\bAIza[0-9A-Za-z_-]{35}\b/g },
        { id: 'slack', label: 'API key', group: 'secret', on: true, re: /\bxox[abprs]-[A-Za-z0-9-]{10,}/g },
        { id: 'stripe', label: 'API key', group: 'secret', on: true, re: /\b[sr]k_(?:live|test)_[0-9A-Za-z]{16,}/g },
        { id: 'jwt', label: 'Token', group: 'secret', on: true, re: /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g },
        { id: 'bearer', label: 'Token', group: 'secret', on: true, pick: 1, re: /\bBearer\s+([A-Za-z0-9._~+\/=-]{20,})/g,
          ok: function (v) { return !PLACEHOLDER.test(v); } },
        { id: 'urlcred', label: 'Password', group: 'secret', on: true, pick: 1, re: /\b[a-z][a-z0-9+.-]{1,15}:\/\/[^\s:@\/]+:([^\s@\/]{3,})@/gi,
          ok: function (v) { return !PLACEHOLDER.test(v); } },
        { id: 'assign', label: 'Password or key', group: 'secret', on: true, pick: 2,
          re: /\b([A-Za-z0-9_.-]*(?:api[_-]?key|apikey|secret|token|passw(?:or)?d|pwd|private[_-]?key|access[_-]?key)[A-Za-z0-9_.-]*)["']?\s*[:=]\s*["']?([^\s"'`,;<>{}\[\]()]{8,})/gi,
          ok: function (v) { return !PLACEHOLDER.test(v) && (/\d/.test(v) || v.length >= 16); } },
        { id: 'email', label: 'Email address', group: 'personal', on: true, re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g,
          ok: function (v) { var at = v.lastIndexOf('@'); return !FAKE_DOMAIN.test(v.slice(at + 1)) && !FAKE_LOCAL.test(v.slice(0, at)); } },
        { id: 'card', label: 'Card number', group: 'personal', on: true, re: /\b\d(?:[ -]?\d){12,18}\b/g,
          ok: function (v) { var d = digitsOf(v); return d.length >= 13 && d.length <= 19 && luhn(d) && !/^(\d)\1+$/.test(d); } },
        { id: 'phone', label: 'Phone number', group: 'personal', on: false, re: /(?<![\w.])(?:\+\d{1,3}[\s.-]?)?\(?\d{2,5}\)?[\s.-]?\d{3,4}[\s.-]?\d{3,4}(?![\w])/g,
          ok: function (v) {
              var d = digitsOf(v);
              if (d.length < 10 || d.length > 15) return false;
              if (/^\d{4}-\d{2}-\d{2}/.test(v)) return false;
              return v.charAt(0) === '+' || (v.charAt(0) === '0' && /[\s.()-]/.test(v));
          } },
        { id: 'ni', label: 'National Insurance number', group: 'personal', on: true, re: /\b[A-CEGHJ-PR-TW-Z]{2}\s?\d{2}\s?\d{2}\s?\d{2}\s?[A-D]\b/g },
        { id: 'winuser', label: 'User name', group: 'personal', on: false, pick: 1, re: /\b[A-Za-z]:\\Users\\([^\\\s"'<>|]+)/g,
          ok: function (v) { return !/^(?:public|default|all users|user|username|you)$/i.test(v); } },
        { id: 'homeuser', label: 'User name', group: 'personal', on: false, pick: 1, re: /(?:^|[\s"'(=])\/(?:home|Users)\/([A-Za-z0-9._-]{2,})\//g,
          ok: function (v) { return !/^(?:user|username|you|name|shared)$/i.test(v); } }
    ];

    // Find everything in one string. Returns [{rule, label, group, on, start, end, value}] in order, no overlaps.
    function scanString(text) {
        var found = [];
        if (!text || typeof text !== 'string' || text.length < 6) return found;
        RULES.forEach(function (r) {
            var re = new RegExp(r.re.source, r.re.flags), m;
            while ((m = re.exec(text))) {
                if (m[0] === '') { re.lastIndex++; continue; }
                var value = r.pick ? m[r.pick] : m[0];
                if (value == null || value === '') continue;
                if (r.ok && !r.ok(value)) continue;
                var start = m.index + (r.pick ? m[0].lastIndexOf(value) : 0);
                found.push({ rule: r.id, label: r.label, group: r.group, on: r.on, start: start, end: start + value.length, value: value });
            }
        });
        // Secrets win any overlap, then the longer match.
        found.sort(function (a, b) { return (a.group === b.group ? 0 : a.group === 'secret' ? -1 : 1) || (b.end - b.start) - (a.end - a.start) || a.start - b.start; });
        var kept = [];
        found.forEach(function (f) { if (!kept.some(function (k) { return f.start < k.end && k.start < f.end; })) kept.push(f); });
        var out = kept.sort(function (a, b) { return a.start - b.start; });
        return out;
    }

    // Split a file into scannable parts. JSON is walked string by string so hiding never breaks the file.
    function parts(text) {
        var t = String(text || '').replace(/^\uFEFF/, '');
        var lead = t.trim().charAt(0);
        if (lead === '{' || lead === '[') {
            try {
                var data = JSON.parse(t), leaves = [];
                (function walk(node, owner, key, holder) {
                    if (typeof node === 'string') { leaves.push({ holder: holder, key: key, text: node, label: (owner ? '\u201c' + owner + '\u201d' : '') + (key != null && typeof key === 'string' ? (owner ? ' \u00b7 ' : '') + key : '') }); return; }
                    if (Array.isArray(node)) { node.forEach(function (v, i) { walk(v, owner, null, { o: node, k: i }); }); return; }
                    if (node && typeof node === 'object') {
                        var own = typeof node.title === 'string' && node.title ? node.title : (typeof node.name === 'string' && node.name ? node.name : owner);
                        Object.keys(node).forEach(function (k) { walk(node[k], own, k, { o: node, k: k }); });
                    }
                })(data, '', null, { o: { v: data }, k: 'v' });
                return { json: true, data: data, leaves: leaves };
            } catch (e) { /* plain text then */ }
        }
        return { json: false, leaves: [{ text: t, label: '' }], raw: t };
    }

    function scan(text) {
        var p = parts(text), res = [], id = 0;
        p.leaves.forEach(function (leaf, li) {
            scanString(leaf.text).forEach(function (f) {
                f.id = id++; f.leaf = li; f.where = leaf.label;
                f.before = leaf.text.slice(Math.max(0, f.start - 22), f.start).replace(/\s+/g, ' ');
                f.after = leaf.text.slice(f.end, f.end + 14).replace(/\s+/g, ' ');
                res.push(f);
            });
        });
        return { parts: p, findings: res };
    }

    function token(f) { return '[' + f.label.toUpperCase() + ' REMOVED]'; }

    // Returns a new text with the picked findings replaced. The original is never changed.
    function hide(result, pickedIds) {
        var p = result.parts, picked = {};
        pickedIds.forEach(function (i) { picked[i] = true; });
        var byLeaf = {};
        result.findings.forEach(function (f) { if (picked[f.id]) (byLeaf[f.leaf] = byLeaf[f.leaf] || []).push(f); });
        function apply(textIn, list) {
            var out = textIn;
            list.slice().sort(function (a, b) { return b.start - a.start; }).forEach(function (f) {
                out = out.slice(0, f.start) + token(f) + out.slice(f.end);
            });
            return out;
        }
        if (!p.json) return apply(p.raw, byLeaf[0] || []);
        p.leaves.forEach(function (leaf, li) { if (byLeaf[li]) leaf.holder.o[leaf.holder.k] = apply(leaf.text, byLeaf[li]); });
        var out = JSON.stringify(p.data, null, 2);
        // Put the leaves back as they were so a second look at this result is still valid.
        p.leaves.forEach(function (leaf) { leaf.holder.o[leaf.holder.k] = leaf.text; });
        return out;
    }

    function mask(f) {
        var v = f.value;
        if (f.rule === 'email') { var at = v.lastIndexOf('@'); return v.charAt(0) + '\u2022\u2022\u2022\u2022' + v.slice(at); }
        if (v.length <= 8) return '\u2022\u2022\u2022\u2022';
        return v.slice(0, 3) + '\u2022\u2022\u2022\u2022\u2022' + v.slice(-2);
    }

    var api = { scan: scan, hide: hide, mask: mask, token: token, RULES: RULES };

    /* ---------- byte and text helpers, used by the export gate ---------- */
    var TEXTY = /^(?:text\/|application\/(?:json|xml)|$)/i;
    function bytesToText(bytes) { try { return new TextDecoder('utf-8', { fatal: false }).decode(bytes); } catch (e) { return ''; } }
    function b64ToBytes(b64) { var bin = atob(b64), a = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return a; }
    function bytesToB64(bytes) { var s = ''; for (var i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); }
    function isZipName(name, mime) { return /zip/i.test(mime || '') || /\.zip$/i.test(name || ''); }
    function isSkippable(name) { return /\.(png|jpe?g|gif|webp|pdf|mp4|apk)$/i.test(name || ''); }

    // Check text. Resolves { ok, text }. ok false means the person cancelled.
    api.checkText = function (text, opts) {
        opts = opts || {};
        var result;
        try { result = scan(text); } catch (e) { return Promise.resolve({ ok: true, text: text }); }
        if (!result.findings.length) return Promise.resolve({ ok: true, text: text });
        if (!root.document) return Promise.resolve({ ok: true, text: text });
        return review(result, opts).then(function (choice) {
            if (choice.action === 'cancel') return { ok: false, text: text };
            if (choice.action === 'hide') return { ok: true, text: hide(result, choice.ids), hidden: choice.ids.length };
            return { ok: true, text: text };
        });
    };

    // Check the content that plSaveFile is about to save (string, or base64 when isBase64).
    api.checkContent = function (name, content, mime, isBase64) {
        if (isSkippable(name)) return Promise.resolve({ ok: true, content: content });
        var zip = isZipName(name, mime);
        var text;
        try { text = isBase64 ? bytesToText(b64ToBytes(content)) : String(content); } catch (e) { return Promise.resolve({ ok: true, content: content }); }
        return api.checkText(text, { name: name, canHide: !zip }).then(function (r) {
            if (!r.ok) return { ok: false, content: content };
            if (r.text === text) return { ok: true, content: content };
            return { ok: true, content: isBase64 ? bytesToB64(new TextEncoder().encode(r.text)) : r.text, hidden: r.hidden };
        });
    };

    // Check a Blob. Resolves { ok, blob }.
    api.checkBlob = function (blob, name) {
        if (!blob || isSkippable(name)) return Promise.resolve({ ok: true, blob: blob });
        var zip = isZipName(name, blob.type);
        if (!zip && !TEXTY.test(blob.type || '')) return Promise.resolve({ ok: true, blob: blob });
        return blob.arrayBuffer().then(function (buf) {
            var text = bytesToText(new Uint8Array(buf));
            return api.checkText(text, { name: name, canHide: !zip }).then(function (r) {
                if (!r.ok) return { ok: false, blob: blob };
                if (r.text === text) return { ok: true, blob: blob };
                return { ok: true, blob: new Blob([r.text], { type: blob.type || 'text/plain' }), hidden: r.hidden };
            });
        }, function () { return { ok: true, blob: blob }; });
    };

    /* ---------- the review dialog ---------- */
    function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }

    function review(result, opts) {
        return new Promise(function (resolve) {
            var canHide = opts.canHide !== false, list = result.findings;
            var prevFocus = document.activeElement;
            var overlay = el('div', 'modal-overlay sc-overlay');
            overlay.id = 'shareCheckDialog';
            overlay.setAttribute('role', 'dialog');
            overlay.setAttribute('aria-modal', 'true');
            overlay.setAttribute('aria-labelledby', 'scTitle');
            var box = el('div', 'modal-box sc-box');
            var head = el('div', 'modal-header');
            var htext = el('div');
            var h = el('h3', null, 'Check before saving'); h.id = 'scTitle';
            var secrets = list.filter(function (f) { return f.group === 'secret'; }).length;
            var sub = el('p', 'sc-sub', list.length + (list.length === 1 ? ' thing' : ' things') + ' in this file may be private' + (secrets ? ', including ' + secrets + (secrets === 1 ? ' key or password.' : ' keys or passwords.') : '.'));
            htext.appendChild(h); htext.appendChild(sub); head.appendChild(htext);
            var body = el('div', 'modal-body sc-body');
            if (!canHide) body.appendChild(el('p', 'sc-note', 'This file is packed, so nothing can be hidden here. Cancel, change the prompt, then save again.'));
            var ul = el('ul', 'sc-list');
            var boxes = [];
            list.forEach(function (f) {
                var li = el('li', 'sc-row' + (f.group === 'secret' ? ' is-secret' : ''));
                var lab = el('label', 'sc-label');
                if (canHide) {
                    var cb = el('input'); cb.type = 'checkbox'; cb.checked = !!f.on; cb.className = 'sc-check';
                    cb.setAttribute('aria-label', 'Hide ' + f.label.toLowerCase() + ' ' + mask(f));
                    boxes.push({ cb: cb, f: f }); lab.appendChild(cb);
                }
                var main = el('span', 'sc-main');
                var top = el('span', 'sc-top');
                top.appendChild(el('span', 'sc-kind', f.label));
                if (f.where) top.appendChild(el('span', 'sc-where', f.where));
                var ctx = el('span', 'sc-ctx');
                ctx.appendChild(document.createTextNode((f.before.length >= 22 ? '\u2026' : '') + f.before));
                ctx.appendChild(el('mark', 'sc-hit', mask(f)));
                ctx.appendChild(document.createTextNode(f.after + (f.after.length >= 14 ? '\u2026' : '')));
                main.appendChild(top); main.appendChild(ctx); lab.appendChild(main); li.appendChild(lab); ul.appendChild(li);
            });
            body.appendChild(ul);
            var foot = el('div', 'modal-footer sc-foot');
            var cancel = el('button', 'btn btn-ghost', 'Cancel'); cancel.type = 'button';
            var asIs = el('button', 'btn btn-ghost', canHide ? 'Save as it is' : 'Save anyway'); asIs.type = 'button';
            var hideBtn = el('button', 'btn btn-accent', 'Hide ticked and save'); hideBtn.type = 'button';
            foot.appendChild(cancel); foot.appendChild(asIs); if (canHide) foot.appendChild(hideBtn);
            box.appendChild(head); box.appendChild(body); box.appendChild(foot); overlay.appendChild(box);

            function sync() {
                var n = boxes.filter(function (b) { return b.cb.checked; }).length;
                hideBtn.disabled = n === 0;
                hideBtn.textContent = n === 0 ? 'Nothing ticked' : 'Hide ' + n + ' and save';
            }
            function done(choice) {
                document.removeEventListener('keydown', onKey, true);
                overlay.classList.remove('active');
                setTimeout(function () { overlay.remove(); }, 200);
                if (prevFocus && prevFocus.focus) { try { prevFocus.focus(); } catch (e) {} }
                resolve(choice);
            }
            function onKey(e) {
                if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done({ action: 'cancel' }); return; }
                if (e.key === 'Tab') {
                    var f = Array.prototype.filter.call(overlay.querySelectorAll('button:not([disabled]), input'), function (n) { return n.offsetParent !== null; });
                    if (!f.length) return;
                    var first = f[0], last = f[f.length - 1];
                    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
                    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
                }
            }
            cancel.addEventListener('click', function () { done({ action: 'cancel' }); });
            asIs.addEventListener('click', function () { done({ action: 'keep' }); });
            hideBtn.addEventListener('click', function () {
                done({ action: 'hide', ids: boxes.filter(function (b) { return b.cb.checked; }).map(function (b) { return b.f.id; }) });
            });
            boxes.forEach(function (b) { b.cb.addEventListener('change', sync); });
            document.addEventListener('keydown', onKey, true);
            var toasts = document.getElementById('toastContainer');
            if (toasts && toasts.parentNode === document.body) document.body.insertBefore(overlay, toasts); else document.body.appendChild(overlay);
            if (canHide) sync();
            requestAnimationFrame(function () {
                overlay.classList.add('active');
                (canHide && !hideBtn.disabled ? hideBtn : cancel).focus();
            });
        });
    }

    root.PLShareCheck = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
