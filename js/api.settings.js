/**
 * api.settings.js
 * API 设置子页面
 * 依赖：settings.js（window._settingsSubTopbar）
 * 存储：localStorage（键名见 AK 对象）
 */
(function () {
    'use strict';

    var AK = {
        name: 'api_name',
        url: 'api_url',
        key: 'api_key',
        model: 'api_model',
        temp: 'api_temp',
        presets: 'api_presets',   // JSON 数组
        active: 'api_active',    // 当前激活预设 index
    };

    function g(k) { return localStorage.getItem(k); }
    function s(k, v) { localStorage.setItem(k, v); }
    function loadPresets() {
        try { return JSON.parse(g(AK.presets) || '[]'); } catch (e) { return []; }
    }
    function savePresets(arr) { s(AK.presets, JSON.stringify(arr)); }

    /* ════════════════════════════════
       渲染入口（由 settings.js 调用）
       ════════════════════════════════ */
    function buildApiPage(sub) {
        var topbar = window._settingsSubTopbar('API 设置');
        var temp = parseFloat(g(AK.temp) || '0.8');
        var presets = loadPresets();
        var activeIdx = parseInt(g(AK.active) || '-1', 10);

        /* 预设列表 HTML */
        var presetHTML = presets.length === 0
            ? '<div class="s-preset-empty">暂无保存的预设，填写下方信息后点击「保存为预设」</div>'
            : presets.map(function (p, i) {
                return [
                    '<div class="s-preset-item' + (i === activeIdx ? ' active' : '') + '" data-idx="' + i + '">',
                    '  <div class="s-preset-name">' + escHtml(p.name) + '</div>',
                    '  <div class="s-preset-model">' + escHtml(p.model) + ' · ' + p.temp + '</div>',
                    '  <button class="s-preset-del" data-del="' + i + '" title="删除">×</button>',
                    '</div>',
                ].join('');
            }).join('');

        sub.innerHTML = topbar + [
            '<div class="s-scroll">',

            /* ── 接口信息 ── */
            '  <div class="s-section">',
            '    <div class="s-section-title">接口信息</div>',

            '    <div>',
            '      <label class="s-label">API 名称</label>',
            '      <input class="s-input" id="sApiName" type="text" placeholder="如：OpenAI / Claude" value="' + escAttr(g(AK.name) || '') + '">',
            '    </div>',

            '    <div>',
            '      <label class="s-label">API URL</label>',
            '      <input class="s-input" id="sApiUrl" type="url" placeholder="https://api.openai.com/v1" value="' + escAttr(g(AK.url) || '') + '">',
            '    </div>',

            '    <div>',
            '      <label class="s-label">API Key</label>',
            '      <input class="s-input" id="sApiKey" type="password" placeholder="sk-..." value="' + escAttr(g(AK.key) || '') + '">',
            '    </div>',
            '  </div>',

            /* ── 模型选择 ── */
            '  <div class="s-section">',
            '    <div class="s-section-title">模型</div>',

            '    <div class="s-row">',
            '      <button class="s-btn s-btn-outline" id="sFetchModels">拉取模型列表</button>',
            '    </div>',

            '    <div>',
            '      <label class="s-label">选择模型</label>',
            '      <select class="s-select" id="sModelSelect">',
            '        <option value="">── 请先拉取模型 ──</option>',
            '        ' + (g(AK.model) ? '<option value="' + escAttr(g(AK.model)) + '" selected>' + escHtml(g(AK.model)) + '</option>' : ''),
            '      </select>',
            '    </div>',

            '    <div>',
            '      <label class="s-label">或手动输入模型名称</label>',
            '      <input class="s-input" id="sModelManual" type="text" placeholder="gpt-4o / claude-3-5-sonnet..." value="' + escAttr(g(AK.model) || '') + '">',
            '    </div>',

            '    <button class="s-btn s-btn-success" id="sTestConn">测试模型连接</button>',
            '    <div class="s-test-result" id="sTestResult"></div>',
            '  </div>',

            /* ── 温度 ── */
            '  <div class="s-section">',
            '    <div class="s-section-title">回答风格</div>',
            '    <label class="s-label">Temperature（API 温度）</label>',
            '    <div class="s-range-wrap">',
            '      <span style="font-size:12px;color:var(--s-sub)">保守</span>',
            '      <input class="s-range" id="sTempRange" type="range" min="0" max="2" step="0.1" value="' + temp + '">',
            '      <div class="s-range-val" id="sTempVal">' + temp.toFixed(1) + '</div>',
            '      <span style="font-size:12px;color:var(--s-sub)">放飞</span>',
            '    </div>',
            '    <div class="s-range-desc" id="sTempDesc">' + tempDesc(temp) + '</div>',
            '  </div>',

            /* ── 保存 / 预设 ── */
            '  <div class="s-section">',
            '    <div class="s-section-title">预设管理</div>',
            '    <div class="s-row">',
            '      <button class="s-btn s-btn-primary" id="sSavePreset">保存为预设</button>',
            '      <button class="s-btn s-btn-outline" id="sSaveCurrent">仅保存当前</button>',
            '    </div>',

            '    <div class="s-preset-list" id="sPresetList">' + presetHTML + '</div>',
            '  </div>',

            '</div>', /* /s-scroll */
        ].join('');

        bindApiEvents(sub);
    }

    /* ── 事件绑定 ── */
    function bindApiEvents(sub) {
        /* 返回已由 settings.js 统一处理 */

        /* 温度滑块 */
        var rangeEl = sub.querySelector('#sTempRange');
        var valEl = sub.querySelector('#sTempVal');
        var descEl = sub.querySelector('#sTempDesc');
        rangeEl.addEventListener('input', function () {
            var v = parseFloat(rangeEl.value);
            valEl.textContent = v.toFixed(1);
            descEl.textContent = tempDesc(v);
        });

        /* 拉取模型 */
        sub.querySelector('#sFetchModels').addEventListener('click', function () {
            var url = sub.querySelector('#sApiUrl').value.trim();
            var key = sub.querySelector('#sApiKey').value.trim();
            if (!url || !key) { alert('请先填写 API URL 和 API Key'); return; }
            var btn = sub.querySelector('#sFetchModels');
            btn.textContent = '拉取中…';
            btn.disabled = true;
            fetchModels(url, key, sub.querySelector('#sModelSelect'), function () {
                btn.textContent = '拉取模型列表';
                btn.disabled = false;
            });
        });

        /* 手动模型输入同步到 select */
        sub.querySelector('#sModelManual').addEventListener('input', function () {
            var val = this.value.trim();
            var sel = sub.querySelector('#sModelSelect');
            /* 若手动输入的值在列表里就选中，否则追加一个临时 option */
            var found = false;
            for (var i = 0; i < sel.options.length; i++) {
                if (sel.options[i].value === val) { sel.selectedIndex = i; found = true; break; }
            }
            if (!found && val) {
                var opt = document.createElement('option');
                opt.value = val; opt.text = val; opt.id = 'sManualOpt';
                var old = sel.querySelector('#sManualOpt');
                if (old) sel.removeChild(old);
                sel.appendChild(opt);
                sel.value = val;
            }
        });

        /* select 反向同步到 manual input */
        sub.querySelector('#sModelSelect').addEventListener('change', function () {
            sub.querySelector('#sModelManual').value = this.value;
        });

        /* 测试连接 */
        sub.querySelector('#sTestConn').addEventListener('click', function () {
            var url = sub.querySelector('#sApiUrl').value.trim();
            var key = sub.querySelector('#sApiKey').value.trim();
            var model = sub.querySelector('#sModelManual').value.trim() ||
                sub.querySelector('#sModelSelect').value;
            testConnection(url, key, model, sub.querySelector('#sTestResult'));
        });

        /* 仅保存当前 */
        sub.querySelector('#sSaveCurrent').addEventListener('click', function () {
            saveCurrent(sub);
            showToast('已保存当前配置');
        });

        /* 保存为预设 */
        sub.querySelector('#sSavePreset').addEventListener('click', function () {
            var name = sub.querySelector('#sApiName').value.trim();
            if (!name) { alert('请先填写 API 名称作为预设名'); return; }
            saveCurrent(sub);
            var presets = loadPresets();
            var model = sub.querySelector('#sModelManual').value.trim() ||
                sub.querySelector('#sModelSelect').value;
            var temp = parseFloat(sub.querySelector('#sTempRange').value);
            presets.push({
                name: name, url: sub.querySelector('#sApiUrl').value.trim(),
                key: sub.querySelector('#sApiKey').value.trim(),
                model: model, temp: temp
            });
            savePresets(presets);
            s(AK.active, String(presets.length - 1));
            refreshPresetList(sub);
            showToast('预设「' + name + '」已保存');
        });

        /* 预设列表：点击激活 / 点叉删除 */
        sub.querySelector('#sPresetList').addEventListener('click', function (e) {
            var delBtn = e.target.closest('[data-del]');
            if (delBtn) {
                var idx = parseInt(delBtn.dataset.del, 10);
                var presets = loadPresets();
                presets.splice(idx, 1);
                savePresets(presets);
                var active = parseInt(g(AK.active) || '-1', 10);
                if (active === idx) s(AK.active, '-1');
                else if (active > idx) s(AK.active, String(active - 1));
                refreshPresetList(sub);
                return;
            }
            var item = e.target.closest('.s-preset-item[data-idx]');
            if (item) {
                var idx = parseInt(item.dataset.idx, 10);
                applyPreset(idx, sub);
            }
        });
    }

    /* ── 读取当前表单值存 localStorage ── */
    function saveCurrent(sub) {
        s(AK.name, sub.querySelector('#sApiName').value.trim());
        s(AK.url, sub.querySelector('#sApiUrl').value.trim());
        s(AK.key, sub.querySelector('#sApiKey').value.trim());
        s(AK.model, sub.querySelector('#sModelManual').value.trim() ||
            sub.querySelector('#sModelSelect').value);
        s(AK.temp, sub.querySelector('#sTempRange').value);
    }

    /* ── 激活预设 ── */
    function applyPreset(idx, sub) {
        var presets = loadPresets();
        var p = presets[idx];
        if (!p) return;
        sub.querySelector('#sApiName').value = p.name || '';
        sub.querySelector('#sApiUrl').value = p.url || '';
        sub.querySelector('#sApiKey').value = p.key || '';
        sub.querySelector('#sModelManual').value = p.model || '';
        sub.querySelector('#sTempRange').value = p.temp || 0.8;
        sub.querySelector('#sTempVal').textContent = parseFloat(p.temp || 0.8).toFixed(1);
        sub.querySelector('#sTempDesc').textContent = tempDesc(parseFloat(p.temp || 0.8));
        /* 同步 select */
        var sel = sub.querySelector('#sModelSelect');
        sel.value = p.model || '';
        s(AK.active, String(idx));
        saveCurrent(sub);
        refreshPresetList(sub);
        showToast('已切换到预设「' + p.name + '」');
    }

    /* ── 刷新预设列表 DOM ── */
    function refreshPresetList(sub) {
        var presets = loadPresets();
        var activeIdx = parseInt(g(AK.active) || '-1', 10);
        var listEl = sub.querySelector('#sPresetList');
        if (!listEl) return;
        if (presets.length === 0) {
            listEl.innerHTML = '<div class="s-preset-empty">暂无保存的预设</div>';
            return;
        }
        listEl.innerHTML = presets.map(function (p, i) {
            return [
                '<div class="s-preset-item' + (i === activeIdx ? ' active' : '') + '" data-idx="' + i + '">',
                '  <div class="s-preset-name">' + escHtml(p.name) + '</div>',
                '  <div class="s-preset-model">' + escHtml(p.model) + ' · ' + p.temp + '</div>',
                '  <button class="s-preset-del" data-del="' + i + '" title="删除">×</button>',
                '</div>',
            ].join('');
        }).join('');
    }

    /* ── 拉取模型列表 ── */
    function fetchModels(baseUrl, apiKey, selectEl, done) {
        var url = baseUrl.replace(/\/+$/, '') + '/models';
        fetch(url, {
            headers: { 'Authorization': 'Bearer ' + apiKey, 'Content-Type': 'application/json' }
        }).then(function (r) {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.json();
        }).then(function (data) {
            var models = (data.data || data.models || []).map(function (m) {
                return typeof m === 'string' ? m : (m.id || m.name || '');
            }).filter(Boolean).sort();
            selectEl.innerHTML = models.map(function (m) {
                return '<option value="' + escAttr(m) + '">' + escHtml(m) + '</option>';
            }).join('');
            var saved = g('api_model');
            if (saved) selectEl.value = saved;
            showToast('已拉取 ' + models.length + ' 个模型');
        }).catch(function (err) {
            alert('拉取失败：' + (err.message || err));
        }).finally(function () { done && done(); });
    }

    /* ── 测试连接 ── */
    function testConnection(url, key, model, resultEl) {
        if (!url || !key || !model) {
            resultEl.className = 's-test-result err';
            resultEl.textContent = '请填写 URL、Key 和模型名称后再测试';
            return;
        }
        resultEl.className = 's-test-result loading';
        resultEl.textContent = '连接测试中…';
        var endpoint = url.replace(/\/+$/, '') + '/chat/completions';
        fetch(endpoint, {
            method: 'POST',
            headers: {
                'Authorization': 'Bearer ' + key,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                model: model,
                messages: [{ role: 'user', content: 'hi' }],
                max_tokens: 5,
            }),
        }).then(function (r) {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.json();
        }).then(function () {
            resultEl.className = 's-test-result ok';
            resultEl.textContent = '✓ 连接成功，模型响应正常';
        }).catch(function (err) {
            resultEl.className = 's-test-result err';
            resultEl.textContent = '✗ 连接失败：' + (err.message || err);
        });
    }

    /* ── 工具 ── */
    function tempDesc(v) {
        v = parseFloat(v);
        if (v <= 0.3) return '非常保守，回答精确稳定';
        if (v <= 0.7) return '较为稳重，适合大多数场景';
        if (v <= 1.2) return '均衡创意，自然流畅';
        if (v <= 1.6) return '较为发散，富有创意';
        return '非常放飞，天马行空';
    }
    function escHtml(s) {
        return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }
    function escAttr(s) {
        return String(s || '').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }
    function showToast(msg) {
        var t = document.getElementById('toast');
        if (!t) return;
        t.textContent = msg;
        t.classList.add('show');
        clearTimeout(t._tid);
        t._tid = setTimeout(function () { t.classList.remove('show'); }, 2000);
    }

    /* ── 挂载到全局供 settings.js 调用 ── */
    window.Settings_buildApiPage = buildApiPage;

})();
