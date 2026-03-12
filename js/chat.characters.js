/**
 * console.log('[chat.characters] loaded');
 * chat.characters.js
 * 角色管理 · 消息页 · 联系人页
 * 依赖：chat.me.js（读取 personas / meAssets IndexedDB）
 */
(function () {
    'use strict';

    /* ══════════════════════════════════════════════
       存储 Key & IndexedDB（复用 chat.me.js 的 DB）
       ══════════════════════════════════════════════ */
    var LS_CHARACTERS = 'chat_characters';   // 角色 JSON 数组
    var LS_GROUPS = 'chat_groups';       // 分组 JSON 数组
    var LS_PERSONAS = 'chat_me_personas';  // 复用 me.js 的人设

    var ME_DB = 'chatMeDB';
    var ME_VER = 1;
    var ME_STORE = 'meAssets';
    var _meDB = null;
    var _objURLs = {};

    /* ── IndexedDB ── */
    function _openDB() {
        return new Promise(function (res, rej) {
            if (_meDB) { res(_meDB); return; }
            var r = indexedDB.open(ME_DB, ME_VER);
            r.onupgradeneeded = function (e) { e.target.result.createObjectStore(ME_STORE); };
            r.onsuccess = function (e) { _meDB = e.target.result; res(_meDB); };
            r.onerror = function (e) { rej(e.target.error); };
        });
    }
    function _saveBlob(key, blob) {
        return _openDB().then(function (db) {
            return new Promise(function (res, rej) {
                var tx = db.transaction(ME_STORE, 'readwrite');
                tx.objectStore(ME_STORE).put(blob, key).onsuccess = res;
                tx.onerror = function (e) { rej(e.target.error); };
            });
        });
    }
    function _loadBlob(key) {
        return _openDB().then(function (db) {
            return new Promise(function (res, rej) {
                var tx = db.transaction(ME_STORE, 'readonly');
                var r = tx.objectStore(ME_STORE).get(key);
                r.onsuccess = function (e) { res(e.target.result || null); };
                r.onerror = function (e) { rej(e.target.error); };
            });
        });
    }
    function _blobToURL(key, blob) {
        if (_objURLs[key]) URL.revokeObjectURL(_objURLs[key]);
        _objURLs[key] = URL.createObjectURL(blob);
        return _objURLs[key];
    }

    /* ══════════════════════════════════════════════
       角色 & 分组 CRUD
       ══════════════════════════════════════════════ */
    function _getCharacters() {
        try { return JSON.parse(localStorage.getItem(LS_CHARACTERS) || '[]'); }
        catch (e) { return []; }
    }
    function _saveCharacters(arr) {
        localStorage.setItem(LS_CHARACTERS, JSON.stringify(arr));
    }
    function _getGroups() {
        try {
            var g = JSON.parse(localStorage.getItem(LS_GROUPS) || '[]');
            if (!g.length) { g = [{ id: 'default', name: '默认分组' }]; _saveGroups(g); }
            return g;
        } catch (e) { return [{ id: 'default', name: '默认分组' }]; }
    }
    function _saveGroups(arr) {
        localStorage.setItem(LS_GROUPS, JSON.stringify(arr));
    }
    function _getPersonas() {
        try { return JSON.parse(localStorage.getItem(LS_PERSONAS) || '[]'); }
        catch (e) { return []; }
    }

    /* ══════════════════════════════════════════════
       消息页
       ══════════════════════════════════════════════ */
    function renderMessages(body) {
        var chars = _getCharacters();

        body.innerHTML = [
            '<div class="msgs-root">',

            /* 顶栏 */
            /* 顶栏由 chat.js 统一处理，此处保留隐藏触发器 */
            '<button id="msgsCreateBtn" style="display:none"></button>',

            /* 列表 */
            '<div class="msgs-list" id="msgsList">',
            chars.length === 0
                ? '<div class="msgs-empty"><span>暂无角色，点击右上角「创建角色」开始</span></div>'
                : chars.map(function (c) { return _msgItem(c); }).join(''),
            '</div>',

            '</div>',
        ].join('');

        /* 恢复头像 */
        _restoreListAvatars(body, chars, '.msg-item-avatar');

        /* 创建角色 */
        body.querySelector('#msgsCreateBtn').addEventListener('click', function () {
            _openCreateCharacter(body, function () {
                renderMessages(body);
            });
        });

        /* ★ 点击角色进入对话页 */
        body.querySelectorAll('.msg-item').forEach(function (item) {
            item.addEventListener('click', function () {
                var cid = item.dataset.cid;
                var char = _getCharacters().filter(function (c) { return c.id === cid; })[0];
                if (!char) return;
                /* system 字段取 detail（人设正文） */
                char.system = char.detail || '';
                if (window.Chat_openConv) {
                    window.Chat_openConv(char, document.getElementById('chatPanel'));
                }
            });
        });
    }

    function _msgItem(c) {
        return [
            '<div class="msg-item" data-cid="' + c.id + '">',
            '  <div class="msg-item-avatar" data-cid="' + c.id + '">',
            '    <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M20 21a8 8 0 1 0-16 0"/></svg>',
            '  </div>',
            '  <div class="msg-item-info">',
            '    <div class="msg-item-name">' + _escHtml(c.name) + '</div>',
            '    <div class="msg-item-sub">' + _escHtml(c.nickname || c.gender || '') + '</div>',
            '  </div>',
            '  <div class="msg-item-meta">',
            '    <span class="msg-item-group">' + _escHtml(_groupName(c.groupId)) + '</span>',
            '  </div>',
            '</div>',
        ].join('');
    }

    /* ══════════════════════════════════════════════
       联系人页
       ══════════════════════════════════════════════ */
    function renderContacts(body) {
        var chars = _getCharacters();
        var groups = _getGroups();
        /* 当前选中分组 */
        var _activeGroup = groups[0] ? groups[0].id : 'default';

        function _render() {
            var chars = _getCharacters();
            var groups = _getGroups();

            /* 分组胶囊栏 */
            var pillsHTML = groups.map(function (g) {
                return '<button class="ct-group-pill' + (g.id === _activeGroup ? ' active' : '') + '" data-gid="' + g.id + '">' + _escHtml(g.name) + '</button>';
            }).join('');

            /* 当前分组的角色 */
            var filtered = chars.filter(function (c) { return c.groupId === _activeGroup; });

            body.innerHTML = [
                '<div class="ct-root">',

                /* 顶栏 */
                /* 顶栏由 chat.js 统一处理，此处保留隐藏触发器 */
                '<button id="ctCreateBtn" style="display:none"></button>',

                /* 分组胶囊 */
                '<div class="ct-group-bar">',
                '  <div class="ct-group-pills" id="ctGroupPills">',
                pillsHTML,
                '  </div>',
                '  <button class="ct-add-group-btn" id="ctAddGroupBtn">',
                '    <svg viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
                '  </button>',
                '</div>',

                /* 角色列表 */
                '<div class="ct-list" id="ctList">',
                filtered.length === 0
                    ? '<div class="ct-empty">该分组暂无角色</div>'
                    : filtered.map(function (c) { return _ctItem(c); }).join(''),
                '</div>',

                '</div>',
            ].join('');

            /* 恢复头像 */
            _restoreListAvatars(body, filtered, '.ct-item-avatar');

            /* 分组切换 */
            body.querySelectorAll('.ct-group-pill').forEach(function (btn) {
                btn.addEventListener('click', function () {
                    _activeGroup = this.dataset.gid;
                    _render();
                });
            });

            /* 新增分组 */
            body.querySelector('#ctAddGroupBtn').addEventListener('click', function () {
                _promptAddGroup(body, function () { _render(); });
            });

            /* 创建角色 */
            body.querySelector('#ctCreateBtn').addEventListener('click', function () {
                _openCreateCharacter(body, function () { _render(); });
            });

            /* ★ 点击角色进入对话页 */
            body.querySelectorAll('.ct-item').forEach(function (item) {
                item.addEventListener('click', function () {
                    var cid = item.dataset.cid;
                    var char = _getCharacters().filter(function (c) { return c.id === cid; })[0];
                    if (!char) return;
                    char.system = char.detail || '';
                    if (window.Chat_openConv) {
                        window.Chat_openConv(char, document.getElementById('chatPanel'));
                    }
                });
            });
        }

        _render();
    }

    function _ctItem(c) {
        return [
            '<div class="ct-item" data-cid="' + c.id + '">',
            '  <div class="ct-item-avatar" data-cid="' + c.id + '">',
            '    <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M20 21a8 8 0 1 0-16 0"/></svg>',
            '  </div>',
            '  <div class="ct-item-info">',
            '    <div class="ct-item-name">' + _escHtml(c.name) + '</div>',
            '    <div class="ct-item-sub">' + _escHtml([c.nickname, c.gender, c.birthplace].filter(Boolean).join(' · ')) + '</div>',
            '  </div>',
            '  <svg class="ct-item-arrow" viewBox="0 0 24 24"><polyline points="9 18 15 12 9 6"/></svg>',
            '</div>',
        ].join('');
    }

    function _groupName(gid) {
        var groups = _getGroups();
        for (var i = 0; i < groups.length; i++) {
            if (groups[i].id === gid) return groups[i].name;
        }
        return '默认分组';
    }

    /* ── 批量恢复头像 ── */
    function _restoreListAvatars(body, chars, selector) {
        chars.forEach(function (c) {
            _loadBlob('char_avatar_' + c.id).then(function (b) {
                if (!b) return;
                var url = URL.createObjectURL(b);
                body.querySelectorAll(selector + '[data-cid="' + c.id + '"]').forEach(function (el) {
                    el.innerHTML = '<img src="' + url + '" alt="avatar">';
                });
            }).catch(function () { });
        });
    }

    /* ══════════════════════════════════════════════
       新增分组弹窗
       ══════════════════════════════════════════════ */
    function _promptAddGroup(body, onDone) {
        var panel = document.createElement('div');
        panel.className = 'char-dialog-mask';
        panel.innerHTML = [
            '<div class="char-dialog">',
            '  <div class="char-dialog-title">新建分组</div>',
            '  <input class="char-dialog-input" id="newGroupInput" type="text" placeholder="分组名称" maxlength="12">',
            '  <div class="char-dialog-btns">',
            '    <button class="char-dialog-cancel" id="newGroupCancel">取消</button>',
            '    <button class="char-dialog-confirm" id="newGroupConfirm">创建</button>',
            '  </div>',
            '</div>',
        ].join('');
        body.appendChild(panel);

        var inp = panel.querySelector('#newGroupInput');
        setTimeout(function () { inp.focus(); }, 80);

        panel.querySelector('#newGroupCancel').addEventListener('click', function () {
            panel.remove();
        });
        panel.querySelector('#newGroupConfirm').addEventListener('click', function () {
            var name = inp.value.trim();
            if (!name) return;
            var groups = _getGroups();
            groups.push({ id: 'g_' + Date.now(), name: name });
            _saveGroups(groups);
            panel.remove();
            if (onDone) onDone();
        });
    }

    /* ══════════════════════════════════════════════
       创建角色面板（消息 & 联系人共用）
       ══════════════════════════════════════════════ */
    function _openCreateCharacter(body, onSaved) {
        var overlay = document.createElement('div');
        overlay.className = 'me-overlay char-create-overlay';

        var groups = _getGroups();
        var personas = _getPersonas();

        /* 分组选项 */
        var groupOptions = groups.map(function (g) {
            return '<option value="' + g.id + '">' + _escHtml(g.name) + '</option>';
        }).join('');

        /* 挂载 user 选项（人设列表） */
        var personaOptions = '<option value="">不挂载</option>' + personas.map(function (p) {
            return '<option value="' + p.id + '">' + _escHtml(p.name) + '</option>';
        }).join('');

        overlay.innerHTML = [
            '<div class="overlay-topbar">',
            '  <button class="overlay-back-btn" id="charCreateBack">',
            '    <svg viewBox="0 0 24 24"><polyline points="15 18 9 12 15 6"/></svg>返回',
            '  </button>',
            '  <span class="overlay-title">创建角色</span>',
            '  <button class="overlay-action-btn" id="charCreateSave">保存</button>',
            '</div>',

            '<div class="overlay-scroll">',
            '<div class="persona-form">',

            /* 头像 */
            '<div class="persona-avatar-section">',
            '  <div class="persona-avatar-pick" id="charAvatarPick" title="点击更换头像">',
            '    <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M20 21a8 8 0 1 0-16 0"/></svg>',
            '  </div>',
            '  <span class="persona-avatar-hint">点击设置角色头像</span>',
            '</div>',

            /* 姓名 */
            '<div class="persona-field">',
            '  <label class="persona-label">姓名 <span class="persona-required">*</span></label>',
            '  <input class="persona-input" id="charName" type="text" placeholder="角色姓名" maxlength="20">',
            '</div>',

            /* 昵称 */
            '<div class="persona-field">',
            '  <label class="persona-label">昵称 / 小名 / 外号</label>',
            '  <input class="persona-input" id="charNickname" type="text" placeholder="多个用逗号分隔" maxlength="50">',
            '</div>',

            /* 性别 */
            '<div class="persona-field">',
            '  <label class="persona-label">性别</label>',
            '  <div class="persona-gender-row" id="charGenderRow">',
            '    <button class="persona-gender-btn" data-val="女">♀ 女</button>',
            '    <button class="persona-gender-btn" data-val="男">♂ 男</button>',
            '    <button class="persona-gender-btn" data-val="非二元">⚧ 非二元</button>',
            '    <button class="persona-gender-btn" data-val="保密">○ 保密</button>',
            '  </div>',
            '</div>',

            /* 出生地 */
            '<div class="persona-field">',
            '  <label class="persona-label">出生地</label>',
            '  <input class="persona-input" id="charBirthplace" type="text" placeholder="如：日本东京" maxlength="40">',
            '</div>',

            /* 分组 */
            '<div class="persona-field">',
            '  <label class="persona-label">分组</label>',
            '  <select class="persona-select" id="charGroup">',
            groupOptions,
            '  </select>',
            '</div>',

            /* 详细信息 */
            '<div class="persona-field">',
            '  <label class="persona-label">详细信息</label>',
            '  <textarea class="persona-textarea" id="charDetail" rows="5" placeholder="具体人设，如：张伟，22岁，男，律师，性格冷静……"></textarea>',
            '</div>',

            /* 挂载 User */
            '<div class="persona-field">',
            '  <label class="persona-label">挂载 User（我的人设）</label>',
            '  <select class="persona-select" id="charPersona">',
            personaOptions,
            '  </select>',
            '  <span class="persona-hint-text">选择后该角色将关联对应人设身份</span>',
            '</div>',

            '<div id="charCreateStatus" class="persona-status"></div>',
            '</div>', /* /persona-form */
            '</div>', /* /overlay-scroll */
        ].join('');

        body.appendChild(overlay);

        /* 头像选取 */
        var _avatarBlob = null;
        var avatarPick = overlay.querySelector('#charAvatarPick');
        avatarPick.addEventListener('click', function () {
            _pickFile('image/*', function (file) {
                _avatarBlob = file;
                avatarPick.innerHTML = '<img src="' + URL.createObjectURL(file) + '" alt="avatar">';
            });
        });

        /* 性别单选 */
        var selectedGender = '';
        overlay.querySelectorAll('.persona-gender-btn').forEach(function (btn) {
            btn.addEventListener('click', function () {
                overlay.querySelectorAll('.persona-gender-btn').forEach(function (b) { b.classList.remove('active'); });
                this.classList.add('active');
                selectedGender = this.dataset.val;
            });
        });

        /* 返回 */
        overlay.querySelector('#charCreateBack').addEventListener('click', function () {
            overlay.remove();
        });

        /* 保存 */
        overlay.querySelector('#charCreateSave').addEventListener('click', function () {
            var name = overlay.querySelector('#charName').value.trim();
            if (!name) {
                _setStatus(overlay, '#charCreateStatus', 'err', '请填写角色姓名');
                return;
            }
            var id = 'c_' + Date.now();
            var character = {
                id: id,
                name: name,
                nickname: overlay.querySelector('#charNickname').value.trim(),
                gender: selectedGender,
                birthplace: overlay.querySelector('#charBirthplace').value.trim(),
                groupId: overlay.querySelector('#charGroup').value,
                detail: overlay.querySelector('#charDetail').value.trim(),
                personaId: overlay.querySelector('#charPersona').value,
                createdAt: Date.now(),
            };

            /* 保存头像 */
            if (_avatarBlob) {
                _saveBlob('char_avatar_' + id, _avatarBlob).catch(function () { });
            }

            var list = _getCharacters();
            list.push(character);
            _saveCharacters(list);

            _setStatus(overlay, '#charCreateStatus', 'ok', '✓ 角色「' + name + '」创建成功');
            if (onSaved) onSaved();
            setTimeout(function () { overlay.remove(); }, 700);
        });
    }

    /* ══ 工具 ══ */
    function _pickFile(accept, cb) {
        var inp = document.createElement('input');
        inp.type = 'file'; inp.accept = accept; inp.style.display = 'none';
        document.body.appendChild(inp);
        inp.addEventListener('change', function () {
            var f = this.files[0]; if (f) cb(f); inp.remove();
        });
        inp.click();
    }

    function _setStatus(ctx, selector, type, msg) {
        var el = ctx.querySelector(selector);
        if (!el) return;
        el.className = 'persona-status ' + type;
        el.textContent = msg;
        if (type === 'ok') {
            clearTimeout(el._tid);
            el._tid = setTimeout(function () { el.textContent = ''; el.className = 'persona-status'; }, 2500);
        }
    }

    function _escHtml(s) {
        return (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    /* ══ 挂载 ══ */
    window.Chat_renderMessages = renderMessages;
    window.Chat_renderContacts = renderContacts;
    console.log('[chat.characters] exported', !!window.Chat_renderMessages, !!window.Chat_renderContacts);

})();
