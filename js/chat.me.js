/**
 * chat.me.js
 * Chat → "我" 子页面
 * 包含：个人主页 / 人设管理 / 创建人设 / 功能入口
 */
(function () {
    'use strict';

    /* ══ 存储 key ══ */
    var LS_BIO = 'chat_me_bio';
    var LS_HANDLE = 'chat_me_handle';
    var LS_LOCATION = 'chat_me_location';
    var LS_PERSONAS = 'chat_me_personas';     // JSON 数组
    var LS_ACTIVE = 'chat_me_active_persona'; // 当前激活人设 id

    /* ══ IndexedDB：头像 + 背景 ══ */
    var ME_DB = 'chatMeDB';
    var ME_VER = 1;
    var ME_STORE = 'meAssets';
    var _meDB = null;
    var _objURLs = {};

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

    /* ══ 人设工具 ══ */
    function _getPersonas() {
        try { return JSON.parse(localStorage.getItem(LS_PERSONAS) || '[]'); }
        catch (e) { return []; }
    }
    function _savePersonas(arr) {
        localStorage.setItem(LS_PERSONAS, JSON.stringify(arr));
    }
    function _getActiveId() { return localStorage.getItem(LS_ACTIVE) || ''; }
    function _setActiveId(id) { localStorage.setItem(LS_ACTIVE, id); }
    function _getActiveName() {
        var id = _getActiveId();
        var list = _getPersonas();
        for (var i = 0; i < list.length; i++) {
            if (list[i].id === id) return list[i].name;
        }
        return '未设置人设';
    }

    /* ══ 渲染"我"主页 ══ */
    function renderMe(body) {
        var handle = localStorage.getItem(LS_HANDLE) || '@miniphone_user';
        var bio = localStorage.getItem(LS_BIO) || '"点击编辑个性签名 ✦"';
        var location = localStorage.getItem(LS_LOCATION) || '未知星球';
        var name = _getActiveName();

        body.innerHTML = [
            '<div class="me-root">',

            /* ── Profile 浮卡（header + card 合并为一张圆角卡） ── */
            '<div class="me-header-card">',

            /* 顶部背景（不含头像，头像在外层） */
            '<div class="me-header" id="meHeader">',
            '  <div class="me-bg-layer" id="meBgLayer"></div>',
            '  <button class="me-bg-edit-btn" id="meBgEditBtn" title="更换背景">',
            '    <svg viewBox="0 0 24 24"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>',
            '  </button>',
            '</div>',
            '<div class="me-avatar-wrap">',
            '  <div class="me-avatar" id="meAvatar" title="更换头像">',
            '    <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M20 21a8 8 0 1 0-16 0"/></svg>',
            '  </div>',
            '</div>',

            /* 信息卡（无独立圆角，由父级裁切） */
            '<div class="me-card">',
            '  <div class="me-name" id="meName">' + _escHtml(name) + '</div>',
            '  <div class="me-handle" id="meHandleEl" contenteditable="true" spellcheck="false">' + _escHtml(handle) + '</div>',
            '  <div class="me-bio" id="meBioEl" contenteditable="true" spellcheck="false">' + _escHtml(bio) + '</div>',
            '  <div class="me-location-row">',
            '    <svg viewBox="0 0 24 24"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>',
            '    <span class="me-location" id="meLocationEl" contenteditable="true" spellcheck="false">' + _escHtml(location) + '</span>',
            '  </div>',
            '  <button class="me-persona-btn" id="mePersonaBtn">',
            '    <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M20 21a8 8 0 1 0-16 0"/></svg>',
            '    <span>个人主页 · 人设管理</span>',
            '    <svg class="me-chevron" viewBox="0 0 24 24"><polyline points="9 18 15 12 9 6"/></svg>',
            '  </button>',
            '</div>',

            '</div>', /* /me-header-card */

            /* ── 功能入口列表 ── */
            '<span class="me-menu-section-label">Quick Access</span>',
            '<div class="me-menu-list">',
            _menuItem('wallet', '钱包', 'Wallet', '<rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/>'),
            _menuItem('favorite', '收藏', 'Saved', '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>'),
            _menuItem('beauty', '聊天美化', 'Style', '<circle cx="12" cy="12" r="3"/><path d="M12 1v4M12 19v4M4.22 4.22l2.83 2.83M16.95 16.95l2.83 2.83M1 12h4M19 12h4M4.22 19.78l2.83-2.83M16.95 7.05l2.83-2.83"/>'),
            _menuItem('emoji', '表情包', 'Stickers', '<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/>'),
            _menuItem('game', '游戏', 'Games', '<rect x="2" y="7" width="20" height="14" rx="3"/><polyline points="7 21 7 13"/><polyline points="2 10 22 10"/><line x1="12" y1="10" x2="12" y2="21"/>'),
            _menuItem('shop', '购物商城', 'Shop', '<path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/>'),
            '</div>',

            '</div>', /* /me-root */
        ].join('');

        /* 恢复背景 */
        _loadBlob('meBg').then(function (b) {
            if (b) {
                var url = _blobToURL('meBg', b);
                var layer = body.querySelector('#meBgLayer');
                if (layer) layer.style.backgroundImage = 'url(' + url + ')';
            }
        }).catch(function () { });

        /* 恢复头像：优先人设头像，其次全局头像 */
        _refreshAvatarDisplay(body);

        /* ── 事件绑定 ── */

        /* 更换背景 */
        body.querySelector('#meBgEditBtn').addEventListener('click', function () {
            _pickFile('image/*', function (file) {
                /* 选完图片进入裁剪预览面板 */
                _openBgCropPanel(body, file);
            });
        });

        /* 更换头像 */
        body.querySelector('#meAvatar').addEventListener('click', function () {
            _pickFile('image/*', function (file) {
                _saveBlob('meAvatar', file).catch(function () { });
                _applyAvatarDOM(body, _blobToURL('meAvatar', file));
            });
        });

        /* handle / bio / location 实时保存 */
        _bindEditable(body, '#meHandleEl', LS_HANDLE);
        _bindEditable(body, '#meBioEl', LS_BIO);
        _bindEditable(body, '#meLocationEl', LS_LOCATION);

        /* 进入人设管理 */
        body.querySelector('#mePersonaBtn').addEventListener('click', function () {
            _openPersonaList(body);
        });

        /* 功能入口 */
        body.querySelectorAll('.me-menu-item').forEach(function (item) {
            item.addEventListener('click', function () {
                var id = this.dataset.id;

                /* ── 表情包：进入表情包管理页 ── */
                if (id === 'emoji') {
                    if (window.Chat_renderEmojiManager) {
                        var ov = document.createElement('div');
                        ov.className = 'me-overlay';
                        body.appendChild(ov);
                        window.Chat_renderEmojiManager(ov);
                    } else {
                        _toast('表情包模块未加载');
                    }
                    return;
                }

                /* ── 收藏：进入收藏页 ── */
                if (id === 'favorite') {
                    _openFavoritePage(body);
                    return;
                }

                /* ── 聊天美化：进入美化页 ── */
                if (id === 'beauty') {
                    _openBeautyPage(body);
                    return;
                }

                /* ── 游戏：未开发占位 ── */
                if (id === 'game') {
                    _toast('🎮 游戏功能即将上线，敬请期待');
                    return;
                }

                /* ── 其他：通用占位 ── */
                _toast(id + ' 功能即将上线');
            });
        });

        /* ── 恢复壁纸：页面每次渲染时从 IDB 读取并应用 ── */
        (function () {
            var activeWpId = localStorage.getItem('chat_beauty_active_wp') || '';
            if (!activeWpId) return;
            _loadBlob('beauty_wp_' + activeWpId).then(function (blob) {
                if (!blob) return;
                var url = URL.createObjectURL(blob);
                var panel = document.getElementById('chatPanel');
                if (panel) {
                    panel.style.backgroundImage = 'url(' + url + ')';
                    panel.style.backgroundSize = 'cover';
                    panel.style.backgroundPosition = 'center';
                    panel.style.backgroundRepeat = 'no-repeat';
                }
            });
        })();
    }

    /* ── 优先显示人设头像，无则回退全局头像 ── */
    function _refreshAvatarDisplay(body) {
        var activeId = _getActiveId();
        if (activeId) {
            _loadBlob('persona_avatar_' + activeId).then(function (b) {
                if (b) {
                    _applyAvatarDOM(body, URL.createObjectURL(b));
                } else {
                    /* 无人设头像，回退全局头像 */
                    _loadBlob('meAvatar').then(function (gb) {
                        if (gb) _applyAvatarDOM(body, _blobToURL('meAvatar', gb));
                    }).catch(function () { });
                }
            }).catch(function () {
                _loadBlob('meAvatar').then(function (gb) {
                    if (gb) _applyAvatarDOM(body, _blobToURL('meAvatar', gb));
                }).catch(function () { });
            });
        } else {
            _loadBlob('meAvatar').then(function (gb) {
                if (gb) _applyAvatarDOM(body, _blobToURL('meAvatar', gb));
            }).catch(function () { });
        }
    }

    /* ── 背景图裁剪预览面板 ── */
    function _openBgCropPanel(body, file) {
        var previewUrl = URL.createObjectURL(file);

        var panel = document.createElement('div');
        panel.className = 'bg-crop-overlay';
        panel.innerHTML = [
            '<div class="bg-crop-topbar">',
            '  <button class="bg-crop-cancel-btn" id="bgCropCancel">取消</button>',
            '  <span class="bg-crop-topbar-title">选择背景区域</span>',
            '  <button class="bg-crop-confirm-btn" id="bgCropConfirm">使用</button>',
            '</div>',
            '<div class="bg-crop-preview-area">',
            '  <img class="bg-crop-img" id="bgCropImg" src="' + previewUrl + '" alt="bg preview">',
            '  <span class="bg-crop-hint">完整图片将铺满背景区域</span>',
            '</div>',
        ].join('');

        /* 插到 chat-body 的最顶层 */
        body.appendChild(panel);

        panel.querySelector('#bgCropCancel').addEventListener('click', function () {
            URL.revokeObjectURL(previewUrl);
            panel.remove();
        });

        panel.querySelector('#bgCropConfirm').addEventListener('click', function () {
            /* 保存并应用 */
            _saveBlob('meBg', file).catch(function () { });
            var persistUrl = _blobToURL('meBg', file);
            var layer = body.querySelector('#meBgLayer');
            if (layer) layer.style.backgroundImage = 'url(' + persistUrl + ')';
            URL.revokeObjectURL(previewUrl);
            panel.remove();
        });
    }

    /* ── 头像 DOM 应用 ── */
    function _applyAvatarDOM(body, url) {
        var av = body.querySelector('#meAvatar');
        if (!av) return;
        av.innerHTML = '<img src="' + url + '" alt="avatar">';
    }

    /* ── 菜单项 HTML ── */
    /* ── 菜单项 HTML（带英文副标题，独立悬浮卡） ── */
    function _menuItem(id, label, enLabel, svgPath) {
        return [
            '<div class="me-menu-item" data-id="' + id + '">',
            '  <div class="me-menu-icon"><svg viewBox="0 0 24 24">' + svgPath + '</svg></div>',
            '  <div class="me-menu-label-wrap">',
            '    <span class="me-menu-en">' + enLabel + '</span>',
            '    <span class="me-menu-label">' + label + '</span>',
            '  </div>',
            '  <svg class="me-menu-arrow" viewBox="0 0 24 24"><polyline points="9 18 15 12 9 6"/></svg>',
            '</div>',
        ].join('');
    }

    /* ── 可编辑区实时持久化 ── */
    function _bindEditable(body, selector, lsKey) {
        var el = body.querySelector(selector);
        if (!el) return;
        el.addEventListener('input', function () {
            localStorage.setItem(lsKey, el.textContent);
        });
        el.addEventListener('keydown', function (e) {
            if (e.key === 'Enter') { e.preventDefault(); el.blur(); }
        });
    }

    /* ══════════════════════════════════════════════
       人设列表页
       ══════════════════════════════════════════════ */
    function _openPersonaList(body) {
        var overlay = _makeOverlay(body, '人设管理');

        function render() {
            var list = _getPersonas();
            var active = _getActiveId();
            var listHTML = list.length === 0
                ? '<div class="persona-empty">暂无人设，点击下方按钮创建</div>'
                : list.map(function (p) {
                    var isActive = p.id === active;
                    return [
                        '<div class="persona-item' + (isActive ? ' is-active' : '') + '" data-pid="' + p.id + '">',
                        '  <div class="persona-item-info">',
                        '    <div class="persona-item-name">' + _escHtml(p.name) + (isActive ? ' <span class="persona-active-badge">使用中</span>' : '') + '</div>',
                        '    <div class="persona-item-sub">' + _escHtml(p.nickname || '') + (p.gender ? ' · ' + _escHtml(p.gender) : '') + '</div>',
                        '  </div>',
                        '  <div class="persona-item-actions">',
                        '    <button class="persona-use-btn' + (isActive ? ' disabled' : '') + '" data-pid="' + p.id + '" ' + (isActive ? 'disabled' : '') + '>切换</button>',
                        '    <button class="persona-del-btn" data-pid="' + p.id + '">删除</button>',
                        '  </div>',
                        '</div>',
                    ].join('');
                }).join('');

            overlay.querySelector('.persona-list-wrap').innerHTML = listHTML;

            /* 切换 */
            overlay.querySelectorAll('.persona-use-btn:not(.disabled)').forEach(function (btn) {
                btn.addEventListener('click', function () {
                    _setActiveId(this.dataset.pid);
                    /* 更新名字 */
                    var nameEl = body.querySelector('#meName');
                    if (nameEl) nameEl.textContent = _getActiveName();
                    /* 优先刷新为人设头像 */
                    _refreshAvatarDisplay(body);
                    render();
                });
            });

            /* 删除 */
            overlay.querySelectorAll('.persona-del-btn').forEach(function (btn) {
                btn.addEventListener('click', function () {
                    var pid = this.dataset.pid;
                    var list = _getPersonas().filter(function (p) { return p.id !== pid; });
                    _savePersonas(list);
                    if (_getActiveId() === pid) {
                        _setActiveId(list.length ? list[0].id : '');
                        var nameEl = body.querySelector('#meName');
                        if (nameEl) nameEl.textContent = _getActiveName();
                    }
                    render();
                });
            });
        }

        overlay.innerHTML = [
            '<div class="overlay-topbar">',
            '  <button class="overlay-back-btn" id="personaListBack">',
            '    <svg viewBox="0 0 24 24"><polyline points="15 18 9 12 15 6"/></svg>',
            '    返回',
            '  </button>',
            '  <span class="overlay-title">人设管理</span>',
            '  <button class="overlay-action-btn" id="personaCreateBtn">+ 创建</button>',
            '</div>',
            '<div class="overlay-scroll">',
            '  <div class="persona-list-wrap"></div>',
            '</div>',
        ].join('');

        render();

        overlay.querySelector('#personaListBack').addEventListener('click', function () {
            overlay.remove();
        });
        overlay.querySelector('#personaCreateBtn').addEventListener('click', function () {
            _openPersonaCreate(body, overlay, null, render);
        });
    }

    /* ══════════════════════════════════════════════
       创建 / 编辑人设页
       ══════════════════════════════════════════════ */
    function _openPersonaCreate(body, listOverlay, editData, onSaved) {
        var overlay = _makeOverlay(body, '创建人设');

        overlay.innerHTML = [
            '<div class="overlay-topbar">',
            '  <button class="overlay-back-btn" id="createPersonaBack">',
            '    <svg viewBox="0 0 24 24"><polyline points="15 18 9 12 15 6"/></svg>',
            '    返回',
            '  </button>',
            '  <span class="overlay-title">创建人设</span>',
            '  <button class="overlay-action-btn" id="createPersonaSave">保存</button>',
            '</div>',
            '<div class="overlay-scroll">',

            '<div class="persona-form">',

            /* ── 新增：人设头像 ── */
            '<div class="persona-avatar-section">',
            '  <div class="persona-avatar-pick" id="pfAvatarPick" title="点击更换头像">',
            '    <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M20 21a8 8 0 1 0-16 0"/></svg>',
            '  </div>',
            '  <span class="persona-avatar-hint">点击设置人设头像</span>',
            '</div>',

            /* 用户名 */
            '<div class="persona-field">',
            '  <label class="persona-label">User 名字 <span class="persona-required">*</span></label>',
            '  <input class="persona-input" id="pfName" type="text" placeholder="角色名字（挂载后作为「我」的显示名）" maxlength="20" value="' + _escHtml(editData && editData.name || '') + '">',
            '</div>',

            /* 昵称 */
            '<div class="persona-field">',
            '  <label class="persona-label">昵称 / 小名 / 外号</label>',
            '  <input class="persona-input" id="pfNickname" type="text" placeholder="他人叫你的名字，可多个，用逗号分隔" maxlength="50" value="' + _escHtml(editData && editData.nickname || '') + '">',
            '</div>',

            /* 性别 */
            '<div class="persona-field">',
            '  <label class="persona-label">性别</label>',
            '  <div class="persona-gender-row" id="pfGenderRow">',
            '    <button class="persona-gender-btn" data-val="女">♀ 女</button>',
            '    <button class="persona-gender-btn" data-val="男">♂ 男</button>',
            '    <button class="persona-gender-btn" data-val="非二元">⚧ 非二元</button>',
            '    <button class="persona-gender-btn" data-val="保密">○ 保密</button>',
            '  </div>',
            '</div>',

            /* 详细人设 */
            '<div class="persona-field">',
            '  <label class="persona-label">详细人设信息</label>',
            '  <textarea class="persona-textarea" id="pfDetail" rows="6" placeholder="描述你的人设：性格、背景故事、口癖、外貌特征等……">' + _escHtml(editData && editData.detail || '') + '</textarea>',
            '</div>',

            '<div id="createPersonaStatus" class="persona-status"></div>',
            '</div>', /* /persona-form */
            '</div>', /* /overlay-scroll */
        ].join('');

        /* ── 人设头像选取 ── */
        var _pfAvatarBlob = null;
        var pfAvatarPick = overlay.querySelector('#pfAvatarPick');
        /* 若编辑模式且已有头像，恢复预览 */
        if (editData && editData.id) {
            _loadBlob('persona_avatar_' + editData.id).then(function (b) {
                if (b && pfAvatarPick) {
                    var url = URL.createObjectURL(b);
                    pfAvatarPick.innerHTML = '<img src="' + url + '" alt="avatar">';
                }
            }).catch(function () { });
        }
        pfAvatarPick.addEventListener('click', function () {
            _pickFile('image/*', function (file) {
                _pfAvatarBlob = file;
                var url = URL.createObjectURL(file);
                pfAvatarPick.innerHTML = '<img src="' + url + '" alt="avatar">';
            });
        });

        /* 性别单选 */
        var selectedGender = editData && editData.gender || '';
        overlay.querySelectorAll('.persona-gender-btn').forEach(function (btn) {
            if (btn.dataset.val === selectedGender) btn.classList.add('active');
            btn.addEventListener('click', function () {
                overlay.querySelectorAll('.persona-gender-btn').forEach(function (b) { b.classList.remove('active'); });
                this.classList.add('active');
                selectedGender = this.dataset.val;
            });
        });

        /* 返回 */
        overlay.querySelector('#createPersonaBack').addEventListener('click', function () {
            overlay.remove();
        });

        /* 保存 */
        overlay.querySelector('#createPersonaSave').addEventListener('click', function () {
            var name = overlay.querySelector('#pfName').value.trim();
            if (!name) {
                _setStatus(overlay, '#createPersonaStatus', 'err', '请填写 User 名字');
                return;
            }
            var persona = {
                id: editData && editData.id || ('p_' + Date.now()),
                name: name,
                nickname: overlay.querySelector('#pfNickname').value.trim(),
                gender: selectedGender,
                detail: overlay.querySelector('#pfDetail').value.trim(),
            };
            var list = _getPersonas();
            var idx = list.findIndex(function (p) { return p.id === persona.id; });
            if (idx >= 0) list[idx] = persona; else list.push(persona);
            _savePersonas(list);

            /* 保存人设头像 */
            if (_pfAvatarBlob) {
                _saveBlob('persona_avatar_' + persona.id, _pfAvatarBlob).catch(function () { });
            }

            /* 首次创建自动激活 */
            if (!_getActiveId()) {
                _setActiveId(persona.id);
                var nameEl = body.querySelector('#meName');
                if (nameEl) nameEl.textContent = persona.name;
            }

            _setStatus(overlay, '#createPersonaStatus', 'ok', '✓ 人设「' + name + '」已保存');
            if (onSaved) onSaved();
            setTimeout(function () { overlay.remove(); }, 800);
        });
    }

    /* ══════════════════════════════════════════════
   收藏页面
   ══════════════════════════════════════════════ */
    /* 从 IndexedDB 读角色头像 → ObjectURL（仅用于本次页面展示） */
    var _favAvatarCache = {};
    function _loadFavAvatar(charId) {
        if (_favAvatarCache[charId]) return Promise.resolve(_favAvatarCache[charId]);
        return _openDB().then(function (db) {
            return new Promise(function (res) {
                var tx = db.transaction(ME_STORE, 'readonly');
                var req = tx.objectStore(ME_STORE).get('char_avatar_' + charId);
                req.onsuccess = function (e) {
                    var blob = e.target.result;
                    if (!blob) { res(''); return; }
                    var url = URL.createObjectURL(blob);
                    _favAvatarCache[charId] = url;
                    res(url);
                };
                req.onerror = function () { res(''); };
            });
        }).catch(function () { return ''; });
    }

    function _openFavoritePage(body) {
        var FAV_KEY = 'chat_favorites';
        var overlay = document.createElement('div');
        overlay.className = 'me-overlay';
        body.appendChild(overlay);

        function _render() {
            var favList = [];
            try { favList = JSON.parse(localStorage.getItem(FAV_KEY) || '[]'); } catch (e) { }

            var cardsHTML = favList.length === 0
                ? '<div class="fav-empty"><svg viewBox="0 0 24 24" style="width:48px;height:48px;stroke:#ccc;fill:none;stroke-width:1.5;margin-bottom:12px"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg><div>暂无收藏</div></div>'
                : favList.map(function (fav) {
                    var dateStr = _formatFavTime(fav.time);
                    var isUser = fav.role === 'user';
                    var senderLabel = isUser ? '我' : _escHtml(fav.charName || '');
                    /* 头像先占位，渲染后异步从 IndexedDB 填充 */
                    var avatarHTML = '<svg viewBox="0 0 24 24" style="width:18px;height:18px;stroke:#aaa;fill:none;stroke-width:1.5"><circle cx="12" cy="8" r="4"/><path d="M20 21a8 8 0 1 0-16 0"/></svg>';

                    /* 若内容含图片 URL 则渲染 img */
                    var contentHTML;
                    if (/^https?:\/\/.+\.(png|jpg|jpeg|gif|webp)/i.test(fav.content.trim()) ||
                        fav.content.trim().startsWith('data:image/')) {
                        contentHTML = '<img class="fav-card-img" src="' + _escHtml(fav.content.trim()) + '" alt="sticker">';
                    } else {
                        contentHTML = '<p class="fav-card-text">' + _escHtml(fav.content) + '</p>';
                    }

                    return [
                        '<div class="fav-card" data-fid="' + _escHtml(fav.id) + '">',
                        /* 卡头：头像 + 发送者 + 时间 + 删除 */
                        '  <div class="fav-card-header">',
                        '    <div class="fav-card-avatar">' + avatarHTML + '</div>',
                        '    <div class="fav-card-meta">',
                        '      <span class="fav-card-sender">' + senderLabel + (isUser ? '' : ' 说') + '</span>',
                        '      <span class="fav-card-from">来自 · ' + _escHtml(fav.charName || '未知') + '</span>',
                        '    </div>',
                        '    <span class="fav-card-time">' + dateStr + '</span>',
                        '    <button class="fav-card-del" data-fid="' + _escHtml(fav.id) + '" title="取消收藏">',
                        '      <svg viewBox="0 0 24 24" style="width:14px;height:14px;stroke:currentColor;fill:none;stroke-width:2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
                        '    </button>',
                        '  </div>',
                        /* 卡身：消息内容 */
                        '  <div class="fav-card-body">' + contentHTML + '</div>',
                        /* 卡脚：角色标签 */
                        '  <div class="fav-card-footer">',
                        '    <span class="fav-tag">' + (isUser ? '我发送' : '收到') + '</span>',
                        '  </div>',
                        '</div>',
                    ].join('');
                }).join('');

            overlay.querySelector('.fav-list-wrap').innerHTML = cardsHTML;

            /* ★ 异步从 IndexedDB 加载各收藏卡的头像 ★ */
            favList.forEach(function (fav) {
                if (!fav.charId) return;
                var card = overlay.querySelector('.fav-card[data-fid="' + fav.id + '"]');
                if (!card) return;
                var avatarWrap = card.querySelector('.fav-card-avatar');
                if (!avatarWrap) return;
                _loadFavAvatar(fav.charId).then(function (url) {
                    if (!url) return;
                    avatarWrap.innerHTML = '<img src="' + url + '" alt="avatar" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">';
                });
            });

            /* 删除按钮 */
            overlay.querySelectorAll('.fav-card-del').forEach(function (btn) {
                btn.addEventListener('click', function (e) {
                    e.stopPropagation();
                    var fid = this.dataset.fid;
                    var list = [];
                    try { list = JSON.parse(localStorage.getItem(FAV_KEY) || '[]'); } catch (ex) { }
                    list = list.filter(function (f) { return f.id !== fid; });
                    try { localStorage.setItem(FAV_KEY, JSON.stringify(list)); } catch (ex) { }
                    _render();
                });
            });
        }

        overlay.innerHTML = [
            '<div class="overlay-topbar">',
            '  <button class="overlay-back-btn" id="favBack">',
            '    <svg viewBox="0 0 24 24"><polyline points="15 18 9 12 15 6"/></svg>返回',
            '  </button>',
            '  <span class="overlay-title">收藏</span>',
            '  <div style="width:64px"></div>',
            '</div>',
            '<div class="overlay-scroll fav-scroll">',
            '  <div class="fav-list-wrap"></div>',
            '</div>',
        ].join('');

        /* 注入收藏页专属 CSS（只注入一次） */
        if (!document.getElementById('fav-style')) {
            var st = document.createElement('style');
            st.id = 'fav-style';
            st.textContent = [
                /* 滚动区 */
                '.fav-scroll{padding:12px 14px;display:flex;flex-direction:column;gap:14px;overflow-y:auto;}',
                /* 空态 */
                '.fav-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;',
                'padding:80px 0;color:#bbb;font-size:14px;}',
                /* 卡片整体 — ins 风白卡 */
                '.fav-card{background:#fff;border-radius:18px;',
                'box-shadow:0 2px 14px rgba(0,0,0,.07);overflow:hidden;',
                'transition:transform .15s,box-shadow .15s;}',
                '.fav-card:active{transform:scale(.98);box-shadow:0 1px 6px rgba(0,0,0,.10);}',
                /* 卡头 */
                '.fav-card-header{display:flex;align-items:center;gap:9px;padding:12px 14px 8px;border-bottom:1px solid #f2f2f2;}',
                '.fav-card-avatar{width:34px;height:34px;border-radius:50%;background:#f0f0f0;',
                'display:flex;align-items:center;justify-content:center;flex-shrink:0;overflow:hidden;}',
                '.fav-card-meta{display:flex;flex-direction:column;flex:1;min-width:0;}',
                '.fav-card-sender{font-size:13px;font-weight:600;color:#111;line-height:1.3;}',
                '.fav-card-from{font-size:11px;color:#aaa;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
                '.fav-card-time{font-size:11px;color:#ccc;flex-shrink:0;margin-left:4px;}',
                '.fav-card-del{flex-shrink:0;background:none;border:none;color:#ccc;cursor:pointer;',
                'padding:4px;border-radius:50%;margin-left:4px;transition:color .15s,background .15s;}',
                '.fav-card-del:hover{color:#ff453a;background:#fff1f0;}',
                /* 卡身 */
                '.fav-card-body{padding:12px 14px;}',
                '.fav-card-text{font-size:14px;color:#222;line-height:1.6;margin:0;',
                'white-space:pre-wrap;word-break:break-word;}',
                '.fav-card-img{max-width:100%;max-height:200px;border-radius:10px;display:block;}',
                /* 卡脚 */
                '.fav-card-footer{padding:0 14px 12px;display:flex;gap:6px;}',
                '.fav-tag{font-size:11px;color:#999;background:#f5f5f5;',
                'border-radius:20px;padding:3px 9px;}',
            ].join('');
            document.head.appendChild(st);
        }

        _render();

        overlay.querySelector('#favBack').addEventListener('click', function () {
            overlay.remove();
        });
    }

    /* ══════════════════════════════════════════════
   聊天美化页面
   ══════════════════════════════════════════════ */
    function _openBeautyPage(body) {
        var LS_BEAUTY_LIST = 'chat_beauty_list';   // 美化方案列表 [{id,name,css}]
        var LS_BEAUTY_ACTIVE = 'chat_beauty_active'; // 当前激活方案 id
        var LS_BEAUTY_WP = 'chat_beauty_wallpaper';  // 壁纸方案列表 [{id,name}]，blob 存 IDB
        var STYLE_TAG_ID = 'chat-beauty-style';

        /* ── 工具：读写方案列表 ── */
        function _getList() {
            try { return JSON.parse(localStorage.getItem(LS_BEAUTY_LIST) || '[]'); } catch (e) { return []; }
        }
        function _saveList(arr) { localStorage.setItem(LS_BEAUTY_LIST, JSON.stringify(arr)); }
        function _getActiveId() { return localStorage.getItem(LS_BEAUTY_ACTIVE) || ''; }
        function _setActiveId(id) { localStorage.setItem(LS_BEAUTY_ACTIVE, id); }

        /* ── 工具：读写壁纸列表（只存元数据，blob 存 IDB） ── */
        function _getWpList() {
            try { return JSON.parse(localStorage.getItem(LS_BEAUTY_WP) || '[]'); } catch (e) { return []; }
        }
        function _saveWpList(arr) { localStorage.setItem(LS_BEAUTY_WP, JSON.stringify(arr)); }

        /* ── 应用 CSS 到页面 ── */
        function _applyCss(css) {
            var tag = document.getElementById(STYLE_TAG_ID);
            if (!tag) {
                tag = document.createElement('style');
                tag.id = STYLE_TAG_ID;
                document.head.appendChild(tag);
            }
            tag.textContent = css || '';
        }

        /* ── 应用壁纸到页面（直接写到 .chat-panel 和 #chatBody 背景） ── */
        function _applyWallpaper(url) {
            /* 目标元素：整个 chat-panel（背景铺满），不影响对话页自身壁纸 */
            var panel = document.getElementById('chatPanel');
            if (!panel) return;
            if (url) {
                panel.style.backgroundImage = 'url(' + url + ')';
                panel.style.backgroundSize = 'cover';
                panel.style.backgroundPosition = 'center';
                panel.style.backgroundRepeat = 'no-repeat';
                /* 保持原有 background-color 作为降级色 */
                panel.style.backgroundColor = 'var(--ch-bg)';
            } else {
                panel.style.backgroundImage = '';
                panel.style.backgroundSize = '';
                panel.style.backgroundPosition = '';
                panel.style.backgroundRepeat = '';
                panel.style.backgroundColor = '';
            }
        }


        /* ── 启动时恢复已激活方案 ── */
        function _restoreActive() {
            var id = _getActiveId();
            if (!id) return;
            var list = _getList();
            var found = list.find(function (s) { return s.id === id; });
            if (found) _applyCss(found.css);
        }
        _restoreActive();

        /* ══ 构建 overlay ══ */
        var overlay = document.createElement('div');
        overlay.className = 'me-overlay';
        body.appendChild(overlay);

        overlay.innerHTML = [
            '<div class="overlay-topbar">',
            '  <button class="overlay-back-btn" id="beautyBack">',
            '    <svg viewBox="0 0 24 24"><polyline points="15 18 9 12 15 6"/></svg>返回',
            '  </button>',
            '  <span class="overlay-title">聊天美化</span>',
            '  <div style="width:64px"></div>',
            '</div>',
            '<div class="overlay-scroll beauty-scroll" id="beautyScroll">',

            /* ── 壁纸区块 ── */
            '<div class="beauty-section">',
            '  <div class="beauty-section-title">壁纸更换</div>',
            '  <div class="beauty-section-desc">更换 App 背景壁纸（不影响对话聊天背景）</div>',
            '  <div class="beauty-wp-preview" id="beautyWpPreview"></div>',
            '  <div class="beauty-wp-actions">',
            '    <button class="beauty-btn beauty-btn-ins" id="beautyWpPick">选择图片</button>',
            '    <button class="beauty-btn beauty-btn-ins" id="beautyWpRemove">移除壁纸</button>',
            '  </div>',
            '  <div class="beauty-wp-list" id="beautyWpList"></div>',
            '</div>',

            /* ── 分割线 ── */
            '<div class="beauty-divider"></div>',

            /* ── CSS 美化区块 ── */
            '<div class="beauty-section">',
            '  <div class="beauty-section-title">CSS 美化</div>',
            '  <div class="beauty-section-desc">输入自定义 CSS，实时预览效果</div>',

            /* 实时预览卡 */
            '  <div class="beauty-preview-card" id="beautyPreviewCard">',
            '    <div class="beauty-preview-label">预览（与对话页实时同步）</div>',
            /* AI 气泡行：bpv-row-left 专职负责"靠左"，不受用户 CSS 干扰 */
            '    <div class="bpv-row bpv-row-left">',
            '      <div class="conv-bubble conv-bubble-ai"><span class="conv-bubble-text">AI 的消息气泡样式</span></div>',
            '    </div>',
            /* 用户气泡行：bpv-row-right 专职负责"靠右" */
            '    <div class="bpv-row bpv-row-right">',
            '      <div class="conv-bubble conv-bubble-user"><span class="conv-bubble-text">我的消息气泡样式</span></div>',
            '    </div>',
            '    <div class="beauty-preview-bar">底部输入栏样式预览</div>',
            '  </div>',

            /* CSS 编辑器 */
            '  <div class="beauty-editor-wrap">',
            '    <textarea class="beauty-editor" id="beautyCssEditor" placeholder=".conv-bubble { border-radius: 20px; }&#10;.conv-bubble-ai { background: #f0f4ff; }&#10;.conv-bubble-user { background: #ffd6e0; }&#10;/* 在此输入你的 CSS */"></textarea>',
            '  </div>',

            /* 操作按钮 */
            '  <div class="beauty-css-actions">',
            '    <input class="beauty-name-input" id="beautyNameInput" type="text" placeholder="方案名称（如：粉色主题）" maxlength="20">',
            '    <button class="beauty-btn beauty-btn-ins" id="beautySaveBtn">保存方案</button>',
            '  </div>',
            '</div>',

            /* ── 分割线 ── */
            '<div class="beauty-divider"></div>',

            /* ── 方案列表 ── */
            '<div class="beauty-section">',
            '  <div class="beauty-section-title">已保存方案</div>',
            '  <div class="beauty-scheme-list" id="beautySchemeList"></div>',
            '</div>',

            /* ── 清除 ── */
            '<div class="beauty-section beauty-danger-zone">',
            '  <button class="beauty-btn beauty-btn-ins-danger" id="beautyClearAll">清除所有美化设置</button>',
            '</div>',

            '</div>', /* /beauty-scroll */
        ].join('');

        /* ── 注入 CSS（只注一次） ── */
        if (!document.getElementById('beauty-page-style')) {
            var st = document.createElement('style');
            st.id = 'beauty-page-style';
            st.textContent = [
                /* 滚动区 */
                '.beauty-scroll{padding:0 0 40px;overflow-y:auto;flex:1;}',
                /* section */
                '.beauty-section{padding:18px 16px 12px;}',
                '.beauty-section-title{font-size:14px;font-weight:600;color:#262626;letter-spacing:.01em;margin-bottom:4px;}',
                '.beauty-section-desc{font-size:12px;color:#c0c0c0;margin-bottom:12px;font-weight:400;}',
                '.beauty-divider{height:1px;background:#efefef;margin:0 16px;}',
                /* 壁纸预览 */
                '.beauty-wp-preview{width:100%;height:140px;border-radius:12px;background:#fafafa;',
                'background-size:cover;background-position:center;background-repeat:no-repeat;',
                'margin-bottom:10px;border:1px solid #efefef;overflow:hidden;',
                'display:flex;align-items:center;justify-content:center;color:#d0d0d0;font-size:12px;font-weight:400;}',
                /* 壁纸列表（横向滚动缩略图） */
                '.beauty-wp-actions{display:flex;gap:8px;margin-bottom:10px;}',
                '.beauty-wp-list{display:flex;gap:10px;overflow-x:auto;padding-bottom:6px;}',
                '.beauty-wp-thumb{width:72px;height:56px;border-radius:8px;object-fit:cover;',
                'flex-shrink:0;cursor:pointer;border:2px solid transparent;transition:border-color .15s,transform .15s;}',
                '.beauty-wp-thumb.is-active{border-color:#262626;}',
                '.beauty-wp-thumb:active{transform:scale(.95);}',
                /* 实时预览卡 */
                '.beauty-preview-card{background:#fafafa;border-radius:12px;padding:14px 12px;',
                'margin-bottom:12px;display:block;min-height:100px;border:1px solid #efefef;}',
                '.beauty-preview-label{font-size:11px;color:#c0c0c0;margin-bottom:6px;font-weight:400;}',
                /* bpv-row：专职布局行，用 !important 确保不被用户 CSS 覆盖 */
                '.bpv-row{display:flex !important;width:100% !important;',
                'box-sizing:border-box !important;margin:4px 0 !important;',
                'float:none !important;clear:both !important;}',
                '.bpv-row-left{justify-content:flex-start !important;}',
                '.bpv-row-right{justify-content:flex-end !important;}',
                /* 气泡兜底样式（用户 CSS 未设置时的默认值） */
                '#beautyPreviewCard .conv-bubble{max-width:72%;padding:8px 12px;border-radius:16px;',
                'word-break:break-word;font-size:13px;display:inline-block;}',
                '#beautyPreviewCard .conv-bubble-ai{background:#fff;',
                'border:1px solid #e8e8ed;}',
                '#beautyPreviewCard .conv-bubble-user{background:#1c1c1e;}',
                '#beautyPreviewCard .conv-bubble-text{font-size:13px;line-height:1.5;white-space:pre-wrap;}',
                '#beautyPreviewCard .conv-bubble-ai .conv-bubble-text{color:#1c1c1e;}',
                '#beautyPreviewCard .conv-bubble-user .conv-bubble-text{color:#fff;}',
                '.beauty-preview-bar{background:#fff;border-radius:8px;padding:8px 12px;',
                'font-size:12px;color:#c0c0c0;margin-top:6px;border:1px solid #efefef;}',
                /* 编辑器 */
                '.beauty-editor-wrap{margin-bottom:10px;}',
                '.beauty-editor{width:100%;box-sizing:border-box;height:180px;',
                'border:1px solid #efefef;border-radius:10px;padding:12px;',
                'font-family:monospace;font-size:12px;line-height:1.6;color:#333;',
                'background:#fafafa;resize:vertical;outline:none;}',
                '.beauty-editor:focus{border-color:#aaa;background:#fff;}',
                /* 操作行 */
                '.beauty-css-actions{display:flex;gap:8px;align-items:center;}',
                '.beauty-name-input{flex:1;height:36px;border:1px solid #efefef;border-radius:8px;',
                'padding:0 12px;font-size:13px;outline:none;background:#fafafa;color:#262626;}',
                '.beauty-name-input:focus{border-color:#aaa;background:#fff;}',
                /* 方案列表 */
                '.beauty-scheme-list{display:flex;flex-direction:column;gap:6px;}',
                '.beauty-scheme-item{display:flex;align-items:center;gap:10px;',
                'background:#fff;border-radius:10px;padding:10px 14px;border:1px solid #efefef;}',
                '.beauty-scheme-item.is-active{border-color:#262626;}',
                '.beauty-scheme-name{flex:1;font-size:13px;color:#262626;font-weight:500;}',
                '.beauty-scheme-active-badge{font-size:11px;color:#888;',
                'background:#f0f0f0;border-radius:20px;padding:2px 8px;margin-right:4px;font-weight:400;}',
                '.beauty-scheme-empty{color:#c0c0c0;font-size:13px;padding:12px 0;}',
                /* ins 风统一按钮基础 */
                '.beauty-btn{height:36px;border:1px solid #dbdbdb;border-radius:8px;',
                'font-size:13px;font-weight:500;cursor:pointer;padding:0 16px;',
                'background:#fafafa;color:#262626;letter-spacing:.01em;',
                'transition:background .12s,border-color .12s,transform .1s;}',
                '.beauty-btn:active{background:#ebebeb;transform:scale(.97);}',
                /* ins 主色调按钮（选图 / 保存等操作键） */
                '.beauty-btn-ins{background:#fafafa;color:#262626;border-color:#dbdbdb;}',
                '.beauty-btn-ins:hover{background:#f0f0f0;border-color:#c0c0c0;}',
                /* 方案列表小按钮（切换 / 删除） */
                '.beauty-btn-small{height:28px;font-size:12px;padding:0 11px;}',
                '.beauty-btn-del{height:28px;font-size:12px;padding:0 11px;color:#888;border-color:#dbdbdb;}',
                '.beauty-btn-del:hover{color:#262626;border-color:#aaa;}',
                /* 危险区 */
                '.beauty-btn-ins-danger{width:100%;height:42px;font-size:13px;',
                'background:#fafafa;color:#999;border-color:#dbdbdb;letter-spacing:.02em;}',
                '.beauty-btn-ins-danger:hover{color:#555;border-color:#aaa;}',
                '.beauty-danger-zone{padding-bottom:20px;}',
            ].join('');
            document.head.appendChild(st);
        }

        /* ════ 壁纸逻辑 ════ */
        var _wpObjURLs = {}; // charId → objectURL

        /* 加载并显示当前壁纸预览 + 缩略图列表 */
        function _renderWpSection() {
            var wpList = _getWpList();
            var activeWpId = localStorage.getItem('chat_beauty_active_wp') || '';
            var preview = overlay.querySelector('#beautyWpPreview');
            var listEl = overlay.querySelector('#beautyWpList');

            /* 先清空缩略图 */
            listEl.innerHTML = '';

            if (wpList.length === 0) {
                preview.textContent = '暂未设置壁纸';
                preview.style.backgroundImage = '';
            }

            wpList.forEach(function (wp) {
                _loadBlob('beauty_wp_' + wp.id).then(function (blob) {
                    if (!blob) return;
                    if (!_wpObjURLs[wp.id]) {
                        _wpObjURLs[wp.id] = URL.createObjectURL(blob);
                    }
                    var url = _wpObjURLs[wp.id];

                    /* 若是当前激活壁纸，更新大预览 */
                    if (wp.id === activeWpId) {
                        preview.style.backgroundImage = 'url(' + url + ')';
                        preview.textContent = '';
                        _applyWallpaper(url);
                    }

                    /* 缩略图 */
                    var thumb = document.createElement('img');
                    thumb.className = 'beauty-wp-thumb' + (wp.id === activeWpId ? ' is-active' : '');
                    thumb.src = url;
                    thumb.alt = wp.name || '壁纸';
                    thumb.title = wp.name || '壁纸';
                    thumb.dataset.wpid = wp.id;
                    /* 点击切换 */
                    thumb.addEventListener('click', function () {
                        localStorage.setItem('chat_beauty_active_wp', wp.id);
                        preview.style.backgroundImage = 'url(' + url + ')';
                        preview.textContent = '';
                        _applyWallpaper(url);
                        listEl.querySelectorAll('.beauty-wp-thumb').forEach(function (t) {
                            t.classList.toggle('is-active', t.dataset.wpid === wp.id);
                        });
                    });
                    listEl.appendChild(thumb);
                });
            });

            /* 若 activeWpId 有效但图还没加载完，preview 默认文字先占位 */
            if (!activeWpId && preview.style.backgroundImage === '') {
                preview.textContent = '暂未设置壁纸';
            }
        }

        /* 初始化壁纸：应用已激活的壁纸到页面 */
        (function _initWallpaper() {
            var activeWpId = localStorage.getItem('chat_beauty_active_wp') || '';
            if (!activeWpId) return;
            _loadBlob('beauty_wp_' + activeWpId).then(function (blob) {
                if (!blob) return;
                if (!_wpObjURLs[activeWpId]) _wpObjURLs[activeWpId] = URL.createObjectURL(blob);
                _applyWallpaper(_wpObjURLs[activeWpId]);
            });
        })();

        _renderWpSection();

        /* 选择图片上传壁纸 */
        overlay.querySelector('#beautyWpPick').addEventListener('click', function () {
            _pickFile('image/*', function (file) {
                /* 文件大小不限制（支持大图），直接存 IDB blob */
                var wpId = 'wp_' + Date.now();
                var wpName = file.name.replace(/\.[^.]+$/, '').slice(0, 20) || '壁纸';
                _saveBlob('beauty_wp_' + wpId, file).then(function () {
                    var objUrl = URL.createObjectURL(file);
                    _wpObjURLs[wpId] = objUrl;
                    var wpList = _getWpList();
                    wpList.push({ id: wpId, name: wpName });
                    _saveWpList(wpList);
                    /* 自动激活新壁纸 */
                    localStorage.setItem('chat_beauty_active_wp', wpId);
                    _applyWallpaper(objUrl);
                    _renderWpSection();
                    _toast('🖼 壁纸已更换');
                }).catch(function () {
                    _toast('壁纸保存失败，请重试');
                });
            });
        });

        /* 移除壁纸 */
        overlay.querySelector('#beautyWpRemove').addEventListener('click', function () {
            /* 清除激活标记 */
            localStorage.removeItem('chat_beauty_active_wp');
            _applyWallpaper('');
            /* 删除 IDB 中所有壁纸 blob + 释放 objURL + 清空列表 */
            var wpList = _getWpList();
            wpList.forEach(function (wp) {
                _openDB().then(function (db) {
                    var tx = db.transaction(ME_STORE, 'readwrite');
                    tx.objectStore(ME_STORE).delete('beauty_wp_' + wp.id);
                });
                if (_wpObjURLs[wp.id]) { URL.revokeObjectURL(_wpObjURLs[wp.id]); delete _wpObjURLs[wp.id]; }
            });
            _saveWpList([]);
            /* 重新渲染壁纸区（缩略图列表清空） */
            _renderWpSection();
            _toast('壁纸已移除');
        });

        /* ════ CSS 编辑器 ════ */
        var editor = overlay.querySelector('#beautyCssEditor');
        var previewCard = overlay.querySelector('#beautyPreviewCard');

        /* 回填当前激活方案的 CSS */
        var activeId = _getActiveId();
        var activeScheme = _getList().find(function (s) { return s.id === activeId; });
        if (activeScheme) {
            editor.value = activeScheme.css;
            overlay.querySelector('#beautyNameInput').value = activeScheme.name;
        }

        /* 实时预览：CSS 注入到预览卡的专属 scope */
        var _previewStyleTag = null;
        function _updatePreview(css) {
            if (!_previewStyleTag) {
                _previewStyleTag = document.createElement('style');
                _previewStyleTag.id = 'beauty-preview-live';
                document.head.appendChild(_previewStyleTag);
            }
            /* 把用户 CSS 原样注入，预览卡内的类名与实际对话页一致 */
            _previewStyleTag.textContent = css || '';
            /* 同步应用到全局（实时预览） */
            _applyCss(css);
        }

        editor.addEventListener('input', function () {
            _updatePreview(editor.value);
        });

        /* 触发一次初始预览 */
        if (editor.value) _updatePreview(editor.value);

        /* 保存方案 */
        overlay.querySelector('#beautySaveBtn').addEventListener('click', function () {
            var css = editor.value.trim();
            var name = overlay.querySelector('#beautyNameInput').value.trim() || ('方案' + (Date.now() % 10000));
            if (!css) { _toast('CSS 内容不能为空'); return; }
            var list = _getList();
            /* 若已有同名方案则更新 */
            var existing = list.find(function (s) { return s.name === name; });
            var scheme;
            if (existing) {
                existing.css = css;
                scheme = existing;
            } else {
                scheme = { id: 's_' + Date.now(), name: name, css: css };
                list.unshift(scheme);
            }
            _saveList(list);
            _setActiveId(scheme.id);
            _applyCss(css);
            _renderSchemeList();
            _toast('✅ 方案「' + name + '」已保存并激活');
        });

        /* ════ 方案列表渲染 ════ */
        function _renderSchemeList() {
            var list = _getList();
            var activeId = _getActiveId();
            var el = overlay.querySelector('#beautySchemeList');
            if (list.length === 0) {
                el.innerHTML = '<div class="beauty-scheme-empty">暂无保存的方案</div>';
                return;
            }
            el.innerHTML = list.map(function (s) {
                var isActive = s.id === activeId;
                return [
                    '<div class="beauty-scheme-item' + (isActive ? ' is-active' : '') + '" data-sid="' + s.id + '">',
                    '  <span class="beauty-scheme-name">' + _escHtml(s.name) + '</span>',
                    isActive ? '  <span class="beauty-scheme-active-badge">使用中</span>' : '',
                    '  <button class="beauty-btn beauty-btn-small beauty-scheme-use" data-sid="' + s.id + '">' + (isActive ? '使用中' : '切换') + '</button>',
                    '  <button class="beauty-btn beauty-btn-del beauty-scheme-del" data-sid="' + s.id + '">删除</button>',
                    '</div>',
                ].join('');
            }).join('');

            /* 切换方案 */
            el.querySelectorAll('.beauty-scheme-use').forEach(function (btn) {
                btn.addEventListener('click', function () {
                    var sid = this.dataset.sid;
                    var scheme = _getList().find(function (s) { return s.id === sid; });
                    if (!scheme) return;
                    _setActiveId(sid);
                    _applyCss(scheme.css);
                    editor.value = scheme.css;
                    overlay.querySelector('#beautyNameInput').value = scheme.name;
                    _updatePreview(scheme.css);
                    _renderSchemeList();
                    _toast('✅ 已切换到「' + scheme.name + '」');
                });
            });

            /* 删除方案 */
            el.querySelectorAll('.beauty-scheme-del').forEach(function (btn) {
                btn.addEventListener('click', function () {
                    var sid = this.dataset.sid;
                    var list = _getList().filter(function (s) { return s.id !== sid; });
                    _saveList(list);
                    if (_getActiveId() === sid) {
                        /* 删除的是激活方案 → 自动激活第一个，或清除 */
                        if (list.length > 0) {
                            _setActiveId(list[0].id);
                            _applyCss(list[0].css);
                            editor.value = list[0].css;
                            overlay.querySelector('#beautyNameInput').value = list[0].name;
                            _updatePreview(list[0].css);
                        } else {
                            _setActiveId('');
                            _applyCss('');
                            editor.value = '';
                            overlay.querySelector('#beautyNameInput').value = '';
                            _updatePreview('');
                        }
                    }
                    _renderSchemeList();
                    _toast('方案已删除');
                });
            });
        }

        _renderSchemeList();

        /* ════ 清除所有 ════ */
        overlay.querySelector('#beautyClearAll').addEventListener('click', function () {
            if (!window.confirm('确定清除所有美化设置？包括壁纸和所有 CSS 方案，此操作不可撤销。')) return;
            /* 清除 CSS */
            _saveList([]);
            _setActiveId('');
            _applyCss('');
            if (_previewStyleTag) _previewStyleTag.textContent = '';
            editor.value = '';
            overlay.querySelector('#beautyNameInput').value = '';
            /* 清除壁纸 */
            localStorage.removeItem('chat_beauty_active_wp');
            _applyWallpaper('');
            var wpList = _getWpList();
            /* 删除 IDB 中的壁纸 blob */
            wpList.forEach(function (wp) {
                _openDB().then(function (db) {
                    var tx = db.transaction(ME_STORE, 'readwrite');
                    tx.objectStore(ME_STORE).delete('beauty_wp_' + wp.id);
                });
                if (_wpObjURLs[wp.id]) { URL.revokeObjectURL(_wpObjURLs[wp.id]); delete _wpObjURLs[wp.id]; }
            });
            _saveWpList([]);
            _renderWpSection();
            _renderSchemeList();
            _toast('✅ 所有美化设置已清除');
        });

        /* ════ 返回 ════ */
        overlay.querySelector('#beautyBack').addEventListener('click', function () {
            /* 关闭页面时移除实时预览 style（保留已激活的全局 style） */
            if (_previewStyleTag) { _previewStyleTag.remove(); _previewStyleTag = null; }
            overlay.remove();
        });
    }

    function _formatFavTime(ts) {
        if (!ts) return '';
        var d = new Date(ts);
        var now = new Date();
        var diffDays = Math.floor((now - d) / 86400000);
        if (diffDays === 0) {
            return d.getHours().toString().padStart(2, '0') + ':' + d.getMinutes().toString().padStart(2, '0');
        }
        if (diffDays === 1) return '昨天';
        if (diffDays < 7) return diffDays + '天前';
        return (d.getMonth() + 1) + '月' + d.getDate() + '日';
    }

    /* ══ 工具 ══ */
    function _makeOverlay(body, title) {
        var el = document.createElement('div');
        el.className = 'me-overlay';
        /* 插入到 me-root 的父级（chat-body）*/
        var root = body.querySelector('.me-root') || body;
        body.appendChild(el);
        return el;
    }

    function _pickFile(accept, cb) {
        var inp = document.createElement('input');
        inp.type = 'file';
        inp.accept = accept;
        inp.style.display = 'none';
        document.body.appendChild(inp);
        inp.addEventListener('change', function () {
            var f = this.files[0];
            if (f) cb(f);
            inp.remove();
        });
        inp.click();
    }

    function _setStatus(ctx, selector, type, msg) {
        var el = ctx.querySelector ? ctx.querySelector(selector) : document.querySelector(selector);
        if (!el) return;
        el.className = 'persona-status ' + type;
        el.textContent = msg;
        if (type === 'ok') {
            clearTimeout(el._tid);
            el._tid = setTimeout(function () { el.textContent = ''; el.className = 'persona-status'; }, 2800);
        }
    }

    function _toast(msg) {
        var t = document.getElementById('toast');
        if (!t) return;
        t.textContent = msg;
        t.classList.add('show');
        clearTimeout(t._tid);
        t._tid = setTimeout(function () { t.classList.remove('show'); }, 2200);
    }

    function _escHtml(s) {
        return (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    /* ══ 挂载 ══ */
    window.Chat_renderMe = renderMe;

})();
