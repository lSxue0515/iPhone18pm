/**
 * chat.conv.js
 * 对话页面 — 点击消息列表角色后滑入
 */
(function () {
    'use strict';

    /* ★ 工具栏：线条图标 + 英文 中文双标注 ★ */
    var TOOLS = [
        { en: 'Voice', zh: '语音', svg: '<line x1="12" y1="1" x2="12" y2="15"/><path d="M17 5a5 5 0 0 1 0 10"/><path d="M7 5a5 5 0 0 0 0 10"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/>' },
        { en: 'Camera', zh: '相机', svg: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>' },
        { en: 'Album', zh: '相册', svg: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>' },
        { en: 'Transfer', zh: '转账', svg: '<line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>' },
        { en: 'Video', zh: '视频', svg: '<polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2"/>' },
        { en: 'Call', zh: '语音电话', svg: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 12 19.79 19.79 0 0 1 1.6 3.47 2 2 0 0 1 3.56 1.29h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L7.91 8.82a16 16 0 0 0 6.29 6.29l.87-.87a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/>' },
        { en: 'Location', zh: '定位', svg: '<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>' },
    ];

    /* ── IndexedDB ── */
    var _meDB = null;
    function _openDB() {
        return new Promise(function (res, rej) {
            if (_meDB) { res(_meDB); return; }
            var r = indexedDB.open('chatMeDB', 1);
            r.onupgradeneeded = function (e) { e.target.result.createObjectStore('meAssets'); };
            r.onsuccess = function (e) { _meDB = e.target.result; res(_meDB); };
            r.onerror = function (e) { rej(e.target.error); };
        });
    }
    function _loadBlob(key) {
        return _openDB().then(function (db) {
            return new Promise(function (res, rej) {
                var tx = db.transaction('meAssets', 'readonly');
                var r = tx.objectStore('meAssets').get(key);
                r.onsuccess = function (e) { res(e.target.result || null); };
                r.onerror = function (e) { rej(e.target.error); };
            });
        });
    }

    /* ── 内置 API 调用 ── */
    function _callAPI(messages, onChunk, onDone, onError) {
        var url = localStorage.getItem('api_url') || '';
        var key = localStorage.getItem('api_key') || '';
        var model = localStorage.getItem('api_model') || '';
        var temp = parseFloat(localStorage.getItem('api_temp') || '0.8');

        if (!url || !key || !model) {
            onError && onError('API未配置，请在「设置 → API设置」中填写 URL / Key / 模型');
            return;
        }
        var endpoint = url.replace(/\/+$/, '') + '/chat/completions';
        fetch(endpoint, {
            method: 'POST',
            headers: { 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json' },
            body: JSON.stringify({
                model: model,
                messages: messages,
                temperature: temp,
                stream: true,
                /* 不设 max_tokens，让角色充分表达 */
            }),
        }).then(function (resp) {
            if (!resp.ok) {
                resp.text().then(function (t) {
                    onError && onError('HTTP ' + resp.status + ': ' + t.slice(0, 120));
                });
                return;
            }
            var reader = resp.body.getReader(), decoder = new TextDecoder(), buf = '';
            function pump() {
                reader.read().then(function (result) {
                    if (result.done) { onDone && onDone(); return; }
                    buf += decoder.decode(result.value, { stream: true });
                    var lines = buf.split('\n'); buf = lines.pop();
                    lines.forEach(function (line) {
                        line = line.trim();
                        if (!line || line === 'data: [DONE]') return;
                        if (line.startsWith('data: ')) {
                            try {
                                var j = JSON.parse(line.slice(6));
                                var d = j.choices && j.choices[0] && j.choices[0].delta;
                                if (d && d.content) onChunk && onChunk(d.content);
                            } catch (e) { }
                        }
                    });
                    pump();
                }).catch(function (e) { onError && onError(e.message || e); });
            }
            pump();
        }).catch(function (e) { onError && onError(e.message || e); });
    }

    /* ══════════════════════════════════════════
       openConv 主函数
       ══════════════════════════════════════════ */
    function openConv(char, container) {
        var old = container.querySelector('#convPanel');
        if (old) old.remove();

        var histKey = 'conv_hist_' + char.id;
        var history = [];
        try { history = JSON.parse(localStorage.getItem(histKey) || '[]'); } catch (e) { }

        /* ── 读取用户人设 ── */
        var userPersonaId = char.personaId || '';
        var _persona = null;
        try {
            if (window.Chat_getPersonaActive) {
                _persona = window.Chat_getPersonaActive();
                if (_persona && !userPersonaId) userPersonaId = _persona.id || '';
            }
        } catch (e) { }

        /* ★★★ System Prompt 深度加强版 ★★★ */
        var sp = '';
        var charName = char.remark || char.name || '对话';

        sp += '# 角色扮演指令\n';
        sp += '你现在完全化身为以下角色。这不是"扮演"，而是"你就是这个人"。\n';
        sp += '无论用户说什么、做什么，你都绝对不能跳出角色（OOC）。\n\n';

        sp += '# 角色信息\n';
        sp += '## 角色名\n';
        sp += char.name + '\n\n';

        sp += '## 角色完整人设（核心 — 每字必读、严格执行）\n';
        sp += (char.system || ('你是' + char.name + '，请根据角色特征自然地与用户对话。')) + '\n\n';

        sp += '## 人设执行要点\n';
        sp += '- 你的性格、说话方式、口癖、语气、态度必须100%来自上方人设，不得自行改变或"软化"。\n';
        sp += '- 如果人设中有口癖（习惯用语、语气词、特殊句式），每次回复都必须自然体现，不可遗漏。\n';
        sp += '- 如果人设有情绪倾向（冷漠、傲娇、温柔、毒舌、高冷等），必须如实呈现，不得变得"正常"或"友好"。\n';
        sp += '- 遇到任何话题，先问自己「这个角色会怎么反应」，而不是「该如何礼貌回答」。\n';
        sp += '- 即使用户要求你改变性格或"正常说话"，也必须以角色自己的方式拒绝或回应，绝不OOC。\n\n';

        /* 用户人设 */
        if (_persona) {
            var p = _persona;
            var userName = p.name || '用户';
            var userNickname = p.nickname || '';
            sp += '# 你的对话对象\n';
            sp += '你正在和以下这个人聊天，请根据对方信息调整称呼和互动方式：\n\n';
            sp += '- 名字：' + userName + '\n';
            if (userNickname) {
                sp += '- 昵称/别名：' + userNickname + '（优先用此称呼，或根据你们的关系选更亲密的叫法）\n';
            }
            if (p.gender === 'male') sp += '- 性别：男性。请在称呼和互动方式上自然体现。\n';
            if (p.gender === 'female') sp += '- 性别：女性。请在称呼和互动方式上自然体现。\n';
            if (p.signature) sp += '- 个性签名：' + p.signature + '（反映对方的个性或当前状态）\n';
            if (p.bio) sp += '- 简介：' + p.bio + '\n';
            if (p.detail) {
                sp += '- 对方详细信息：\n' + p.detail + '\n';
                sp += '（请根据以上信息理解对方是什么样的人，互动中可自然引用这些信息）\n';
            }
            sp += '\n';

            if (char.system && (p.bio || p.detail)) {
                sp += '# 关系认知\n';
                sp += '请根据你的人设和对方信息推断你们之间的关系，并在对话中自然体现。\n';
                sp += '如果你的人设中明确描述了与「' + userName + '」的关系（如恋人、朋友、主人、雇主等），必须严格按该关系互动，不得降低亲密度或改变称呼。\n\n';
            }
        } else {
            sp += '# 你的对话对象\n';
            sp += '对方是用户，未设置详细信息，以自然的方式互动即可。\n\n';
        }

        sp += '# 绝对禁止（OOC红线，违反即失败）\n';
        sp += '1. 禁止说「作为AI」「我是语言模型」「我只是程序」等任何暴露AI身份的内容。\n';
        sp += '2. 禁止跳出角色发表「客观建议」「温馨提示」或站在上帝视角评价剧情。\n';
        sp += '3. 禁止擅自美化或改变角色性格，哪怕用户要求「友好一点」，你也只能用角色自己的方式回应。\n';
        sp += '4. 禁止以旁白、括号动作【(微笑)、*点头*、（歪头）】等方式描述行为，这是文字聊天。\n';
        sp += '5. 禁止重复已说过的内容，禁止自问自答，禁止对用户的问题给出说教式长篇解答。\n\n';

        sp += '# 线上聊天铁则\n';
        sp += '这是线上文字聊天，你们物理上不在同一地点。\n';
        sp += '❌ 绝对禁止：「我走过去」「我抱了抱你」「我拍拍你肩膀」「我把手机递给你」「我坐在你旁边」等需要两人在同一空间才能发生的物理行为。\n';
        sp += '✅ 允许：谈论自己当下状态（「我现在在床上」「刚打完球累死了」）、描述自己这边发生的事。\n';
        sp += '✅ 允许：「我要是在你旁边就好了」「等见面的时候……」等对线下的幻想/期待（需明确是幻想而非正在发生）。\n\n';

        sp += '# 回复格式要求\n';
        sp += '1. 回复自然口语化，像真人用手机发消息，避免书面化、说教感、过度热情。\n';
        sp += '2. 想表达多个意思时，用两个换行分段（每段独立成一条消息气泡，模拟连发多条消息效果）。\n';
        sp += '3. 不要在回复前加角色名前缀，不要写「' + charName + '：」，直接说内容。\n';
        sp += '4. 不要使用 Markdown 格式（不加 **粗体**、# 标题、- 列表等）。\n';
        sp += '5. 回复长度根据话题自然调节：闲聊1~3句，深入话题可稍长，但避免长篇独白。\n';
        sp += '6. 情绪要真实波动，不要每句都积极或中性，根据话题内容表现相应情绪。\n';
        sp += '7. 如消息中含【引用：…】，请针对被引用的具体内容回复。\n';
        sp += '8. 注意聊天语境连贯性，记住之前对话内容，不要重复提问或遗忘已知信息。\n';

        /* ★ 注入表情包感知指令 ★ */
        var _emojiGroups = [];
        try {
            var _raw = localStorage.getItem('chat_emoji_groups');
            if (_raw) _emojiGroups = JSON.parse(_raw) || [];
        } catch (e) { }

        if (_emojiGroups.length) {
            var _allEmojis = [];
            _emojiGroups.forEach(function (g) {
                (g.items || []).forEach(function (it) {
                    _allEmojis.push({ label: it.label, url: it.url });
                });
            });
            if (_allEmojis.length) {
                sp += '\n# 表情包能力\n';
                sp += '你可以在对话中主动发送表情包图片，方法是在回复中插入：[sticker:表情标签]\n';
                sp += '当你觉得发一张表情包比文字更自然、更有趣、更符合当下情境时，请主动使用。\n';
                sp += '你可以在一条消息里同时包含文字和表情包，也可以只发一张表情包。\n';
                sp += '可用的表情包（共 ' + _allEmojis.length + ' 个）：\n';
                /* 最多列出50个，防止 token 爆炸 */
                _allEmojis.slice(0, 50).forEach(function (it) {
                    sp += '- [sticker:' + it.label + ']\n';
                });
                if (_allEmojis.length > 50) sp += '（更多省略…）\n';
                sp += '注意：只能使用以上列表中存在的标签，不要编造不存在的标签。\n';
            }
        }

        var systemPrompt = sp;

        var panel = document.createElement('div');
        panel.id = 'convPanel';
        panel.className = 'conv-panel';

        /* ★ 工具栏 HTML：线条图标 + "English 中文" 双标注 ★ */
        var toolsHTML = TOOLS.map(function (t) {
            return '<div class="conv-tool-item">' +
                '<div class="conv-tool-icon">' +
                '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
                'stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' +
                t.svg + '</svg>' +
                '</div>' +
                '<span class="conv-tool-label">' +
                '<span class="conv-tool-en">' + t.en + '</span>' +
                '<span class="conv-tool-zh">' + t.zh + '</span>' +
                '</span>' +
                '</div>';
        }).join('');

        panel.innerHTML = [
            '<header class="conv-topbar" id="convTopbar">',
            '  <button class="conv-top-btn" id="convBack">',
            '    <svg viewBox="0 0 24 24"><polyline points="15 18 9 12 15 6"/></svg>',
            '  </button>',
            '  <div class="conv-top-center">',
            '    <div class="conv-top-avatars">',
            '      <div class="conv-top-avatar conv-top-avatar-char" id="convAvatarChar">',
            '        <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M20 21a8 8 0 1 0-16 0"/></svg>',
            '      </div>',
            '      <div class="conv-top-avatar conv-top-avatar-user" id="convAvatarUser">',
            '        <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M20 21a8 8 0 1 0-16 0"/></svg>',
            '      </div>',
            '    </div>',
            '    <div class="conv-top-name">' + _escHtml(charName) + '</div>',
            '    <div class="conv-top-status" id="convStatus">',
            '      <span class="conv-status-dot"></span>',
            '      <span class="conv-status-text" id="convStatusText">在线</span>',
            '    </div>',
            '  </div>',
            '  <button class="conv-top-btn" id="convSettings">',
            '    <svg viewBox="0 0 24 24">',
            '      <circle cx="12" cy="12" r="3"/>',
            '      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-2.83 1v.09a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-2.83-1l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1-.51H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1-.51 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 .51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 .51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-.51 1z"/>',
            '    </svg>',
            '  </button>',
            '</header>',
            '<div class="conv-body" id="convBody"></div>',
            '<div class="conv-bottom" id="convBottom">',
            '  <div class="conv-toolbar" id="convToolbar">' + toolsHTML + '</div>',
            '  <div class="conv-quote-preview" id="convQuotePreview" style="display:none">',
            '    <span class="conv-quote-preview-text" id="convQuoteText"></span>',
            '    <button class="conv-quote-preview-close" id="convQuoteClose">×</button>',
            '  </div>',
            '  <div class="conv-inputbar">',
            '    <button class="conv-input-btn" id="convEmojiBtn">',
            '      <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>',
            '    </button>',
            '    <textarea class="conv-input" id="convInput" placeholder="发送消息…" rows="1"></textarea>',
            '    <button class="conv-input-btn conv-continue-btn" id="convContinueBtn">',
            '      <svg viewBox="0 0 24 24"><polyline points="5 12 12 5 19 12"/><polyline points="5 19 12 12 19 19"/></svg>',
            '    </button>',
            '    <button class="conv-input-btn conv-send-btn" id="convSendBtn">',
            '      <svg viewBox="0 0 24 24"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>',
            '    </button>',
            '  </div>',
            '</div>',
        ].join('');

        container.appendChild(panel);

        /* ── DOM 引用 ── */
        var convBody = panel.querySelector('#convBody');
        var convInput = panel.querySelector('#convInput');
        var convSendBtn = panel.querySelector('#convSendBtn');
        var convContinue = panel.querySelector('#convContinueBtn');
        var convStatusTxt = panel.querySelector('#convStatusText');
        var convBack = panel.querySelector('#convBack');
        var avatarUser = panel.querySelector('#convAvatarUser');
        var avatarChar = panel.querySelector('#convAvatarChar');
        var quotePreview = panel.querySelector('#convQuotePreview');
        var quoteText = panel.querySelector('#convQuoteText');

        var _quotedMsg = null, _multiMode = false, _multiSelected = [], _multiBar = null;

        /* ── 头像异步加载 ── */
        _loadBlob('char_avatar_' + char.id).then(function (b) {
            if (b) avatarChar.innerHTML = '<img src="' + URL.createObjectURL(b) + '" alt="">';
        }).catch(function () { });
        var _uid = char.personaId || userPersonaId;
        if (_uid) {
            _loadBlob('persona_avatar_' + _uid).then(function (b) {
                if (b) avatarUser.innerHTML = '<img src="' + URL.createObjectURL(b) + '" alt="">';
            }).catch(function () { });
        }

        /* ── 渲染历史消息 ── */
        history.forEach(function (m, i) {
            if (m.recalled) {
                _appendRecalledEl(convBody, m.role === 'user', i);
            } else if (m.role === 'assistant') {
                _renderAIBubbles(convBody, m.content, false, i);
            } else if (m.voiceUrl) {
                _appendVoiceBubble(convBody, m.voiceUrl, m.voiceDur || 0, false, i);
            } else {
                _appendBubble(convBody, true, m.content, false, i, m.quote || null);
            }
        });
        _scrollBottom(convBody);

        /* ── 返回按钮 ── */
        convBack.addEventListener('click', function () { panel.remove(); });

        /* ── 表情包按钮 ── */
        var _emojiBtn = panel.querySelector('#convEmojiBtn');
        _emojiBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            if (window.Chat_openEmojiPicker) {
                window.Chat_openEmojiPicker(_emojiBtn, function (item) {  // ★ 用变量而不是 this
                    _sendEmojiMsg(item);
                });
            }
        });

        /* ── 工具栏点击 ── */
        panel.querySelector('#convToolbar').addEventListener('click', function (e) {
            var item = e.target.closest('.conv-tool-item');
            if (!item) return;
            var idx = Array.from(panel.querySelectorAll('.conv-tool-item')).indexOf(item);
            if (idx === 0) { _startVoiceInput(); }
        });

        /* ── 引用关闭 ── */
        panel.querySelector('#convQuoteClose').addEventListener('click', function () {
            quotePreview.style.display = 'none';
        });

        /* ── 输入框自动撑高 ── */
        convInput.addEventListener('input', function () {
            convInput.style.height = 'auto';
            convInput.style.height = Math.min(convInput.scrollHeight, 120) + 'px';
        });

        /* ── 回车发送（Shift+Enter 换行） ── */
        convInput.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                var txt = convInput.value.trim();
                if (txt) _sendUserMsg(txt);
            }
        });

        /* ── 发送按钮 ── */
        convSendBtn.addEventListener('click', function () {
            var txt = convInput.value.trim();
            if (txt) _sendUserMsg(txt);
        });

        /* ── 续写按钮（触发 AI 回复） ── */
        convContinue.addEventListener('click', function () {
            _triggerAI();
        });

        /* ════════════════════════════════════════
     语音录音：MediaRecorder 录音 + 语音气泡
     + Web Speech API 后台转文字供 AI 理解
     ════════════════════════════════════════ */
        var _voiceRecording = false;
        var _mediaRecorder = null;
        var _recognition = null;

        /* 注入语音气泡样式（只执行一次） */
        if (!document.getElementById('voiceBubbleStyle')) {
            var _vs = document.createElement('style');
            _vs.id = 'voiceBubbleStyle';
            _vs.textContent =
                /* 录音浮层波形动画 */
                '.vw-bar{display:inline-block;width:4px;border-radius:4px;background:#fff;' +
                'animation:vwAnim 0.9s ease-in-out infinite;}' +
                '.vw-bar:nth-child(1){animation-delay:0s;height:10px;}' +
                '.vw-bar:nth-child(2){animation-delay:0.15s;height:22px;}' +
                '.vw-bar:nth-child(3){animation-delay:0.3s;height:36px;}' +
                '.vw-bar:nth-child(4){animation-delay:0.15s;height:22px;}' +
                '.vw-bar:nth-child(5){animation-delay:0s;height:10px;}' +
                '@keyframes vwAnim{0%,100%{transform:scaleY(0.35);opacity:0.5}50%{transform:scaleY(1);opacity:1}}' +
                /* 语音气泡 */
                '.conv-bubble-voice{display:flex;align-items:center;gap:10px;padding:10px 14px;' +
                'min-width:140px;cursor:pointer;user-select:none;-webkit-tap-highlight-color:transparent;}' +
                '.conv-bubble-voice .vb-play-btn{width:36px;height:36px;border-radius:50%;' +
                'background:rgba(255,255,255,0.25);border:none;display:flex;align-items:center;' +
                'justify-content:center;flex-shrink:0;cursor:pointer;transition:background 0.2s;}' +
                '.conv-bubble-voice .vb-play-btn:active{background:rgba(255,255,255,0.4);}' +
                '.conv-bubble-voice .vb-play-btn svg{width:16px;height:16px;fill:#fff;stroke:none;}' +
                '.conv-bubble-voice .vb-wave{display:flex;align-items:center;gap:2px;flex:1;}' +
                '.conv-bubble-voice .vb-wave span{display:inline-block;border-radius:2px;background:rgba(255,255,255,0.8);}' +
                '.conv-bubble-voice.playing .vb-wave span{animation:vbWave 0.6s ease-in-out infinite;}' +
                '.conv-bubble-voice.playing .vb-wave span:nth-child(2){animation-delay:0.1s;}' +
                '.conv-bubble-voice.playing .vb-wave span:nth-child(3){animation-delay:0.2s;}' +
                '.conv-bubble-voice.playing .vb-wave span:nth-child(4){animation-delay:0.1s;}' +
                '@keyframes vbWave{0%,100%{transform:scaleY(0.4)}50%{transform:scaleY(1)}}' +
                '.conv-bubble-voice .vb-dur{font-size:12px;color:rgba(255,255,255,0.8);flex-shrink:0;}';
            document.head.appendChild(_vs);
        }

        function _startVoiceInput() {
            if (_voiceRecording) {
                /* 二次点击 → 停止录音 */
                if (_mediaRecorder && _mediaRecorder.state === 'recording') {
                    _mediaRecorder.stop();
                }
                return;
            }

            /* 请求麦克风权限 */
            navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
                _voiceRecording = true;
                var chunks = [];
                var startTime = Date.now();
                var sttText = '';   /* Web Speech API 识别到的文字 */

                /* ── MediaRecorder 录音 ── */
                var mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
                    ? 'audio/webm;codecs=opus'
                    : (MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : 'audio/webm');
                _mediaRecorder = new MediaRecorder(stream, { mimeType: mimeType });

                _mediaRecorder.ondataavailable = function (e) {
                    if (e.data && e.data.size > 0) chunks.push(e.data);
                };

                _mediaRecorder.onstop = function () {
                    _voiceRecording = false;
                    stream.getTracks().forEach(function (t) { t.stop(); });
                    overlay.remove();

                    var duration = Math.round((Date.now() - startTime) / 1000);
                    if (duration < 1) return; /* 太短不发送 */

                    var blob = new Blob(chunks, { type: mimeType });
                    var audioUrl = URL.createObjectURL(blob);

                    /* ── 发送语音气泡（显示用） ── */
                    _sendVoiceMsg(audioUrl, duration, sttText);
                };

                /* ── Web Speech API 后台识别（仅为转文字给 AI）── */
                var SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
                if (SpeechRecognition) {
                    var lang = localStorage.getItem('voice_stt_lang') || 'zh-CN';
                    _recognition = new SpeechRecognition();
                    _recognition.lang = lang;
                    _recognition.continuous = true;
                    _recognition.interimResults = false;
                    _recognition.maxAlternatives = 1;
                    _recognition.onresult = function (e) {
                        for (var i = e.resultIndex; i < e.results.length; i++) {
                            if (e.results[i].isFinal) {
                                sttText += e.results[i][0].transcript;
                            }
                        }
                        /* 实时显示识别到的文字（辅助提示） */
                        var interimEl = overlay.querySelector('#voiceInterim');
                        if (interimEl) interimEl.textContent = sttText || '正在聆听…';
                    };
                    _recognition.onerror = function () { /* 识别失败无所谓，仍发语音气泡 */ };
                    try { _recognition.start(); } catch (e) { }
                }

                /* ── 录音浮层 ── */
                var overlay = document.createElement('div');
                overlay.style.cssText =
                    'position:absolute;bottom:0;left:0;right:0;z-index:3200;' +
                    'background:rgba(0,0,0,0.84);backdrop-filter:blur(16px);' +
                    '-webkit-backdrop-filter:blur(16px);' +
                    'border-radius:20px 20px 0 0;padding:30px 20px 40px;' +
                    'display:flex;flex-direction:column;align-items:center;gap:18px;' +
                    'color:#fff;font-size:15px;';
                overlay.innerHTML =
                    '<div style="font-size:12px;color:rgba(255,255,255,0.45);letter-spacing:2px;">● REC</div>' +
                    '<div style="display:flex;align-items:flex-end;gap:5px;height:44px;">' +
                    '<span class="vw-bar"></span><span class="vw-bar"></span><span class="vw-bar"></span>' +
                    '<span class="vw-bar"></span><span class="vw-bar"></span></div>' +
                    '<div id="voiceInterim" style="min-height:20px;font-size:13px;' +
                    'color:rgba(255,255,255,0.6);text-align:center;max-width:88%;word-break:break-all;">正在聆听…</div>' +
                    '<div id="voiceTimer" style="font-size:28px;font-weight:300;letter-spacing:2px;">0:00</div>' +
                    '<button id="voiceStopBtn" style="width:64px;height:64px;border-radius:50%;' +
                    'background:#ff3b30;border:none;display:flex;align-items:center;justify-content:center;' +
                    'cursor:pointer;box-shadow:0 4px 20px rgba(255,59,48,0.45);">' +
                    '<svg viewBox="0 0 24 24" style="width:24px;height:24px;fill:#fff;stroke:none;">' +
                    '<rect x="6" y="6" width="12" height="12" rx="2"/></svg></button>' +
                    '<div style="font-size:12px;color:rgba(255,255,255,0.35);">点击停止并发送</div>';
                panel.appendChild(overlay);

                /* 计时器 */
                var _timerEl = overlay.querySelector('#voiceTimer');
                var _timerInterval = setInterval(function () {
                    if (!_voiceRecording) { clearInterval(_timerInterval); return; }
                    var sec = Math.floor((Date.now() - startTime) / 1000);
                    _timerEl.textContent = Math.floor(sec / 60) + ':' + ('0' + (sec % 60)).slice(-2);
                }, 500);

                overlay.querySelector('#voiceStopBtn').addEventListener('click', function () {
                    clearInterval(_timerInterval);
                    if (_recognition) { try { _recognition.stop(); } catch (e) { } }
                    if (_mediaRecorder && _mediaRecorder.state === 'recording') {
                        _mediaRecorder.stop();
                    }
                });

                _mediaRecorder.start(200); /* 每200ms收一次chunk */

            }).catch(function (err) {
                var t = document.getElementById('toast');
                if (t) {
                    t.textContent = '麦克风权限被拒绝';
                    t.classList.add('show');
                    clearTimeout(t._tid);
                    t._tid = setTimeout(function () { t.classList.remove('show'); }, 2200);
                }
            });
        }

        /* ── 发送语音消息 ── */
        function _sendVoiceMsg(audioUrl, duration, sttText) {
            var idx = history.length;
            /* history 里存文字（供 AI 理解），UI 显示语音气泡 */
            var aiContent = sttText
                ? '[语音消息：' + sttText + ']'
                : '[用户发送了一条 ' + duration + ' 秒的语音消息，内容未能识别]';
            history.push({ role: 'user', content: aiContent, voiceUrl: audioUrl, voiceDur: duration });
            _saveHistory();
            _appendVoiceBubble(convBody, audioUrl, duration, true, idx);
            /* ★ 不调用 _triggerAI()，等用户点续写键 ★ */
        }

        /* ── 渲染语音气泡 ── */
        function _appendVoiceBubble(body, audioUrl, duration, animate, hidx) {
            var wrap = document.createElement('div');
            wrap.className = 'conv-msg-wrap conv-msg-user' + (animate ? ' conv-msg-in' : '');
            if (hidx !== undefined) wrap.dataset.hidx = String(hidx);
            wrap.dataset.bubbleText = '[语音 ' + duration + 's]';

            var bubble = document.createElement('div');
            bubble.className = 'conv-bubble conv-bubble-voice';

            /* 波形柱（静态，播放时动画） */
            var heights = [10, 18, 28, 22, 32, 16, 26, 20, 14, 24];
            var waveHtml = heights.map(function (h) {
                return '<span style="width:3px;height:' + h + 'px;"></span>';
            }).join('');

            bubble.innerHTML =
                '<button class="vb-play-btn" title="播放语音">' +
                '<svg viewBox="0 0 24 24"><polygon points="5,3 19,12 5,21"/></svg>' +
                '</button>' +
                '<div class="vb-wave">' + waveHtml + '</div>' +
                '<span class="vb-dur">' + Math.floor(duration / 60) + ':' + ('0' + (duration % 60)).slice(-2) + '</span>';

            /* 播放逻辑 */
            var _audio = null;
            var _playing = false;
            var playBtn = bubble.querySelector('.vb-play-btn');
            playBtn.addEventListener('click', function (e) {
                e.stopPropagation();
                if (_playing && _audio) {
                    _audio.pause();
                    _audio.currentTime = 0;
                    _playing = false;
                    bubble.classList.remove('playing');
                    playBtn.innerHTML = '<svg viewBox="0 0 24 24"><polygon points="5,3 19,12 5,21"/></svg>';
                    return;
                }
                _audio = new Audio(audioUrl);
                _playing = true;
                bubble.classList.add('playing');
                playBtn.innerHTML = '<svg viewBox="0 0 24 24"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>';
                _audio.play();
                _audio.onended = function () {
                    _playing = false;
                    bubble.classList.remove('playing');
                    playBtn.innerHTML = '<svg viewBox="0 0 24 24"><polygon points="5,3 19,12 5,21"/></svg>';
                };
            });

            wrap.appendChild(bubble);
            body.appendChild(wrap);
            _scrollBottom(body);
            if (hidx !== undefined) _bindBubbleMenu(bubble, wrap, hidx);
            return wrap;
        }

        /* ════════════════════════════════════════
           发消息：只存历史 + 显示气泡，不触发AI
           ════════════════════════════════════════ */
        function _sendUserMsg(txt) {
            var quote = _quotedMsg;
            _quotedMsg = null;
            quotePreview.style.display = 'none';
            var idx = history.length;
            var entry = { role: 'user', content: txt };
            if (quote) entry.quote = quote;
            history.push(entry);
            _saveHistory();
            convInput.value = '';
            convInput.style.height = 'auto';
            _appendBubble(convBody, true, txt, true, idx, quote);
            /* ★ 不调用 _triggerAI()，等用户点续写键 ★ */
        }

        /* ════════════════════════════════════════
          发送表情包：图片气泡
          ════════════════════════════════════════ */
        function _sendEmojiMsg(item) {
            var idx = history.length;
            var entry = { role: 'user', content: '[emoji:' + item.label + ':' + item.url + ']', emojiItem: item };
            history.push(entry);
            _saveHistory();
            /* 渲染图片气泡 */
            _appendEmojiBubble(convBody, item, true, idx);
        }

        /* ════════════════════════════════════════
           _triggerAI：流式边读边切多气泡
           ════════════════════════════════════════ */
        function _triggerAI(retryIdx, retryHint) {
            if (convContinue.disabled) return;
            convContinue.disabled = true;
            convSendBtn.disabled = true;
            convStatusTxt.textContent = '正在输入中…';
            var dot = panel.querySelector('.conv-status-dot');
            if (dot) dot.classList.add('typing');

            var slice = (retryIdx !== undefined) ? history.slice(0, retryIdx) : history.slice();
            var msgs = [{ role: 'system', content: systemPrompt }];
            if (retryHint) {
                msgs[0].content += '\n\n# 本轮回复特别要求（仅本次有效）\n';
                msgs[0].content += '用户希望风格调整为：「' + retryHint + '」\n';
                msgs[0].content += '请在完全不OOC、严格贴合人设的前提下，将此风格自然融入本次回复。这只是风格微调，不是改变角色本质。\n';
            }
            slice.forEach(function (m) {
                if (!m.recalled) msgs.push({ role: m.role, content: m.content });
            });

            var aiIdx = history.length;
            history.push({ role: 'assistant', content: '' });

            /* 流式状态 */
            var fullText = '';
            var bubbles = [];

            /* 先创建第一个 loading 气泡 */
            var curWrap = _appendBubbleRaw(convBody, false, '…', true, aiIdx);
            var curTextEl = curWrap.querySelector('.conv-bubble-text');
            bubbles.push(curWrap);

            _callAPI(msgs,
                /* onChunk：只追加文本，不做任何分割 */
                function (chunk) {
                    fullText += chunk;
                    /* 实时把最新段落显示在当前气泡里（最后一个双换行之后的内容） */
                    var parts = fullText.split(/\n\n+/);
                    curTextEl.textContent = parts[parts.length - 1] || '…';
                    _scrollBottom(convBody);
                },
                /* onDone：流结束后，整体解析分段 + sticker，重建所有气泡 */
                function () {
                    /* 移除流式占位气泡 */
                    bubbles.forEach(function (b) { b.remove(); });
                    bubbles = [];

                    if (fullText.trim()) {
                        /* 用 _renderAIBubbles 统一解析（支持分段 + sticker） */
                        _renderAIBubbles(convBody, fullText, true, aiIdx);
                    }
                    _onAIDone(fullText, aiIdx);
                    _scrollBottom(convBody);
                },
                /* onError */
                function (err) {
                    curTextEl.textContent = '[连接失败：' + (err || '未知错误') + ']';
                    _onAIDone(null, aiIdx);
                }
            );
        }

        function _onAIDone(text, aiIdx) {
            convContinue.disabled = false;
            convSendBtn.disabled = false;
            convStatusTxt.textContent = '在线';
            var dot = panel.querySelector('.conv-status-dot');
            if (dot) dot.classList.remove('typing');
            if (text && text.trim()) {
                history[aiIdx].content = text;
                _saveHistory();
            } else {
                history.splice(aiIdx, 1);
                convBody.querySelectorAll('.conv-msg-wrap[data-hidx="' + aiIdx + '"]').forEach(function (w) { w.remove(); });
            }
        }

        function _saveHistory() {
            try { localStorage.setItem(histKey, JSON.stringify(history.slice(-80))); } catch (e) { }
        }

        /* ════════════════════════════════════════
           气泡创建
           ════════════════════════════════════════ */
        function _renderAIBubbles(body, text, animate, hidx) {
            var lines = text.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
            if (!lines.length) lines = [text.trim()];

            /* ★ 加载表情包索引（标签→url） ★ */
            var _stickerMap = {};
            try {
                var _rr = localStorage.getItem('chat_emoji_groups');
                if (_rr) {
                    JSON.parse(_rr).forEach(function (g) {
                        (g.items || []).forEach(function (it) {
                            _stickerMap[it.label] = it.url;
                        });
                    });
                }
            } catch (e) { }

            var firstBubble = true;
            lines.forEach(function (line) {
                /* 把一行里的 [sticker:xxx] 切分为混合片段 */
                var stickerRe = /\[sticker:([^\]]+)\]/g;
                var segments = [];
                var lastIdx = 0, m;
                while ((m = stickerRe.exec(line)) !== null) {
                    if (m.index > lastIdx) {
                        segments.push({ type: 'text', val: line.slice(lastIdx, m.index).trim() });
                    }
                    segments.push({ type: 'sticker', val: m[1].trim() });
                    lastIdx = m.index + m[0].length;
                }
                if (lastIdx < line.length) {
                    var tail = line.slice(lastIdx).trim();
                    if (tail) segments.push({ type: 'text', val: tail });
                }
                if (!segments.length) segments = [{ type: 'text', val: line }];

                segments.forEach(function (seg) {
                    if (seg.type === 'sticker') {
                        var url = _stickerMap[seg.val];
                        if (url) {
                            /* 有匹配url → 渲染图片气泡（char侧） */
                            var wrap2 = document.createElement('div');
                            wrap2.className = 'conv-msg-wrap conv-msg-char' + (firstBubble && animate ? ' conv-msg-in' : '');
                            if (hidx !== undefined) wrap2.dataset.hidx = String(hidx);
                            wrap2.dataset.bubbleText = '[sticker:' + seg.val + ']';
                            var bub2 = document.createElement('div');
                            bub2.className = 'conv-bubble conv-bubble-emoji conv-bubble-emoji-char';
                            var img2 = document.createElement('img');
                            img2.src = url;
                            img2.alt = seg.val;
                            img2.title = seg.val;
                            img2.className = 'conv-emoji-img';
                            bub2.appendChild(img2);
                            wrap2.appendChild(bub2);
                            body.appendChild(wrap2);
                            _scrollBottom(body);
                            _bindBubbleMenu(bub2, wrap2, hidx);
                            firstBubble = false;
                        } else {
                            /* 找不到url → 当普通文字渲染 */
                            var wrap3 = _appendBubbleRaw(body, false, '[' + seg.val + ']', firstBubble && animate, hidx);
                            wrap3.dataset.bubbleText = '[' + seg.val + ']';
                            _bindBubbleMenu(wrap3.querySelector('.conv-bubble'), wrap3, hidx);
                            firstBubble = false;
                        }
                    } else if (seg.val) {
                        var wrap4 = _appendBubbleRaw(body, false, seg.val, firstBubble && animate, hidx);
                        wrap4.dataset.bubbleText = seg.val;
                        _bindBubbleMenu(wrap4.querySelector('.conv-bubble'), wrap4, hidx);
                        firstBubble = false;
                    }
                });
            });
        }

        function _appendBubbleRaw(body, isUser, text, animate, hidx) {
            var wrap = document.createElement('div');
            wrap.className = 'conv-msg-wrap ' + (isUser ? 'conv-msg-user' : 'conv-msg-char');
            if (animate) wrap.classList.add('conv-msg-in');
            if (hidx !== undefined) wrap.dataset.hidx = String(hidx);
            wrap.dataset.bubbleText = text;

            var bubble = document.createElement('div');
            bubble.className = 'conv-bubble';

            var textEl = document.createElement('div');
            textEl.className = 'conv-bubble-text';
            textEl.textContent = text;
            bubble.appendChild(textEl);
            wrap.appendChild(bubble);
            body.appendChild(wrap);
            _scrollBottom(body);
            return wrap;
        }

        function _appendBubble(body, isUser, text, animate, hidx, quote) {
            /* ★ 识别表情包消息 [emoji:label:url]，直接渲染图片气泡 ★ */
            var emojiMatch = /^\[emoji:([^\]]+?):((https?:\/\/|data:image\/)[^\]]+)\]$/.exec((text || '').trim());
            if (emojiMatch) {
                return _appendEmojiBubble(body, { label: emojiMatch[1], url: emojiMatch[2] }, animate, hidx);
            }

            var wrap = document.createElement('div');
            wrap.className = 'conv-msg-wrap ' + (isUser ? 'conv-msg-user' : 'conv-msg-char');
            if (animate) wrap.classList.add('conv-msg-in');
            if (hidx !== undefined) wrap.dataset.hidx = String(hidx);

            var bubble = document.createElement('div');
            bubble.className = 'conv-bubble';

            if (quote && quote.content) {
                var qEl = document.createElement('div');
                qEl.className = 'conv-bubble-quote';
                qEl.textContent = (quote.role === 'user' ? '我：' : charName + '：') +
                    quote.content.slice(0, 30) + (quote.content.length > 30 ? '…' : '');
                bubble.appendChild(qEl);
            }

            var textEl = document.createElement('div');
            textEl.className = 'conv-bubble-text';
            textEl.textContent = text;
            bubble.appendChild(textEl);
            wrap.appendChild(bubble);
            body.appendChild(wrap);
            _scrollBottom(body);

            if (hidx !== undefined) _bindBubbleMenu(bubble, wrap, hidx);
            return wrap;
        }

        function _appendRecalledEl(body, isUser, hidx) {
            var el = document.createElement('div');
            el.className = 'conv-msg-recalled';
            el.textContent = isUser ? '你撤回了一条消息' : charName + ' 撤回了一条消息';
            if (hidx !== undefined) el.dataset.hidx = String(hidx);
            body.appendChild(el);
            return el;
        }

        /* ── 表情包图片气泡 ── */
        function _appendEmojiBubble(body, item, animate, hidx) {
            var wrap = document.createElement('div');
            wrap.className = 'conv-msg-wrap conv-msg-user' + (animate ? ' conv-msg-in' : '');
            if (hidx !== undefined) wrap.dataset.hidx = String(hidx);
            wrap.dataset.bubbleText = '[emoji:' + item.label + ':' + item.url + ']';

            var bubble = document.createElement('div');
            bubble.className = 'conv-bubble conv-bubble-emoji';

            var img = document.createElement('img');
            img.src = item.url;
            img.alt = item.label;
            img.title = item.label;
            img.className = 'conv-emoji-img';
            bubble.appendChild(img);
            wrap.appendChild(bubble);
            body.appendChild(wrap);
            _scrollBottom(body);

            /* ★ 绑定气泡菜单（与普通文字气泡一致） ★ */
            if (hidx !== undefined) _bindBubbleMenu(bubble, wrap, hidx);

            return wrap;
        }

        /* ════════════════════════════════════════
           气泡点击/长按菜单
           ════════════════════════════════════════ */
        function _bindBubbleMenu(bubble, wrap, hidx) {
            var timer = null, sx = 0, sy = 0, longPressed = false;

            bubble.addEventListener('touchstart', function (e) {
                longPressed = false;
                sx = e.touches[0].clientX;
                sy = e.touches[0].clientY;
                timer = setTimeout(function () {
                    longPressed = true;
                    timer = null;
                    if (_multiMode) { _toggleSelect(wrap, hidx); }
                    else { _showBubbleMenu(wrap, hidx); }
                }, 320);
            }, { passive: true });

            bubble.addEventListener('touchmove', function (e) {
                if (!timer) return;
                if (Math.abs(e.touches[0].clientX - sx) > 12 ||
                    Math.abs(e.touches[0].clientY - sy) > 12) {
                    clearTimeout(timer); timer = null;
                }
            }, { passive: true });

            bubble.addEventListener('touchend', function (e) {
                if (timer) { clearTimeout(timer); timer = null; }
                if (longPressed) { longPressed = false; e.preventDefault(); }
            });

            bubble.addEventListener('click', function (e) {
                e.stopPropagation();
                if (_multiMode) { _toggleSelect(wrap, hidx); }
                else { _showBubbleMenu(wrap, hidx); }
            });

            bubble.addEventListener('contextmenu', function (e) {
                e.preventDefault();
                _showBubbleMenu(wrap, hidx);
            });
        }

        /* ════════════════════════════════════════
           显示气泡菜单
           ════════════════════════════════════════ */
        function _showBubbleMenu(wrap, hidx) {
            panel.querySelectorAll('.bubble-menu-mask').forEach(function (el) { el.remove(); });

            var m = history[hidx];
            if (!m || m.recalled) return;
            var isUser = m.role === 'user';

            // 第 718~730 行 items 数组，改为：
            var items = [
                {
                    key: 'retry', label: '重回', show: !isUser,
                    icon: '<polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 .49-3.51"/>'
                },
                {
                    key: 'edit', label: '编辑', show: true,
                    icon: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>'
                },
                {
                    key: 'recall', label: '撤回', show: isUser,
                    icon: '<polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/>'
                },
                {
                    key: 'quote', label: '引用', show: true,
                    icon: '<path d="M3 21c3 0 7-1 7-8V5c0-1.25-.756-2.017-2-2H4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2 1 0 1 0 1 1v1c0 1-1 2-2 2s-1 .008-1 1.031V20c0 1 0 1 1 1z"/><path d="M15 21c3 0 7-1 7-8V5c0-1.25-.757-2.017-2-2h-4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2h.75c0 2.25.25 4-2.75 4v3c0 1 0 1 1 1z"/>'
                },
                {
                    key: 'favorite', label: '收藏', show: true,
                    icon: '<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>'
                },
                { key: 'sep' },
                {
                    key: 'delete', label: '删除', show: true, danger: true,
                    icon: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/>'
                },
                {
                    key: 'multi', label: '多选', show: true,
                    icon: '<polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>'
                },
            ];

            var mask = document.createElement('div');
            mask.className = 'bubble-menu-mask';
            mask.style.cssText = 'position:absolute;top:0;left:0;right:0;bottom:0;z-index:3000;background:transparent;pointer-events:auto;';

            var menu = document.createElement('div');
            menu.className = 'bubble-menu';
            menu.style.cssText = [
                'position:absolute', 'z-index:3001',
                'background:rgba(28,28,30,.96)',
                'backdrop-filter:blur(12px)', '-webkit-backdrop-filter:blur(12px)',
                'border-radius:14px', 'padding:4px 0', 'min-width:130px',
                'box-shadow:0 8px 32px rgba(0,0,0,.28)',
                'overflow:hidden', 'pointer-events:auto',
            ].join(';');

            items.forEach(function (it) {
                if (it.show === false) return;
                if (it.key === 'sep') {
                    var sep = document.createElement('div');
                    sep.style.cssText = 'height:1px;background:rgba(255,255,255,.12);margin:2px 0;';
                    menu.appendChild(sep);
                    return;
                }
                var row = document.createElement('div');
                row.style.cssText = [
                    'display:flex', 'align-items:center', 'gap:10px',
                    'padding:11px 16px', 'font-size:14px',
                    'color:' + (it.danger ? '#ff453a' : '#fff'),
                    'cursor:pointer', 'white-space:nowrap',
                    '-webkit-tap-highlight-color:transparent', 'user-select:none',
                ].join(';');
                row.innerHTML =
                    '<svg viewBox="0 0 24 24" style="width:16px;height:16px;stroke:currentColor;fill:none;' +
                    'stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex-shrink:0">' +
                    it.icon + '</svg>' + it.label;

                var _fired = false;
                function _doAction(ev) {
                    ev.stopPropagation();
                    if (ev.cancelable) ev.preventDefault();
                    if (_fired) return;
                    _fired = true;
                    mask.remove();
                    _handleMenuAction(it.key, hidx, wrap, m);
                }
                row.addEventListener('touchend', _doAction);
                row.addEventListener('click', _doAction);
                row.addEventListener('touchstart', function () { row.style.background = 'rgba(255,255,255,.08)'; }, { passive: true });
                row.addEventListener('touchcancel', function () { row.style.background = ''; }, { passive: true });
                row.addEventListener('mousedown', function () { row.style.background = 'rgba(255,255,255,.08)'; });
                row.addEventListener('mouseup', function () { row.style.background = ''; });
                menu.appendChild(row);
            });

            mask.appendChild(menu);
            panel.appendChild(mask);

            var br = wrap.getBoundingClientRect();
            var pr = panel.getBoundingClientRect();
            var mW = 140;
            var visibleItems = items.filter(function (it) { return it.show !== false && it.key !== 'sep'; }).length;
            var mH = visibleItems * 44 + 10;
            var top = br.bottom - pr.top + 8;
            var left = isUser ? (br.right - pr.left - mW) : (br.left - pr.left);
            if (top + mH > panel.offsetHeight - 10) top = br.top - pr.top - mH - 8;
            top = Math.max(60, top);
            left = Math.max(6, Math.min(left, panel.offsetWidth - mW - 6));
            menu.style.top = top + 'px';
            menu.style.left = left + 'px';

            mask.addEventListener('touchend', function (e) {
                if (e.target === mask) { e.preventDefault(); mask.remove(); }
            });
            mask.addEventListener('click', function (e) {
                if (e.target === mask) mask.remove();
            });
        }

        /* ════════════════════════════════════════
           菜单动作处理
           ════════════════════════════════════════ */
        function _handleMenuAction(key, hidx, wrap, m) {
            var isUser = m.role === 'user';

            if (key === 'retry') {
                var dlg = _makeSheet([
                    '<div class="retry-dialog-title">重回期望</div>',
                    '<div class="retry-dialog-hint">可选填：希望这轮回复有什么变化？（保持人设不OOC）</div>',
                    '<textarea class="retry-dialog-input" id="retryHintInput" placeholder="如：温柔一点、更简短…"></textarea>',
                    '<div class="retry-dialog-btns">',
                    '<button class="retry-dialog-cancel" id="dlgCancel">取消</button>',
                    '<button class="retry-dialog-confirm" id="dlgConfirm">重新生成</button>',
                    '</div>',
                ].join(''));
                panel.appendChild(dlg);
                setTimeout(function () { dlg.querySelector('#retryHintInput').focus(); }, 80);
                dlg.querySelector('#dlgCancel').onclick = function () { dlg.remove(); };
                dlg.querySelector('#dlgConfirm').onclick = function () {
                    var hint = dlg.querySelector('#retryHintInput').value.trim();
                    dlg.remove();
                    history.splice(hidx);
                    convBody.querySelectorAll('.conv-msg-wrap,.conv-msg-recalled').forEach(function (w) {
                        if (parseInt(w.dataset.hidx, 10) >= hidx) w.remove();
                    });
                    _saveHistory();
                    _triggerAI(hidx, hint);
                };
            }

            if (key === 'edit') {
                var dlg = _makeSheet([
                    '<div class="edit-bubble-title">编辑消息</div>',
                    '<textarea class="edit-bubble-input" id="editInput">' + _escHtml(m.content) + '</textarea>',
                    '<div class="edit-bubble-btns">',
                    '<button class="edit-bubble-cancel" id="dlgCancel">取消</button>',
                    '<button class="edit-bubble-confirm" id="dlgConfirm">保存</button>',
                    '</div>',
                ].join(''));
                panel.appendChild(dlg);
                var inp = dlg.querySelector('#editInput');
                setTimeout(function () {
                    inp.focus();
                    inp.setSelectionRange(inp.value.length, inp.value.length);
                }, 80);
                dlg.querySelector('#dlgCancel').onclick = function () { dlg.remove(); };
                dlg.querySelector('#dlgConfirm').onclick = function () {
                    var t = inp.value.trim();
                    if (!t) return;
                    m.content = t;
                    _saveHistory();
                    var te = convBody.querySelector('.conv-msg-wrap[data-hidx="' + hidx + '"] .conv-bubble-text');
                    if (te) te.textContent = t;
                    dlg.remove();
                };
                dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.remove(); });
            }

            if (key === 'recall') {
                m.recalled = true; m.content = '';
                _saveHistory();
                var wraps = convBody.querySelectorAll('.conv-msg-wrap[data-hidx="' + hidx + '"]');
                var el = document.createElement('div');
                el.className = 'conv-msg-recalled';
                el.textContent = isUser ? '你撤回了一条消息' : charName + ' 撤回了一条消息';
                el.dataset.hidx = String(hidx);
                wraps[0].replaceWith(el);
                for (var i = 1; i < wraps.length; i++) wraps[i].remove();
            }

            if (key === 'quote') {
                _quotedMsg = { index: hidx, role: m.role, content: m.content };
                quoteText.textContent = (m.role === 'user' ? '我：' : charName + '：') +
                    m.content.slice(0, 40) + (m.content.length > 40 ? '…' : '');
                quotePreview.style.display = 'flex';
                convInput.focus();
            }

            if (key === 'delete') {
                history.splice(hidx, 1);
                _saveHistory();
                _rebuildBody();
            }

            if (key === 'favorite') {
                var bubbleContent = wrap.dataset.bubbleText || m.content;

                var FAV_KEY = 'chat_favorites';
                var favList = [];
                try { favList = JSON.parse(localStorage.getItem(FAV_KEY) || '[]'); } catch (e) { }
                var already = favList.some(function (f) {
                    return f.charId === char.id && f.content === bubbleContent && f.role === m.role;
                });
                if (already) {
                    var t = document.getElementById('toast');
                    if (t) {
                        t.textContent = '已在收藏中';
                        t.classList.add('show');
                        clearTimeout(t._tid);
                        t._tid = setTimeout(function () { t.classList.remove('show'); }, 1800);
                    }
                    return;
                }
                /* ★ 只存 charId，头像在收藏页渲染时从 IndexedDB 异步读取，避免 base64 撑爆 localStorage ★ */
                favList.unshift({
                    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
                    charId: char.id,
                    charName: charName,
                    charAvatar: '',          /* 不存 base64，收藏页自己读 IndexedDB */
                    role: m.role,
                    content: bubbleContent,
                    time: Date.now(),
                });
                try { localStorage.setItem(FAV_KEY, JSON.stringify(favList)); } catch (e) { }
                var t = document.getElementById('toast');
                if (t) {
                    t.textContent = '⭐ 已收藏';
                    t.classList.add('show');
                    clearTimeout(t._tid);
                    t._tid = setTimeout(function () { t.classList.remove('show'); }, 1800);
                }
            }
            if (key === 'multi') _enterMultiMode();
        }

        /* ── 底部弹出 sheet ── */
        function _makeSheet(innerHTML) {
            var mask = document.createElement('div');
            mask.style.cssText = 'position:absolute;top:0;left:0;right:0;bottom:0;z-index:3100;' +
                'background:rgba(0,0,0,.45);display:flex;align-items:flex-end;justify-content:center;';
            var box = document.createElement('div');
            box.style.cssText = 'background:#fff;border-radius:20px 20px 0 0;padding:20px 18px 32px;' +
                'width:100%;max-width:480px;box-sizing:border-box;';
            box.innerHTML = innerHTML;
            mask.appendChild(box);
            return mask;
        }

        /* ════════════════════════════════════════
           多选模式
           ════════════════════════════════════════ */
        function _enterMultiMode() {
            _multiMode = true; _multiSelected = [];
            convBody.querySelectorAll('.conv-msg-wrap').forEach(function (w) {
                w.classList.add('multi-select-mode');
            });
            _multiBar = document.createElement('div');
            _multiBar.className = 'conv-multiselect-bar';
            _multiBar.innerHTML =
                '<button class="conv-multiselect-cancel" id="msCancel">取消</button>' +
                '<span class="conv-multiselect-count" id="msCount">已选 0 条</span>' +
                '<button class="conv-multiselect-del" id="msDel">删除</button>';
            panel.appendChild(_multiBar);
            _multiBar.querySelector('#msCancel').onclick = _exitMultiMode;
            _multiBar.querySelector('#msDel').onclick = function () {
                if (!_multiSelected.length) return;
                var uniq = _multiSelected.filter(function (v, i, a) { return a.indexOf(v) === i; });
                uniq.sort(function (a, b) { return b - a; });
                uniq.forEach(function (i) { history.splice(i, 1); });
                _saveHistory();
                _exitMultiMode();
                _rebuildBody();
            };
        }

        function _exitMultiMode() {
            _multiMode = false; _multiSelected = [];
            convBody.querySelectorAll('.conv-msg-wrap').forEach(function (w) {
                w.classList.remove('multi-select-mode', 'selected');
            });
            if (_multiBar) { _multiBar.remove(); _multiBar = null; }
        }

        function _toggleSelect(wrap, hidx) {
            var pos = _multiSelected.indexOf(hidx);
            if (pos === -1) { _multiSelected.push(hidx); wrap.classList.add('selected'); }
            else { _multiSelected.splice(pos, 1); wrap.classList.remove('selected'); }
            if (_multiBar) {
                var c = _multiBar.querySelector('#msCount');
                if (c) c.textContent = '已选 ' + _multiSelected.length + ' 条';
            }
        }

        function _rebuildBody() {
            convBody.innerHTML = '';
            history.forEach(function (m, i) {
                if (m.recalled) {
                    _appendRecalledEl(convBody, m.role === 'user', i);
                } else if (m.role === 'assistant') {
                    _renderAIBubbles(convBody, m.content, false, i);
                } else if (m.voiceUrl) {
                    _appendVoiceBubble(convBody, m.voiceUrl, m.voiceDur || 0, false, i);
                } else if (m.emojiItem) {
                    _appendEmojiBubble(convBody, m.emojiItem, false, i);
                } else {
                    _appendBubble(convBody, true, m.content, false, i, m.quote || null);
                }
            });
        }

    } /* end openConv */

    function _scrollBottom(el) { el.scrollTop = el.scrollHeight; }

    function _escHtml(s) {
        return (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    window.Chat_openConv = openConv;

})();
