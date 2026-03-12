/**
 * appicon.settings.js
 * 应用图标自定义子页面
 *
 * 存储：IndexedDB (appiconDB) 存原始 Blob，绝不压缩
 * 应用：只操作对应 [data-app-id] 的 .app-icon 背景图，不碰其他 DOM
 * 防黑屏：所有 DOM 写入精确定位到目标图标元素，绑定完成后不触发重排
 */
(function () {
    'use strict';

    /* ══ APP 列表（与 HTML data-app-id 一一对应） ══ */
    var APP_LIST = [
        { id: 'chat', name: 'chat' },
        { id: 'novel', name: '柿子小说' },
        { id: 'worldbook', name: '世界书' },
        { id: 'mood', name: '心绪回响' },
        { id: 'theater', name: '线下剧场' },
        { id: 'music', name: '音乐' },
        { id: 'settings', name: '设置' },
    ];

    /* ══ IndexedDB 层 ══ */
    var AI_DB = 'appiconDB';
    var AI_VER = 1;
    var AI_STORE = 'icons';
    var _db = null;
    var _objURLs = {};   // { appId: objectURL } 防泄漏

    function openDB() {
        return new Promise(function (resolve, reject) {
            if (_db) { resolve(_db); return; }
            var req = indexedDB.open(AI_DB, AI_VER);
            req.onupgradeneeded = function (e) {
                e.target.result.createObjectStore(AI_STORE);
            };
            req.onsuccess = function (e) { _db = e.target.result; resolve(_db); };
            req.onerror = function (e) { reject(e.target.error); };
        });
    }

    function saveBlob(appId, blob) {
        return openDB().then(function (db) {
            return new Promise(function (resolve, reject) {
                var tx = db.transaction(AI_STORE, 'readwrite');
                var req = tx.objectStore(AI_STORE).put(blob, appId);
                req.onsuccess = function () { resolve(); };
                req.onerror = function (e) { reject(e.target.error); };
            });
        });
    }

    function loadBlob(appId) {
        return openDB().then(function (db) {
            return new Promise(function (resolve, reject) {
                var tx = db.transaction(AI_STORE, 'readonly');
                var req = tx.objectStore(AI_STORE).get(appId);
                req.onsuccess = function (e) { resolve(e.target.result || null); };
                req.onerror = function (e) { reject(e.target.error); };
            });
        });
    }

    function deleteBlob(appId) {
        return openDB().then(function (db) {
            return new Promise(function (resolve, reject) {
                var tx = db.transaction(AI_STORE, 'readwrite');
                var req = tx.objectStore(AI_STORE).delete(appId);
                req.onsuccess = function () { resolve(); };
                req.onerror = function (e) { reject(e.target.error); };
            });
        });
    }

    function loadAllBlobs() {
        return openDB().then(function (db) {
            return new Promise(function (resolve, reject) {
                var result = {};
                var tx = db.transaction(AI_STORE, 'readonly');
                var store = tx.objectStore(AI_STORE);
                var req = store.openCursor();
                req.onsuccess = function (e) {
                    var cur = e.target.result;
                    if (cur) { result[cur.key] = cur.value; cur.continue(); }
                };
                tx.oncomplete = function () { resolve(result); };
                tx.onerror = function (e) { reject(e.target.error); };
            });
        });
    }

    /* ══ 应用图标到 DOM（只改目标 .app-icon，绝不动其他元素） ══ */
    function applyIconToDOM(appId, blob) {
        /* 释放旧 ObjectURL */
        if (_objURLs[appId]) {
            URL.revokeObjectURL(_objURLs[appId]);
            _objURLs[appId] = null;
        }
        var url = URL.createObjectURL(blob);
        _objURLs[appId] = url;

        /* 找到所有拥有此 appId 的图标元素（可能有多个页面重复） */
        var cells = document.querySelectorAll('[data-app-id="' + appId + '"]');
        cells.forEach(function (cell) {
            var iconEl = cell.querySelector('.app-icon');
            if (!iconEl) return;
            /* ★ 只写 style.backgroundImage，不动 innerHTML，不动 SVG */
            iconEl.style.backgroundImage = 'url(' + url + ')';
            iconEl.style.backgroundSize = 'cover';
            iconEl.style.backgroundPosition = 'center';
            iconEl.style.backgroundRepeat = 'no-repeat';
            /* 隐藏 SVG（保留 DOM，不删除，避免其他脚本依赖） */
            var svg = iconEl.querySelector('svg');
            if (svg) svg.style.display = 'none';
        });
    }

    function removeIconFromDOM(appId) {
        if (_objURLs[appId]) {
            URL.revokeObjectURL(_objURLs[appId]);
            _objURLs[appId] = null;
        }
        var cells = document.querySelectorAll('[data-app-id="' + appId + '"]');
        cells.forEach(function (cell) {
            var iconEl = cell.querySelector('.app-icon');
            if (!iconEl) return;
            iconEl.style.backgroundImage = '';
            var svg = iconEl.querySelector('svg');
            if (svg) svg.style.display = '';
        });
    }

    /* ══ 页面加载时恢复所有自定义图标 ══ */
    function restoreAllIcons() {
        loadAllBlobs().then(function (map) {
            Object.keys(map).forEach(function (appId) {
                if (map[appId]) applyIconToDOM(appId, map[appId]);
            });
        }).catch(function () { });
    }

    /* ══ 构建应用图标设置页 ══ */
    function buildAppiconPage(sub) {
        var topbar = window._settingsSubTopbar('应用图标设置');

        /* 渲染 APP 列表卡片 */
        var listHTML = APP_LIST.map(function (app) {
            return [
                '<div class="ai-item s-menu-card-single" data-ai-id="' + app.id + '">',
                '  <div class="ai-preview" id="ai-prev-' + app.id + '">',
                '    <div class="ai-prev-default" id="ai-prev-def-' + app.id + '">',
                '      <svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>',
                '    </div>',
                '  </div>',
                '  <div class="ai-info">',
                '    <div class="ai-name">' + app.name + '</div>',
                '    <div class="ai-id">' + app.id + '</div>',
                '  </div>',
                '  <div class="ai-actions">',
                '    <button class="ai-btn ai-btn-change" data-ai-target="' + app.id + '" title="更换图标">',
                '      <svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
                '    </button>',
                '    <button class="ai-btn ai-btn-reset" data-ai-target="' + app.id + '" title="恢复默认">',
                '      <svg viewBox="0 0 24 24"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 .49-3.5"/></svg>',
                '    </button>',
                '  </div>',
                '  <input type="file" class="ai-file-input" accept="image/*" style="display:none" data-ai-for="' + app.id + '">',
                '</div>',
            ].join('');
        }).join('');

        sub.innerHTML = [
            topbar,
            '<div class="s-scroll">',
            '  <div class="s-section">',
            '    <div class="s-section-title">选择要更换图标的应用</div>',
            '    <div class="ai-tip">',
            '      <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
            '      支持 JPG / PNG / WebP / HEIC，原图画质保存，不限大小，不压缩',
            '    </div>',
            '    <div class="ai-list">',
            listHTML,
            '    </div>',
            '  </div>',
            '  <div id="aiStatus" class="s-test-result" style="margin:0 16px 16px"></div>',
            '</div>',
        ].join('');

        /* 初始化预览（读 IndexedDB 显示缩略图） */
        _initPreviews(sub);

        /* 事件委托：更换按钮 */
        sub.querySelector('.ai-list').addEventListener('click', function (e) {
            var changeBtn = e.target.closest('.ai-btn-change');
            var resetBtn = e.target.closest('.ai-btn-reset');

            if (changeBtn) {
                var appId = changeBtn.dataset.aiTarget;
                var fileInput = sub.querySelector('.ai-file-input[data-ai-for="' + appId + '"]');
                if (fileInput) { fileInput.value = ''; fileInput.click(); }
            }

            if (resetBtn) {
                var appId = resetBtn.dataset.aiTarget;
                deleteBlob(appId).then(function () {
                    removeIconFromDOM(appId);
                    _clearPreview(sub, appId);
                    _showStatus(sub, 'ok', '✓ 「' + _nameOf(appId) + '」已恢复默认图标');
                }).catch(function (err) {
                    _showStatus(sub, 'err', '✗ 恢复失败：' + (err && err.message ? err.message : err));
                });
            }
        });

        /* 文件选择事件 */
        sub.querySelectorAll('.ai-file-input').forEach(function (input) {
            input.addEventListener('change', function (e) {
                var file = e.target.files[0];
                var appId = input.dataset.aiFor;
                if (!file) return;
                if (!file.type.startsWith('image/')) {
                    _showStatus(sub, 'err', '请选择图片文件（JPG/PNG/WebP 等）');
                    return;
                }
                _showStatus(sub, 'loading', '正在保存图标…');
                /* ★ 直接存原始 File Blob，不过 Canvas，不压缩 */
                saveBlob(appId, file).then(function () {
                    applyIconToDOM(appId, file);
                    _updatePreview(sub, appId, file);
                    _showStatus(sub, 'ok', '✓ 「' + _nameOf(appId) + '」图标已更换');
                }).catch(function (err) {
                    _showStatus(sub, 'err', '✗ 保存失败：' + (err && err.message ? err.message : err));
                });
                input.value = '';
            });
        });
    }

    /* ── 初始化所有预览 ── */
    function _initPreviews(sub) {
        APP_LIST.forEach(function (app) {
            loadBlob(app.id).then(function (blob) {
                if (blob) _updatePreview(sub, app.id, blob);
            }).catch(function () { });
        });
    }

    /* ── 更新单个预览 ── */
    function _updatePreview(sub, appId, blob) {
        var wrap = sub.querySelector('#ai-prev-' + appId);
        var defEl = sub.querySelector('#ai-prev-def-' + appId);
        if (!wrap) return;
        var url = URL.createObjectURL(blob);
        /* 复用或新建 img */
        var img = wrap.querySelector('img.ai-prev-img');
        if (!img) {
            img = document.createElement('img');
            img.className = 'ai-prev-img';
            wrap.appendChild(img);
        }
        img.src = url;
        if (defEl) defEl.style.display = 'none';
    }

    /* ── 清空单个预览 ── */
    function _clearPreview(sub, appId) {
        var wrap = sub.querySelector('#ai-prev-' + appId);
        var defEl = sub.querySelector('#ai-prev-def-' + appId);
        if (!wrap) return;
        var img = wrap.querySelector('img.ai-prev-img');
        if (img) { URL.revokeObjectURL(img.src); img.remove(); }
        if (defEl) defEl.style.display = '';
    }

    /* ── 根据 appId 找中文名 ── */
    function _nameOf(appId) {
        for (var i = 0; i < APP_LIST.length; i++) {
            if (APP_LIST[i].id === appId) return APP_LIST[i].name;
        }
        return appId;
    }

    /* ── 状态提示 ── */
    function _showStatus(sub, type, msg) {
        var el = sub.querySelector('#aiStatus');
        if (!el) return;
        el.className = 's-test-result ' + type;
        el.textContent = msg;
        if (type === 'ok') {
            clearTimeout(el._tid);
            el._tid = setTimeout(function () {
                el.className = 's-test-result';
                el.textContent = '';
            }, 2800);
        }
    }

    /* ══ 挂载到全局 ══ */
    window.Settings_buildAppiconPage = buildAppiconPage;

    /* ══ 页面启动时自动恢复所有自定义图标 ══ */
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', restoreAllIcons);
    } else {
        restoreAllIcons();
    }

})();
