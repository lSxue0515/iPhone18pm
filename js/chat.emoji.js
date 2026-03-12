/**
 * chat.emoji.js
 * 表情包管理 — 我的页面板块 + 对话页输入框左侧表情栏
 *
 * 对外暴露：
 *   window.Chat_renderEmojiManager(container)   — 我的页面中调用
 *   window.Chat_openEmojiPicker(anchor, onPick) — 对话页表情按钮调用
 */
(function () {
    'use strict';

    /* ══════════════════════════════════════════
       数据层 — localStorage 持久化
       key: 'chat_emoji_groups'  →  Group[]
       Group { id, name, items: EmojiItem[] }
       EmojiItem { id, label, url }
       ══════════════════════════════════════════ */
    var STORE_KEY = 'chat_emoji_groups';
    var DEFAULT_GROUP = { id: 'default', name: '默认', items: [] };

    function _loadGroups() {
        try {
            var raw = localStorage.getItem(STORE_KEY);
            if (raw) {
                var arr = JSON.parse(raw);
                if (arr && arr.length) return arr;
            }
        } catch (e) { }
        return [_cloneGroup(DEFAULT_GROUP)];
    }

    function _saveGroups(groups) {
        try { localStorage.setItem(STORE_KEY, JSON.stringify(groups)); } catch (e) { }
    }

    function _cloneGroup(g) {
        return { id: g.id, name: g.name, items: (g.items || []).map(function (it) { return Object.assign({}, it); }) };
    }

    function _uid() {
        return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    }

    /* 图片格式白名单 */
    var IMG_EXT = /\.(png|jpg|jpeg|gif|webp|bmp|svg)(\?.*)?$/i;

    function _isImgUrl(u) {
        return IMG_EXT.test(u.trim()) || u.trim().startsWith('data:image/');
    }

    /* HTML 特殊字符转义，防止 XSS */
    function _esc(str) {
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    /* ══════════════════════════════════════════
       渲染「我的」页面中的表情包板块入口卡片
       ══════════════════════════════════════════ */
    function renderEmojiManager(container) {
        container.innerHTML = '';

        var root = document.createElement('div');
        root.className = 'emoji-mgr-root';

        /* ── 顶栏 ── */
        var topbar = document.createElement('div');
        topbar.className = 'overlay-topbar';
        topbar.innerHTML = [
            '<button class="overlay-back-btn" id="emjBack">',
            '  <svg viewBox="0 0 24 24"><polyline points="15 18 9 12 15 6"/></svg>返回',
            '</button>',
            '<div class="overlay-title">表情包</div>',
            '<div style="width:64px"></div>',
        ].join('');
        root.appendChild(topbar);

        /* ── 操作区 ── */
        var actionBar = document.createElement('div');
        actionBar.className = 'emoji-mgr-actions';
        actionBar.innerHTML = [
            '<button class="emoji-action-btn" id="emjImportJSON">',
            '  <svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
            '  <span class="emoji-action-en">Import</span>',
            '  <span class="emoji-action-zh">导入JSON</span>',
            '</button>',
            '<button class="emoji-action-btn" id="emjExportJSON">',
            '  <svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
            '  <span class="emoji-action-en">Export</span>',
            '  <span class="emoji-action-zh">导出JSON</span>',
            '</button>',
            '<button class="emoji-action-btn" id="emjBatchURL">',
            '  <svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="9" y1="3" x2="9" y2="21"/><line x1="15" y1="3" x2="15" y2="21"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/></svg>',
            '  <span class="emoji-action-en">Batch URL</span>',
            '  <span class="emoji-action-zh">批量导入URL</span>',
            '</button>',
        ].join('');
        root.appendChild(actionBar);

        /* ── 分组栏 + 表情网格 ── */
        var body = document.createElement('div');
        body.className = 'emoji-mgr-body';
        root.appendChild(body);

        container.appendChild(root);

        _rebuildBody(body);

        /* ── 返回 ── */
        topbar.querySelector('#emjBack').addEventListener('click', function () {
            /* ★ 移除整个 me-overlay，让 chat-body 里的 me-root 重新可见 ★ */
            container.remove();
        });

        /* ── 导入JSON ── */
        topbar.closest('.emoji-mgr-root') || root;
        root.querySelector('#emjImportJSON').addEventListener('click', function () {
            var inp = document.createElement('input');
            inp.type = 'file';
            inp.accept = '.json,application/json';
            inp.style.cssText = 'position:fixed;top:-999px;left:-999px;opacity:0;pointer-events:none;'; // ★ 必须插入DOM
            document.body.appendChild(inp);   // ★ 移动端必须在文档中才能触发文件选择
            inp.onchange = function () {
                var file = inp.files[0];
                document.body.removeChild(inp); // ★ 选完立即移除
                if (!file) return;
                var reader = new FileReader();
                reader.onload = function (e) {
                    try {
                        var data = JSON.parse(e.target.result);
                        _importJSON(data);
                        _rebuildBody(body);
                        _toast(root, '导入成功 ✓');
                    } catch (err) {
                        _toast(root, '文件格式错误', true);
                    }
                };
                reader.readAsText(file);
            };
            inp.click();
        });

        /* ── 导出JSON ── */
        root.querySelector('#emjExportJSON').addEventListener('click', function () {
            var groups = _loadGroups();
            var blob = new Blob([JSON.stringify(groups, null, 2)], { type: 'application/json' });
            var url = URL.createObjectURL(blob);
            var a = document.createElement('a');
            a.href = url;
            a.download = 'emoji_' + Date.now() + '.json';
            a.style.cssText = 'position:fixed;top:-999px;left:-999px;'; // ★
            document.body.appendChild(a);   // ★ 插入DOM
            a.click();
            setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 2000); // ★ 移除
        });

        /* ── 批量URL导入 ── */
        root.querySelector('#emjBatchURL').addEventListener('click', function () {
            _showBatchURLDialog(root, function () { _rebuildBody(body); });
        });
    }

    /* ══════════════════════════════════════════
       重建分组 + 表情网格区域
       ══════════════════════════════════════════ */
    function _rebuildBody(body) {
        body.innerHTML = '';
        var groups = _loadGroups();

        /* ── 分组管理标题行 ── */
        var groupHeader = document.createElement('div');
        groupHeader.className = 'emoji-group-header';
        groupHeader.innerHTML = [
            '<span class="ch-section-label" style="margin:0;flex:1">GROUPS 分组</span>',
            '<button class="emoji-add-group-btn" id="emjAddGroup">',
            '  <svg viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
            '  新建分组',
            '</button>',
        ].join('');
        body.appendChild(groupHeader);
        groupHeader.querySelector('#emjAddGroup').addEventListener('click', function () {
            _showGroupNameDialog(body.closest('.emoji-mgr-root'), null, function (name) {
                var groups = _loadGroups();
                groups.push({ id: _uid(), name: name, items: [] });
                _saveGroups(groups);
                _rebuildBody(body);
            });
        });

        /* ── 每个分组：竖列独立悬浮卡 ── */
        groups.forEach(function (group, gi) {
            var card = document.createElement('div');
            card.className = 'emoji-group-card ch-float-card';
            card.dataset.gid = group.id;

            /* 分组头 */
            var cardHead = document.createElement('div');
            cardHead.className = 'emoji-group-card-head';
            cardHead.innerHTML = [
                '<span class="emoji-group-name">' + _esc(group.name) + '</span>',
                '<div class="emoji-group-card-actions">',
                group.id !== 'default'
                    ? '<button class="emoji-group-rename-btn" title="重命名"><svg viewBox="0 0 24 24"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>'
                    : '',
                group.id !== 'default'
                    ? '<button class="emoji-group-del-btn" title="删除分组"><svg viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg></button>'
                    : '',
                '<button class="emoji-group-add-url-btn" title="添加表情"><svg viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg></button>',
                '</div>',
            ].join('');
            card.appendChild(cardHead);

            /* 重命名 */
            var renBtn = cardHead.querySelector('.emoji-group-rename-btn');
            if (renBtn) {
                renBtn.addEventListener('click', function (e) {
                    e.stopPropagation();
                    _showGroupNameDialog(body.closest('.emoji-mgr-root'), group.name, function (name) {
                        var gs = _loadGroups();
                        var g = gs.find(function (x) { return x.id === group.id; });
                        if (g) { g.name = name; _saveGroups(gs); _rebuildBody(body); }
                    });
                });
            }

            /* 删除分组 */
            var delBtn = cardHead.querySelector('.emoji-group-del-btn');
            if (delBtn) {
                delBtn.addEventListener('click', function (e) {
                    e.stopPropagation();
                    if (!confirm('删除分组「' + group.name + '」及其所有表情？')) return;
                    var gs = _loadGroups();
                    _saveGroups(gs.filter(function (x) { return x.id !== group.id; }));
                    _rebuildBody(body);
                });
            }

            /* 单条添加 */
            cardHead.querySelector('.emoji-group-add-url-btn').addEventListener('click', function (e) {
                e.stopPropagation();
                _showSingleAddDialog(body.closest('.emoji-mgr-root'), group.id, function () { _rebuildBody(body); });
            });

            /* ── 折叠控制 ── */
            var collapsed = false;

            /* 分组头点击折叠 */
            cardHead.style.cursor = 'pointer';
            var collapseIcon = document.createElement('span');
            collapseIcon.className = 'emoji-collapse-icon';
            collapseIcon.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14"><polyline points="18 15 12 9 6 15"/></svg>';
            collapseIcon.style.cssText = 'display:inline-flex;align-items:center;margin-right:6px;transition:transform .2s;flex-shrink:0;';
            /* 插在分组名之前 */
            var nameSpan = cardHead.querySelector('.emoji-group-name');
            cardHead.insertBefore(collapseIcon, nameSpan);

            /* 表情预览条（折叠时显示前5张缩略图） */
            var previewBar = document.createElement('div');
            previewBar.className = 'emoji-preview-bar';
            previewBar.style.display = 'none';
            if (group.items && group.items.length) {
                group.items.slice(0, 5).forEach(function (item) {
                    var thumb = document.createElement('img');
                    thumb.src = item.url;
                    thumb.alt = item.label;
                    thumb.className = 'emoji-preview-thumb';
                    previewBar.appendChild(thumb);
                });
                if (group.items.length > 5) {
                    var more = document.createElement('span');
                    more.className = 'emoji-preview-more';
                    more.textContent = '+' + (group.items.length - 5);
                    previewBar.appendChild(more);
                }
            }
            card.appendChild(previewBar);

            /* 表情网格 */
            var grid = document.createElement('div');
            grid.className = 'emoji-grid';
            if (!group.items || !group.items.length) {
                grid.innerHTML = '<div class="emoji-grid-empty">暂无表情，点击 + 添加</div>';
            } else {
                group.items.forEach(function (item) {
                    var cell = document.createElement('div');
                    cell.className = 'emoji-cell';
                    cell.innerHTML = [
                        '<div class="emoji-cell-img-wrap">',
                        '  <img src="' + _esc(item.url) + '" alt="' + _esc(item.label) + '" loading="lazy">',
                        '  <button class="emoji-cell-del" data-iid="' + _esc(item.id) + '" data-gid="' + _esc(group.id) + '">×</button>',
                        '</div>',
                        '<span class="emoji-cell-label">' + _esc(item.label) + '</span>',
                    ].join('');
                    cell.querySelector('.emoji-cell-del').addEventListener('click', function (e) {
                        e.stopPropagation();
                        var gid = this.dataset.gid, iid = this.dataset.iid;
                        var gs = _loadGroups();
                        var g = gs.find(function (x) { return x.id === gid; });
                        if (g) { g.items = g.items.filter(function (x) { return x.id !== iid; }); _saveGroups(gs); }
                        _rebuildBody(body);
                    });
                    grid.appendChild(cell);
                });
            }
            card.appendChild(grid);

            /* ── 折叠切换函数 ── */
            function _toggleCollapse() {
                collapsed = !collapsed;
                grid.style.display = collapsed ? 'none' : '';
                previewBar.style.display = collapsed ? 'flex' : 'none';
                collapseIcon.style.transform = collapsed ? 'rotate(180deg)' : 'rotate(0deg)';
            }

            /* 点击分组头折叠（排除按钮点击） */
            cardHead.addEventListener('click', function (e) {
                if (e.target.closest('button')) return;
                _toggleCollapse();
            });

            body.appendChild(card);
        });
    }

    /* ══════════════════════════════════════════
       弹窗：新建/重命名分组
       ══════════════════════════════════════════ */
    function _showGroupNameDialog(root, defaultName, onConfirm) {
        var mask = _makeMask();
        mask.innerHTML = [
            '<div class="emoji-dialog">',
            '  <div class="emoji-dialog-title">' + (defaultName ? '重命名分组' : '新建分组') + '</div>',
            '  <input class="emoji-dialog-input" id="emjGroupNameInput" placeholder="分组名称" value="' + _esc(defaultName || '') + '">',
            '  <div class="emoji-dialog-btns">',
            '    <button class="emoji-dialog-cancel" id="emjDlgCancel">取消</button>',
            '    <button class="emoji-dialog-confirm" id="emjDlgConfirm">确认</button>',
            '  </div>',
            '</div>',
        ].join('');
        root.appendChild(mask);
        var inp = mask.querySelector('#emjGroupNameInput');
        setTimeout(function () { inp.focus(); inp.select(); }, 60);
        mask.querySelector('#emjDlgCancel').onclick = function () { mask.remove(); };
        mask.querySelector('#emjDlgConfirm').onclick = function () {
            var v = inp.value.trim();
            if (!v) { inp.style.borderColor = '#ff3b30'; return; }
            mask.remove();
            onConfirm(v);
        };
        mask.addEventListener('click', function (e) { if (e.target === mask) mask.remove(); });
    }

    /* ══════════════════════════════════════════
       弹窗：单条 URL 添加
       ══════════════════════════════════════════ */
    function _showSingleAddDialog(root, groupId, onDone) {
        var mask = _makeMask();
        mask.innerHTML = [
            '<div class="emoji-dialog">',
            '  <div class="emoji-dialog-title">添加表情</div>',
            '  <div class="emoji-dialog-hint">格式：标签:URL（如 开心:https://...）</div>',
            '  <input class="emoji-dialog-input" id="emjSingleInput" placeholder="开心:https://example.com/happy.gif">',
            '  <div class="emoji-dialog-hint emoji-dialog-hint-small">支持 PNG / JPG / GIF / WEBP 等格式</div>',
            '  <div class="emoji-dialog-btns">',
            '    <button class="emoji-dialog-cancel" id="emjDlgCancel">取消</button>',
            '    <button class="emoji-dialog-confirm" id="emjDlgConfirm">添加</button>',
            '  </div>',
            '</div>',
        ].join('');
        root.appendChild(mask);
        var inp = mask.querySelector('#emjSingleInput');
        setTimeout(function () { inp.focus(); }, 60);
        mask.querySelector('#emjDlgCancel').onclick = function () { mask.remove(); };
        mask.querySelector('#emjDlgConfirm').onclick = function () {
            var raw = inp.value.trim();
            var parsed = _parseOneLine(raw);
            if (!parsed) { inp.style.borderColor = '#ff3b30'; return; }
            var gs = _loadGroups();
            var g = gs.find(function (x) { return x.id === groupId; });
            if (!g) { mask.remove(); return; }
            g.items.push({ id: _uid(), label: parsed.label, url: parsed.url });
            _saveGroups(gs);
            mask.remove();
            onDone();
        };
        mask.addEventListener('click', function (e) { if (e.target === mask) mask.remove(); });
    }

    /* ══════════════════════════════════════════
       弹窗：批量URL导入
       ══════════════════════════════════════════ */
    function _showBatchURLDialog(root, onDone) {
        var groups = _loadGroups();
        var groupOptions = groups.map(function (g) {
            return '<option value="' + _esc(g.id) + '">' + _esc(g.name) + '</option>';
        }).join('');

        var mask = _makeMask();
        mask.innerHTML = [
            '<div class="emoji-dialog emoji-dialog-lg">',
            '  <div class="emoji-dialog-title">批量导入 URL</div>',
            '  <div class="emoji-dialog-hint">每行一条，格式：标签:URL</div>',
            '  <div class="emoji-dialog-hint emoji-dialog-hint-small">',
            '    例如：<br>开心:https://example.com/happy.gif<br>大笑:https://example.com/laugh.png',
            '  </div>',
            '  <div class="emoji-dialog-row">',
            '    <label class="emoji-dialog-label">导入到分组：</label>',
            '    <select class="emoji-dialog-select" id="emjBatchGroup">' + groupOptions + '</select>',
            '  </div>',
            '  <textarea class="emoji-dialog-textarea" id="emjBatchText" placeholder="开心:https://...\n大笑:https://...\n哭哭:https://..."></textarea>',
            '  <div class="emoji-dialog-status" id="emjBatchStatus"></div>',
            '  <div class="emoji-dialog-btns">',
            '    <button class="emoji-dialog-cancel" id="emjDlgCancel">取消</button>',
            '    <button class="emoji-dialog-confirm" id="emjDlgConfirm">导入</button>',
            '  </div>',
            '</div>',
        ].join('');
        root.appendChild(mask);
        setTimeout(function () { mask.querySelector('#emjBatchText').focus(); }, 60);

        mask.querySelector('#emjDlgCancel').onclick = function () { mask.remove(); };
        mask.querySelector('#emjDlgConfirm').onclick = function () {
            var gid = mask.querySelector('#emjBatchGroup').value;
            var text = mask.querySelector('#emjBatchText').value;
            var status = mask.querySelector('#emjBatchStatus');
            var lines = text.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
            var ok = 0, fail = 0;
            var gs = _loadGroups();
            var g = gs.find(function (x) { return x.id === gid; });
            if (!g) { mask.remove(); return; }
            lines.forEach(function (line) {
                var parsed = _parseOneLine(line);
                if (parsed) { g.items.push({ id: _uid(), label: parsed.label, url: parsed.url }); ok++; }
                else fail++;
            });
            _saveGroups(gs);
            status.textContent = '成功 ' + ok + ' 条' + (fail ? '，跳过 ' + fail + ' 条（格式错误）' : '');
            status.style.color = ok > 0 ? '#34c759' : '#ff3b30';
            if (ok > 0) { setTimeout(function () { mask.remove(); onDone(); }, 900); }
        };
        mask.addEventListener('click', function (e) { if (e.target === mask) mask.remove(); });
    }

    /* ══════════════════════════════════════════
       导入JSON
       支持格式：
       1. Group[]  （本应用导出格式）
       2. { groups: Group[] }
       3. { [groupName]: [ {label,url} | "label:url" ] }
       ══════════════════════════════════════════ */
    function _importJSON(data) {
        var incoming = [];

        /* ── 格式1：本应用标准导出 Group[] ── */
        if (Array.isArray(data) && data[0] && data[0].name !== undefined && Array.isArray(data[0].items)) {
            incoming = data;

            /* ── 格式2：{ groups: Group[] } ── */
        } else if (data && Array.isArray(data.groups)) {
            incoming = data.groups;

            /* ── 格式3：第三方 uglycat 格式
               { library: { name }, emojis: [ { name, imageData, description, ... } ] }
               ── */
        } else if (data && Array.isArray(data.emojis) && data.library) {
            var groupName = (data.library && data.library.name) || '导入分组';
            var items = data.emojis.map(function (x) {
                /* imageData 优先，其次 originalUrl */
                var url = (x.imageData && x.imageData.startsWith('http')) ? x.imageData
                    : (x.originalUrl || '');
                if (!url) return null;
                /* description 优先作为 label，其次 name */
                var label = x.description || x.name || url.split('/').pop().split('?')[0] || url;
                return { id: _uid(), label: label, url: url };
            }).filter(Boolean);
            incoming = [{ id: _uid(), name: groupName, items: items }];

            /* ── 格式4：{ [groupName]: ["label:url",...] | [{label/url/imageData},...] } ── */
        } else if (typeof data === 'object' && !Array.isArray(data)) {
            var SKIP_KEYS = { version: 1, exportTime: 1, library: 1, libraryItems: 1 };
            Object.keys(data).forEach(function (k) {
                if (SKIP_KEYS[k]) return;          /* ★ 跳过非分组的元数据字段 ★ */
                var rawItems = data[k];
                if (!Array.isArray(rawItems)) return;
                var items = rawItems.map(function (x) {
                    if (typeof x === 'string') {
                        var p = _parseOneLine(x);
                        return p ? { id: _uid(), label: p.label, url: p.url } : null;
                    } else if (x) {
                        /* ★ 兼容 url / imageData / originalUrl 三种字段名 ★ */
                        var url = x.url || x.imageData || x.originalUrl || '';
                        if (!url || !url.startsWith('http')) return null;
                        var label = x.label || x.description || x.name || url.split('/').pop().split('?')[0] || url;
                        return { id: _uid(), label: label, url: url };
                    }
                    return null;
                }).filter(Boolean);
                if (items.length) incoming.push({ id: _uid(), name: k, items: items });
            });
        }

        if (!incoming.length) return;

        var gs = _loadGroups();
        incoming.forEach(function (ig) {
            /* 同名分组合并，否则新建 */
            var exist = gs.find(function (x) { return x.name === ig.name; });
            var items = (ig.items || []).map(function (it) {
                var url = it.url || it.imageData || it.originalUrl || '';
                var label = it.label || it.description || it.name || url.split('/').pop().split('?')[0] || url;
                return { id: _uid(), label: label, url: url };
            }).filter(function (it) { return it.url; });
            if (exist) {
                exist.items = exist.items.concat(items);
            } else {
                gs.push({ id: _uid(), name: ig.name, items: items });
            }
        });
        _saveGroups(gs);
    }

    /* ══════════════════════════════════════════
       解析一行  "标签:URL"
       允许 URL 本身含冒号（http:// ...）
       ══════════════════════════════════════════ */
    function _parseOneLine(line) {
        var idx = line.indexOf(':');
        if (idx < 0) return null;
        /* 如果第一个冒号后紧接 //，说明没有标签，整行是 URL */
        var maybeUrl = line.slice(idx + 1).trim();
        var label = line.slice(0, idx).trim();
        /* 格式: label:url（label不含http） */
        if (label && !/^https?$/i.test(label)) {
            var url = maybeUrl;
            if (!url) return null;
            return { label: label || url, url: url };
        }
        /* 纯URL无标签 */
        var url2 = line.trim();
        if (!url2) return null;
        return { label: url2.split('/').pop().split('?')[0] || url2, url: url2 };
    }

    /* ══════════════════════════════════════════
       对话页：表情选择器浮层
       anchor   — 触发按钮 DOM 元素（用于定位）
       onPick   — function(item: EmojiItem)
       ══════════════════════════════════════════ */
    function openEmojiPicker(triggerBtn, onPick) {   // ★ 参数改名为 triggerBtn，避免与内部变量冲突 ★
        /* 已存在则关闭 */
        var old = document.getElementById('emojiPickerFloat');
        if (old) { old.remove(); return; }

        var groups = _loadGroups().filter(function (g) { return g.items && g.items.length > 0; });

        var picker = document.createElement('div');
        picker.id = 'emojiPickerFloat';
        picker.className = 'emoji-picker-float';

        if (!groups.length) {
            picker.innerHTML = '<div class="emoji-picker-empty">还没有表情包<br>前往「我 → 表情包」添加</div>';
        } else {
            /* ── 顶部分组Tab栏 ── */
            var tabBar = document.createElement('div');
            tabBar.className = 'ep-tabbar';

            /* ── 内容滚动区（全量不折叠，允许下滑） ── */
            var scrollArea = document.createElement('div');
            scrollArea.className = 'ep-scroll-area';

            /* 为每个分组渲染标题 + 完整表情格 */
            groups.forEach(function (g, gi) {
                /* 分组锚点 — ★ 改名为 groupAnchor，不再与外层 triggerBtn 冲突 ★ */
                var groupAnchor = document.createElement('div');
                groupAnchor.className = 'ep-group-anchor';
                groupAnchor.id = 'ep-anchor-' + g.id;

                var label = document.createElement('div');
                label.className = 'ep-group-label';
                label.textContent = g.name;
                groupAnchor.appendChild(label);

                var grid = document.createElement('div');
                grid.className = 'ep-grid';
                /* ★ 强制5列等宽网格 ★ */
                grid.style.cssText = [
                    'display:grid',
                    'grid-template-columns:repeat(5,1fr)',
                    'gap:4px',
                    'padding:6px',
                ].join(';');

                g.items.forEach(function (item) {
                    var cell = document.createElement('div');
                    cell.className = 'ep-cell';
                    cell.title = item.label;
                    /* ★ 固定正方形格子，点击有反馈 ★ */
                    cell.style.cssText = [
                        'width:100%',
                        'aspect-ratio:1/1',
                        'overflow:hidden',
                        'border-radius:6px',
                        'cursor:pointer',
                        'background:#f5f5f5',
                        'display:flex',
                        'align-items:center',
                        'justify-content:center',
                        'transition:opacity .15s',
                    ].join(';');
                    var img = document.createElement('img');
                    img.src = item.url;
                    img.alt = item.label;
                    img.loading = 'lazy';
                    /* ★ 图片填满格子，不变形 ★ */
                    img.style.cssText = 'width:100%;height:100%;object-fit:cover;pointer-events:none;';
                    cell.addEventListener('pointerenter', function () { cell.style.opacity = '0.75'; });
                    cell.addEventListener('pointerleave', function () { cell.style.opacity = '1'; });
                    cell.appendChild(img);
                    cell.addEventListener('click', function () {
                        picker.remove();
                        onPick && onPick(item);
                    });
                    grid.appendChild(cell);
                });

                groupAnchor.appendChild(grid);
                scrollArea.appendChild(groupAnchor);

                /* Tab按钮 */
                var tab = document.createElement('div');
                tab.className = 'ep-tab' + (gi === 0 ? ' active' : '');
                tab.textContent = g.name;
                tab.dataset.gid = g.id;
                (function (gid, tabEl) {
                    tabEl.addEventListener('click', function () {
                        var target = scrollArea.querySelector('#ep-anchor-' + gid);
                        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        tabBar.querySelectorAll('.ep-tab').forEach(function (t) { t.classList.remove('active'); });
                        tabEl.classList.add('active');
                    });
                })(g.id, tab);
                tabBar.appendChild(tab);
            });

            /* 滚动时同步激活Tab */
            scrollArea.addEventListener('scroll', function () {
                var scrollTop = scrollArea.scrollTop;
                var anchors = scrollArea.querySelectorAll('.ep-group-anchor');
                var activeId = null;
                anchors.forEach(function (a) {
                    if (a.offsetTop - 8 <= scrollTop) activeId = a.id.replace('ep-anchor-', '');
                });
                if (activeId) {
                    tabBar.querySelectorAll('.ep-tab').forEach(function (t) {
                        t.classList.toggle('active', t.dataset.gid === activeId);
                    });
                }
            }, { passive: true });

            picker.appendChild(tabBar);
            picker.appendChild(scrollArea);
        }

        /* 定位：fixed，紧贴对话面板宽度，吸附在输入栏上方 */
        var btnRect = triggerBtn.getBoundingClientRect();
        /* 找到最近的 .conv-panel 作为宽度参考，没有则用 360px */
        var refPanel = triggerBtn.closest('.conv-panel');
        var panelRect = refPanel ? refPanel.getBoundingClientRect() : null;
        var pickerW = panelRect ? panelRect.width : Math.min(360, window.innerWidth - 8);
        var pickerLeft = panelRect ? panelRect.left : Math.max(4, btnRect.left);
        var pickerH = Math.min(320, btnRect.top - 8); /* 不超过按钮上方剩余空间 */

        picker.style.cssText = [
            'position:fixed',
            'left:' + pickerLeft + 'px',
            'bottom:' + (window.innerHeight - btnRect.top + 4) + 'px',
            'width:' + pickerW + 'px',
            'height:' + pickerH + 'px',
            'z-index:9999',
            'overflow:hidden',
            'border-radius:12px 12px 0 0',
            'background:#fff',
            'box-shadow:0 -2px 16px rgba(0,0,0,.15)',
        ].join(';');
        document.body.appendChild(picker);


        /* 点击选择器外部关闭 */
        setTimeout(function () {
            function _close(e) {
                if (!picker.contains(e.target) && e.target !== triggerBtn) {
                    picker.remove();
                    document.removeEventListener('click', _close, true);
                    document.removeEventListener('touchend', _close, true);
                }
            }
            document.addEventListener('click', _close, true);
            document.addEventListener('touchend', _close, true);
        }, 50);
    }

    /* ★ 挂载到全局，供外部调用 ★ */
    window.Chat_renderEmojiManager = renderEmojiManager;
    window.Chat_openEmojiPicker = openEmojiPicker;

})();
