import express from 'express';
import cors from 'cors';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const PORT = 3001;
const DB_FILE = join(__dirname, 'database.json');

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Serve static files
app.use(express.static(__dirname));

// Initialize database
function initDB() {
    if (!existsSync(DB_FILE)) {
        const initialData = {
            users: {},
            messages: {},
            groups: {},
            globalMessages: []
        };
        writeFileSync(DB_FILE, JSON.stringify(initialData, null, 2));
    }
}

function readDB() {
    initDB();
    return JSON.parse(readFileSync(DB_FILE, 'utf-8'));
}

function writeDB(data) {
    writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

// Auth endpoints
app.post('/api/register', (req, res) => {
    const { nickname, password, avatar } = req.body;
    
    if (!nickname || nickname.length < 3) {
        return res.status(400).json({ error: 'nickname min 3 characters' });
    }
    
    if (!password || password.length < 4) {
        return res.status(400).json({ error: 'password min 4 characters' });
    }
    
    const db = readDB();
    const nickLower = nickname.toLowerCase().trim();
    
    // Check if nickname already exists
    if (db.users[nickLower]) {
        return res.status(400).json({ error: 'nickname already taken' });
    }
    
    const newUser = {
        nickname: nickLower,
        displayName: nickLower,
        password: password,
        avatar: avatar || null,
        contacts: [],
        groups: [],
        createdAt: Date.now()
    };
    
    db.users[nickLower] = newUser;
    writeDB(db);
    
    // Return user without password
    const { password: _, ...safeUser } = newUser;
    res.json({ user: safeUser });
});

app.post('/api/login', (req, res) => {
    const { nickname, password } = req.body;
    
    if (!nickname || !password) {
        return res.status(400).json({ error: 'enter nickname and password' });
    }
    
    const db = readDB();
    const nickLower = nickname.toLowerCase().trim();
    const user = db.users[nickLower];
    
    if (!user) {
        return res.status(400).json({ error: 'user not found' });
    }
    
    if (user.password !== password) {
        return res.status(400).json({ error: 'wrong password' });
    }
    
    const { password: _, ...safeUser } = user;
    res.json({ user: safeUser });
});

// User endpoints
app.get('/api/users', (req, res) => {
    const db = readDB();
    const safeUsers = {};
    for (const [nick, user] of Object.entries(db.users)) {
        const { password, ...safeUser } = user;
        safeUsers[nick] = safeUser;
    }
    res.json(safeUsers);
});

app.get('/api/users/:nickname', (req, res) => {
    const db = readDB();
    const user = db.users[req.params.nickname.toLowerCase()];
    if (!user) {
        return res.status(404).json({ error: 'user not found' });
    }
    const { password, ...safeUser } = user;
    res.json(safeUser);
});

app.put('/api/users/:nickname', (req, res) => {
    const { displayName, avatar, bio } = req.body;
    const db = readDB();
    const nickLower = req.params.nickname.toLowerCase();
    
    if (!db.users[nickLower]) {
        return res.status(404).json({ error: 'user not found' });
    }
    
    if (displayName !== undefined) db.users[nickLower].displayName = displayName;
    if (avatar !== undefined) db.users[nickLower].avatar = avatar;
    if (bio !== undefined) db.users[nickLower].bio = bio;
    
    writeDB(db);
    
    const { password, ...safeUser } = db.users[nickLower];
    res.json(safeUser);
});

// Contacts endpoints
app.post('/api/users/:nickname/contacts', (req, res) => {
    const { contactNickname } = req.body;
    const db = readDB();
    const nickLower = req.params.nickname.toLowerCase();
    const contactLower = contactNickname.toLowerCase().trim();
    
    if (!db.users[nickLower]) {
        return res.status(404).json({ error: 'user not found' });
    }
    
    if (!db.users[contactLower]) {
        return res.status(400).json({ error: 'contact user not found' });
    }
    
    if (nickLower === contactLower) {
        return res.status(400).json({ error: 'cannot add yourself' });
    }
    
    if (!db.users[nickLower].contacts) {
        db.users[nickLower].contacts = [];
    }
    
    if (db.users[nickLower].contacts.includes(contactLower)) {
        return res.status(400).json({ error: 'already in contacts' });
    }
    
    db.users[nickLower].contacts.push(contactLower);
    writeDB(db);
    
    res.json({ success: true, contacts: db.users[nickLower].contacts });
});

// Messages endpoints
app.get('/api/messages/:key', (req, res) => {
    const db = readDB();
    const messages = db.messages[req.params.key] || [];
    res.json(messages);
});

app.post('/api/messages/:key', (req, res) => {
    const { from, to, text } = req.body;
    const db = readDB();
    const key = req.params.key;
    
    if (!db.messages[key]) {
        db.messages[key] = [];
    }
    
    const message = {
        from,
        to,
        text,
        time: Date.now()
    };
    
    db.messages[key].push(message);
    writeDB(db);
    
    res.json(message);
});

// Global messages
app.get('/api/global', (req, res) => {
    const db = readDB();
    res.json(db.globalMessages || []);
});

app.post('/api/global', (req, res) => {
    const { from, text } = req.body;
    const db = readDB();
    
    const message = {
        from,
        text,
        time: Date.now()
    };
    
    db.globalMessages.push(message);
    writeDB(db);
    
    res.json(message);
});

// Groups endpoints
app.get('/api/groups', (req, res) => {
    const db = readDB();
    res.json(db.groups || {});
});

app.post('/api/groups', (req, res) => {
    const { name, members, creator } = req.body;
    const db = readDB();
    
    const groupId = 'g_' + Date.now();
    const allMembers = [...members, creator];
    
    db.groups[groupId] = {
        id: groupId,
        name,
        members: allMembers,
        creator,
        createdAt: Date.now()
    };
    
    // Add group to all members
    allMembers.forEach(nick => {
        if (db.users[nick]) {
            if (!db.users[nick].groups) db.users[nick].groups = [];
            if (!db.users[nick].groups.includes(groupId)) {
                db.users[nick].groups.push(groupId);
            }
        }
    });
    
    writeDB(db);
    res.json(db.groups[groupId]);
});

app.get('/api/groups/:groupId/messages', (req, res) => {
    const db = readDB();
    const key = 'group:' + req.params.groupId;
    res.json(db.messages[key] || []);
});

app.post('/api/groups/:groupId/messages', (req, res) => {
    const { from, text } = req.body;
    const db = readDB();
    const key = 'group:' + req.params.groupId;
    
    if (!db.messages[key]) {
        db.messages[key] = [];
    }
    
    const message = {
        from,
        text,
        time: Date.now()
    };
    
    db.messages[key].push(message);
    writeDB(db);
    
    res.json(message);
});

// Check nickname availability
app.get('/api/check-nickname/:nickname', (req, res) => {
    const db = readDB();
    const nickLower = req.params.nickname.toLowerCase().trim();
    const exists = !!db.users[nickLower];
    res.json({ exists, available: !exists });
});

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    initDB();
});
