/**
 * chat.js
 * Chat 应用主入口 + 底栏路由
 */
(function () {
    'use strict';

    var _panel = null;
    var _curTab = 'messages';   // ← デフォルトを messages に変更

    function openChat() {
        if (_panel) { _panel.style.display = 'flex'; _switchTab(_curTab); return; }

        _panel = document.createElement('div');
        _panel.id = 'chatPanel';
        _panel.className = 'chat-panel';
        _panel.innerHTML = [
            /* ── 顶栏 ── */
            '<header class="chat-topbar" id="chatTopbar">',
            '  <button class="chat-top-btn chat-top-back" id="chatBackHome" aria-label="返回主页">',
            '    <svg viewBox="0 0 24 24"><polyline points="15 18 9 12 15 6"/></svg>',
            '  </button>',
            '  <div class="chat-top-title" id="chatTopTitle">消息</div>',
            '  <button class="chat-top-btn chat-top-plus" id="chatTopPlus" aria-label="创建">',
            '    <svg viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
            '  </button>',
            '</header>',

            /* ── 内容区 ── */
            '<div class="chat-body" id="chatBody"></div>',

            /* ── 底部导航 ── */
            '<nav class="chat-navbar" id="chatNavbar">',
            '  <button class="chat-nav-btn active" data-tab="messages">',
            '    <svg viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
            '    <span>消息</span>',
            '  </button>',
            '  <button class="chat-nav-btn" data-tab="contacts">',
            '    <svg viewBox="0 0 24 24"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
            '    <span>联系人</span>',
            '  </button>',
            '  <button class="chat-nav-btn" data-tab="moments">',
            '    <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M8.56 2.75c4.37 6.03 6.02 9.42 8.03 17.72m2.54-15.38c-3.72 4.35-8.94 5.66-16.88 5.85m19.5 1.9c-3.5-.93-6.63-.82-8.94 0-2.58.92-5.01 2.86-7.44 6.32"/></svg>',
            '    <span>动态</span>',
            '  </button>',
            '  <button class="chat-nav-btn" data-tab="me">',
            '    <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M20 21a8 8 0 1 0-16 0"/></svg>',
            '    <span>我</span>',
            '  </button>',
            '</nav>',
        ].join('');

        document.getElementById('phoneFrame').appendChild(_panel);

        /* 返回主页 */
        _panel.querySelector('#chatBackHome').addEventListener('click', function () {
            closeChat();
        });

        /* 右上 + 按钮：弹出菜单 */
        _panel.querySelector('#chatTopPlus').addEventListener('click', function (e) {
            e.stopPropagation();
            /* 已存在则关闭 */
            var old = _panel.querySelector('#chatPlusMenu');
            if (old) { old.remove(); return; }

            var menu = document.createElement('div');
            menu.id = 'chatPlusMenu';
            menu.className = 'chat-plus-menu';
            menu.innerHTML = [
                '<button class="chat-plus-menu-item" id="plusMenuCreateChar">',
                '  <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M20 21a8 8 0 1 0-16 0"/><line x1="19" y1="3" x2="19" y2="9"/><line x1="16" y1="6" x2="22" y2="6"/></svg>',
                '  创建角色',
                '</button>',
            ].join('');
            _panel.querySelector('#chatTopbar').appendChild(menu);

            /* 点击菜单项 */
            menu.querySelector('#plusMenuCreateChar').addEventListener('click', function () {
                menu.remove();
                var btn = _panel.querySelector('#msgsCreateBtn, #ctCreateBtn');
                if (btn) btn.click();
            });

            /* 点击其他地方关闭 */
            setTimeout(function () {
                document.addEventListener('click', function _close() {
                    menu.remove();
                    document.removeEventListener('click', _close);
                });
            }, 0);
        });

        _panel.querySelector('#chatNavbar').addEventListener('click', function (e) {
            var btn = e.target.closest('.chat-nav-btn');
            if (!btn) return;
            _switchTab(btn.dataset.tab);
        });

        _switchTab('messages');   // ← デフォルトタブ
    }

    function closeChat() {
        if (_panel) _panel.style.display = 'none';
    }

    function _switchTab(tab) {
        _curTab = tab;
        _panel.querySelectorAll('.chat-nav-btn').forEach(function (b) {
            b.classList.toggle('active', b.dataset.tab === tab);
        });

        /* 同步顶栏标题 */
        var titleMap = { messages: '消息', contacts: '联系人', moments: '动态', me: '我' };
        var topTitle = _panel.querySelector('#chatTopTitle');
        if (topTitle) topTitle.textContent = titleMap[tab] || '';

        var body = _panel.querySelector('#chatBody');

        /* ★ 残存オーバーレイ・ダイアログを全て除去してからリセット */
        body.querySelectorAll('.me-overlay, .bg-crop-overlay, .char-dialog-mask').forEach(function (el) {
            el.remove();
        });
        body.innerHTML = '';

        switch (tab) {
            case 'messages': _renderMessages(body); break;
            case 'contacts': _renderContacts(body); break;
            case 'moments': _renderMoments(body); break;
            case 'me': _renderMe(body); break;
        }
    }

    function _renderMessages(body) {
        if (window.Chat_renderMessages) {
            window.Chat_renderMessages(body);
        } else {
            body.innerHTML = _placeholder('消息', '模块加载中…',
                '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>');
        }
    }

    function _renderContacts(body) {
        if (window.Chat_renderContacts) {
            window.Chat_renderContacts(body);
        } else {
            body.innerHTML = _placeholder('联系人', '模块加载中…',
                '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>');
        }
    }

    function _renderMoments(body) {
        body.innerHTML = _placeholder('动态', '即将上线',
            '<circle cx="12" cy="12" r="10"/>');
    }

    function _renderMe(body) {
        if (window.Chat_renderMe) {
            window.Chat_renderMe(body);
        }
    }

    function _placeholder(title, sub, svgPath) {
        return [
            '<div class="chat-placeholder-wrap">',
            '  <div class="chat-placeholder-icon">',
            '    <svg viewBox="0 0 24 24">' + svgPath + '</svg>',
            '  </div>',
            '  <div class="chat-placeholder-text">' + title + '</div>',
            '  <div class="chat-placeholder-sub">' + sub + '</div>',
            '</div>',
        ].join('');
    }

    window.Chat_open = openChat;
    window.Chat_close = closeChat;

})();
