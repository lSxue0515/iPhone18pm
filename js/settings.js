/**
 * settings.js  v2 — 修复版
 */
(function () {
    'use strict';

    var MENUS = [
        {
            id: 'api', label: 'API 设置', desc: '配置语言模型接口与预设', iconClass: 's-icon-api',
            iconSVG: '<path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/>'
        },
        {
            id: 'voice', label: '语音设置', desc: 'MiniMax TTS 语音合成配置', iconClass: 's-icon-voice',
            iconSVG: '<path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/>'
        },
        {
            id: 'wallpaper', label: '壁纸设置', desc: '更换主屏幕壁纸', iconClass: 's-icon-wallpaper',
            iconSVG: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>'
        },
        {
            id: 'appicon', label: '应用图标设置', desc: '自定义桌面图标外观', iconClass: 's-icon-appicon',
            iconSVG: '<rect x="2" y="2" width="9" height="9" rx="2"/><rect x="13" y="2" width="9" height="9" rx="2"/><rect x="2" y="13" width="9" height="9" rx="2"/><rect x="13" y="13" width="9" height="9" rx="2"/>'
        },
        {
            id: 'font', label: '字体设置', desc: '调整界面字体与大小', iconClass: 's-icon-font',
            iconSVG: '<polyline points="4 7 4 4 20 4 20 7"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/>'
        },
        {
            id: 'ringtone', label: '铃声设置', desc: '设置通知与来电铃声', iconClass: 's-icon-ringtone',
            iconSVG: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>'
        },
        {
            id: 'data', label: '数据管理', desc: '清除缓存、导入导出数据', iconClass: 's-icon-data',
            iconSVG: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>'
        },
    ];

    /* ── 渲染主面板 ── */
    function buildMainHTML() {
        var items = MENUS.map(function (m) {
            return [
                '<div class="s-menu-card-single">',          // ← 每项独立卡片
                '  <div class="s-menu-item" data-menu="' + m.id + '">',
                '    <div class="s-menu-icon">',              // ← 去掉彩色 class
                '      <svg viewBox="0 0 24 24">' + m.iconSVG + '</svg>',
                '    </div>',
                '    <div class="s-menu-text">',
                '      <div class="s-menu-label">' + m.label + '</div>',
                '      <div class="s-menu-desc">' + m.desc + '</div>',
                '    </div>',
                '    <span class="s-menu-arrow">›</span>',
                '  </div>',
                '</div>',
            ].join('');
        }).join('');

        return [
            '<div class="s-topbar">',
            '  <span class="s-topbar-title">设置</span>',
            '  <button class="s-topbar-close" id="sMainClose">',
            '    <svg viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
            '  </button>',
            '</div>',
            '<div class="s-scroll">',
            items,
            '</div>',
        ].join('');
    }

    /* ── 打开主面板 ── */
    function openSettings() {
        var panel = document.getElementById('settingsPanel');
        if (!panel) {
            /* 找不到就自己创建并插入 phoneFrame */
            panel = document.createElement('div');
            panel.id = 'settingsPanel';
            var frame = document.getElementById('phoneFrame');
            if (frame) frame.appendChild(panel);
            else document.body.appendChild(panel);
        }
        panel.innerHTML = buildMainHTML();
        panel.style.display = 'flex';
        panel.style.animation = 'none';
        void panel.offsetWidth;
        panel.style.animation = 'sPanelIn 0.28s cubic-bezier(.4,0,.2,1) forwards';

        panel.querySelector('#sMainClose').addEventListener('click', function () {
            closePanel(panel, function () { panel.style.display = 'none'; });
        });
        panel.querySelector('.s-scroll').addEventListener('click', function (e) {
            var item = e.target.closest('.s-menu-item');
            if (!item) return;
            openSubPage(item.dataset.menu);
        });
    }

    /* ── 打开子页面 ── */
    function openSubPage(id) {
        var sub = document.getElementById('settingsSubPanel');
        if (!sub) {
            sub = document.createElement('div');
            sub.id = 'settingsSubPanel';
            var frame = document.getElementById('phoneFrame');
            if (frame) frame.appendChild(sub);
            else document.body.appendChild(sub);
        }

        var builders = {
            api: window.Settings_buildApiPage,
            voice: window.Settings_buildVoicePage,
            wallpaper: window.Settings_buildWallpaperPage,
            appicon: window.Settings_buildAppiconPage,
            font: window.Settings_buildFontPage,
            ringtone: window.Settings_buildRingtonePage,
            data: window.Settings_buildDataPage,
        };
        var builder = builders[id];
        if (!builder) return;

        /* 先写内容，再绑返回按钮（innerHTML 已就绪） */
        builder(sub);

        sub.style.display = 'flex';
        sub.style.animation = 'none';
        void sub.offsetWidth;
        sub.style.animation = 'sPanelIn 0.26s cubic-bezier(.4,0,.2,1) forwards';

        /* 统一绑定返回按钮 */
        var backBtn = sub.querySelector('#sSubBack');
        if (backBtn) {
            backBtn.addEventListener('click', function () {
                closePanel(sub, function () { sub.style.display = 'none'; });
            });
        }
    }

    /* ── 占位子页 ── */
    function buildPlaceholderPage(title, msg, sub) {
        sub.innerHTML = [
            subTopbar(title),
            '<div class="s-placeholder-page">',
            '  <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
            '  <p>' + msg + '</p>',
            '</div>',
        ].join('');
    }

    /* ── 子页顶栏（供子模块复用） ── */
    function subTopbar(title) {
        return [
            '<div class="s-topbar">',
            '  <button class="s-topbar-back" id="sSubBack">',
            '    <svg viewBox="0 0 24 24"><polyline points="15 18 9 12 15 6"/></svg>',
            '    返回',
            '  </button>',
            '  <span class="s-topbar-title">' + title + '</span>',
            '  <span style="width:52px"></span>',
            '</div>',
        ].join('');
    }
    window._settingsSubTopbar = subTopbar;

    /* ── 关闭动画 ── */
    function closePanel(el, cb) {
        el.style.animation = 'sPanelOut 0.22s ease forwards';
        setTimeout(function () { el.style.animation = ''; if (cb) cb(); }, 230);
    }

    /* ── ★ 核心修复：直接绑定到图标元素，不依赖冒泡 ── */
    function bindSettingsIcon() {
        var cells = document.querySelectorAll('[data-app-id="settings"]');
        cells.forEach(function (cell) {
            if (cell._settingsBound) return;
            cell._settingsBound = true;
            cell.addEventListener('click', function (e) {
                e.stopPropagation();
                openSettings();
            });
        });
    }

    function init() {
        bindSettingsIcon();
        /* 若 homescreen.js 动态注入图标，用 MutationObserver 兜底 */
        var obs = new MutationObserver(function () { bindSettingsIcon(); });
        obs.observe(document.body, { childList: true, subtree: true });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

})();

