/**
 * font.settings.js
 * 字体设置子页面
 * 存储：localStorage
 * 作用范围：仅 .app-name（应用图标下方文字）字体颜色与自定义字体
 */
(function () {
    'use strict';

    var LS_KEY_FONT = 'miniphone_font_url';
    var LS_KEY_COLOR = 'miniphone_appname_color';
    var _fontFaceEl = null;   // <style> 注入自定义 @font-face
    var _fontColorEl = null;   // <style> 注入 .app-name 颜色

    /* ══ 恢复持久化样式 ══ */
    function restoreFontSettings() {
        var savedUrl = localStorage.getItem(LS_KEY_FONT) || '';
        var savedColor = localStorage.getItem(LS_KEY_COLOR) || '';
        if (savedUrl) _applyFontURL(savedUrl);
        if (savedColor) _applyNameColor(savedColor);
    }

    /* ══ 应用字体 URL ══ */
    function _applyFontURL(url) {
        if (!url) return;
        if (!_fontFaceEl) {
            _fontFaceEl = document.createElement('style');
            _fontFaceEl.id = 'miniphone-custom-font';
            document.head.appendChild(_fontFaceEl);
        }
        _fontFaceEl.textContent = [
            '@font-face {',
            '  font-family: "MiniPhoneCustomFont";',
            '  src: url("' + url.replace(/"/g, '\\"') + '") format("truetype");',
            '  font-display: swap;',
            '}',
            /* 只作用于应用图标名称 */
            '.app-name { font-family: "MiniPhoneCustomFont", -apple-system, sans-serif !important; }',
        ].join('\n');
    }

    /* ══ 清除自定义字体 ══ */
    function _clearFontURL() {
        if (_fontFaceEl) { _fontFaceEl.textContent = ''; }
        localStorage.removeItem(LS_KEY_FONT);
    }

    /* ══ 应用图标名称颜色 ══ */
    function _applyNameColor(color) {
        if (!_fontColorEl) {
            _fontColorEl = document.createElement('style');
            _fontColorEl.id = 'miniphone-appname-color';
            document.head.appendChild(_fontColorEl);
        }
        _fontColorEl.textContent = '.app-name { color: ' + color + ' !important; }';
    }

    /* ══ 构建字体设置页 ══ */
    function buildFontPage(sub) {
        var curUrl = localStorage.getItem(LS_KEY_FONT) || '';
        var curColor = localStorage.getItem(LS_KEY_COLOR) || '#141826';

        sub.innerHTML = [
            window._settingsSubTopbar('字体设置'),
            '<div class="s-scroll">',

            /* ── Section 1：字体样式 ── */
            '<div class="s-section">',
            '  <div class="s-section-title">字体样式</div>',

            '  <label class="s-label">TTF 字体 URL（支持在线或 data: 地址）</label>',
            '  <input class="s-input" id="ftUrlInput" type="url" placeholder="https://example.com/font.ttf"',
            '    value="' + _escHtml(curUrl) + '">',

            '  <div class="s-row" style="margin-top:4px">',
            '    <button class="s-btn s-btn-primary" id="ftApplyBtn">',
            '      <svg class="s-btn-icon" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>',
            '      应用字体',
            '    </button>',
            '    <button class="s-btn s-btn-outline" id="ftClearBtn">',
            '      <svg class="s-btn-icon" viewBox="0 0 24 24"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 .49-3.5"/></svg>',
            '      恢复默认',
            '    </button>',
            '  </div>',
            '</div>',

            /* ── Section 2：字体预览 ── */
            '<div class="s-section">',
            '  <div class="s-section-title">字体预览</div>',
            '  <div class="ft-preview-wrap">',
            '    <div class="ft-preview-row" id="ftPreviewRow">',
            '      <div class="ft-preview-icon">',
            '        <div class="ft-icon-box"><svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg></div>',
            '        <span class="ft-preview-name" id="ftPreviewName">应用名称</span>',
            '      </div>',
            '      <div class="ft-preview-icon">',
            '        <div class="ft-icon-box"><svg viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg></div>',
            '        <span class="ft-preview-name" id="ftPreviewName2">聊天</span>',
            '      </div>',
            '      <div class="ft-preview-icon">',
            '        <div class="ft-icon-box"><svg viewBox="0 0 24 24"><path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22"/></svg></div>',
            '        <span class="ft-preview-name" id="ftPreviewName3">设置</span>',
            '      </div>',
            '    </div>',
            '    <div class="ft-preview-sample">',
            '      <span id="ftSampleText">AaBbCc 中文字体预览 123</span>',
            '    </div>',
            '  </div>',
            '</div>',

            /* ── Section 3：图标名称颜色 ── */
            '<div class="s-section">',
            '  <div class="s-section-title">图标名称颜色</div>',
            '  <label class="s-label">仅更换应用图标下方文字颜色</label>',
            '  <div class="ft-color-row">',
            '    <input type="color" class="ft-color-picker" id="ftColorPicker" value="' + _escHtml(curColor) + '">',
            '    <input class="s-input ft-color-hex" id="ftColorHex" type="text" maxlength="9" placeholder="#141826" value="' + _escHtml(curColor) + '">',
            '    <button class="s-btn s-btn-primary ft-color-apply-btn" id="ftColorApplyBtn">应用</button>',
            '  </div>',
            '  <div class="ft-color-presets">',
            '    <button class="ft-preset-color" data-color="#141826" style="background:#141826" title="深黑"></button>',
            '    <button class="ft-preset-color" data-color="#ffffff" style="background:#ffffff" title="纯白"></button>',
            '    <button class="ft-preset-color" data-color="#3a3a3c" style="background:#3a3a3c" title="深灰"></button>',
            '    <button class="ft-preset-color" data-color="#8e8e93" style="background:#8e8e93" title="中灰"></button>',
            '    <button class="ft-preset-color" data-color="#7c5cbf" style="background:#7c5cbf" title="紫"></button>',
            '    <button class="ft-preset-color" data-color="#e8b4b8" style="background:#e8b4b8" title="粉"></button>',
            '    <button class="ft-preset-color" data-color="#a8d8ea" style="background:#a8d8ea" title="蓝"></button>',
            '    <button class="ft-preset-color" data-color="#b5ead7" style="background:#b5ead7" title="绿"></button>',
            '  </div>',
            '  <button class="s-btn s-btn-outline" id="ftColorResetBtn" style="margin-top:4px">',
            '    <svg class="s-btn-icon" viewBox="0 0 24 24"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 .49-3.5"/></svg>',
            '    恢复默认颜色',
            '  </button>',
            '</div>',

            '<div id="ftStatus" class="s-test-result" style="margin:0 0 8px"></div>',
            '</div>', /* /s-scroll */
        ].join('');

        /* ── 初始化预览字体 ── */
        _refreshPreview(sub, curUrl, curColor);

        /* ── 应用字体按钮 ── */
        sub.querySelector('#ftApplyBtn').addEventListener('click', function () {
            var url = sub.querySelector('#ftUrlInput').value.trim();
            if (!url) { _ftStatus(sub, 'err', '请输入有效的 TTF 字体 URL'); return; }
            _ftStatus(sub, 'loading', '正在加载字体…');
            _applyFontURL(url);
            localStorage.setItem(LS_KEY_FONT, url);
            _refreshPreview(sub, url, sub.querySelector('#ftColorPicker').value);
            setTimeout(function () { _ftStatus(sub, 'ok', '✓ 字体已应用'); }, 600);
        });

        /* ── 恢复默认字体 ── */
        sub.querySelector('#ftClearBtn').addEventListener('click', function () {
            sub.querySelector('#ftUrlInput').value = '';
            _clearFontURL();
            _refreshPreview(sub, '', sub.querySelector('#ftColorPicker').value);
            _ftStatus(sub, 'ok', '✓ 已恢复默认字体');
        });

        /* ── 颜色选择器同步 hex 输入框 ── */
        sub.querySelector('#ftColorPicker').addEventListener('input', function () {
            sub.querySelector('#ftColorHex').value = this.value;
        });
        sub.querySelector('#ftColorHex').addEventListener('input', function () {
            var v = this.value;
            if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(v)) {
                sub.querySelector('#ftColorPicker').value = v.substring(0, 7);
            }
        });

        /* ── 预设颜色块 ── */
        sub.querySelectorAll('.ft-preset-color').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var c = this.dataset.color;
                sub.querySelector('#ftColorPicker').value = c;
                sub.querySelector('#ftColorHex').value = c;
            });
        });

        /* ── 应用颜色 ── */
        sub.querySelector('#ftColorApplyBtn').addEventListener('click', function () {
            var hexInput = sub.querySelector('#ftColorHex').value.trim();
            var pickerVal = sub.querySelector('#ftColorPicker').value;
            var color = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(hexInput)
                ? hexInput : pickerVal;
            _applyNameColor(color);
            localStorage.setItem(LS_KEY_COLOR, color);
            _refreshPreview(sub, sub.querySelector('#ftUrlInput').value.trim(), color);
            _ftStatus(sub, 'ok', '✓ 图标名称颜色已更新');
        });

        /* ── 恢复默认颜色 ── */
        sub.querySelector('#ftColorResetBtn').addEventListener('click', function () {
            var def = '#141826';
            sub.querySelector('#ftColorPicker').value = def;
            sub.querySelector('#ftColorHex').value = def;
            _applyNameColor(def);
            localStorage.setItem(LS_KEY_COLOR, def);
            _refreshPreview(sub, sub.querySelector('#ftUrlInput').value.trim(), def);
            _ftStatus(sub, 'ok', '✓ 已恢复默认颜色');
        });
    }

    /* ── 刷新预览区字体与颜色 ── */
    function _refreshPreview(sub, url, color) {
        var fontFamily = url
            ? '"MiniPhoneCustomFont", -apple-system, sans-serif'
            : '-apple-system, "PingFang SC", sans-serif';
        sub.querySelectorAll('.ft-preview-name, #ftSampleText').forEach(function (el) {
            el.style.fontFamily = fontFamily;
            el.style.color = color || '#141826';
        });
    }

    /* ── HTML 转义 ── */
    function _escHtml(s) {
        return (s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    }

    /* ── 状态提示 ── */
    function _ftStatus(sub, type, msg) {
        var el = sub.querySelector('#ftStatus');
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

    /* ══ 挂载到全局 ══ */
    window.Settings_buildFontPage = buildFontPage;

    /* ══ 页面启动时恢复 ══ */
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', restoreFontSettings);
    } else {
        restoreFontSettings();
    }

})();
