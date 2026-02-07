const { GoogleGenerativeAI } = require('@google/generative-ai');
let taskOps, notificationOps, chatOps;

// Initialize Gemini AI
const apiKey = process.env.GEMINI_API_KEY || '';
console.log('[AI-CHAT] API Key configured:', apiKey ? 'Yes (length: ' + apiKey.length + ')' : 'No');

let genAI = null;
let model = null;

if (apiKey && apiKey !== 'YOUR_API_KEY_HERE') {
    try {
        genAI = new GoogleGenerativeAI(apiKey);
        model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
        console.log('[AI-CHAT] Gemini AI configured (will test on first request)');
    } catch (err) {
        console.error('[AI-CHAT] Failed to initialize Gemini:', err.message);
    }
} else {
    console.log('[AI-CHAT] No valid API key - AI will use smart fallback responses');
}

// Set database operations (called from server.js after init)
function setDbOps(dbModule) {
    taskOps = dbModule.getTaskOps();
    notificationOps = dbModule.getNotificationOps();
    chatOps = dbModule.getChatOps();
}

// Get current context for AI
function getTaskContext() {
    if (!taskOps) return { stats: {}, allTasks: [], dueSoon: [], overdue: [], thisWeek: [], currentTime: new Date().toLocaleString() };

    const stats = taskOps.getStats();
    const allTasks = taskOps.getAll();
    const dueSoon = taskOps.getDueSoon();
    const overdue = taskOps.getOverdue();
    const thisWeek = taskOps.getThisWeek();

    return {
        stats,
        allTasks,
        dueSoon,
        overdue,
        thisWeek,
        currentTime: new Date().toLocaleString()
    };
}

// Format tasks for AI context
function formatTasksForAI(tasks) {
    if (!tasks || tasks.length === 0) return 'No tasks found.';

    return tasks.map(t => {
        const deadline = new Date(t.deadline);
        const now = new Date();
        const hoursLeft = Math.round((deadline - now) / (1000 * 60 * 60));
        const timeLeft = hoursLeft > 24
            ? `${Math.round(hoursLeft / 24)} days left`
            : hoursLeft > 0
                ? `${hoursLeft} hours left`
                : 'OVERDUE';

        return `- "${t.title}" (${t.subject || 'General'}) | Priority: ${t.priority} | Status: ${t.status} | Deadline: ${deadline.toLocaleString()} (${timeLeft})`;
    }).join('\n');
}

// Smart fallback response generator (no AI needed)
function generateSmartFallback(userMessage, context) {
    const msg = userMessage.toLowerCase();
    const { stats, allTasks, dueSoon, overdue, thisWeek } = context;

    // Greetings
    if (msg.match(/^(hi|hello|hey|good morning|good evening)/)) {
        let response = `👋 Hello! I'm your Task Assistant. `;
        if (stats.overdue > 0) {
            response += `⚠️ You have ${stats.overdue} overdue task(s)! `;
        }
        if (stats.dueSoon > 0) {
            response += `⏰ ${stats.dueSoon} task(s) are due soon. `;
        }
        response += `You have ${stats.total} total tasks. How can I help you today?`;
        return response;
    }

    // What tasks / show tasks
    if (msg.includes('task') && (msg.includes('what') || msg.includes('show') || msg.includes('list') || msg.includes('my'))) {
        if (allTasks.length === 0) {
            return "📋 You don't have any tasks yet! Click 'Add Task' to create one.";
        }
        const activeTasks = allTasks.filter(t => t.status !== 'completed');
        let response = `📋 You have **${activeTasks.length} active tasks**:\n\n`;
        activeTasks.slice(0, 5).forEach(t => {
            const deadline = new Date(t.deadline);
            const icon = t.priority === 'high' ? '🔴' : t.priority === 'medium' ? '🟡' : '🟢';
            response += `${icon} **${t.title}** (${t.subject || 'General'})\n   Due: ${deadline.toLocaleDateString()} ${deadline.toLocaleTimeString()}\n\n`;
        });
        if (activeTasks.length > 5) {
            response += `...and ${activeTasks.length - 5} more. Check the Tasks page for full list.`;
        }
        return response;
    }

    // Urgent / due soon
    if (msg.includes('urgent') || msg.includes('due soon') || msg.includes('deadline')) {
        if (dueSoon.length === 0) {
            return "✨ Great news! You have no urgent tasks due within 24 hours.";
        }
        let response = `⏰ **${dueSoon.length} Urgent Task(s)** due within 24 hours:\n\n`;
        dueSoon.forEach(t => {
            const deadline = new Date(t.deadline);
            const hoursLeft = Math.round((deadline - new Date()) / (1000 * 60 * 60));
            response += `🔴 **${t.title}** - ${hoursLeft > 0 ? hoursLeft + ' hours left' : 'DUE NOW!'}\n`;
        });
        return response;
    }

    // Overdue
    if (msg.includes('overdue') || msg.includes('late') || msg.includes('missed')) {
        if (overdue.length === 0) {
            return "✅ You have no overdue tasks! Keep up the great work!";
        }
        let response = `⚠️ **${overdue.length} Overdue Task(s)**:\n\n`;
        overdue.forEach(t => {
            response += `❌ **${t.title}** (${t.subject || 'General'}) - was due ${new Date(t.deadline).toLocaleString()}\n`;
        });
        response += `\nConsider completing these ASAP or updating their deadlines.`;
        return response;
    }

    // This week
    if (msg.includes('week') || msg.includes('upcoming')) {
        if (thisWeek.length === 0) {
            return "📅 You have no tasks due this week. Enjoy your free time!";
        }
        let response = `📅 **${thisWeek.length} task(s) due this week**:\n\n`;
        thisWeek.forEach(t => {
            const deadline = new Date(t.deadline);
            const daysLeft = Math.round((deadline - new Date()) / (1000 * 60 * 60 * 24));
            const icon = t.priority === 'high' ? '🔴' : t.priority === 'medium' ? '🟡' : '🟢';
            response += `${icon} **${t.title}** - ${daysLeft} day(s) left\n`;
        });
        return response;
    }

    // Priority / important
    if (msg.includes('priority') || msg.includes('important') || msg.includes('focus')) {
        const highPriority = allTasks.filter(t => t.priority === 'high' && t.status !== 'completed');
        if (highPriority.length === 0) {
            return "📊 You have no high-priority tasks. Consider reviewing your task priorities!";
        }
        let response = `🎯 **${highPriority.length} High Priority Task(s)**:\n\n`;
        highPriority.forEach(t => {
            response += `🔴 **${t.title}** - Due: ${new Date(t.deadline).toLocaleDateString()}\n`;
        });
        response += `\nFocus on these first for best time management!`;
        return response;
    }

    // Stats / summary
    if (msg.includes('stat') || msg.includes('summary') || msg.includes('overview') || msg.includes('how am i')) {
        return `📊 **Your Task Summary**:
    
• Total Tasks: ${stats.total}
• Pending: ${stats.pending}
• Due Soon: ${stats.dueSoon}
• Overdue: ${stats.overdue}
• Completed: ${stats.completed}

${stats.overdue > 0 ? '⚠️ Focus on your overdue tasks first!' : stats.dueSoon > 0 ? '⏰ Work on tasks due soon!' : '✨ You\'re on track!'}`;
    }

    // Help
    if (msg.includes('help') || msg.includes('can you') || msg.includes('what can')) {
        return `🤖 **I can help you with:**

• "What are my tasks?" - See all your tasks
• "What's urgent?" - Tasks due within 24 hours
• "Show overdue tasks" - Past-due tasks
• "What's due this week?" - Upcoming deadlines
• "Show high priority tasks" - Important tasks
• "Give me a summary" - Task statistics

Just type your question!`;
    }

    // Reminder / remind me
    if (msg.includes('remind') || msg.includes('notification')) {
        return `🔔 The system automatically sends reminders:

• ⚡ **1 hour before** - Urgent alert
• ⏰ **24 hours before** - Reminder notification
• ⚠️ **When overdue** - Overdue alert

Check the Dashboard for your notifications!`;
    }

    // Default response
    return `🤔 I'm not sure I understood that. Here's what I can help with:

• "What are my tasks?"
• "What's due this week?"
• "Show urgent tasks"
• "Give me a summary"

You have ${stats.total} total tasks, ${stats.overdue} overdue, and ${stats.dueSoon} due soon.`;
}

// Build system prompt with live data
function buildSystemPrompt(context) {
    return `You are an intelligent AI assistant for a Student Task & Deadline Management System. 
You help students manage their academic tasks, track deadlines, and stay organized.

CURRENT DATE/TIME: ${context.currentTime}

TASK STATISTICS:
- Total Tasks: ${context.stats.total || 0}
- Pending: ${context.stats.pending || 0}
- Due Soon (within 24h): ${context.stats.dueSoon || 0}
- Overdue: ${context.stats.overdue || 0}
- Completed: ${context.stats.completed || 0}

ALL ACTIVE TASKS:
${formatTasksForAI(context.allTasks?.filter(t => t.status !== 'completed'))}

TASKS DUE WITHIN 24 HOURS:
${formatTasksForAI(context.dueSoon)}

OVERDUE TASKS:
${formatTasksForAI(context.overdue)}

TASKS DUE THIS WEEK:
${formatTasksForAI(context.thisWeek)}

INSTRUCTIONS:
1. Answer questions about tasks using the REAL DATA above
2. Provide specific, actionable advice
3. Prioritize urgent and high-priority tasks
4. Be encouraging but realistic about time management
5. If asked about specific tasks, reference them by name
6. Suggest time management strategies when appropriate
7. Keep responses concise but helpful
8. Use emojis sparingly to make responses friendly

When discussing tasks, ALWAYS use the actual task data provided above.`;
}

// Process chat message
async function processChat(userMessage) {
    try {
        // Get live task context
        const context = getTaskContext();

        // Save user message to history
        if (chatOps) chatOps.addMessage('user', userMessage);

        // Try AI first if available
        if (model) {
            try {
                const systemPrompt = buildSystemPrompt(context);
                const recentHistory = chatOps ? chatOps.getHistory(10) : [];
                const historyContext = recentHistory.map(m => `${m.role === 'user' ? 'Student' : 'Assistant'}: ${m.message}`).join('\n');

                const fullPrompt = `${systemPrompt}

RECENT CONVERSATION:
${historyContext}

Student's Latest Message: ${userMessage}

Respond helpfully and naturally:`;

                console.log('[AI-CHAT] Sending request to Gemini...');
                const result = await model.generateContent(fullPrompt);
                const response = result.response.text();
                console.log('[AI-CHAT] Response received successfully');

                if (chatOps) chatOps.addMessage('assistant', response);

                return {
                    success: true,
                    response: response,
                    source: 'gemini',
                    context: {
                        totalTasks: context.stats.total || 0,
                        dueSoon: context.stats.dueSoon || 0,
                        overdue: context.stats.overdue || 0
                    }
                };
            } catch (aiError) {
                console.log('[AI-CHAT] Gemini failed, using smart fallback:', aiError.message.substring(0, 50));
            }
        }

        // Use smart fallback
        const response = generateSmartFallback(userMessage, context);
        if (chatOps) chatOps.addMessage('assistant', response);

        return {
            success: true,
            response: response,
            source: 'smart-fallback',
            context: {
                totalTasks: context.stats.total || 0,
                dueSoon: context.stats.dueSoon || 0,
                overdue: context.stats.overdue || 0
            }
        };
    } catch (error) {
        console.error('[AI-CHAT] Error:', error.message);

        const context = getTaskContext();
        return {
            success: false,
            response: `I encountered an error. You have ${context.stats.total || 0} tasks, ${context.stats.overdue || 0} overdue. Check your dashboard for details.`,
            error: error.message,
            context: {
                totalTasks: context.stats.total || 0,
                dueSoon: context.stats.dueSoon || 0,
                overdue: context.stats.overdue || 0
            }
        };
    }
}

// Quick task queries
function quickQuery(queryType) {
    const context = getTaskContext();

    switch (queryType) {
        case 'urgent':
            return {
                tasks: context.dueSoon,
                message: `You have ${context.dueSoon?.length || 0} tasks due within 24 hours.`
            };
        case 'overdue':
            return {
                tasks: context.overdue,
                message: `You have ${context.overdue?.length || 0} overdue tasks.`
            };
        case 'this-week':
            return {
                tasks: context.thisWeek,
                message: `You have ${context.thisWeek?.length || 0} tasks due this week.`
            };
        case 'stats':
            return {
                stats: context.stats,
                message: `Total: ${context.stats.total || 0}, Pending: ${context.stats.pending || 0}, Due Soon: ${context.stats.dueSoon || 0}, Overdue: ${context.stats.overdue || 0}, Completed: ${context.stats.completed || 0}`
            };
        default:
            return {
                tasks: context.allTasks,
                message: `You have ${context.allTasks?.length || 0} total tasks.`
            };
    }
}

module.exports = { processChat, quickQuery, getTaskContext, setDbOps };
