// Muriel Popup Script
const moodMessages = {
  happy: "I'm so proud of you! 🎉",
  neutral: "Watching you... always watching.",
  concerned: "Hmm, we should talk...",
  disappointed: "I'm not mad, just disappointed."
};

const moodEmojis = {
  happy: "😊",
  neutral: "👻",
  concerned: "😟",
  disappointed: "😢"
};

let currentTasks = [];

// Initialize popup
document.addEventListener('DOMContentLoaded', async () => {
  await loadData();
  setupEventListeners();
});

async function loadData() {
  // Load stats
  const stats = await sendMessage({ type: 'GET_STATS' });
  updateStats(stats);

  // Load tasks
  currentTasks = await sendMessage({ type: 'GET_TASKS' }) || [];
  renderTasks();

  // Load mood
  const moodState = await sendMessage({ type: 'GET_MOOD' });
  updateMood(moodState?.current || 'neutral');

  // Load AI assessment if available
  await loadAIAssessment();
}

async function loadAIAssessment() {
  const stored = await chrome.storage.local.get('muriel_last_ai_assessment');
  const assessment = stored.muriel_last_ai_assessment;
  const aiStatus = document.getElementById('aiStatus');
  
  if (!aiStatus) return;
  
  if (assessment && (Date.now() - assessment.timestamp) < 5 * 60 * 1000) {
    // Show recent AI assessment
    const icon = assessment.isProductive ? '✅' : '⚠️';
    const confidence = Math.round(assessment.confidence * 100);
    aiStatus.innerHTML = `
      <span class="ai-badge ${assessment.isProductive ? 'productive' : 'distraction'}">
        ${icon} AI: ${assessment.reason} (${confidence}% confident)
      </span>
    `;
    aiStatus.style.display = 'block';
  } else {
    aiStatus.style.display = 'none';
  }
}

function updateStats(stats) {
  if (!stats) return;

  document.getElementById('productivityScore').textContent = `${stats.productivityScore}%`;
  document.getElementById('focusTime').textContent = formatTime(stats.productiveTime);
  document.getElementById('idleTime').textContent = formatTime(stats.idleTime || 0);
  document.getElementById('tasksCompleted').textContent = currentTasks.filter(t => t.completed).length;

  // Render top sites
  renderSites(stats.topSites || []);
}

function formatTime(ms) {
  const minutes = Math.floor(ms / 60000);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hours}h ${mins}m`;
}

function updateMood(mood) {
  document.getElementById('ghostAvatar').textContent = moodEmojis[mood] || '👻';
  document.getElementById('moodText').textContent = moodMessages[mood] || 'Watching you...';
}

function renderTasks() {
  const taskList = document.getElementById('taskList');
  const emptyState = document.getElementById('emptyState');
  const taskCount = document.getElementById('taskCount');

  const completed = currentTasks.filter(t => t.completed).length;
  taskCount.textContent = `${completed}/${currentTasks.length}`;

  if (currentTasks.length === 0) {
    taskList.innerHTML = '';
    emptyState.style.display = 'block';
    return;
  }

  emptyState.style.display = 'none';
  
  // Sort: incomplete first, then by priority
  const sorted = [...currentTasks].sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    const priorityOrder = { high: 0, medium: 1, low: 2 };
    return (priorityOrder[a.priority] || 1) - (priorityOrder[b.priority] || 1);
  });

  taskList.innerHTML = sorted.map(task => `
    <li class="task-item ${task.completed ? 'completed' : ''}" data-id="${task.id}">
      <div class="task-checkbox" data-action="toggle">
        ${task.completed ? '✓' : ''}
      </div>
      <span class="task-text">${escapeHtml(task.text)}</span>
      <span class="task-priority ${task.priority}">${task.priority}</span>
      <button class="task-delete" data-action="delete" title="Delete">🗑️</button>
    </li>
  `).join('');
}


function renderSites(sites) {
  const siteList = document.getElementById('siteList');
  
  if (sites.length === 0) {
    siteList.innerHTML = '<li class="site-item">No browsing data yet</li>';
    return;
  }

  siteList.innerHTML = sites.map(site => `
    <li class="site-item">
      <img class="site-favicon" src="https://www.google.com/s2/favicons?domain=${site.domain}&sz=32" alt="">
      <span class="site-domain">${site.domain}</span>
      <span class="site-time">${formatTime(site.totalTime)}</span>
      <span class="site-productive ${site.productive ? 'yes' : 'no'}" title="${site.productive ? 'Productive' : 'Distraction'}"></span>
    </li>
  `).join('');
}

function setupEventListeners() {
  // Add task form
  document.getElementById('addTaskForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = document.getElementById('taskInput');
    const text = input.value.trim();
    
    if (!text) return;

    // Parse priority from text (e.g., "!high finish report")
    let priority = 'medium';
    let cleanText = text;
    
    if (text.startsWith('!high ')) {
      priority = 'high';
      cleanText = text.slice(6);
    } else if (text.startsWith('!low ')) {
      priority = 'low';
      cleanText = text.slice(5);
    }

    const newTask = await sendMessage({
      type: 'ADD_TASK',
      task: { text: cleanText, priority }
    });

    if (newTask) {
      currentTasks.push(newTask);
      renderTasks();
      input.value = '';
    }
  });

  // Task list actions (delegation)
  document.getElementById('taskList').addEventListener('click', async (e) => {
    const action = e.target.dataset.action;
    const taskItem = e.target.closest('.task-item');
    if (!taskItem || !action) return;

    const taskId = taskItem.dataset.id;

    if (action === 'toggle') {
      currentTasks = await sendMessage({ type: 'TOGGLE_TASK', taskId });
      renderTasks();
      updateTaskCount();
    } else if (action === 'delete') {
      currentTasks = await sendMessage({ type: 'DELETE_TASK', taskId });
      renderTasks();
      updateTaskCount();
    }
  });

  // Settings button
  document.getElementById('settingsBtn').addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });

  // Ghost speak button
  document.getElementById('ghostSpeakBtn').addEventListener('click', async () => {
    await sendMessage({ type: 'TRIGGER_COMMENT', trigger: 'user_request' });
  });
}

function updateTaskCount() {
  const completed = currentTasks.filter(t => t.completed).length;
  document.getElementById('taskCount').textContent = `${completed}/${currentTasks.length}`;
  document.getElementById('tasksCompleted').textContent = completed;
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function sendMessage(message) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(message, resolve);
  });
}
