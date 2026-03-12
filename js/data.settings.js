/**
 * data.settings.js
 * 数据管理子页面
 * 备份范围：localStorage 全量 + IndexedDB (appiconDB / ringtoneDB / wallpaperDB 等)
 * 导出格式：.miniphone 文件（JSON 封装 base64 Blob）
 */
(function () {
    'use strict';

    /* ══ 需要备份的 IndexedDB 数据库列表 ══ */
    var IDB_TARGETS = [
        { db: 'appiconDB', store: 'icons' },
        { db: 'ringtoneDB', store: 'ringtones' },
        { db: 'wallpaperDB', store: 'wallpapers' },
    ];

    /* ══ 工具：IndexedDB 全量读取 ══ */
    function dumpIDB(dbName, storeName) {
        return new Promise(function (resolve) {
            var req = indexedDB.open(dbName);
            req.onerror = function () { resolve({}); };
            req.onsuccess = function (e) {
                var db = e.target.result;
                if (!db.objectStoreNames.contains(storeName)) {
                    db.close(); resolve({}); return;
                }
                var result = {};
                var tx = db.transaction(storeName, 'readonly');
                var cur = tx.objectStore(storeName).openCursor();
                cur.onsuccess = function (ev) {
                    var c = ev.target.result;
                    if (c) { result[c.key] = c.value; c.continue(); }
                };
                tx.oncomplete = function () { db.close(); resolve(result); };
                tx.onerror = function () { db.close(); resolve({}); };
            };
        });
    }

    /* ══ 工具：Blob / File → base64 ══ */
    function blobToB64(blob) {
        return new Promise(function (resolve, reject) {
            var fr = new FileReader();
            fr.onload = function () { resolve(fr.result); };   // "data:xxx;base64,..."
            fr.onerror = reject;
            fr.readAsDataURL(blob);
        });
    }

    /* ══ 工具：base64 dataURL → Blob ══ */
    function b64ToBlob(dataURL) {
        var parts = dataURL.split(';base64,');
        var mime = parts[0].split(':')[1] || 'application/octet-stream';
        var bin = atob(parts[1]);
        var arr = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        return new Blob([arr], { type: mime });
    }

    /* ══ 工具：写入 IndexedDB ══ */
    function writeIDB(dbName, storeName, key, value) {
        return new Promise(function (resolve) {
            var req = indexedDB.open(dbName);
            req.onupgradeneeded = function (e) {
                if (!e.target.result.objectStoreNames.contains(storeName))
                    e.target.result.createObjectStore(storeName);
            };
            req.onsuccess = function (e) {
                var db = e.target.result;
                var tx = db.transaction(storeName, 'readwrite');
                tx.objectStore(storeName).put(value, key);
                tx.oncomplete = function () { db.close(); resolve(); };
                tx.onerror = function () { db.close(); resolve(); };
            };
            req.onerror = function () { resolve(); };
        });
    }

    /* ══ 核心：导出备份 ══ */
    function exportBackup(onStatus) {
        onStatus('loading', '正在收集数据…');

        /* 1. localStorage 全量 */
        var lsData = {};
        for (var i = 0; i < localStorage.length; i++) {
            var k = localStorage.key(i);
            lsData[k] = localStorage.getItem(k);
        }

        /* 2. IndexedDB 异步读取 */
        var idbPromises = IDB_TARGETS.map(function (t) {
            return dumpIDB(t.db, t.store).then(function (records) {
                return { db: t.db, store: t.store, records: records };
            });
        });

        Promise.all(idbPromises).then(function (idbResults) {
            /* 3. 将所有 Blob / File 对象转为 base64 */
            var b64Jobs = [];
            idbResults.forEach(function (target) {
                Object.keys(target.records).forEach(function (key) {
                    var val = target.records[key];
                    /* 可能是 Blob、File，或含 blob 属性的对象（铃声槽位） */
                    var blobSrc = null;
                    var extra = null;
                    if (val && val instanceof Blob) {
                        blobSrc = val;
                    } else if (val && val.blob && val.blob instanceof Blob) {
                        blobSrc = val.blob;
                        extra = { name: val.name };
                    }
                    if (blobSrc) {
                        b64Jobs.push(
                            blobToB64(blobSrc).then(function (b64) {
                                target.records[key] = { __b64__: b64, __extra__: extra };
                            })
                        );
                    }
                });
            });

            return Promise.all(b64Jobs).then(function () { return idbResults; });
        }).then(function (idbResults) {
            onStatus('loading', '正在生成备份文件…');

            var payload = JSON.stringify({
                version: 1,
                ts: Date.now(),
                ls: lsData,
                idb: idbResults,
            });

            var blob = new Blob([payload], { type: 'application/json' });
            var url = URL.createObjectURL(blob);
            var a = document.createElement('a');
            var date = new Date();
            var fname = 'miniphone_backup_'
                + date.getFullYear()
                + _pad(date.getMonth() + 1)
                + _pad(date.getDate())
                + '_'
                + _pad(date.getHours())
                + _pad(date.getMinutes())
                + '.miniphone';
            a.href = url;
            a.download = fname;
            a.click();
            setTimeout(function () { URL.revokeObjectURL(url); }, 3000);

            onStatus('ok', '✓ 备份已导出：' + fname);
        }).catch(function (err) {
            onStatus('err', '✗ 备份失败：' + (err && err.message ? err.message : err));
        });
    }

    /* ══ 核心：导入恢复 ══ */
    function importBackup(file, onStatus) {
        if (!file) return;
        onStatus('loading', '正在读取备份文件…');
        var fr = new FileReader();
        fr.onload = function (e) {
            var payload;
            try { payload = JSON.parse(e.target.result); }
            catch (ex) { onStatus('err', '✗ 文件格式错误，无法解析'); return; }

            if (!payload || payload.version !== 1) {
                onStatus('err', '✗ 不支持此备份格式'); return;
            }

            onStatus('loading', '正在恢复数据…');

            /* 1. 恢复 localStorage */
            if (payload.ls) {
                Object.keys(payload.ls).forEach(function (k) {
                    localStorage.setItem(k, payload.ls[k]);
                });
            }

            /* 2. 恢复 IndexedDB */
            var writeJobs = [];
            if (payload.idb) {
                payload.idb.forEach(function (target) {
                    Object.keys(target.records).forEach(function (key) {
                        var val = target.records[key];
                        var writeVal;
                        if (val && val.__b64__) {
                            var blob = b64ToBlob(val.__b64__);
                            writeVal = val.__extra__
                                ? Object.assign({ blob: blob }, val.__extra__)
                                : blob;
                        } else {
                            writeVal = val;
                        }
                        writeJobs.push(writeIDB(target.db, target.store, key, writeVal));
                    });
                });
            }

            Promise.all(writeJobs).then(function () {
                onStatus('ok', '✓ 数据恢复成功！3 秒后自动刷新…');
                setTimeout(function () { location.reload(); }, 3000);
            }).catch(function (err) {
                onStatus('err', '✗ 恢复部分失败：' + (err && err.message ? err.message : err));
            });
        };
        fr.onerror = function () { onStatus('err', '✗ 文件读取失败'); };
        fr.readAsText(file);
    }

    /* ══ 核心：出厂重置 ══ */
    function factoryReset(onStatus) {
        onStatus('loading', '正在清除所有数据…');
        localStorage.clear();
        var dbNames = IDB_TARGETS.map(function (t) { return t.db; });
        var delJobs = dbNames.map(function (name) {
            return new Promise(function (resolve) {
                var req = indexedDB.deleteDatabase(name);
                req.onsuccess = resolve;
                req.onerror = resolve;
                req.onblocked = resolve;
            });
        });
        Promise.all(delJobs).then(function () {
            onStatus('ok', '✓ 已清除所有数据，3 秒后自动刷新…');
            setTimeout(function () { location.reload(); }, 3000);
        });
    }

    /* ══ 构建数据管理页 ══ */
    function buildDataPage(sub) {
        sub.innerHTML = [
            window._settingsSubTopbar('数据管理'),
            '<div class="s-scroll">',

            /* ── 备份数据 ── */
            '<div class="s-section">',
            '  <div class="s-section-title">备份数据</div>',
            '  <div class="dm-desc">将壁纸、应用图标、聊天记录、设置等所有数据打包导出为 .miniphone 文件。</div>',
            '  <button class="s-btn s-btn-primary" id="dmExportBtn">',
            '    <svg class="s-btn-icon" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
            '    导出备份文件',
            '  </button>',
            '</div>',

            /* ── 导入数据 ── */
            '<div class="s-section">',
            '  <div class="s-section-title">导入数据</div>',
            '  <div class="dm-desc">选择之前导出的 .miniphone 备份文件，导入后数据将自动恢复并刷新页面。</div>',
            '  <button class="s-btn s-btn-outline" id="dmImportBtn">',
            '    <svg class="s-btn-icon" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
            '    选择备份文件导入',
            '  </button>',
            '  <input type="file" id="dmImportFile" accept=".miniphone,application/json" style="display:none">',
            '</div>',

            /* ── 危险区域 ── */
            '<div class="s-section dm-danger-section">',
            '  <div class="s-section-title" style="color:var(--s-danger)">⚠ 危险区域</div>',
            '  <div class="dm-desc dm-danger-desc">清除所有数据将删除壁纸、图标、聊天记录、设置等全部内容，无法撤销，操作前请先备份！</div>',
            '  <button class="s-btn s-btn-danger" id="dmResetBtn">',
            '    <svg class="s-btn-icon" viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg>',
            '    清除所有数据（出厂设置）',
            '  </button>',
            '  <div id="dmConfirmWrap" class="dm-confirm-wrap" style="display:none">',
            '    <div class="dm-confirm-msg">⚠ 确认清除？此操作不可恢复！</div>',
            '    <div class="s-row">',
            '      <button class="s-btn s-btn-danger" id="dmConfirmYes">确认清除</button>',
            '      <button class="s-btn s-btn-outline" id="dmConfirmNo">取消</button>',
            '    </div>',
            '  </div>',
            '</div>',

            '<div id="dmStatus" class="s-test-result" style="margin:0 0 8px"></div>',
            '</div>',
        ].join('');

        function dmStatus(type, msg) {
            var el = sub.querySelector('#dmStatus');
            if (!el) return;
            el.className = 's-test-result ' + type;
            el.textContent = msg;
        }

        /* 导出 */
        sub.querySelector('#dmExportBtn').addEventListener('click', function () {
            exportBackup(dmStatus);
        });

        /* 导入 */
        sub.querySelector('#dmImportBtn').addEventListener('click', function () {
            sub.querySelector('#dmImportFile').value = '';
            sub.querySelector('#dmImportFile').click();
        });
        sub.querySelector('#dmImportFile').addEventListener('change', function () {
            var file = this.files[0];
            if (file) importBackup(file, dmStatus);
            this.value = '';
        });

        /* 重置：先弹确认 */
        sub.querySelector('#dmResetBtn').addEventListener('click', function () {
            sub.querySelector('#dmConfirmWrap').style.display = '';
        });
        sub.querySelector('#dmConfirmNo').addEventListener('click', function () {
            sub.querySelector('#dmConfirmWrap').style.display = 'none';
        });
        sub.querySelector('#dmConfirmYes').addEventListener('click', function () {
            factoryReset(dmStatus);
        });
    }

    function _pad(n) { return n < 10 ? '0' + n : '' + n; }

    /* ══ 挂载 ══ */
    window.Settings_buildDataPage = buildDataPage;

})();
