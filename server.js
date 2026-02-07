require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

// Ensure data directory exists
const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
}

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Database operations (set after initialization)
let taskOps, notificationOps, chatOps;

// Import modules
const dbModule = require('./database');
const scheduler = require('./scheduler');
const aiChat = require('./ai-chat');

// Initialize database and start server
async function startServer() {
    try {
        // Initialize database
        await dbModule.initDatabase();
        taskOps = dbModule.getTaskOps();
        notificationOps = dbModule.getNotificationOps();
        chatOps = dbModule.getChatOps();

        // Set DB operations for other modules
        scheduler.setDbOps(dbModule);
        aiChat.setDbOps(dbModule);

        // ==================== TASK ROUTES ====================

        // Get all tasks
        app.get('/api/tasks', (req, res) => {
            try {
                const tasks = taskOps.getAll();
                res.json({ success: true, tasks });
            } catch (error) {
                res.status(500).json({ success: false, error: error.message });
            }
        });

        // Get task by ID
        app.get('/api/tasks/:id', (req, res) => {
            try {
                const task = taskOps.getById(parseInt(req.params.id));
                if (!task) {
                    return res.status(404).json({ success: false, error: 'Task not found' });
                }
                res.json({ success: true, task });
            } catch (error) {
                res.status(500).json({ success: false, error: error.message });
            }
        });

        // Get tasks by status
        app.get('/api/tasks/status/:status', (req, res) => {
            try {
                const tasks = taskOps.getByStatus(req.params.status);
                res.json({ success: true, tasks });
            } catch (error) {
                res.status(500).json({ success: false, error: error.message });
            }
        });

        // Get due soon tasks
        app.get('/api/tasks-due-soon', (req, res) => {
            try {
                const tasks = taskOps.getDueSoon();
                res.json({ success: true, tasks });
            } catch (error) {
                res.status(500).json({ success: false, error: error.message });
            }
        });

        // Get task statistics
        app.get('/api/stats', (req, res) => {
            try {
                const stats = taskOps.getStats();
                res.json({ success: true, stats });
            } catch (error) {
                res.status(500).json({ success: false, error: error.message });
            }
        });

        // Create new task
        app.post('/api/tasks', (req, res) => {
            try {
                const { title, description, subject, deadline, priority } = req.body;
                if (!title || !deadline) {
                    return res.status(400).json({ success: false, error: 'Title and deadline are required' });
                }
                const task = taskOps.create({ title, description, subject, deadline, priority });
                res.status(201).json({ success: true, task });
            } catch (error) {
                res.status(500).json({ success: false, error: error.message });
            }
        });

        // Update task
        app.put('/api/tasks/:id', (req, res) => {
            try {
                const task = taskOps.update(parseInt(req.params.id), req.body);
                if (!task) {
                    return res.status(404).json({ success: false, error: 'Task not found' });
                }
                res.json({ success: true, task });
            } catch (error) {
                res.status(500).json({ success: false, error: error.message });
            }
        });

        // Delete task
        app.delete('/api/tasks/:id', (req, res) => {
            try {
                taskOps.delete(parseInt(req.params.id));
                res.json({ success: true, message: 'Task deleted' });
            } catch (error) {
                res.status(500).json({ success: false, error: error.message });
            }
        });

        // Mark task complete
        app.post('/api/tasks/:id/complete', (req, res) => {
            try {
                const task = taskOps.updateStatus(parseInt(req.params.id), 'completed');
                res.json({ success: true, task });
            } catch (error) {
                res.status(500).json({ success: false, error: error.message });
            }
        });

        // ==================== NOTIFICATION ROUTES ====================

        // Get all notifications
        app.get('/api/notifications', (req, res) => {
            try {
                const notifications = notificationOps.getAll();
                res.json({ success: true, notifications });
            } catch (error) {
                res.status(500).json({ success: false, error: error.message });
            }
        });

        // Get unread notifications
        app.get('/api/notifications/unread', (req, res) => {
            try {
                const notifications = notificationOps.getUnread();
                res.json({ success: true, notifications, count: notifications.length });
            } catch (error) {
                res.status(500).json({ success: false, error: error.message });
            }
        });

        // Mark notification as read
        app.post('/api/notifications/:id/read', (req, res) => {
            try {
                notificationOps.markRead(parseInt(req.params.id));
                res.json({ success: true });
            } catch (error) {
                res.status(500).json({ success: false, error: error.message });
            }
        });

        // Mark all notifications as read
        app.post('/api/notifications/read-all', (req, res) => {
            try {
                notificationOps.markAllRead();
                res.json({ success: true });
            } catch (error) {
                res.status(500).json({ success: false, error: error.message });
            }
        });

        // ==================== AI CHAT ROUTES ====================

        // Process chat message
        app.post('/api/chat', async (req, res) => {
            try {
                const { message } = req.body;
                if (!message) {
                    return res.status(400).json({ success: false, error: 'Message is required' });
                }
                const result = await aiChat.processChat(message);
                res.json(result);
            } catch (error) {
                res.status(500).json({ success: false, error: error.message });
            }
        });

        // Get chat history
        app.get('/api/chat/history', (req, res) => {
            try {
                const history = chatOps.getHistory();
                res.json({ success: true, history });
            } catch (error) {
                res.status(500).json({ success: false, error: error.message });
            }
        });

        // Clear chat history
        app.delete('/api/chat/history', (req, res) => {
            try {
                chatOps.clearHistory();
                res.json({ success: true });
            } catch (error) {
                res.status(500).json({ success: false, error: error.message });
            }
        });

        // Quick query endpoint
        app.get('/api/chat/quick/:type', (req, res) => {
            try {
                const result = aiChat.quickQuery(req.params.type);
                res.json({ success: true, ...result });
            } catch (error) {
                res.status(500).json({ success: false, error: error.message });
            }
        });

        // ==================== SERVE FRONTEND ====================

        // Serve index.html for root
        app.get('/', (req, res) => {
            res.sendFile(path.join(__dirname, 'public', 'index.html'));
        });

        // Handle other routes
        app.get('*', (req, res) => {
            const filePath = path.join(__dirname, 'public', req.path);
            if (fs.existsSync(filePath)) {
                res.sendFile(filePath);
            } else {
                res.sendFile(path.join(__dirname, 'public', 'index.html'));
            }
        });

        // ==================== START SERVER ====================

        app.listen(PORT, () => {
            console.log(`
╔════════════════════════════════════════════════════════════╗
║   🚀 Digital Task & Deadline Automation System             ║
║   ─────────────────────────────────────────────────────    ║
║   Server running on: http://localhost:${PORT}                 ║
║   ─────────────────────────────────────────────────────    ║
║   📋 Dashboard: http://localhost:${PORT}/dashboard.html       ║
║   ✅ Tasks:     http://localhost:${PORT}/tasks.html           ║
║   📅 Calendar:  http://localhost:${PORT}/calendar.html        ║
║   🤖 AI Chat:   http://localhost:${PORT}/chat.html            ║
╚════════════════════════════════════════════════════════════╝
      `);

            // Start the deadline scheduler
            scheduler.startScheduler();
        });

    } catch (error) {
        console.error('Failed to start server:', error);
        process.exit(1);
    }
}

// Start the server
startServer();

module.exports = app;
