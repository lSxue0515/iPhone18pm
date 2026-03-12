/**
 * ringtone.settings.js
 * 铃声设置子页面
 * 存储：IndexedDB (ringtoneDB) 存原始 Blob，不压缩
 */
(function () {
    'use strict';

    var RT_DB = 'ringtoneDB';
    var RT_VER = 1;
    var RT_STORE = 'ringtones';
    var _db = null;
    var _audio = null;   // 当前试听 Audio 实例

    var RINGTONE_SLOTS = [
        { id: 'incoming', name: '来电铃声', icon: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 12 19.79 19.79 0 0 1 1.61 3.38 2 2 0 0 1 3.6 1h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L7.91 8.61a16 16 0 0 0 6 6l.91-.91a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 21.73 16l.27.92z"/>' },
        { id: 'notify', name: '通知提示音', icon: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>' },
    ];

    /* ══ IndexedDB ══ */
    function openDB() {
        return new Promise(function (resolve, reject) {
            if (_db) { resolve(_db); return; }
            var req = indexedDB.open(RT_DB, RT_VER);
            req.onupgradeneeded = function (e) {
                e.target.result.createObjectStore(RT_STORE);
            };
            req.onsuccess = function (e) { _db = e.target.result; resolve(_db); };
            req.onerror = function (e) { reject(e.target.error); };
        });
    }

    function saveRingtone(slotId, file) {
        return openDB().then(function (db) {
            return new Promise(function (resolve, reject) {
                /* 存 { name, blob } */
                var tx = db.transaction(RT_STORE, 'readwrite');
                var req = tx.objectStore(RT_STORE).put({ name: file.name, blob: file }, slotId);
                req.onsuccess = function () { resolve(); };
                req.onerror = function (e) { reject(e.target.error); };
            });
        });
    }

    function loadRingtone(slotId) {
        return openDB().then(function (db) {
            return new Promise(function (resolve, reject) {
                var tx = db.transaction(RT_STORE, 'readonly');
                var req = tx.objectStore(RT_STORE).get(slotId);
                req.onsuccess = function (e) { resolve(e.target.result || null); };
                req.onerror = function (e) { reject(e.target.error); };
            });
        });
    }

    function deleteRingtone(slotId) {
        return openDB().then(function (db) {
            return new Promise(function (resolve, reject) {
                var tx = db.transaction(RT_STORE, 'readwrite');
                var req = tx.objectStore(RT_STORE).delete(slotId);
                req.onsuccess = function () { resolve(); };
                req.onerror = function (e) { reject(e.target.error); };
            });
        });
    }

    /* ══ 构建页面 ══ */
    function buildRingtonePage(sub) {
        var slotsHTML = RINGTONE_SLOTS.map(function (slot) {
            return [
                '<div class="rt-item s-section" id="rt-item-' + slot.id + '">',
                '  <div class="rt-header">',
                '    <div class="rt-icon"><svg viewBox="0 0 24 24">' + slot.icon + '</svg></div>',
                '    <div class="rt-info">',
                '      <div class="rt-name">' + slot.name + '</div>',
                '      <div class="rt-file-name" id="rt-fname-' + slot.id + '">未设置</div>',
                '    </div>',
                '  </div>',
                '  <div class="rt-actions">',
                '    <button class="s-btn s-btn-primary rt-import-btn" data-rt-slot="' + slot.id + '">',
                '      <svg class="s-btn-icon" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
                '      导入 MP3',
                '    </button>',
                '    <button class="s-btn s-btn-outline rt-play-btn" data-rt-slot="' + slot.id + '" disabled>',
                '      <svg class="s-btn-icon" viewBox="0 0 24 24"><polygon points="5 3 19 12 5 21 5 3"/></svg>',
                '      试听',
                '    </button>',
                '    <button class="s-btn s-btn-outline rt-stop-btn" data-rt-slot="' + slot.id + '" style="display:none">',
                '      <svg class="s-btn-icon" viewBox="0 0 24 24"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>',
                '      停止',
                '    </button>',
                '    <button class="s-btn s-btn-danger rt-del-btn" data-rt-slot="' + slot.id + '" style="display:none">',
                '      <svg class="s-btn-icon" viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>',
                '      删除',
                '    </button>',
                '  </div>',
                '  <input type="file" class="rt-file-input" accept="audio/mp3,audio/mpeg" style="display:none" data-rt-for="' + slot.id + '">',
                '</div>',
            ].join('');
        }).join('');

        sub.innerHTML = [
            window._settingsSubTopbar('铃声设置'),
            '<div class="s-scroll">',
            '  <div class="rt-tip ai-tip">',
            '    <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
            '    支持 MP3 格式，原文件存储，不转码，不压缩',
            '  </div>',
            slotsHTML,
            '  <div id="rtStatus" class="s-test-result" style="margin:0 0 8px"></div>',
            '</div>',
        ].join('');

        /* 初始化各槽位 */
        RINGTONE_SLOTS.forEach(function (slot) {
            loadRingtone(slot.id).then(function (data) {
                if (data) _updateSlotUI(sub, slot.id, data.name, true);
            });
        });

        /* 事件委托 */
        sub.querySelector('.s-scroll').addEventListener('click', function (e) {
            var importBtn = e.target.closest('.rt-import-btn');
            var playBtn = e.target.closest('.rt-play-btn');
            var stopBtn = e.target.closest('.rt-stop-btn');
            var delBtn = e.target.closest('.rt-del-btn');

            if (importBtn) {
                var s = importBtn.dataset.rtSlot;
                var fi = sub.querySelector('.rt-file-input[data-rt-for="' + s + '"]');
                if (fi) { fi.value = ''; fi.click(); }
            }
            if (playBtn && !playBtn.disabled) {
                _playRingtone(sub, playBtn.dataset.rtSlot);
            }
            if (stopBtn) {
                _stopAudio();
                _togglePlayStop(sub, stopBtn.dataset.rtSlot, false);
            }
            if (delBtn) {
                var s = delBtn.dataset.rtSlot;
                _stopAudio();
                deleteRingtone(s).then(function () {
                    _updateSlotUI(sub, s, '未设置', false);
                    _rtStatus(sub, 'ok', '✓ 铃声已删除');
                });
            }
        });

        /* 文件导入 */
        sub.querySelectorAll('.rt-file-input').forEach(function (input) {
            input.addEventListener('change', function () {
                var file = this.files[0];
                var slotId = this.dataset.rtFor;
                if (!file) return;
                if (!file.type.match(/audio\/(mp3|mpeg)/)) {
                    _rtStatus(sub, 'err', '请选择 MP3 音频文件');
                    return;
                }
                _rtStatus(sub, 'loading', '正在导入…');
                saveRingtone(slotId, file).then(function () {
                    _updateSlotUI(sub, slotId, file.name, true);
                    _rtStatus(sub, 'ok', '✓ 铃声已导入：' + file.name);
                }).catch(function (e) {
                    _rtStatus(sub, 'err', '✗ 导入失败：' + (e && e.message ? e.message : e));
                });
                this.value = '';
            });
        });
    }

    /* ── 更新槽位 UI ── */
    function _updateSlotUI(sub, slotId, fname, hasFile) {
        var fnEl = sub.querySelector('#rt-fname-' + slotId);
        var playB = sub.querySelector('.rt-play-btn[data-rt-slot="' + slotId + '"]');
        var delB = sub.querySelector('.rt-del-btn[data-rt-slot="' + slotId + '"]');
        if (fnEl) fnEl.textContent = fname;
        if (playB) { playB.disabled = !hasFile; }
        if (delB) delB.style.display = hasFile ? '' : 'none';
    }

    /* ── 播放 ── */
    function _playRingtone(sub, slotId) {
        _stopAudio();
        loadRingtone(slotId).then(function (data) {
            if (!data) return;
            var url = URL.createObjectURL(data.blob);
            _audio = new Audio(url);
            _audio.onended = function () {
                URL.revokeObjectURL(url);
                _togglePlayStop(sub, slotId, false);
            };
            _audio._objUrl = url;
            _audio.play().catch(function () { });
            _togglePlayStop(sub, slotId, true);
        });
    }

    /* ── 停止 ── */
    function _stopAudio() {
        if (_audio) {
            _audio.pause();
            if (_audio._objUrl) URL.revokeObjectURL(_audio._objUrl);
            _audio = null;
        }
    }

    /* ── 切换播放/停止按钮显示 ── */
    function _togglePlayStop(sub, slotId, playing) {
        var playB = sub.querySelector('.rt-play-btn[data-rt-slot="' + slotId + '"]');
        var stopB = sub.querySelector('.rt-stop-btn[data-rt-slot="' + slotId + '"]');
        if (playB) playB.style.display = playing ? 'none' : '';
        if (stopB) stopB.style.display = playing ? '' : 'none';
    }

    /* ── 状态提示 ── */
    function _rtStatus(sub, type, msg) {
        var el = sub.querySelector('#rtStatus');
        if (!el) return;
        el.className = 's-test-result ' + type;
        el.textContent = msg;
        if (type === 'ok') {
            clearTimeout(el._tid);
            el._tid = setTimeout(function () {
                el.className = 's-test-result'; el.textContent = '';
            }, 2800);
        }
    }

    /* ══ 挂载 ══ */
    window.Settings_buildRingtonePage = buildRingtonePage;

})();
