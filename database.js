const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

let db = null;
let taskOps = null;
let notificationOps = null;
let chatOps = null;

// Database file path
const dbPath = path.join(__dirname, 'data', 'tasks.db');

// Initialize database
async function initDatabase() {
    const SQL = await initSqlJs();

    // Load existing database or create new one
    try {
        if (fs.existsSync(dbPath)) {
            const fileBuffer = fs.readFileSync(dbPath);
            db = new SQL.Database(fileBuffer);
        } else {
            db = new SQL.Database();
        }
    } catch (err) {
        db = new SQL.Database();
    }

    // Create tables
    db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

    db.run(`
    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER DEFAULT 1,
      title TEXT NOT NULL,
      description TEXT,
      subject TEXT,
      deadline DATETIME NOT NULL,
      priority TEXT CHECK(priority IN ('low', 'medium', 'high')) DEFAULT 'medium',
      status TEXT CHECK(status IN ('pending', 'due-soon', 'overdue', 'completed')) DEFAULT 'pending',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

    db.run(`
    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      task_id INTEGER NOT NULL,
      message TEXT NOT NULL,
      type TEXT CHECK(type IN ('reminder', 'warning', 'urgent', 'overdue')) DEFAULT 'reminder',
      is_read INTEGER DEFAULT 0,
      sent_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

    db.run(`
    CREATE TABLE IF NOT EXISTS chat_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER DEFAULT 1,
      role TEXT CHECK(role IN ('user', 'assistant')) NOT NULL,
      message TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

    // Insert default user if not exists
    const defaultUser = db.exec('SELECT id FROM users WHERE id = 1');
    if (defaultUser.length === 0 || defaultUser[0].values.length === 0) {
        db.run('INSERT INTO users (id, name, email) VALUES (1, ?, ?)', ['Student', 'student@university.edu']);
    }

    // Save database
    saveDatabase();

    // Initialize operations
    initOperations();

    console.log('[DATABASE] SQLite database initialized');
    return { db, taskOps, notificationOps, chatOps };
}

// Save database to file
function saveDatabase() {
    try {
        const data = db.export();
        const buffer = Buffer.from(data);
        fs.writeFileSync(dbPath, buffer);
    } catch (err) {
        console.error('[DATABASE] Error saving database:', err.message);
    }
}

// Helper to run queries
function runQuery(sql, params = []) {
    try {
        db.run(sql, params);
        saveDatabase();
        return true;
    } catch (err) {
        console.error('[DATABASE] Query error:', err.message);
        return false;
    }
}

// Helper to get results
function getAll(sql, params = []) {
    try {
        const stmt = db.prepare(sql);
        if (params.length > 0) stmt.bind(params);

        const results = [];
        while (stmt.step()) {
            const row = stmt.getAsObject();
            results.push(row);
        }
        stmt.free();
        return results;
    } catch (err) {
        console.error('[DATABASE] Query error:', err.message);
        return [];
    }
}

// Helper to get single result
function getOne(sql, params = []) {
    const results = getAll(sql, params);
    return results.length > 0 ? results[0] : null;
}

// Initialize operations
function initOperations() {
    // Task operations
    taskOps = {
        getAll: () => getAll('SELECT * FROM tasks ORDER BY deadline ASC'),

        getById: (id) => getOne('SELECT * FROM tasks WHERE id = ?', [id]),

        getByStatus: (status) => getAll('SELECT * FROM tasks WHERE status = ? ORDER BY deadline ASC', [status]),

        getDueSoon: () => {
            const now = new Date().toISOString();
            const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
            return getAll(`SELECT * FROM tasks WHERE deadline BETWEEN ? AND ? AND status != 'completed' ORDER BY deadline ASC`, [now, tomorrow]);
        },

        getOverdue: () => {
            const now = new Date().toISOString();
            return getAll(`SELECT * FROM tasks WHERE deadline < ? AND status != 'completed' ORDER BY deadline ASC`, [now]);
        },

        getThisWeek: () => {
            const now = new Date().toISOString();
            const weekEnd = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
            return getAll(`SELECT * FROM tasks WHERE deadline BETWEEN ? AND ? AND status != 'completed' ORDER BY deadline ASC`, [now, weekEnd]);
        },

        getStats: () => {
            const total = getOne('SELECT COUNT(*) as count FROM tasks')?.count || 0;
            const pending = getOne("SELECT COUNT(*) as count FROM tasks WHERE status = 'pending'")?.count || 0;
            const dueSoon = getOne("SELECT COUNT(*) as count FROM tasks WHERE status = 'due-soon'")?.count || 0;
            const overdue = getOne("SELECT COUNT(*) as count FROM tasks WHERE status = 'overdue'")?.count || 0;
            const completed = getOne("SELECT COUNT(*) as count FROM tasks WHERE status = 'completed'")?.count || 0;
            return { total, pending, dueSoon, overdue, completed };
        },

        create: (task) => {
            runQuery(`INSERT INTO tasks (title, description, subject, deadline, priority, status) VALUES (?, ?, ?, ?, ?, 'pending')`,
                [task.title, task.description, task.subject, task.deadline, task.priority || 'medium']);
            const lastId = getOne('SELECT last_insert_rowid() as id')?.id;
            saveDatabase();
            return { id: lastId, ...task, status: 'pending' };
        },

        update: (id, task) => {
            const current = taskOps.getById(id);
            if (!current) return null;

            runQuery(`UPDATE tasks SET title = ?, description = ?, subject = ?, deadline = ?, priority = ?, status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
                [task.title || current.title, task.description ?? current.description, task.subject ?? current.subject,
                task.deadline || current.deadline, task.priority || current.priority, task.status || current.status, id]);
            saveDatabase();
            return taskOps.getById(id);
        },

        delete: (id) => {
            runQuery('DELETE FROM tasks WHERE id = ?', [id]);
            saveDatabase();
            return { success: true };
        },

        updateStatus: (id, status) => {
            runQuery('UPDATE tasks SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [status, id]);
            saveDatabase();
            return taskOps.getById(id);
        }
    };

    // Notification operations
    notificationOps = {
        getAll: () => getAll(`SELECT n.*, t.title as task_title FROM notifications n LEFT JOIN tasks t ON n.task_id = t.id ORDER BY n.sent_at DESC`),

        getUnread: () => getAll(`SELECT n.*, t.title as task_title FROM notifications n LEFT JOIN tasks t ON n.task_id = t.id WHERE n.is_read = 0 ORDER BY n.sent_at DESC`),

        create: (notification) => {
            runQuery('INSERT INTO notifications (task_id, message, type) VALUES (?, ?, ?)',
                [notification.task_id, notification.message, notification.type || 'reminder']);
            const lastId = getOne('SELECT last_insert_rowid() as id')?.id;
            saveDatabase();
            return { id: lastId, ...notification };
        },

        markRead: (id) => {
            runQuery('UPDATE notifications SET is_read = 1 WHERE id = ?', [id]);
            saveDatabase();
            return { success: true };
        },

        markAllRead: () => {
            runQuery('UPDATE notifications SET is_read = 1');
            saveDatabase();
            return { success: true };
        }
    };

    // Chat operations
    chatOps = {
        getHistory: (limit = 50) => getAll('SELECT * FROM chat_history ORDER BY created_at DESC LIMIT ?', [limit]).reverse(),

        addMessage: (role, message) => {
            runQuery('INSERT INTO chat_history (role, message) VALUES (?, ?)', [role, message]);
            saveDatabase();
        },

        clearHistory: () => {
            runQuery('DELETE FROM chat_history');
            saveDatabase();
            return { success: true };
        }
    };
}

// Export everything
module.exports = {
    initDatabase,
    getDb: () => db,
    getTaskOps: () => taskOps,
    getNotificationOps: () => notificationOps,
    getChatOps: () => chatOps
};
