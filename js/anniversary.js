/**
 * anniversary.js
 * 纪念日 / 倒数日 内置设置页
 * 挂载于 #anniversaryPanel（.ann-panel），点击 #widgetCountdown 打开
 *
 * 图片存储：IndexedDB（annImageDB / annImgStore）
 *   - 无容量限制，原始 Blob 存储，不降质，不压缩
 *   - 与 localStorage 及页面其他渲染完全隔离
 * 图片位置：localStorage ann_pos_y（0~100，上→下）
 */
(function () {
    'use strict';

    /* ── localStorage 存储 key（纯文本配置，不含图片） ── */
    var SK = {
        mode: 'ann_mode',
        date: 'ann_date',
        title: 'ann_title',
        color: 'ann_color',
        posY: 'ann_pos_y',   // ★ 图片垂直位置 0~100，默认50
    };

    function get(k) { return localStorage.getItem(k); }
    function set(k, v) { localStorage.setItem(k, v); }

    /* ════════════════════════════════════════════
       ★ IndexedDB 图片存储层
       ════════════════════════════════════════════ */
    var ANN_DB_NAME = 'annImageDB';
    var ANN_DB_VERSION = 1;
    var ANN_STORE = 'annImgStore';
    var _annDB = null;
    var _imgObjectURL = null;

    function openAnnDB() {
        return new Promise(function (resolve, reject) {
            if (_annDB) { resolve(_annDB); return; }
            var req = indexedDB.open(ANN_DB_NAME, ANN_DB_VERSION);
            req.onupgradeneeded = function (e) {
                e.target.result.createObjectStore(ANN_STORE);
            };
            req.onsuccess = function (e) {
                _annDB = e.target.result;
                resolve(_annDB);
            };
            req.onerror = function (e) { reject(e.target.error); };
        });
    }

    function saveImageBlob(blob) {
        return openAnnDB().then(function (db) {
            return new Promise(function (resolve, reject) {
                var tx = db.transaction(ANN_STORE, 'readwrite');
                var req = tx.objectStore(ANN_STORE).put(blob, 'bgImage');
                req.onsuccess = function () { resolve(); };
                req.onerror = function (e) { reject(e.target.error); };
            });
        });
    }

    function loadImageBlob() {
        return openAnnDB().then(function (db) {
            return new Promise(function (resolve, reject) {
                var tx = db.transaction(ANN_STORE, 'readonly');
                var req = tx.objectStore(ANN_STORE).get('bgImage');
                req.onsuccess = function (e) { resolve(e.target.result || null); };
                req.onerror = function (e) { reject(e.target.error); };
            });
        });
    }

    function deleteImageBlob() {
        return openAnnDB().then(function (db) {
            return new Promise(function (resolve, reject) {
                var tx = db.transaction(ANN_STORE, 'readwrite');
                var req = tx.objectStore(ANN_STORE).delete('bgImage');
                req.onsuccess = function () { resolve(); };
                req.onerror = function (e) { reject(e.target.error); };
            });
        });
    }

    function revokeOldURL() {
        if (_imgObjectURL) {
            URL.revokeObjectURL(_imgObjectURL);
            _imgObjectURL = null;
        }
    }

    /* ── 主入口：渲染面板 ── */
    function openPanel() {
        var panel = document.getElementById('anniversaryPanel');
        if (!panel) return;
        panel.innerHTML = buildHTML();
        panel.style.display = 'flex';
        bindEvents(panel);
        renderPreview(panel);
    }

    /* ── 构建面板 HTML ── */
    function buildHTML() {
        var mode = get(SK.mode) || 'anniversary';
        var date = get(SK.date) || '';
        var title = get(SK.title) || '恋爱纪念日';
        var color = get(SK.color) || '#7c5cbf';
        var posY = get(SK.posY) !== null ? parseInt(get(SK.posY), 10) : 50;

        return [
            '<div class="ann-sheet">',

            /* 标题栏 */
            '  <div class="ann-header">',
            '    <span class="ann-title-text">纪念日设置</span>',
            '    <button class="ann-close" id="annClose">✕</button>',
            '  </div>',

            /* 板块1：模式选择 */
            '  <div class="ann-block">',
            '    <div class="ann-block-title">计算模式</div>',
            '    <div class="ann-mode-row">',
            '      <label class="ann-mode-btn ' + (mode === 'anniversary' ? 'active' : '') + '">',
            '        <input type="radio" name="annMode" value="anniversary" ' + (mode === 'anniversary' ? 'checked' : '') + '>',
            '        <span>纪念日</span>',
            '        <small>从该日起已过天数</small>',
            '      </label>',
            '      <label class="ann-mode-btn ' + (mode === 'countdown' ? 'active' : '') + '">',
            '        <input type="radio" name="annMode" value="countdown" ' + (mode === 'countdown' ? 'checked' : '') + '>',
            '        <span>倒数日</span>',
            '        <small>距该日还剩天数</small>',
            '      </label>',
            '    </div>',
            '  </div>',

            /* 板块2：日期选择 */
            '  <div class="ann-block">',
            '    <div class="ann-block-title">选择日期</div>',
            '    <input class="ann-input" type="date" id="annDateInput" value="' + date + '">',
            '    <input class="ann-input" type="text" id="annTitleInput" value="' + title + '" placeholder="显示标题，如：恋爱纪念日">',
            '  </div>',

            /* 板块3：背景图选择 + 预览 */
            '  <div class="ann-block">',
            '    <div class="ann-block-title">纪念日背景图片</div>',
            '    <div class="ann-img-row">',
            /* ★ 预览区：有图时显示"调整位置"提示，点击展开滑块 */
            '      <div class="ann-img-preview" id="annImgPreview" title="点击调整图片上下位置">',
            '        <span class="ann-img-empty" id="annImgEmpty">暂无图片</span>',
            '        <img id="annImgThumb" style="display:none">',
            '        <span class="ann-img-edit-hint" id="annImgEditHint" style="display:none">调整位置</span>',
            '      </div>',
            '      <button class="ann-btn-outline" id="annPickImg">选择图片</button>',
            '      <input type="file" id="annFileInput" accept="image/*" style="display:none">',
            '    </div>',
            '  </div>',

            /* ★ 板块3.5：图片位置编辑器（点击预览区后展开） */
            '  <div class="ann-block ann-pos-block" id="annPosBlock" style="display:none">',
            '    <div class="ann-block-title">图片显示位置（上下）</div>',
            '    <div class="ann-pos-row">',
            '      <span class="ann-pos-label">上</span>',
            '      <input type="range" id="annPosSlider" class="ann-pos-slider"',
            '        min="0" max="100" step="1" value="' + posY + '">',
            '      <span class="ann-pos-label">下</span>',
            '    </div>',
            /* 位置实时预览条：用当前图片充满，background-position-y 实时变化 */
            '    <div class="ann-pos-preview-wrap">',
            '      <div class="ann-pos-preview-img" id="annPosPreviewImg"',
            '        style="background-position: center ' + posY + '%;">',
            '      </div>',
            '      <span class="ann-pos-tip">拖动滑块预览，点击收起</span>',
            '    </div>',
            '  </div>',

            /* 板块4：文字颜色 */
            '  <div class="ann-block">',
            '    <div class="ann-block-title">显示文字颜色</div>',
            '    <div class="ann-color-row">',
            '      <input type="color" id="annColorPicker" value="' + color + '" class="ann-color-input">',
            '      <span class="ann-color-preview" id="annColorPreview" style="color:' + color + '">Aa 示例文字</span>',
            '    </div>',
            '  </div>',

            /* 板块5：清除 + 保存 */
            '  <div class="ann-block ann-block-actions">',
            '    <button class="ann-btn-danger" id="annClear">清除所有设置</button>',
            '    <button class="ann-btn-primary" id="annSave">保存</button>',
            '  </div>',

            '</div>'
        ].join('\n');
    }

    /* ── 绑定事件 ── */
    function bindEvents(panel) {

        /* 关闭 */
        panel.querySelector('#annClose').addEventListener('click', function () {
            closePanel(panel);
        });
        panel.addEventListener('click', function (e) {
            if (e.target === panel) closePanel(panel);
        });

        /* 模式切换 */
        panel.querySelectorAll('input[name="annMode"]').forEach(function (radio) {
            radio.addEventListener('change', function () {
                panel.querySelectorAll('.ann-mode-btn').forEach(function (btn) {
                    btn.classList.remove('active');
                });
                radio.closest('.ann-mode-btn').classList.add('active');
            });
        });

        /* 图片选择 */
        panel.querySelector('#annPickImg').addEventListener('click', function () {
            panel.querySelector('#annFileInput').click();
        });
        panel.querySelector('#annFileInput').addEventListener('change', function (e) {
            var file = e.target.files[0];
            if (!file) return;
            saveImageBlob(file).then(function () {
                renderPreview(panel);
            }).catch(function (err) {
                alert('图片保存失败：' + (err && err.message ? err.message : err));
            });
        });

        /* ★ 点击预览区 → 切换位置编辑器显示 */
        var previewEl = panel.querySelector('#annImgPreview');
        var posBlock = panel.querySelector('#annPosBlock');
        var posSlider = panel.querySelector('#annPosSlider');
        var posPreview = panel.querySelector('#annPosPreviewImg');

        previewEl.addEventListener('click', function () {
            /* 仅有图时才展开 */
            var thumb = panel.querySelector('#annImgThumb');
            if (!thumb || thumb.style.display === 'none') return;

            var isOpen = posBlock.style.display !== 'none';
            if (isOpen) {
                /* 收起：保存当前滑块值到 localStorage */
                set(SK.posY, posSlider.value);
                posBlock.style.display = 'none';
                previewEl.classList.remove('ann-preview-active');
            } else {
                /* 展开：把当前图片设为位置预览背景 */
                if (_imgObjectURL) {
                    posPreview.style.backgroundImage = 'url(' + _imgObjectURL + ')';
                }
                var savedY = get(SK.posY) !== null ? parseInt(get(SK.posY), 10) : 50;
                posSlider.value = savedY;
                posPreview.style.backgroundPositionY = savedY + '%';
                posBlock.style.display = 'flex';
                previewEl.classList.add('ann-preview-active');
                /* 滚动到可见 */
                setTimeout(function () {
                    posBlock.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }, 60);
            }
        });

        /* ★ 滑块实时改变预览位置 */
        posSlider.addEventListener('input', function () {
            var y = posSlider.value;
            posPreview.style.backgroundPositionY = y + '%';
            /* 同步实时更新 Widget（仅更新 position，不重新读 DB） */
            var widget = document.getElementById('widgetCountdown');
            if (widget && widget.style.backgroundImage) {
                widget.style.backgroundPositionY = y + '%';
            }
        });

        /* 颜色预览 */
        panel.querySelector('#annColorPicker').addEventListener('input', function (e) {
            panel.querySelector('#annColorPreview').style.color = e.target.value;
        });

        /* 清除 */
        panel.querySelector('#annClear').addEventListener('click', function () {
            if (!confirm('确认清除所有纪念日设置？')) return;
            Object.values(SK).forEach(function (k) { localStorage.removeItem(k); });
            deleteImageBlob().finally(function () {
                revokeOldURL();
                updateWidget();
                closePanel(panel);
            });
        });

        /* 保存 */
        panel.querySelector('#annSave').addEventListener('click', function () {
            var mode = (panel.querySelector('input[name="annMode"]:checked') || {}).value || 'anniversary';
            var date = panel.querySelector('#annDateInput').value;
            var title = panel.querySelector('#annTitleInput').value.trim() || '纪念日';
            var color = panel.querySelector('#annColorPicker').value;
            /* ★ 同时保存位置（无论编辑器是否展开） */
            var posY = posSlider ? posSlider.value : (get(SK.posY) || '50');
            set(SK.mode, mode);
            set(SK.date, date);
            set(SK.title, title);
            set(SK.color, color);
            set(SK.posY, posY);
            updateWidget();
            closePanel(panel);
        });
    }

    /* ★ 渲染图片预览 — IndexedDB 读 Blob → ObjectURL */
    function renderPreview(panel) {
        var thumb = panel ? panel.querySelector('#annImgThumb') : null;
        var empty = panel ? panel.querySelector('#annImgEmpty') : null;
        var hint = panel ? panel.querySelector('#annImgEditHint') : null;
        var posBlock = panel ? panel.querySelector('#annPosBlock') : null;
        var posPreview = panel ? panel.querySelector('#annPosPreviewImg') : null;

        loadImageBlob().then(function (blob) {
            if (blob && thumb) {
                revokeOldURL();
                _imgObjectURL = URL.createObjectURL(blob);
                thumb.src = _imgObjectURL;
                thumb.style.display = 'block';
                if (empty) empty.style.display = 'none';
                if (hint) hint.style.display = 'flex';
                /* 如果位置编辑器已展开，同步更新预览背景 */
                if (posBlock && posBlock.style.display !== 'none' && posPreview) {
                    posPreview.style.backgroundImage = 'url(' + _imgObjectURL + ')';
                }
            } else {
                if (thumb) thumb.style.display = 'none';
                if (empty) empty.style.display = 'block';
                if (hint) hint.style.display = 'none';
                if (posBlock) posBlock.style.display = 'none';
            }
        }).catch(function () {
            if (thumb) thumb.style.display = 'none';
            if (empty) empty.style.display = 'block';
            if (hint) hint.style.display = 'none';
        });
    }

    /* ── 关闭面板 ── */
    function closePanel(panel) {
        panel.style.animation = 'annPanelOut 0.22s ease forwards';
        setTimeout(function () {
            panel.style.display = 'none';
            panel.style.animation = '';
        }, 220);
    }

    /* ── 更新主屏幕Widget显示 ── */
    function updateWidget() {
        var mode = get(SK.mode) || 'anniversary';
        var date = get(SK.date);
        var title = get(SK.title) || '恋爱纪念日';
        var color = get(SK.color) || null;
        var posY = get(SK.posY) !== null ? get(SK.posY) : '50';

        var cdDays = document.getElementById('cdDays');
        var cdLabel = document.getElementById('cdLabel');
        var cdUnit = document.getElementById('cdUnit');
        var cdTitle = document.getElementById('cdTitle');
        var cdDeco = document.getElementById('cdDeco');
        var widget = document.getElementById('widgetCountdown');

        if (color && cdDays) cdDays.style.color = color;
        if (color && cdLabel) cdLabel.style.color = color;
        if (color && cdTitle) cdTitle.style.color = color;

        /* ★ 背景图 + 位置 */
        if (widget) {
            loadImageBlob().then(function (blob) {
                if (blob) {
                    revokeOldURL();
                    _imgObjectURL = URL.createObjectURL(blob);
                    widget.style.backgroundImage = 'url(' + _imgObjectURL + ')';
                    widget.style.backgroundSize = 'cover';
                    widget.style.backgroundPositionX = 'center';
                    widget.style.backgroundPositionY = posY + '%';   // ★ 应用保存的位置
                    widget.style.borderRadius = '20px';
                } else {
                    widget.style.backgroundImage = '';
                }
            }).catch(function () {
                widget.style.backgroundImage = '';
            });
        }

        if (!date) {
            if (cdDays) cdDays.textContent = '—';
            if (cdTitle) cdTitle.textContent = title;
            return;
        }

        var now = new Date();
        var target = new Date(date);
        now.setHours(0, 0, 0, 0);
        target.setHours(0, 0, 0, 0);
        var diff = Math.round((now - target) / 86400000);

        if (mode === 'anniversary') {
            if (cdLabel) cdLabel.textContent = '已在一起';
            if (cdUnit) cdUnit.textContent = '天';
            if (cdDays) cdDays.textContent = diff >= 0 ? diff : 0;
            if (cdDeco) cdDeco.textContent = '♡';
        } else {
            var remain = Math.round((target - now) / 86400000);
            if (cdLabel) cdLabel.textContent = '距离';
            if (cdUnit) cdUnit.textContent = '天';
            if (cdDays) cdDays.textContent = remain >= 0 ? remain : 0;
            if (cdDeco) cdDeco.textContent = '';
        }
        if (cdTitle) cdTitle.textContent = title;
    }

    /* ── 初始化 ── */
    function init() {
        var trigger = document.getElementById('widgetCountdown');
        if (trigger) {
            trigger.addEventListener('click', function () {
                openPanel();
            });
        }
        updateWidget();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

})();
