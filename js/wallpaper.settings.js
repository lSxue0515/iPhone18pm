/**
 * wallpaper.settings.js
 * 壁纸设置子页面
 *
 * 存储：IndexedDB（wallpaperDB）存原始 Blob，绝不压缩/转 base64
 *        localStorage('wp_type') 记录当前壁纸类型（'image'|'none'）
 *
 * 壁纸应用：直接把 Blob → ObjectURL → #wallpaper 的 background-image
 *            与 homescreen.js 解耦，互不干扰，关闭设置页后壁纸立即生效
 *
 * 防黑屏：所有 DOM 操作只改 #wallpaper 的 background-image，
 *          绝不碰其他元素，绝不清空 body/phoneFrame 内容
 */
(function () {
    'use strict';

    /* ══ IndexedDB 层 ══ */
    var WP_DB = 'wallpaperDB';
    var WP_VER = 1;
    var WP_STORE = 'wallpaperStore';
    var WP_KEY = 'current';
    var _wpDB = null;
    var _wpURL = null;   // 当前 ObjectURL，用完释放防内存泄漏

    function openWpDB() {
        return new Promise(function (resolve, reject) {
            if (_wpDB) { resolve(_wpDB); return; }
            var req = indexedDB.open(WP_DB, WP_VER);
            req.onupgradeneeded = function (e) {
                e.target.result.createObjectStore(WP_STORE);
            };
            req.onsuccess = function (e) { _wpDB = e.target.result; resolve(_wpDB); };
            req.onerror = function (e) { reject(e.target.error); };
        });
    }

    function saveWpBlob(blob) {
        return openWpDB().then(function (db) {
            return new Promise(function (resolve, reject) {
                var tx = db.transaction(WP_STORE, 'readwrite');
                var req = tx.objectStore(WP_STORE).put(blob, WP_KEY);
                req.onsuccess = function () { resolve(); };
                req.onerror = function (e) { reject(e.target.error); };
            });
        });
    }

    function loadWpBlob() {
        return openWpDB().then(function (db) {
            return new Promise(function (resolve, reject) {
                var tx = db.transaction(WP_STORE, 'readonly');
                var req = tx.objectStore(WP_STORE).get(WP_KEY);
                req.onsuccess = function (e) { resolve(e.target.result || null); };
                req.onerror = function (e) { reject(e.target.error); };
            });
        });
    }

    function deleteWpBlob() {
        return openWpDB().then(function (db) {
            return new Promise(function (resolve, reject) {
                var tx = db.transaction(WP_STORE, 'readwrite');
                var req = tx.objectStore(WP_STORE).delete(WP_KEY);
                req.onsuccess = function () { resolve(); };
                req.onerror = function (e) { reject(e.target.error); };
            });
        });
    }

    /* ══ 应用/移除壁纸（只操作 #wallpaper，不动其他 DOM） ══ */
    function applyWallpaper(blob) {
        var el = document.getElementById('wallpaper');
        if (!el) return;
        /* 释放旧 ObjectURL */
        if (_wpURL) { URL.revokeObjectURL(_wpURL); _wpURL = null; }
        _wpURL = URL.createObjectURL(blob);
        el.style.backgroundImage = 'url(' + _wpURL + ')';
        el.style.backgroundSize = 'cover';
        el.style.backgroundPosition = 'center';
        el.style.backgroundRepeat = 'no-repeat';
        localStorage.setItem('wp_type', 'image');
    }

    function removeWallpaper() {
        var el = document.getElementById('wallpaper');
        if (!el) return;
        if (_wpURL) { URL.revokeObjectURL(_wpURL); _wpURL = null; }
        el.style.backgroundImage = '';
        localStorage.setItem('wp_type', 'none');
    }

    /* ══ 页面加载时自动恢复壁纸 ══ */
    function restoreWallpaper() {
        if (localStorage.getItem('wp_type') === 'none') return;
        loadWpBlob().then(function (blob) {
            if (blob) applyWallpaper(blob);
        }).catch(function () { });
    }

    /* ══ 构建壁纸子页面 HTML ══ */
    function buildWallpaperPage(sub) {
        var topbar = window._settingsSubTopbar('壁纸设置');
        sub.innerHTML = topbar + [
            '<div class="s-scroll">',

            /* ── 当前壁纸预览 ── */
            '  <div class="s-section">',
            '    <div class="s-section-title">当前壁纸</div>',
            '    <div class="wp-preview-wrap">',
            '      <div class="wp-preview" id="wpPreview">',
            '        <div class="wp-preview-empty" id="wpPreviewEmpty">',
            '          <svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>',
            '          <span>暂无壁纸</span>',
            '        </div>',
            '      </div>',
            '    </div>',
            '  </div>',

            /* ── 操作区 ── */
            '  <div class="s-section">',
            '    <div class="s-section-title">操作</div>',

            '    <button class="s-btn s-btn-primary" id="wpChangBtn">',
            '      <svg class="s-btn-icon" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
            '      更换壁纸',
            '    </button>',

            '    <button class="s-btn s-btn-danger" id="wpRemoveBtn">',
            '      <svg class="s-btn-icon" viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>',
            '      移除当前壁纸',
            '    </button>',

            '    <div class="wp-tip">',
            '      <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
            '      支持 JPG / PNG / WebP / HEIC，原图画质保存，不压缩，不限大小',
            '    </div>',
            '  </div>',

            /* 隐藏 file input */
            '  <input type="file" id="wpFileInput" accept="image/*" style="display:none">',

            '</div>',
        ].join('');

        /* 初始化预览 */
        _initPreview(sub);

        /* 绑定事件 */
        var fileInput = sub.querySelector('#wpFileInput');
        var changBtn = sub.querySelector('#wpChangBtn');
        var removeBtn = sub.querySelector('#wpRemoveBtn');

        changBtn.addEventListener('click', function () {
            fileInput.value = '';
            fileInput.click();
        });

        fileInput.addEventListener('change', function (e) {
            var file = e.target.files[0];
            if (!file) return;
            if (!file.type.startsWith('image/')) {
                _showStatus(sub, 'err', '请选择图片文件（JPG/PNG/WebP 等）');
                return;
            }
            _showStatus(sub, 'loading', '正在应用壁纸…');
            /* ★ 直接用原始 File（Blob 子类），绝不经过 Canvas 压缩 */
            saveWpBlob(file).then(function () {
                applyWallpaper(file);
                _updatePreview(sub, file);
                _showStatus(sub, 'ok', '✓ 壁纸已更换，原图画质完整保存');
            }).catch(function (err) {
                _showStatus(sub, 'err', '✗ 保存失败：' + (err && err.message ? err.message : err));
            });
            fileInput.value = '';
        });

        removeBtn.addEventListener('click', function () {
            removeWallpaper();
            deleteWpBlob().then(function () {
                _clearPreview(sub);
                _showStatus(sub, 'ok', '✓ 已移除壁纸');
            }).catch(function () {
                removeWallpaper();
                _clearPreview(sub);
            });
        });
    }

    /* ── 初始化预览（读 IndexedDB） ── */
    function _initPreview(sub) {
        if (localStorage.getItem('wp_type') === 'none') return;
        loadWpBlob().then(function (blob) {
            if (blob) _updatePreview(sub, blob);
        }).catch(function () { });
    }

    /* ── 更新预览 DOM ── */
    function _updatePreview(sub, blobOrURL) {
        var previewEl = sub.querySelector('#wpPreview');
        var emptyEl = sub.querySelector('#wpPreviewEmpty');
        if (!previewEl) return;
        var url = (typeof blobOrURL === 'string')
            ? blobOrURL
            : URL.createObjectURL(blobOrURL);
        /* 用 img 标签展示，保证预览图与 background-image 一致 */
        if (emptyEl) emptyEl.style.display = 'none';
        /* 复用或新建 img */
        var img = previewEl.querySelector('img.wp-preview-img');
        if (!img) {
            img = document.createElement('img');
            img.className = 'wp-preview-img';
            previewEl.appendChild(img);
        }
        img.src = url;
    }

    /* ── 清空预览 DOM ── */
    function _clearPreview(sub) {
        var previewEl = sub.querySelector('#wpPreview');
        var emptyEl = sub.querySelector('#wpPreviewEmpty');
        if (!previewEl) return;
        var img = previewEl.querySelector('img.wp-preview-img');
        if (img) {
            URL.revokeObjectURL(img.src);   // 仅 blob: 协议才有效，data: 无副作用
            img.remove();
        }
        if (emptyEl) emptyEl.style.display = '';
    }

    /* ── 状态提示（复用 s-test-result 样式） ── */
    function _showStatus(sub, type, msg) {
        var el = sub.querySelector('#wpStatus');
        if (!el) {
            el = document.createElement('div');
            el.id = 'wpStatus';
            el.className = 's-test-result';
            var section = sub.querySelector('.s-section:last-of-type');
            if (section) section.appendChild(el);
        }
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
    window.Settings_buildWallpaperPage = buildWallpaperPage;

    /* ══ 页面启动时自动恢复壁纸（无论设置页是否打开） ══ */
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', restoreWallpaper);
    } else {
        restoreWallpaper();
    }

})();
