const cron = require('node-cron');
let db, taskOps, notificationOps;

// Track which notifications have been sent to avoid duplicates
const sentNotifications = new Set();

// Set database operations (called from server.js after init)
function setDbOps(dbModule) {
    taskOps = dbModule.getTaskOps();
    notificationOps = dbModule.getNotificationOps();
}

// Check deadlines and update statuses
function checkDeadlines() {
    if (!taskOps) return;

    const now = new Date();
    const oneDayFromNow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const oneHourFromNow = new Date(now.getTime() + 60 * 60 * 1000);

    // Get all active tasks
    const tasks = taskOps.getAll().filter(t => t.status !== 'completed');

    tasks.forEach(task => {
        const deadline = new Date(task.deadline);

        // Check if overdue
        if (deadline < now && task.status !== 'overdue') {
            taskOps.updateStatus(task.id, 'overdue');

            const notifKey = `overdue-${task.id}`;
            if (!sentNotifications.has(notifKey)) {
                notificationOps.create({
                    task_id: task.id,
                    message: `⚠️ OVERDUE: "${task.title}" was due on ${deadline.toLocaleString()}`,
                    type: 'overdue'
                });
                sentNotifications.add(notifKey);
                console.log(`[SCHEDULER] Task "${task.title}" marked as OVERDUE`);
            }
        }
        // Check if due within 1 hour
        else if (deadline <= oneHourFromNow && deadline > now && task.status !== 'due-soon') {
            taskOps.updateStatus(task.id, 'due-soon');

            const notifKey = `urgent-${task.id}`;
            if (!sentNotifications.has(notifKey)) {
                notificationOps.create({
                    task_id: task.id,
                    message: `🔴 URGENT: "${task.title}" is due in less than 1 hour!`,
                    type: 'urgent'
                });
                sentNotifications.add(notifKey);
                console.log(`[SCHEDULER] Task "${task.title}" - URGENT (< 1 hour)`);
            }
        }
        // Check if due within 24 hours
        else if (deadline <= oneDayFromNow && deadline > oneHourFromNow && task.status === 'pending') {
            taskOps.updateStatus(task.id, 'due-soon');

            const notifKey = `warning-${task.id}`;
            if (!sentNotifications.has(notifKey)) {
                notificationOps.create({
                    task_id: task.id,
                    message: `⏰ REMINDER: "${task.title}" is due within 24 hours`,
                    type: 'warning'
                });
                sentNotifications.add(notifKey);
                console.log(`[SCHEDULER] Task "${task.title}" - Due within 24 hours`);
            }
        }
    });
}

// Priority-based reminder for high priority tasks
function checkHighPriorityTasks() {
    if (!taskOps) return;

    const now = new Date();
    const twoDaysFromNow = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000);

    const tasks = taskOps.getAll().filter(t =>
        t.priority === 'high' &&
        t.status !== 'completed' &&
        new Date(t.deadline) > now &&
        new Date(t.deadline) < twoDaysFromNow
    );

    tasks.forEach(task => {
        const notifKey = `high-priority-${task.id}-${new Date().toDateString()}`;
        if (!sentNotifications.has(notifKey)) {
            notificationOps.create({
                task_id: task.id,
                message: `🔥 HIGH PRIORITY: Don't forget about "${task.title}"`,
                type: 'reminder'
            });
            sentNotifications.add(notifKey);
            console.log(`[SCHEDULER] High priority reminder for "${task.title}"`);
        }
    });
}

// Start the scheduler
function startScheduler() {
    console.log('[SCHEDULER] Starting deadline automation...');

    // Run every minute to check deadlines
    cron.schedule('* * * * *', () => {
        console.log('[SCHEDULER] Running deadline check...');
        checkDeadlines();
    });

    // Run every 6 hours for high priority reminders
    cron.schedule('0 */6 * * *', () => {
        console.log('[SCHEDULER] Running high priority check...');
        checkHighPriorityTasks();
    });

    // Initial check on startup
    setTimeout(() => {
        checkDeadlines();
        checkHighPriorityTasks();
    }, 1000);

    console.log('[SCHEDULER] Automation active - checking every minute');
}

module.exports = { startScheduler, checkDeadlines, checkHighPriorityTasks, setDbOps };
