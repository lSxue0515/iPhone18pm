/**
 * voice.settings.js
 * 语音设置子页面 —— MiniMax TTS
 * 依赖：settings.js（window._settingsSubTopbar）
 * 存储：localStorage（键名见 VK 对象）
 */
(function () {
    'use strict';

    var VK = {
        apiKey: 'voice_mm_apikey',
        groupId: 'voice_mm_groupid',
        model: 'voice_mm_model',
        voiceId: 'voice_mm_voiceid',
        speed: 'voice_mm_speed',
        vol: 'voice_mm_vol',
        pitch: 'voice_mm_pitch',
        lang: 'voice_stt_lang',
    };

    function g(k) { return localStorage.getItem(k); }
    function s(k, v) { localStorage.setItem(k, v); }

    /* MiniMax 内置音色列表（常用） */
    var VOICE_LIST = [
        { id: 'female-tianmei', label: '甜美女声' },
        { id: 'female-yujie', label: '御姐女声' },
        { id: 'female-shaonv', label: '少女音色' },
        { id: 'male-qingxin', label: '清新男声' },
        { id: 'male-chengshu', label: '成熟男声' },
        { id: 'presenter_male', label: '播音男声' },
        { id: 'audiobook_female_1', label: '有声书女声' },
        { id: 'audiobook_male_1', label: '有声书男声' },
    ];

    /* TTS 模型 */
    var TTS_MODELS = [
        { id: 'speech-01-turbo', label: 'speech-01-turbo（快速）' },
        { id: 'speech-01-hd', label: 'speech-01-hd（高清）' },
        { id: 'speech-01', label: 'speech-01（标准）' },
    ];

    /* ════════════════════════
       渲染入口
       ════════════════════════ */
    function buildVoicePage(sub) {
        var topbar = window._settingsSubTopbar('语音设置');

        var curModel = g(VK.model) || 'speech-01-turbo';
        var curVoice = g(VK.voiceId) || 'female-tianmei';
        var curSpeed = parseFloat(g(VK.speed) || '1.0');
        var curVol = parseFloat(g(VK.vol) || '1.0');
        var curPitch = parseFloat(g(VK.pitch) || '0');
        var curLang = g(VK.lang) || 'zh-CN';

        var modelOpts = TTS_MODELS.map(function (m) {
            return '<option value="' + m.id + '"' + (m.id === curModel ? ' selected' : '') + '>' + m.label + '</option>';
        }).join('');

        var voiceOpts = VOICE_LIST.map(function (v) {
            return '<option value="' + v.id + '"' + (v.id === curVoice ? ' selected' : '') + '>' + v.label + '</option>';
        }).join('');

        sub.innerHTML = topbar + [
            '<div class="s-scroll">',

            /* ── MiniMax 鉴权 ── */
            '  <div class="s-section">',
            '    <div class="s-section-title">MiniMax 账号</div>',

            '    <div>',
            '      <label class="s-label">API Key</label>',
            '      <input class="s-input" id="vMmKey" type="password" placeholder="eyJ..." value="' + escAttr(g(VK.apiKey) || '') + '">',
            '    </div>',

            '    <div>',
            '      <label class="s-label">Group ID</label>',
            '      <input class="s-input" id="vMmGroupId" type="text" placeholder="18xxxxxxxxxxxxxxxx" value="' + escAttr(g(VK.groupId) || '') + '">',
            '    </div>',
            '  </div>',

            /* ── TTS 参数 ── */
            '  <div class="s-section">',
            '    <div class="s-section-title">TTS 参数</div>',

            '    <div>',
            '      <label class="s-label">TTS 模型</label>',
            '      <select class="s-select" id="vMmModel">' + modelOpts + '</select>',
            '    </div>',

            '    <div>',
            '      <label class="s-label">音色</label>',
            '      <select class="s-select" id="vMmVoice">' + voiceOpts + '</select>',
            '    </div>',

            /* 自定义 Voice ID */
            '    <div>',
            '      <label class="s-label">自定义 Voice ID（留空则用上方选择）</label>',
            '      <input class="s-input" id="vMmCustomVoice" type="text" placeholder="可填克隆音色 ID" value="">',
            '    </div>',

            /* 语速 */
            '    <div>',
            '      <label class="s-label">语速</label>',
            '      <div class="s-range-wrap">',
            '        <span style="font-size:12px;color:var(--s-sub)">慢</span>',
            '        <input class="s-range" id="vSpeed" type="range" min="0.5" max="2.0" step="0.1" value="' + curSpeed + '">',
            '        <div class="s-range-val" id="vSpeedVal">' + curSpeed.toFixed(1) + '</div>',
            '        <span style="font-size:12px;color:var(--s-sub)">快</span>',
            '      </div>',
            '    </div>',

            /* 音量 */
            '    <div>',
            '      <label class="s-label">音量</label>',
            '      <div class="s-range-wrap">',
            '        <span style="font-size:12px;color:var(--s-sub)">低</span>',
            '        <input class="s-range" id="vVol" type="range" min="0.1" max="2.0" step="0.1" value="' + curVol + '">',
            '        <div class="s-range-val" id="vVolVal">' + curVol.toFixed(1) + '</div>',
            '        <span style="font-size:12px;color:var(--s-sub)">高</span>',
            '      </div>',
            '    </div>',

            /* 音调 */
            '    <div>',
            '      <label class="s-label">音调</label>',
            '      <div class="s-range-wrap">',
            '        <span style="font-size:12px;color:var(--s-sub)">低</span>',
            '        <input class="s-range" id="vPitch" type="range" min="-12" max="12" step="1" value="' + curPitch + '">',
            '        <div class="s-range-val" id="vPitchVal">' + (curPitch >= 0 ? '+' : '') + curPitch + '</div>',
            '        <span style="font-size:12px;color:var(--s-sub)">高</span>',
            '      </div>',
            '    </div>',

            /* 识别语言 */
            '    <div>',
            '      <label class="s-label">语音识别语言（麦克风转文字）</label>',
            '      <select class="s-select" id="vSttLang">',
            '        <option value="zh-CN"' + (curLang === 'zh-CN' ? ' selected' : '') + '>🇨🇳 中文（普通话）</option>',
            '        <option value="zh-TW"' + (curLang === 'zh-TW' ? ' selected' : '') + '>🇹🇼 中文（繁體）</option>',
            '        <option value="ja-JP"' + (curLang === 'ja-JP' ? ' selected' : '') + '>🇯🇵 日语</option>',
            '        <option value="ko-KR"' + (curLang === 'ko-KR' ? ' selected' : '') + '>🇰🇷 韩语</option>',
            '        <option value="en-US"' + (curLang === 'en-US' ? ' selected' : '') + '>🇺🇸 English (US)</option>',
            '        <option value="en-GB"' + (curLang === 'en-GB' ? ' selected' : '') + '>🇬🇧 English (UK)</option>',
            '        <option value="fr-FR"' + (curLang === 'fr-FR' ? ' selected' : '') + '>🇫🇷 Français</option>',
            '        <option value="de-DE"' + (curLang === 'de-DE' ? ' selected' : '') + '>🇩🇪 Deutsch</option>',
            '        <option value="es-ES"' + (curLang === 'es-ES' ? ' selected' : '') + '>🇪🇸 Español</option>',
            '        <option value="ru-RU"' + (curLang === 'ru-RU' ? ' selected' : '') + '>🇷🇺 Русский</option>',
            '      </select>',
            '    </div>',
            '  </div>',

            /* ── 试听 + 保存 ── */
            '  <div class="s-section">',
            '    <div class="s-section-title">操作</div>',
            '    <div>',
            '      <label class="s-label">试听文本</label>',
            '      <input class="s-input" id="vPreviewText" type="text" value="你好，我是你的专属语音助手。" placeholder="输入要试听的文字">',
            '    </div>',
            '    <div class="s-row">',
            '      <button class="s-btn s-btn-outline" id="vPreviewBtn">▶ 试听</button>',
            '      <button class="s-btn s-btn-primary" id="vSaveBtn">保存设置</button>',
            '    </div>',
            '    <div class="s-test-result" id="vTestResult"></div>',
            '  </div>',

            '</div>',
        ].join('');

        bindVoiceEvents(sub);
    }

    /* ── 事件绑定 ── */
    function bindVoiceEvents(sub) {

        /* 滑块实时显示 */
        [
            { id: 'vSpeed', valId: 'vSpeedVal', fmt: function (v) { return parseFloat(v).toFixed(1); } },
            { id: 'vVol', valId: 'vVolVal', fmt: function (v) { return parseFloat(v).toFixed(1); } },
            {
                id: 'vPitch', valId: 'vPitchVal',
                fmt: function (v) { var n = parseInt(v, 10); return (n >= 0 ? '+' : '') + n; }
            },
        ].forEach(function (item) {
            var el = sub.querySelector('#' + item.id);
            var val = sub.querySelector('#' + item.valId);
            if (el && val) {
                el.addEventListener('input', function () {
                    val.textContent = item.fmt(el.value);
                });
            }
        });

        /* 保存 */
        sub.querySelector('#vSaveBtn').addEventListener('click', function () {
            saveVoice(sub);
            showToast('语音设置已保存');
        });

        /* 试听 */
        sub.querySelector('#vPreviewBtn').addEventListener('click', function () {
            saveVoice(sub);
            previewTTS(sub);
        });
    }

    /* ── 保存配置 ── */
    function saveVoice(sub) {
        s(VK.apiKey, sub.querySelector('#vMmKey').value.trim());
        s(VK.groupId, sub.querySelector('#vMmGroupId').value.trim());
        s(VK.model, sub.querySelector('#vMmModel').value);
        var custom = sub.querySelector('#vMmCustomVoice').value.trim();
        s(VK.voiceId, custom || sub.querySelector('#vMmVoice').value);
        s(VK.speed, sub.querySelector('#vSpeed').value);
        s(VK.vol, sub.querySelector('#vVol').value);
        s(VK.pitch, sub.querySelector('#vPitch').value);
        s(VK.lang, sub.querySelector('#vSttLang').value);
    }

    /* ── MiniMax TTS 试听 ── */
    function previewTTS(sub) {
        var key = g(VK.apiKey);
        var groupId = g(VK.groupId);
        var model = g(VK.model) || 'speech-01-turbo';
        var voiceId = g(VK.voiceId) || 'female-tianmei';
        var speed = parseFloat(g(VK.speed) || '1.0');
        var vol = parseFloat(g(VK.vol) || '1.0');
        var pitch = parseInt(g(VK.pitch) || '0', 10);
        var text = sub.querySelector('#vPreviewText').value.trim() || '你好';
        var result = sub.querySelector('#vTestResult');

        if (!key || !groupId) {
            result.className = 's-test-result err';
            result.textContent = '请先填写 API Key 和 Group ID';
            return;
        }

        result.className = 's-test-result loading';
        result.textContent = '正在合成语音…';

        fetch('https://api.minimax.chat/v1/t2a_v2?GroupId=' + groupId, {
            method: 'POST',
            headers: {
                'Authorization': 'Bearer ' + key,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                model: model,
                text: text,
                stream: false,
                voice_setting: {
                    voice_id: voiceId,
                    speed: speed,
                    vol: vol,
                    pitch: pitch,
                },
                audio_setting: { sample_rate: 32000, bitrate: 128000, format: 'mp3' },
            }),
        }).then(function (r) {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.json();
        }).then(function (data) {
            /* MiniMax 返回 base64 音频 */
            var hex = data && data.data && data.data.audio;
            if (!hex) throw new Error('响应中无音频数据');
            /* hex string → Uint8Array → Blob → 播放 */
            var bytes = new Uint8Array(hex.match(/.{1,2}/g).map(function (b) { return parseInt(b, 16); }));
            var blob = new Blob([bytes], { type: 'audio/mpeg' });
            var url = URL.createObjectURL(blob);
            var audio = new Audio(url);
            audio.play();
            audio.onended = function () { URL.revokeObjectURL(url); };
            result.className = 's-test-result ok';
            result.textContent = '✓ 试听播放中…';
        }).catch(function (err) {
            result.className = 's-test-result err';
            result.textContent = '✗ 合成失败：' + (err.message || err);
        });
    }

    /* ── 工具 ── */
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

    /* ── 挂载到全局 ── */
    window.Settings_buildVoicePage = buildVoicePage;

})();
