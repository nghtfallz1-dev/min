// API Configuration
const API_URL = '/api';

// API Helper
async function api(endpoint, options = {}) {
    const res = await fetch(`${API_URL}${endpoint}`, {
        headers: { 'Content-Type': 'application/json' },
        ...options,
        body: options.body ? JSON.stringify(options.body) : undefined
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
}

// Local session storage
const Session = {
    get: () => {
        const data = localStorage.getItem('phase_session');
        return data ? JSON.parse(data) : null;
    },
    set: (user) => localStorage.setItem('phase_session', JSON.stringify(user)),
    clear: () => localStorage.removeItem('phase_session')
};

// State
let currentUser = null;
let windows = [];
let windowZ = 100;
let isRegistering = false;
let tempAvatar = null;
let lastSeenMessages = {}; 

// DOM
const authScreen = document.getElementById('authScreen');
const desktop = document.getElementById('desktop');

// Init
async function init() {
    createToast();
    setupAuth();
    
    const savedSession = Session.get();
    if (savedSession) {
        try {
            const user = await api(`/users/${savedSession.nickname}`);
            currentUser = user;
            showDesktop();
        } catch (e) {
            Session.clear();
        }
    }
}

// Toast
function createToast() {
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.id = 'toast';
    document.body.appendChild(toast);
}

function showToast(msg, type = '') {
    const toast = document.getElementById('toast');
    toast.textContent = msg;
    toast.className = 'toast show ' + type;
    setTimeout(() => toast.classList.remove('show'), 2500);
}

// Auth
function setupAuth() {
    const dotNick = document.getElementById('authDotNick');
    const dotPass = document.getElementById('authDotPass');
    const inputNick = document.getElementById('authNickname');
    const inputPass = document.getElementById('authPassword');
    const btn = document.getElementById('authBtn');
    const switchEl = document.getElementById('authSwitch');
    const switchText = document.getElementById('authSwitchText');
    const avatarUpload = document.getElementById('authAvatarUpload');
    const avatarInput = document.getElementById('authAvatarInput');
    
    function setupDot(dot, input) {
        dot.addEventListener('click', () => {
            const isExpanding = !dot.classList.contains('active');
            dot.classList.toggle('active');
            input.classList.toggle('expanded');
            if (isExpanding) {
                setTimeout(() => input.focus(), 300);
            }
        });
        
        input.addEventListener('focus', () => {
            if (!input.classList.contains('expanded')) {
                dot.classList.add('active');
                input.classList.add('expanded');
            }
        });
    }
    
    setupDot(dotNick, inputNick);
    setupDot(dotPass, inputPass);
    
    avatarUpload.addEventListener('click', () => avatarInput.click());
    
    avatarInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (ev) => {
                tempAvatar = ev.target.result;
                avatarUpload.style.backgroundImage = `url(${tempAvatar})`;
                avatarUpload.classList.add('has-image');
            };
            reader.readAsDataURL(file);
        }
    });
    
    switchEl.addEventListener('click', () => {
        isRegistering = !isRegistering;
        switchText.textContent = isRegistering ? 'already have account?' : 'need an account?';
        btn.textContent = isRegistering ? 'register' : 'enter';
        avatarUpload.style.display = isRegistering ? 'flex' : 'none';
        document.getElementById('authError').textContent = '';
        
        inputNick.value = '';
        inputPass.value = '';
        tempAvatar = null;
        avatarUpload.style.backgroundImage = '';
        avatarUpload.classList.remove('has-image');
    });
    
    avatarUpload.style.display = 'none';
    
    btn.addEventListener('click', handleAuth);
    inputNick.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            if (!inputPass.classList.contains('expanded')) {
                dotPass.click();
            }
            setTimeout(() => inputPass.focus(), 100);
        }
    });
    inputPass.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') handleAuth();
    });
}

async function handleAuth() {
    const inputNick = document.getElementById('authNickname');
    const inputPass = document.getElementById('authPassword');
    const error = document.getElementById('authError');
    const nickname = inputNick.value.trim().toLowerCase();
    const password = inputPass.value;
    
    error.textContent = '';
    
    if (!nickname) { error.textContent = 'enter a nickname'; return; }
    if (nickname.length < 3) { error.textContent = 'nickname min 3 characters'; return; }
    if (!password) { error.textContent = 'enter a password'; return; }
    if (password.length < 4) { error.textContent = 'password min 4 characters'; return; }
    
    try {
        const endpoint = isRegistering ? '/register' : '/login';
        const body = isRegistering 
            ? { nickname, password, avatar: tempAvatar }
            : { nickname, password };
            
        const { user } = await api(endpoint, { method: 'POST', body });
        currentUser = user;
        Session.set(user);
        showToast(isRegistering ? 'welcome to phase' : 'welcome back', 'success');
        showDesktop();
    } catch (e) {
        error.textContent = e.message;
    }
}

function showDesktop() {
    authScreen.classList.add('hidden');
    desktop.classList.remove('hidden');
    
    updateStatusBar();
    setInterval(updateStatusBar, 10000); 
    
    document.getElementById('openGlobal').addEventListener('click', openGlobalWindow);
    document.getElementById('openContacts').addEventListener('click', openContactsWindow);
    document.getElementById('openGroups').addEventListener('click', openGroupsWindow);
    document.getElementById('openSettings').addEventListener('click', openSettingsWindow);
    document.getElementById('logoutBtn').addEventListener('click', logout);
    
    setInterval(checkNewMessages, 2000);
}

function logout() {
    Session.clear();
    location.reload();
}

async function updateStatusBar() {
    const statusName = document.getElementById('statusName');
    const statusTime = document.getElementById('statusTime');
    const avatar = document.getElementById('statusAvatar');
    
    statusName.textContent = currentUser.displayName;
    statusTime.textContent = new Date().toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit'
    });
    
    if (currentUser.avatar) {
        avatar.style.backgroundImage = `url(${currentUser.avatar})`;
        avatar.textContent = '';
    } else {
        avatar.style.backgroundImage = '';
        avatar.textContent = currentUser.displayName.charAt(0).toUpperCase();
    }
    
    // Make status bar clickable to open own profile
    document.querySelector('.status-left').onclick = () => openProfileWindow(currentUser.nickname);
}

// --- Window System ---
function createWindow(title, width, height, content, type = '') {
    const win = document.createElement('div');
    win.className = 'window';
    win.dataset.type = type;
    win.innerHTML = `
        <div class="window-header">
            <span class="window-title">${title}</span>
            <button class="window-close">x</button>
        </div>
        <div class="window-content">${content}</div>
        <div class="window-resize"></div>
    `;
    
    const offset = (windows.length % 5) * 30;
    win.style.left = (100 + offset) + 'px';
    win.style.top = (60 + offset) + 'px';
    win.style.width = width + 'px';
    win.style.height = height + 'px';
    
    desktop.appendChild(win);
    windows.push(win);
    
    setupWindow(win);
    focusWindow(win);
    
    return win;
}

function setupWindow(win) {
    const header = win.querySelector('.window-header');
    const close = win.querySelector('.window-close');
    const resize = win.querySelector('.window-resize');
    
    win.addEventListener('mousedown', () => focusWindow(win));
    
    close.addEventListener('click', (e) => {
        e.stopPropagation();
        win.classList.add('closing');
        setTimeout(() => {
            win.remove();
            windows = windows.filter(w => w !== win);
        }, 200);
    });
    
    let dragging = false;
    let dragX, dragY;
    
    header.addEventListener('mousedown', (e) => {
        if (e.target === close) return;
        dragging = true;
        dragX = e.clientX - win.offsetLeft;
        dragY = e.clientY - win.offsetTop;
        document.body.style.userSelect = 'none';
    });
    
    let resizing = false;
    
    resize.addEventListener('mousedown', (e) => {
        e.stopPropagation();
        resizing = true;
        document.body.style.userSelect = 'none';
    });
    
    document.addEventListener('mousemove', (e) => {
        if (dragging) {
            win.style.left = Math.max(0, e.clientX - dragX) + 'px';
            win.style.top = Math.max(32, e.clientY - dragY) + 'px';
        }
        if (resizing) {
            win.style.width = Math.max(280, e.clientX - win.offsetLeft) + 'px';
            win.style.height = Math.max(180, e.clientY - win.offsetTop) + 'px';
        }
    });
    
    document.addEventListener('mouseup', () => {
        dragging = false;
        resizing = false;
        document.body.style.userSelect = '';
    });
}

function focusWindow(win) {
    windows.forEach(w => w.classList.remove('focused'));
    win.classList.add('focused');
    win.style.zIndex = ++windowZ;
}

function closeWindow(win) {
    win.classList.add('closing');
    setTimeout(() => {
        win.remove();
        windows = windows.filter(w => w !== win);
    }, 200);
}

// --- Chat Helpers (Images) ---
function getChatInputHTML(idSuffix) {
    return `
        <div class="chat-input-area">
            <label class="chat-attach">
                <input type="file" id="fileInput_${idSuffix}" accept="image/*" hidden>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M21.44 11.05l-9.19 9.19a6 6 0 01-8.49-8.49l9.19-9.19a4 4 0 015.66 5.66l-9.2 9.19a2 2 0 01-2.83-2.83l8.49-8.48"/>
                </svg>
            </label>
            <input type="text" class="chat-input" id="chatInput_${idSuffix}" placeholder="message..." autocomplete="off">
            <button class="chat-send" id="chatSend_${idSuffix}">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z"/>
                </svg>
            </button>
        </div>
    `;
}

async function handleImageUpload(e, sendCallback) {
    const file = e.target.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = async (ev) => {
            const base64 = ev.target.result;
            await sendCallback({ image: base64, text: '' });
        };
        reader.readAsDataURL(file);
    }
}

// --- Global Chat ---
function openGlobalWindow() {
    const existing = document.querySelector('[data-type="global"]');
    if (existing) { closeWindow(existing); return; }
    
    const content = `
        <div class="chat-container">
            <div class="chat-messages" id="globalMsgs"></div>
            ${getChatInputHTML('global')}
        </div>
    `;
    
    createWindow('global chat', 380, 450, content, 'global');
    
    const input = document.getElementById('chatInput_global');
    const send = document.getElementById('chatSend_global');
    const fileInput = document.getElementById('fileInput_global');
    
    const sendFn = async (payload) => {
        try {
            await api('/global', { method: 'POST', body: { from: currentUser.nickname, ...payload } });
            if (input) input.value = '';
            renderGlobalMessages();
        } catch (e) { showToast(e.message, 'error'); }
    };
    
    send.addEventListener('click', () => {
        const text = input.value.trim();
        if (text) sendFn({ text });
    });
    
    input.addEventListener('keypress', (e) => { 
        if (e.key === 'Enter') {
            const text = input.value.trim();
            if (text) sendFn({ text });
        }
    });
    
    fileInput.addEventListener('change', (e) => handleImageUpload(e, sendFn));
    
    renderGlobalMessages();
    input.focus();
}

async function renderGlobalMessages() {
    const container = document.getElementById('globalMsgs');
    if (!container) return;
    try {
        const messages = await api('/global');
        const users = await api('/users');
        renderMessageList(container, messages, users);
    } catch (e) {
        container.innerHTML = '<div class="chat-empty">failed to load messages</div>';
    }
}

// --- DM Chat ---
async function openChatWindow(nickname) {
    const existing = document.querySelector(`[data-chat="${nickname}"]`);
    if (existing) return focusWindow(existing);
    
    const users = await api('/users');
    const user = users[nickname];
    if (!user) return;
    
    const content = `
        <div class="chat-container">
            <div class="chat-messages" id="chatMsgs_${nickname}"></div>
            ${getChatInputHTML(nickname)}
        </div>
    `;
    
    createWindow(user.displayName, 340, 400, content, 'chat').dataset.chat = nickname;
    
    const input = document.getElementById(`chatInput_${nickname}`);
    const send = document.getElementById(`chatSend_${nickname}`);
    const fileInput = document.getElementById(`fileInput_${nickname}`);
    
    const sendFn = async (payload) => {
        try {
            const key = getConversationKey(currentUser.nickname, nickname);
            await api(`/messages/${key}`, {
                method: 'POST',
                body: { from: currentUser.nickname, to: nickname, ...payload }
            });
            if (input) input.value = '';
            renderMessages(nickname);
        } catch (e) { showToast(e.message, 'error'); }
    };
    
    send.addEventListener('click', () => {
        const text = input.value.trim();
        if (text) sendFn({ text });
    });
    
    input.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            const text = input.value.trim();
            if (text) sendFn({ text });
        }
    });
    
    fileInput.addEventListener('change', (e) => handleImageUpload(e, sendFn));
    
    // Init seen count
    const key = getConversationKey(currentUser.nickname, nickname);
    try {
        const msgs = await api(`/messages/${key}`);
        lastSeenMessages[key] = msgs.length;
    } catch(e) {}
    
    renderMessages(nickname);
    input.focus();
}

// --- Group Chat ---
async function openGroupChatWindow(groupId) {
    const existing = document.querySelector(`[data-group="${groupId}"]`);
    if (existing) return focusWindow(existing);
    
    const groups = await api('/groups');
    const group = groups[groupId];
    if (!group) return;
    
    const content = `
        <div class="chat-container">
            <div class="chat-messages" id="groupMsgs_${groupId}"></div>
            ${getChatInputHTML('group_' + groupId)}
        </div>
    `;
    
    createWindow(group.name, 360, 420, content, 'group-chat').dataset.group = groupId;
    
    const input = document.getElementById(`chatInput_group_${groupId}`);
    const send = document.getElementById(`chatSend_group_${groupId}`);
    const fileInput = document.getElementById(`fileInput_group_${groupId}`);
    
    const sendFn = async (payload) => {
        try {
            await api(`/groups/${groupId}/messages`, {
                method: 'POST',
                body: { from: currentUser.nickname, ...payload }
            });
            if (input) input.value = '';
            renderGroupMessages(groupId);
        } catch (e) { showToast(e.message, 'error'); }
    };
    
    send.addEventListener('click', () => {
        const text = input.value.trim();
        if (text) sendFn({ text });
    });
    
    input.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            const text = input.value.trim();
            if (text) sendFn({ text });
        }
    });
    
    fileInput.addEventListener('change', (e) => handleImageUpload(e, sendFn));
    
    renderGroupMessages(groupId);
    input.focus();
}

// --- Profile Window ---
async function openProfileWindow(nickname) {
    const existing = document.querySelector(`[data-profile="${nickname}"]`);
    if (existing) return focusWindow(existing);
    
    try {
        const user = await api(`/users/${nickname}`);
        const avatarStyle = user.avatar ? `background-image: url(${user.avatar})` : '';
        const initial = user.displayName.charAt(0).toUpperCase();
        
        const joinDate = new Date(user.createdAt).toLocaleDateString('en-US', { 
            year: 'numeric', month: 'short', day: 'numeric' 
        });
        
        const content = `
            <div class="profile-container">
                <div class="profile-header">
                    <div class="profile-avatar" style="${avatarStyle}">${user.avatar ? '' : initial}</div>
                    <div class="profile-names">
                        <div class="profile-display">${user.displayName}</div>
                        <div class="profile-nick">@${user.nickname}</div>
                    </div>
                </div>
                <div class="profile-body">
                    <div class="profile-bio">${user.bio ? escapeHtml(user.bio) : '<span style="color:var(--text-dim)">no bio yet</span>'}</div>
                    <div class="profile-meta">
                        <div class="profile-meta-item">
                            <span>joined</span>
                            <span>${joinDate}</span>
                        </div>
                    </div>
                    ${currentUser.nickname !== nickname ? `
                        <button class="profile-action-btn" onclick="openChatWindow('${nickname}')">send message</button>
                    ` : ''}
                </div>
            </div>
        `;
        
        createWindow(`profile: ${user.displayName}`, 300, 400, content, 'profile').dataset.profile = nickname;
        
    } catch (e) {
        showToast('failed to load profile', 'error');
    }
}


// --- Generic Message Renderer (Smart) ---
function renderMessageList(container, messages, users) {
    if (messages.length === 0) {
        if (container.innerHTML !== '<div class="chat-empty">no messages yet</div>')
            container.innerHTML = '<div class="chat-empty">no messages yet</div>';
        return;
    }
    
    const emptyMsg = container.querySelector('.chat-empty');
    if (emptyMsg) emptyMsg.remove();
    
    const currentCount = container.children.length;
    const newMessages = messages.slice(currentCount);
    
    if (newMessages.length === 0) return; 
    
    const fragment = document.createDocumentFragment();
    
    newMessages.forEach(msg => {
        const isSent = msg.from === currentUser.nickname;
        const user = users[msg.from] || { displayName: msg.from, avatar: null };
        const time = new Date(msg.time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
        
        const avatarStyle = user.avatar ? `background-image: url(${user.avatar})` : '';
        const initial = user.displayName.charAt(0).toUpperCase();
        
        const el = document.createElement('div');
        el.className = `chat-msg ${isSent ? 'sent' : 'received'}`;
        
        let contentHTML = '';
        if (msg.image) {
            contentHTML += `<img src="${msg.image}" class="chat-msg-image" onclick="window.open(this.src)">`;
        }
        if (msg.text) {
            contentHTML += `<div class="chat-msg-text">${escapeHtml(msg.text)}</div>`;
        }
        
        el.innerHTML = `
            <div class="chat-msg-avatar" style="${avatarStyle}" onclick="openProfileWindow('${msg.from}')">${user.avatar ? '' : initial}</div>
            <div class="chat-msg-content">
                <div class="chat-msg-sender" onclick="openProfileWindow('${msg.from}')">${user.displayName}</div>
                ${contentHTML}
                <div class="chat-msg-time">${time}</div>
            </div>
        `;
        fragment.appendChild(el);
    });
    
    container.appendChild(fragment);
    container.scrollTop = container.scrollHeight;
}

// --- Other Windows (Settings, Contacts...) ---

// Contacts
function openContactsWindow() {
    const existing = document.querySelector('[data-type="contacts"]');
    if (existing) { closeWindow(existing); return; }
    
    const content = `
        <div class="contacts-container">
            <div class="contacts-add">
                <div class="contacts-dot" id="contactsDot"></div>
                <input type="text" class="contacts-input" id="contactsInput" placeholder="search users..." autocomplete="off">
            </div>
            <div class="contacts-search-results" id="searchResults"></div>
            <div class="contacts-list" id="contactsList"></div>
        </div>
    `;
    
    createWindow('contacts', 280, 360, content, 'contacts');
    
    const dot = document.getElementById('contactsDot');
    const input = document.getElementById('contactsInput');
    
    dot.addEventListener('click', () => {
        dot.classList.toggle('active');
        input.classList.toggle('expanded');
        if (input.classList.contains('expanded')) {
            setTimeout(() => input.focus(), 300);
        } else {
            input.value = '';
            document.getElementById('searchResults').innerHTML = '';
        }
    });
    
    input.addEventListener('input', (e) => searchUsers(e.target.value));
    input.addEventListener('keypress', (e) => {
        if (e.key === 'Enter' && input.value.trim()) addContact(input.value.trim());
    });
    
    renderContacts();
}

async function searchUsers(query) {
    const resultsContainer = document.getElementById('searchResults');
    if (!resultsContainer) return;
    
    query = query.trim().toLowerCase();
    if (!query) { resultsContainer.innerHTML = ''; return; }
    
    try {
        const users = await api('/users');
        const matches = Object.values(users).filter(u => 
            u.nickname !== currentUser.nickname && 
            (u.nickname.includes(query) || u.displayName.toLowerCase().includes(query))
        );
        
        if (matches.length === 0) {
            resultsContainer.innerHTML = '<div class="search-empty">no users found</div>';
            return;
        }
        
        resultsContainer.innerHTML = matches.map(user => {
            const avatarStyle = user.avatar ? `background-image: url(${user.avatar})` : '';
            const initial = user.displayName.charAt(0).toUpperCase();
            const isContact = currentUser.contacts && currentUser.contacts.includes(user.nickname);
            
            return `
                <div class="contact-item search-result" data-nick="${user.nickname}">
                    <div class="contact-avatar" style="${avatarStyle}">${user.avatar ? '' : initial}</div>
                    <div class="contact-info">
                        <div class="contact-name">${user.displayName}</div>
                        <div class="contact-status">@${user.nickname}</div>
                    </div>
                    <div class="contact-action">${isContact ? 'chat' : 'add'}</div>
                </div>
            `;
        }).join('');
        
        resultsContainer.querySelectorAll('.search-result').forEach(el => {
            el.addEventListener('click', () => {
                const nick = el.dataset.nick;
                const isContact = currentUser.contacts && currentUser.contacts.includes(nick);
                if (isContact) openChatWindow(nick);
                else addContact(nick);
            });
        });
    } catch (e) {
        resultsContainer.innerHTML = '<div class="search-empty">search failed</div>';
    }
}

async function addContact(nickname) {
    try {
        await api(`/users/${currentUser.nickname}/contacts`, {
            method: 'POST',
            body: { contactNickname: nickname }
        });
        currentUser = await api(`/users/${currentUser.nickname}`);
        Session.set(currentUser);
        
        const input = document.getElementById('contactsInput');
        if (input) { input.value = ''; input.classList.remove('expanded'); }
        const dot = document.getElementById('contactsDot');
        if (dot) dot.classList.remove('active');
        const res = document.getElementById('searchResults');
        if (res) res.innerHTML = '';
        
        renderContacts();
        showToast('contact added', 'success');
    } catch (e) { showToast(e.message, 'error'); }
}

async function renderContacts() {
    const list = document.getElementById('contactsList');
    if (!list) return;
    
    try {
        const users = await api('/users');
        currentUser = await api(`/users/${currentUser.nickname}`);
        const contacts = currentUser.contacts || [];
        
        if (contacts.length === 0) {
            list.innerHTML = '<div class="contacts-empty">no contacts yet</div>';
            return;
        }
        
        Array.from(list.children).forEach(child => {
            if (child.dataset.nick && !contacts.includes(child.dataset.nick)) child.remove();
        });
        
        contacts.forEach(nick => {
            const user = users[nick];
            if (!user) return;
            
            let el = list.querySelector(`.contact-item[data-nick="${nick}"]`);
            const avatarStyle = user.avatar ? `background-image: url(${user.avatar})` : '';
            const initial = user.displayName.charAt(0).toUpperCase();
            
            if (!el) {
                el = document.createElement('div');
                el.className = 'contact-item';
                el.dataset.nick = nick;
                el.onclick = () => openChatWindow(nick);
                list.appendChild(el);
            }
            
            el.innerHTML = `
                <div class="contact-avatar" style="${avatarStyle}">${user.avatar ? '' : initial}</div>
                <div class="contact-info">
                    <div class="contact-name">${user.displayName}</div>
                    <div class="contact-status">@${nick}</div>
                </div>
            `;
        });
    } catch (e) {
        if (!list.children.length) list.innerHTML = '<div class="contacts-empty">failed to load contacts</div>';
    }
}

// Groups (simplified rendering for brevity, logic remains same as previous step)
function openGroupsWindow() {
    const existing = document.querySelector('[data-type="groups"]');
    if (existing) { closeWindow(existing); return; }
    // ... (rest of groups window logic same as previous)
    
    const content = `
        <div class="contacts-container">
            <div class="contacts-add">
                <div class="contacts-dot" id="groupsDot"></div>
                <span style="font-size: 11px; color: var(--text-dim); opacity: 0; transition: all 0.3s;" id="groupsHint">create new group</span>
            </div>
            <div class="contacts-list" id="groupsList"></div>
        </div>
    `;
    createWindow('groups', 280, 360, content, 'groups');
    
    const dot = document.getElementById('groupsDot');
    const hint = document.getElementById('groupsHint');
    dot.addEventListener('click', openCreateGroupWindow);
    dot.addEventListener('mouseenter', () => { hint.style.opacity = '1'; });
    dot.addEventListener('mouseleave', () => { hint.style.opacity = '0'; });
    
    renderGroups();
}

async function openCreateGroupWindow() {
    const existing = document.querySelector('[data-type="create-group"]');
    if (existing) return focusWindow(existing);
    
    const users = await api('/users');
    const contactsListHTML = (currentUser.contacts || []).map(nick => {
        const user = users[nick];
        if (!user) return '';
        const avatarStyle = user.avatar ? `background-image: url(${user.avatar})` : '';
        const initial = user.displayName.charAt(0).toUpperCase();
        return `
            <div class="create-group-member" data-nick="${nick}">
                <div class="contact-avatar" style="${avatarStyle}">${user.avatar ? '' : initial}</div>
                <span style="font-size: 12px;">${user.displayName}</span>
            </div>
        `;
    }).join('') || '<div class="contacts-empty">add contacts first</div>';
    
    const content = `
        <div class="create-group-container">
            <input type="text" class="create-group-input" id="groupNameInput" placeholder="group name" autocomplete="off">
            <div style="font-size: 10px; color: var(--text-dim); text-transform: uppercase; letter-spacing: 1px;">select members</div>
            <div class="create-group-members" id="groupMembers">
                ${contactsListHTML}
            </div>
            <button class="create-group-btn" id="createGroupBtn">create group</button>
        </div>
    `;
    
    const win = createWindow('new group', 280, 380, content, 'create-group');
    const selectedMembers = new Set();
    
    win.querySelectorAll('.create-group-member').forEach(el => {
        el.addEventListener('click', () => {
            const nick = el.dataset.nick;
            if (selectedMembers.has(nick)) {
                selectedMembers.delete(nick);
                el.classList.remove('selected');
            } else {
                selectedMembers.add(nick);
                el.classList.add('selected');
            }
        });
    });
    
    win.querySelector('#createGroupBtn').addEventListener('click', async () => {
        const name = win.querySelector('#groupNameInput').value.trim();
        if (!name) { showToast('enter group name', 'error'); return; }
        if (selectedMembers.size === 0) { showToast('select at least one member', 'error'); return; }
        
        await createGroup(name, Array.from(selectedMembers));
        closeWindow(win);
    });
}

async function createGroup(name, members) {
    try {
        await api('/groups', {
            method: 'POST',
            body: { name, members, creator: currentUser.nickname }
        });
        currentUser = await api(`/users/${currentUser.nickname}`);
        Session.set(currentUser);
        renderGroups();
        showToast('group created', 'success');
    } catch (e) { showToast(e.message, 'error'); }
}

async function renderGroups() {
    const list = document.getElementById('groupsList');
    if (!list) return;
    try {
        const groups = await api('/groups');
        currentUser = await api(`/users/${currentUser.nickname}`);
        const userGroups = (currentUser.groups || []).map(id => groups[id]).filter(Boolean);
        
        if (userGroups.length === 0) { list.innerHTML = '<div class="contacts-empty">no groups yet</div>'; return; }
        
        Array.from(list.children).forEach(child => {
            const id = child.dataset.groupId;
            if (id && !userGroups.find(g => g.id === id)) child.remove();
        });
        
        userGroups.forEach(group => {
            let el = list.querySelector(`.contact-item[data-group-id="${group.id}"]`);
            if (!el) {
                el = document.createElement('div');
                el.className = 'contact-item';
                el.dataset.groupId = group.id;
                el.onclick = () => openGroupChatWindow(group.id);
                list.appendChild(el);
            }
            el.innerHTML = `
                <div class="contact-avatar">${group.name.charAt(0).toUpperCase()}</div>
                <div class="contact-info">
                    <div class="contact-name">${group.name}</div>
                    <div class="contact-status">${group.members.length} members</div>
                </div>
            `;
        });
    } catch (e) { if (!list.children.length) list.innerHTML = '<div class="contacts-empty">failed to load groups</div>'; }
}

async function checkNewMessages() {
    try {
        const users = await api('/users');
        for (const [nick, user] of Object.entries(users)) {
            if (nick === currentUser.nickname) continue;
            const key = getConversationKey(currentUser.nickname, nick);
            const msgs = await api(`/messages/${key}`);
            if (msgs.length > 0) {
                const lastMsg = msgs[msgs.length - 1];
                const seenCount = lastSeenMessages[key] || 0;
                if (msgs.length > seenCount && lastMsg.from !== currentUser.nickname) {
                    lastSeenMessages[key] = msgs.length;
                    const existingChat = document.querySelector(`[data-chat="${nick}"]`);
                    if (!existingChat) {
                        openChatWindow(nick);
                        showToast(`new message from ${user.displayName}`, 'success');
                    }
                }
                if (!lastSeenMessages[key]) lastSeenMessages[key] = msgs.length;
            }
        }
    } catch (e) {}

    renderGlobalMessages();
    document.querySelectorAll('[data-chat]').forEach(win => renderMessages(win.dataset.chat));
    document.querySelectorAll('[data-group]').forEach(win => renderGroupMessages(win.dataset.group));
    renderContacts();
    renderGroups();
}

async function renderGroupMessages(groupId) {
    const container = document.getElementById(`groupMsgs_${groupId}`);
    if (!container) return;
    try {
        const msgs = await api(`/groups/${groupId}/messages`);
        const users = await api('/users');
        renderMessageList(container, msgs, users);
    } catch (e) { if (!container.children.length) container.innerHTML = '<div class="chat-empty">failed to load messages</div>'; }
}

async function renderMessages(nickname) {
    const container = document.getElementById(`chatMsgs_${nickname}`);
    if (!container) return;
    try {
        const key = getConversationKey(currentUser.nickname, nickname);
        const msgs = await api(`/messages/${key}`);
        const users = await api('/users');
        lastSeenMessages[key] = msgs.length;
        renderMessageList(container, msgs, users);
    } catch (e) { if (!container.children.length) container.innerHTML = '<div class="chat-empty">failed to load messages</div>'; }
}

function getConversationKey(user1, user2) { return [user1, user2].sort().join(':'); }

// Settings
async function openSettingsWindow() {
    const existing = document.querySelector('[data-type="settings"]');
    if (existing) { closeWindow(existing); return; }
    
    const avatarStyle = currentUser.avatar ? `background-image: url(${currentUser.avatar})` : '';
    const initial = currentUser.displayName.charAt(0).toUpperCase();
    
    const content = `
        <div class="settings-container">
            <div class="settings-avatar-section">
                <div class="settings-avatar" id="settingsAvatar" style="${avatarStyle}">${currentUser.avatar ? '' : initial}</div>
                <input type="file" id="settingsAvatarInput" accept="image/*" hidden>
                <div class="settings-avatar-hint">click to change</div>
            </div>
            <div class="settings-group">
                <label class="settings-label">display name</label>
                <input type="text" class="settings-input" id="settingsName" value="${currentUser.displayName}" maxlength="20">
            </div>
            <div class="settings-group">
                <label class="settings-label">bio</label>
                <input type="text" class="settings-input" id="settingsBio" value="${currentUser.bio || ''}" placeholder="write something about yourself" maxlength="100">
            </div>
            <div class="settings-group">
                <label class="settings-label">nickname</label>
                <input type="text" class="settings-input" value="@${currentUser.nickname}" disabled style="opacity: 0.5">
            </div>
        </div>
    `;
    
    createWindow('settings', 280, 320, content, 'settings');
    
    const avatar = document.getElementById('settingsAvatar');
    const avatarInput = document.getElementById('settingsAvatarInput');
    const nameInput = document.getElementById('settingsName');
    const bioInput = document.getElementById('settingsBio');
    
    avatar.addEventListener('click', () => avatarInput.click());
    
    avatarInput.addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = async (ev) => {
                const newAvatar = ev.target.result;
                try {
                    await api(`/users/${currentUser.nickname}`, { method: 'PUT', body: { avatar: newAvatar } });
                    currentUser.avatar = newAvatar;
                    Session.set(currentUser);
                    avatar.style.backgroundImage = `url(${newAvatar})`;
                    avatar.textContent = '';
                    updateStatusBar();
                    showToast('avatar updated', 'success');
                } catch (e) { showToast(e.message, 'error'); }
            };
            reader.readAsDataURL(file);
        }
    });
    
    nameInput.addEventListener('input', async (e) => {
        const newName = e.target.value || currentUser.nickname;
        try {
            await api(`/users/${currentUser.nickname}`, { method: 'PUT', body: { displayName: newName } });
            currentUser.displayName = newName;
            Session.set(currentUser);
            updateStatusBar();
        } catch (e) {}
    });
    
    bioInput.addEventListener('change', async (e) => {
        try {
            await api(`/users/${currentUser.nickname}`, { method: 'PUT', body: { bio: e.target.value } });
            currentUser.bio = e.target.value;
            Session.set(currentUser);
            showToast('bio updated', 'success');
        } catch (e) {}
    });
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

window.openChatWindow = openChatWindow;
window.openGroupChatWindow = openGroupChatWindow;
window.openProfileWindow = openProfileWindow;

init();
