# 🎯 Digital Task & Deadline Automation System

A smart web-based automation system for students to track academic tasks with automated reminders and AI-powered chat assistance.

**Built for Hackathon 2026 | Theme: Smart Automation & Digital Solutions**

## ✨ Features

- 📋 **Task Management** - Add, edit, delete academic tasks
- ⏰ **Automated Reminders** - Get notified before deadlines
- 🔄 **Auto Status Updates** - Tasks transition: Pending → Due Soon → Overdue
- 🤖 **AI Chat Assistant** - Ask questions about your tasks
- 📅 **Calendar View** - Visual deadline tracking
- 🔔 **Real-time Notifications** - Never miss a deadline

## 🚀 Quick Start

```bash
# Install dependencies
npm install

# Set up environment (create .env file)
echo "GEMINI_API_KEY=your_api_key_here" > .env

# Start the server
npm start
```

Visit **http://localhost:3000**

## 📁 Project Structure

```
├── server.js          # Express server + API routes
├── database.js        # SQLite database
├── scheduler.js       # Deadline automation
├── ai-chat.js         # AI chat integration
├── public/
│   ├── index.html     # Landing page
│   ├── dashboard.html # Student dashboard
│   ├── tasks.html     # Task management
│   ├── calendar.html  # Calendar view
│   └── chat.html      # AI chat
└── .env               # API keys (not tracked)
```

## ⚙️ Tech Stack

- **Backend**: Node.js, Express
- **Database**: SQLite (sql.js)
- **Scheduler**: node-cron
- **AI**: Google Gemini API
- **Frontend**: HTML, CSS, JavaScript

## 🔑 API Key Setup

Get a free Gemini API key from [Google AI Studio](https://aistudio.google.com/app/apikey)

## 📝 License

MIT License - Built for educational purposes
