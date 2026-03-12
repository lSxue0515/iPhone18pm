(function () {
    'use strict';

    /* ════════════════════════════════════════════
       MiniPhone · HomeScreen Grid Engine
       参考 GIGI HomeScreen 开发指南网格公式
       ════════════════════════════════════════════ */

    // ── 1. 网格常量 ───────────────────────────────
    var GRID_COLUMNS = 4;   // 手机默认 4 列，平板可扩展 5
    var APP_ICON_SIZE = 64;  // 图标基准尺寸 px
    var GRID_GAP = 12;  // 网格间距 px
    var GRID_PADDING = 14;  // 网格左右边距 px
    var STATUS_BAR_H = 44;  // 状态栏高度 px
    var DOCK_H = 80;  // Dock 高度 px
    var PAGE_DOT_H = 24;  // 页面指示点高度 px
    var HOME_IND_H = 20;  // Home Indicator 高度 px

    // ── 2. 状态 ───────────────────────────────────
    var currentPage = 0;
    var totalPages = 2;
    var isDragging = false;
    var dragStartX = 0;
    var dragCurrentX = 0;
    var pageWidth = 0;
    var playerPlaying = false;
    var playerProgress = 0.35; // 0~1
    var playerTimer = null;

    // ── 3. DOM 引用 ───────────────────────────────
    var phoneFrame = document.getElementById('phoneFrame');
    var pagesTrack = document.getElementById('pagesTrack');
    var pageDots = document.querySelectorAll('.page-dots .dot');
    var statusTimeEl = document.getElementById('statusTime');
    var toastEl = document.getElementById('toast');
    var bootEl = document.getElementById('bootPlaceholder');

    /* ════════════════════════════════════════════
       § A  网格布局计算
          完全遵循 GIGI 开发指南第 2 节公式：
          ─ availableHeight → GRID_ROWS
          ─ layoutWidth     → CELL_SIZE / GRID_LEFT_OFFSET
       ════════════════════════════════════════════ */

    /**
     * 计算网格参数并注入 CSS 变量
     * @param {number} layoutWidth  — phone-frame 实际渲染宽度
     * @param {number} layoutHeight — phone-frame 实际渲染高度
     */
    function calculateGrid(layoutWidth, layoutHeight) {

        // ① 调整为 5 列（平板 ≥ 768px）
        var columns = layoutWidth >= 768 ? 5 : GRID_COLUMNS;

        // ② 可用内容宽度
        var contentWidth = layoutWidth - GRID_PADDING * 2;

        // ③ 单元格宽度 = min(APP_ICON_SIZE, maxCellWidth)
        //    保证小屏不溢出，大屏不被锁死 —— GIGI 公式
        var maxCellWidth = (contentWidth - (columns - 1) * GRID_GAP) / columns;
        var cellSize = Math.min(APP_ICON_SIZE, maxCellWidth);
        cellSize = Math.max(44, cellSize); // 最小 44px 触控尺寸

        // ④ 实际网格内容总宽
        var gridContentWidth = cellSize * columns + GRID_GAP * (columns - 1);

        // ⑤ 左偏移使网格水平居中 —— GIGI GRID_LEFT_OFFSET 公式
        var gridLeftOffset = (layoutWidth - gridContentWidth) / 2;

        // ⑥ 可用高度 → 推导行数 —— GIGI availableHeight 公式
        var safeTop = parseFloat(getComputedStyle(document.documentElement)
            .getPropertyValue('--sat') || '0') || 0;
        var safeBottom = parseFloat(getComputedStyle(document.documentElement)
            .getPropertyValue('--sab') || '0') || 0;
        var statusH = STATUS_BAR_H + safeTop;
        var dockH = DOCK_H + safeBottom;
        var availableHeight = layoutHeight - statusH - dockH - PAGE_DOT_H - HOME_IND_H - GRID_GAP * 2;
        var gridRows = Math.max(1, Math.floor(availableHeight / (cellSize + GRID_GAP)));

        // ⑦ 顶部网格偏移量（让网格垂直方向适当居中）
        var totalGridHeight = gridRows * cellSize + (gridRows - 1) * GRID_GAP;
        var gridTopOffset = Math.max(GRID_GAP, (availableHeight - totalGridHeight) / 2);

        // ⑧ 注入 CSS 变量
        var root = document.documentElement;
        root.style.setProperty('--grid-columns', columns);
        root.style.setProperty('--grid-rows', gridRows);
        root.style.setProperty('--cell-size', cellSize + 'px');
        root.style.setProperty('--grid-gap', GRID_GAP + 'px');
        root.style.setProperty('--grid-left-offset', gridLeftOffset + 'px');
        root.style.setProperty('--grid-top-offset', gridTopOffset + 'px');
        root.style.setProperty('--grid-content-width', gridContentWidth + 'px');
        root.style.setProperty('--status-bar-h', statusH + 'px');
        root.style.setProperty('--grid-content-width', gridContentWidth + 'px');
        root.style.setProperty('--status-bar-h', statusH + 'px');
        root.style.setProperty('--dock-h', dockH + 'px');

        // ⑨ 更新 pages-track 宽度
        pageWidth = layoutWidth;
        pagesTrack.style.width = (totalPages * 100) + '%';
        var pages = pagesTrack.querySelectorAll('.page');
        pages.forEach(function (p) {
            p.style.width = (100 / totalPages) + '%';
        });

        // ⑩ 刷新小组件 grid placement
        layoutWidgets(columns);

        return {
            columns: columns,
            rows: gridRows,
            cellSize: cellSize,
            gridGap: GRID_GAP,
            gridLeftOffset: gridLeftOffset,
            gridTopOffset: gridTopOffset
        };
    }

    /* ════════════════════════════════════════════
       § B  小组件/图标 Grid 占位
          GIGI 指南第 3 节：小组件先占位，图标后填充
          ─ [data-grid-x/y/w/h] → grid-column/row
          ─ 宽高公式：
              widgetWidth  = cellSize*gridW + gap*(gridW-1)
              widgetHeight = cellSize*gridH + gap*(gridH-1)
       ════════════════════════════════════════════ */

    /**
     * 把所有带 data-grid-* 属性的元素映射到 CSS Grid 位置
     * @param {number} columns — 当前列数
     */
    function layoutWidgets(columns) {
        var items = document.querySelectorAll('[data-grid-x]');
        items.forEach(function (el) {
            var gx = parseInt(el.getAttribute('data-grid-x'), 10) || 0;
            var gy = parseInt(el.getAttribute('data-grid-y'), 10) || 0;
            var gw = parseInt(el.getAttribute('data-grid-w'), 10) || 1;
            var gh = parseInt(el.getAttribute('data-grid-h'), 10) || 1;

            // CSS Grid 以 1 为基准
            el.style.gridColumn = (gx + 1) + ' / span ' + Math.min(gw, columns - gx);
            el.style.gridRow = (gy + 1) + ' / span ' + gh;
        });
    }

    /* ════════════════════════════════════════════
       § C  横向翻页手势
       ════════════════════════════════════════════ */

    function goToPage(index, animate) {
        if (index < 0) index = 0;
        if (index >= totalPages) index = totalPages - 1;
        currentPage = index;

        var offset = -(index * pageWidth);
        if (animate !== false) {
            pagesTrack.style.transition = 'transform 0.38s cubic-bezier(0.4,0,0.2,1)';
        } else {
            pagesTrack.style.transition = 'none';
        }
        pagesTrack.style.transform = 'translateX(' + offset + 'px)';
        updateDots();
    }

    function updateDots() {
        pageDots.forEach(function (dot, i) {
            dot.classList.toggle('active', i === currentPage);
        });
    }

    function bindPageSwipe() {
        var vp = document.getElementById('pagesViewport');

        vp.addEventListener('touchstart', function (e) {
            if (e.touches.length !== 1) return;
            isDragging = true;
            dragStartX = e.touches[0].clientX;
            dragCurrentX = dragStartX;
            pagesTrack.style.transition = 'none';
        }, { passive: true });

        vp.addEventListener('touchmove', function (e) {
            if (!isDragging) return;
            dragCurrentX = e.touches[0].clientX;
            var dx = dragCurrentX - dragStartX;
            var base = -(currentPage * pageWidth);
            pagesTrack.style.transform = 'translateX(' + (base + dx) + 'px)';
        }, { passive: true });

        vp.addEventListener('touchend', function () {
            if (!isDragging) return;
            isDragging = false;
            var dx = dragCurrentX - dragStartX;
            var threshold = pageWidth * 0.25;
            if (dx < -threshold) {
                goToPage(currentPage + 1);
            } else if (dx > threshold) {
                goToPage(currentPage - 1);
            } else {
                goToPage(currentPage); // 弹回
            }
        });

        // 点击页面指示点
        document.querySelectorAll('.page-dots .dot').forEach(function (dot) {
            dot.addEventListener('click', function () {
                var idx = parseInt(dot.getAttribute('data-page'), 10) || 0;
                goToPage(idx);
            });
        });
    }

    /* ════════════════════════════════════════════
       § D  状态栏时间
       ════════════════════════════════════════════ */

    function updateClock() {
        var now = new Date();
        var h = now.getHours().toString().padStart(2, '0');
        var m = now.getMinutes().toString().padStart(2, '0');
        if (statusTimeEl) statusTimeEl.textContent = h + ':' + m;
    }

    /* ════════════════════════════════════════════
       § E  迷你播放器
       ════════════════════════════════════════════ */

    function bindPlayer() {
        var btnPlay = document.getElementById('btnPlay');
        var btnPrev = document.getElementById('btnPrev');
        var btnNext = document.getElementById('btnNext');
        var barWrap = document.getElementById('playerBarWrap');

        if (btnPlay) {
            btnPlay.addEventListener('click', togglePlay);
        }
        if (btnPrev) {
            btnPrev.addEventListener('click', function () { showToast('上一首'); });
        }
        if (btnNext) {
            btnNext.addEventListener('click', function () { showToast('下一首'); });
        }
        if (barWrap) {
            barWrap.addEventListener('click', function (e) {
                var rect = barWrap.getBoundingClientRect();
                playerProgress = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                updatePlayerBar();
            });
        }
    }

    function togglePlay() {
        playerPlaying = !playerPlaying;
        var icon = document.getElementById('playIcon');
        if (!icon) return;
        if (playerPlaying) {
            // 播放图标 → 三角
            icon.innerHTML = '<polygon points="5 3 19 12 5 21 5 3"/>';
            startPlayerTick();
        } else {
            // 暂停图标 → 双竖线
            icon.innerHTML = '<line x1="10" y1="5" x2="10" y2="19"/><line x1="14" y1="5" x2="14" y2="19"/>';
            stopPlayerTick();
        }
    }

    function startPlayerTick() {
        stopPlayerTick();
        playerTimer = setInterval(function () {
            playerProgress = Math.min(1, playerProgress + 0.002);
            updatePlayerBar();
            if (playerProgress >= 1) {
                playerProgress = 0;
                togglePlay();
            }
        }, 200);
    }

    function stopPlayerTick() {
        if (playerTimer) {
            clearInterval(playerTimer);
            playerTimer = null;
        }
    }

    function updatePlayerBar() {
        var fill = document.getElementById('playerBarFill');
        var dot = document.getElementById('playerBarDot');
        if (fill) fill.style.width = (playerProgress * 100) + '%';
        if (dot) dot.style.left = (playerProgress * 100) + '%';
    }

    /* ════════════════════════════════════════════
       § F  倒计时天数
       ════════════════════════════════════════════ */

    function updateCountdown() {
        // 默认纪念日，可由用户覆盖（LocalStorage）
        var stored = localStorage.getItem('miniphone_anniversary');
        var dateStr = stored || '2026-02-03';
        try {
            var start = new Date(dateStr);
            var now = new Date();
            var diffMs = now - start;
            var days = Math.floor(diffMs / 86400000);
            var el = document.getElementById('cdDays');
            if (el) el.textContent = days >= 0 ? days : 0;
        } catch (e) { }
    }

    /* ════════════════════════════════════════════
       § G  头像点击上传
       ════════════════════════════════════════════ */

    var pendingAvatarTarget = null;

    function bindAvatarPickers() {
        var targets = [
            { id: 'duoAvatarL', key: 'mp_avatarDuoL' },
            { id: 'duoAvatarR', key: 'mp_avatarDuoR' },
            { id: 'bubbleAvatarL', key: 'mp_avatarBubL' },
            { id: 'bubbleAvatarR', key: 'mp_avatarBubR' },
        ];
        targets.forEach(function (t) {
            var el = document.getElementById(t.id);
            if (!el) return;
            // 恢复
            var saved = localStorage.getItem(t.key);
            if (saved) {
                el.innerHTML = '<img src="' + saved + '" alt="">';
            }
            el.addEventListener('click', function () {
                pendingAvatarTarget = { el: el, key: t.key };
                var fi = document.getElementById('fileInput');
                if (fi) fi.click();
            });
        });

        var fileInput = document.getElementById('fileInput');
        if (fileInput) {
            fileInput.addEventListener('change', function (e) {
                var file = e.target.files && e.target.files[0];
                if (!file || !pendingAvatarTarget) return;
                var reader = new FileReader();
                reader.onload = function (ev) {
                    var dataUrl = ev.target.result;
                    pendingAvatarTarget.el.innerHTML = '<img src="' + dataUrl + '" alt="">';
                    try { localStorage.setItem(pendingAvatarTarget.key, dataUrl); } catch (ex) { }
                    pendingAvatarTarget = null;
                };
                reader.readAsDataURL(file);
                fileInput.value = '';
            });
        }
    }

    /* ════════════════════════════════════════════
       § H  便签日期
       ════════════════════════════════════════════ */

    function updateNoteDate() {
        var el = document.getElementById('noteDate');
        if (!el) return;
        var now = new Date();
        el.textContent = (now.getMonth() + 1) + '月' + now.getDate() + '日';
    }

    /* ════════════════════════════════════════════
       § I  Toast 提示
       ════════════════════════════════════════════ */

    var toastTimer = null;

    function showToast(msg) {
        if (!toastEl) return;
        toastEl.textContent = msg;
        toastEl.classList.add('show');
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(function () {
            toastEl.classList.remove('show');
        }, 2000);
    }

    /* ════════════════════════════════════════════
       § J  contenteditable 持久化
       ════════════════════════════════════════════ */

    function bindContentEditables() {
        var editables = document.querySelectorAll('[contenteditable="true"]');
        editables.forEach(function (el) {
            var storageKey = 'mp_text_' + (el.id || el.className.split(' ')[0]);
            var saved = localStorage.getItem(storageKey);
            if (saved) el.textContent = saved;

            el.addEventListener('input', function () {
                try { localStorage.setItem(storageKey, el.textContent); } catch (e) { }
            });
        });
    }

    /* ════════════════════════════════════════════
       § K  ResizeObserver — 响应窗口/键盘变化
          对应 GIGI 指南第 6 节建议：
          用 ResizeObserver 替代 Dimensions 常量
       ════════════════════════════════════════════ */

    function bindResize() {
        function onResize() {
            var w = phoneFrame.offsetWidth || window.innerWidth;
            var h = phoneFrame.offsetHeight || window.innerHeight;
            document.documentElement.style.setProperty('--app-height', h + 'px');
            calculateGrid(w, h);
            goToPage(currentPage, false);
        }

        if (typeof ResizeObserver !== 'undefined') {
            var ro = new ResizeObserver(function () { onResize(); });
            ro.observe(phoneFrame);
        } else {
            window.addEventListener('resize', onResize);
            window.addEventListener('orientationchange', function () {
                setTimeout(onResize, 120);
            });
        }

        // 首次执行
        onResize();
    }

    /* ════════════════════════════════════════════
       § L  开机动画 — 移除遮罩
       ════════════════════════════════════════════ */

    function bootUp() {
        if (!bootEl) return;
        // 等待第一帧网格渲染完成再消除
        requestAnimationFrame(function () {
            requestAnimationFrame(function () {
                bootEl.style.transition = 'opacity 0.6s ease';
                bootEl.style.opacity = '0';
                bootEl.style.pointerEvents = 'none';
                setTimeout(function () {
                    if (bootEl && bootEl.parentNode) {
                        bootEl.parentNode.removeChild(bootEl);
                    }
                    var bs = document.getElementById('bootBlockStyle');
                    if (bs && bs.parentNode) bs.parentNode.removeChild(bs);
                }, 650);
            });
        });
    }

    /* ════════════════════════════════════════════
       § N  应用图标点击路由
          监听所有 [data-app-id] 的点击事件
          通过 appId 分发到对应 App 模块入口
          ── 新增 chat 接入，其余 App 保留 Toast 占位
       ════════════════════════════════════════════ */

    function bindAppIcons() {
        /* 事件委托：监听整个 phoneFrame，捕获所有图标单元格点击 */
        phoneFrame.addEventListener('click', function (e) {
            /* 向上找最近的 [data-app-id] 容器 */
            var cell = e.target.closest('[data-app-id]');
            if (!cell) return;

            /* 如果点击来自 contenteditable 等可编辑区域，忽略 */
            if (e.target.isContentEditable) return;

            var appId = cell.getAttribute('data-app-id');
            _routeApp(appId);
        });
    }

    /**
     * App 路由分发
     * @param {string} appId — 与 HTML data-app-id 一致
     */
    function _routeApp(appId) {
        switch (appId) {

            /* ── Chat：调用 chat.js 主入口 ── */
            case 'chat':
                if (typeof window.Chat_open === 'function') {
                    window.Chat_open();
                } else {
                    showToast('Chat 加载中，请稍候');
                }
                break;

            /* ── 设置：已有 settings.js 处理，此处保持兼容触发 ── */
            case 'settings':
                /* settings.js 自行监听了图标点击，此处不重复触发 */
                break;

            /* ── 其余 App 占位 Toast ── */
            case 'novel':
                showToast('柿子小说 · 即将上线');
                break;
            case 'worldbook':
                showToast('世界书 · 即将上线');
                break;
            case 'mood':
                showToast('心绪回响 · 即将上线');
                break;
            case 'theater':
                showToast('线下剧场 · 即将上线');
                break;
            case 'music':
                showToast('音乐 · 即将上线');
                break;

            default:
                /* 未知 appId 不做任何处理 */
                break;
        }
    }

    /* ════════════════════════════════════════════
       § M  初始化入口
       ════════════════════════════════════════════ */

    function init() {
        // 时钟
        updateClock();
        setInterval(updateClock, 10000);

        // 倒计时
        updateCountdown();

        // 便签日期
        updateNoteDate();

        // contenteditable 持久化
        bindContentEditables();

        // 头像上传
        bindAvatarPickers();

        // 翻页手势
        bindPageSwipe();

        // 播放器
        bindPlayer();

        // 响应式网格（首次调用 + 监听变化）
        bindResize();

        // ── 新增：应用图标点击路由 ──
        bindAppIcons();

        // 开机遮罩移除
        bootUp();
    }

    // DOM 就绪后启动
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    // 全局工具（供 HTML inline 使用）
    window.showToast = showToast;

})();
