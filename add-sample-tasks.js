// Run this script to add sample tasks for demo
// Usage: node add-sample-tasks.js

const http = require('http');

const tasks = [
    {
        title: "Math Assignment Chapter 5",
        subject: "Mathematics",
        description: "Complete exercises 1-20 from the textbook",
        deadline: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(), // 2 hours from now
        priority: "high"
    },
    {
        title: "Physics Lab Report",
        subject: "Physics",
        description: "Write lab report for experiment 3 - pendulum motion",
        deadline: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), // 1 day from now
        priority: "medium"
    },
    {
        title: "History Essay",
        subject: "History",
        description: "2000 word essay on World War II causes and effects",
        deadline: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(), // 3 days from now
        priority: "low"
    },
    {
        title: "Computer Science Project",
        subject: "Computer Science",
        description: "Build a sorting algorithm visualization",
        deadline: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString(), // 5 days from now
        priority: "high"
    },
    {
        title: "Chemistry Quiz Prep",
        subject: "Chemistry",
        description: "Review chapters 7-9 for upcoming quiz",
        deadline: new Date(Date.now() + 30 * 60 * 1000).toISOString(), // 30 minutes from now (will be due-soon)
        priority: "high"
    }
];

async function addTask(task) {
    return new Promise((resolve, reject) => {
        const data = JSON.stringify(task);

        const options = {
            hostname: 'localhost',
            port: 3000,
            path: '/api/tasks',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': data.length
            }
        };

        const req = http.request(options, (res) => {
            let body = '';
            res.on('data', chunk => body += chunk);
            res.on('end', () => {
                console.log(`✅ Added: ${task.title}`);
                resolve(JSON.parse(body));
            });
        });

        req.on('error', reject);
        req.write(data);
        req.end();
    });
}

async function main() {
    console.log('🚀 Adding sample tasks...\n');

    for (const task of tasks) {
        try {
            await addTask(task);
        } catch (err) {
            console.error(`❌ Failed to add: ${task.title}`, err.message);
        }
    }

    console.log('\n✨ Sample tasks added successfully!');
    console.log('📋 Visit http://localhost:3000/dashboard.html to see them');
}

main();
