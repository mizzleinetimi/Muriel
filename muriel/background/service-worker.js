// Muriel Background Service Worker
import { Tracker } from '../lib/tracker.js';
import { StorageService } from '../lib/storage.js';
import { AIService } from '../lib/ai-service.js';

const tracker = new Tracker();
const aiService = new AIService();

let currentTabId = null;
let checkInterval = null;

// Initialize on install
chrome.runtime.onInstalled.addListener(async () => {
  console.log('[Muriel] Ghost awakened! 👻');
  await initialize();
  
  // Set up daily reset alarm
  chrome.alarms.create('dailyReset', {
    when: getNextMidnight(),
    periodInMinutes: 24 * 60
  });

  // Periodic productivity check - every minute for aggressive monitoring
  chrome.alarms.create('productivityCheck', {
    periodInMinutes: 1
  });

  // Periodic idle state check (wakes up service worker to check/persist idle time)
  chrome.alarms.create('idleCheck', {
    periodInMinutes: 1
  });
});

// Time sync every 5 seconds for live updates (alarms have 30s minimum)
setInterval(async () => {
  await tracker.syncCurrentSession();
}, 5000);

chrome.runtime.onStartup.addListener(initialize);

async function initialize() {
  await tracker.initialize();
  const settings = await StorageService.getSettings();
  await aiService.initialize(settings.geminiApiKey);
}

function getNextMidnight() {
  const now = new Date();
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  return midnight.getTime();
}

// Handle alarms
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'dailyReset') {
    await StorageService.clearDailyData();
    console.log('[Muriel] New day, new haunting opportunities!');
  } else if (alarm.name === 'productivityCheck') {
    await checkProductivity();
  } else if (alarm.name === 'idleCheck') {
    await checkAndUpdateIdleTime();
  }
});

// Periodically check idle time and sync (handles service worker suspension)
async function checkAndUpdateIdleTime() {
  // Re-initialize tracker to check for idle gaps
  await tracker.initialize();
  await tracker.syncCurrentSession();
}

// Track tab changes
chrome.tabs.onActivated.addListener(async (activeInfo) => {
  currentTabId = activeInfo.tabId;
  const tab = await chrome.tabs.get(activeInfo.tabId);
  if (tab.url) {
    await handlePageVisit(tab.url, activeInfo.tabId);
  }
});

// Track URL changes within tabs
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (tabId === currentTabId && changeInfo.url) {
    await handlePageVisit(changeInfo.url, tabId);
  }
});

// Track when Chrome window loses/gains focus
chrome.windows.onFocusChanged.addListener(async (windowId) => {
  const now = Date.now();
  if (windowId === chrome.windows.WINDOW_ID_NONE) {
    // Chrome lost focus - mark as inactive
    await chrome.storage.local.set({ 
      muriel_is_active: false,
      muriel_away_start: now
    });
  } else {
    // Chrome gained focus - calculate away time
    const stored = await chrome.storage.local.get(['muriel_away_start', 'muriel_is_active']);
    if (stored.muriel_away_start && !stored.muriel_is_active) {
      const awayDuration = now - stored.muriel_away_start;
      if (awayDuration > 30000) { // More than 30 seconds
        await tracker.loadDailyData();
        const today = tracker.getDateKey();
        tracker.dailyData[today].idleTime = (tracker.dailyData[today].idleTime || 0) + awayDuration;
        await tracker.save();
        console.log(`[Muriel] Away time: ${Math.round(awayDuration / 60000)} minutes`);
      }
    }
    await chrome.storage.local.set({ 
      muriel_is_active: true,
      muriel_away_start: null
    });
  }
});

async function handlePageVisit(url, tabId) {
  // Skip chrome:// and extension pages
  if (url.startsWith('chrome://') || url.startsWith('chrome-extension://')) {
    return;
  }

  const tasks = await StorageService.getTasks();
  const session = await tracker.trackPageVisit(url, tasks);
  
  // Notify content script about productivity status
  try {
    await chrome.tabs.sendMessage(tabId, {
      type: 'PRODUCTIVITY_UPDATE',
      isProductive: session.isProductive,
      url: url
    });
  } catch (e) {
    // Content script might not be ready yet
  }

  // If visiting a distraction site, trigger a comment more aggressively
  if (!session.isProductive) {
    const stats = await tracker.getStats();
    const stored = await chrome.storage.local.get('muriel_last_comment_time');
    const lastComment = stored.muriel_last_comment_time || 0;
    const timeSinceLastComment = Date.now() - lastComment;
    
    // Comment immediately on distraction sites if it's been 30+ seconds
    if (timeSinceLastComment > 30 * 1000) {
      console.log('[Muriel] Distraction site detected, triggering comment');
      await triggerGhostComment(tabId, 'distraction', stats);
    }
  }
}


async function checkProductivity() {
  const settings = await StorageService.getSettings();
  if (!settings.trackingEnabled) return;

  const stats = await tracker.getStats();
  const tasks = await StorageService.getTasks();
  const incompleteTasks = tasks.filter(t => !t.completed);

  // Update mood based on productivity
  let mood = 'neutral';
  if (stats.productivityScore >= 80) {
    mood = 'happy';
  } else if (stats.productivityScore >= 50) {
    mood = 'neutral';
  } else if (stats.productivityScore >= 30) {
    mood = 'concerned';
  } else {
    mood = 'disappointed';
  }

  await StorageService.setMoodState(mood);

  // Broadcast mood update to all tabs
  const tabs = await chrome.tabs.query({});
  for (const tab of tabs) {
    try {
      await chrome.tabs.sendMessage(tab.id, {
        type: 'MOOD_UPDATE',
        mood,
        stats
      });
    } catch (e) {
      // Tab might not have content script
    }
  }

  // Proactively comment based on situation
  const shouldComment = await shouldMurielSpeak(stats, incompleteTasks, mood, settings);
  
  if (shouldComment && currentTabId) {
    await triggerGhostComment(currentTabId, shouldComment.trigger, stats);
  }

  // Send notification if productivity is low and there are pending tasks
  if (stats.productivityScore < 40 && incompleteTasks.length > 0 && settings.enableNotifications) {
    const comment = await aiService.generateComment({
      currentSite: 'background check',
      tasks,
      productivityScore: stats.productivityScore,
      timeWasted: stats.distractedTime,
      mood,
      trigger: 'periodic_check'
    });

    chrome.notifications.create({
      type: 'basic',
      iconUrl: 'assets/icons/muriel-128.png',
      title: 'Muriel says...',
      message: comment,
      priority: 1
    });
  }
}

// Decide if Muriel should speak up - AGGRESSIVE MODE
async function shouldMurielSpeak(stats, incompleteTasks, mood, settings) {
  console.log('[Muriel] shouldMurielSpeak check:', { 
    enableVoice: settings.enableVoice, 
    productivityScore: stats.productivityScore,
    incompleteTasks: incompleteTasks.length,
    distractedTime: Math.round(stats.distractedTime / 60000) + 'min'
  });
  
  if (!settings.enableVoice) {
    console.log('[Muriel] Voice disabled, not speaking');
    return null;
  }
  
  // Get last comment time
  const stored = await chrome.storage.local.get('muriel_last_comment_time');
  const lastComment = stored.muriel_last_comment_time || 0;
  const timeSinceLastComment = Date.now() - lastComment;
  
  console.log('[Muriel] Time since last comment:', Math.round(timeSinceLastComment / 1000) + 's');
  
  // Minimum 45 seconds between comments to avoid audio overlap
  if (timeSinceLastComment < 45 * 1000) {
    console.log('[Muriel] Too soon since last comment');
    return null;
  }
  
  // CRITICAL: Very low productivity - speak every minute
  if (stats.productivityScore < 20 && incompleteTasks.length > 0 && timeSinceLastComment > 60 * 1000) {
    console.log('[Muriel] Triggering: critical_productivity');
    return { trigger: 'critical_productivity' };
  }
  
  // LOW: Productivity dropped - speak every 90 seconds
  if (stats.productivityScore < 40 && incompleteTasks.length > 0 && timeSinceLastComment > 90 * 1000) {
    console.log('[Muriel] Triggering: low_productivity');
    return { trigger: 'low_productivity' };
  }
  
  // MEDIUM: Productivity is meh - speak every 2 minutes
  if (stats.productivityScore < 60 && incompleteTasks.length > 0 && timeSinceLastComment > 2 * 60 * 1000) {
    console.log('[Muriel] Triggering: medium_productivity');
    return { trigger: 'medium_productivity' };
  }
  
  // Been distracted for 3+ mins - nag them
  if (stats.distractedTime > 3 * 60 * 1000 && timeSinceLastComment > 60 * 1000) {
    console.log('[Muriel] Triggering: extended_distraction');
    return { trigger: 'extended_distraction' };
  }
  
  // Doing great - encouragement every 3 mins (50% chance)
  if (stats.productivityScore > 75 && timeSinceLastComment > 3 * 60 * 1000) {
    if (Math.random() < 0.5) {
      console.log('[Muriel] Triggering: encouragement');
      return { trigger: 'encouragement' };
    }
  }
  
  // Random check-in every 2 mins (40% chance)
  if (timeSinceLastComment > 2 * 60 * 1000 && Math.random() < 0.4) {
    console.log('[Muriel] Triggering: check_in');
    return { trigger: 'check_in' };
  }
  
  return null;
}

async function triggerGhostComment(tabId, trigger, stats) {
  const settings = await StorageService.getSettings();
  if (!settings.ghostEnabled) return;

  // Get AI assessment for context
  const aiAssessment = await chrome.storage.local.get('muriel_last_ai_assessment');
  const assessment = aiAssessment.muriel_last_ai_assessment;

  const tasks = await StorageService.getTasks();
  const mood = (await StorageService.getMoodState()).current;
  
  let tab;
  try {
    tab = await chrome.tabs.get(tabId);
  } catch (e) {
    console.log('[Muriel] Tab not found:', tabId);
    return;
  }

  const comment = await aiService.generateComment({
    currentSite: tab.url,
    siteTitle: tab.title,
    tasks,
    productivityScore: stats.productivityScore,
    timeWasted: stats.distractedTime,
    focusTime: stats.productiveTime,
    mood,
    trigger,
    aiAssessment: assessment?.reason || null
  });

  // Record comment time
  await chrome.storage.local.set({ muriel_last_comment_time: Date.now() });

  // User-initiated triggers should always speak (poke, user_request, manual)
  const userInitiated = ['poke', 'user_request', 'manual'].includes(trigger);
  const shouldSpeak = userInitiated || settings.enableVoice;

  console.log(`[Muriel] Speaking (${trigger}): ${comment}`);
  console.log(`[Muriel] Voice settings: enableVoice=${settings.enableVoice}, userInitiated=${userInitiated}, shouldSpeak=${shouldSpeak}, preferElevenLabs=${settings.preferElevenLabs}, hasElevenLabsKey=${!!settings.elevenLabsApiKey}`);

  try {
    await chrome.tabs.sendMessage(tabId, {
      type: 'GHOST_COMMENT',
      comment,
      mood,
      speak: shouldSpeak,
      settings: {
        preferElevenLabs: settings.preferElevenLabs,
        elevenLabsApiKey: settings.elevenLabsApiKey
      }
    });
    console.log('[Muriel] GHOST_COMMENT sent successfully');
  } catch (e) {
    console.error('[Muriel] Failed to send comment:', e);
  }
}

// Handle messages from popup and content scripts
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  handleMessage(message, sender).then(sendResponse);
  return true; // Keep channel open for async response
});

async function handleMessage(message, sender) {
  switch (message.type) {
    case 'GET_STATS':
      return await tracker.getStats();

    case 'GET_TASKS':
      return await StorageService.getTasks();

    case 'ADD_TASK':
      return await StorageService.addTask(message.task);

    case 'TOGGLE_TASK':
      const tasks = await StorageService.toggleTask(message.taskId);
      // Celebrate completion!
      if (tasks.find(t => t.id === message.taskId)?.completed) {
        await triggerGhostComment(sender.tab?.id || currentTabId, 'task_completed', await tracker.getStats());
      }
      return tasks;

    case 'DELETE_TASK':
      return await StorageService.deleteTask(message.taskId);

    case 'GET_SETTINGS':
      return await StorageService.getSettings();

    case 'SAVE_SETTINGS':
      await StorageService.saveSettings(message.settings);
      await aiService.initialize(message.settings.geminiApiKey);
      return { success: true };

    case 'GET_MOOD':
      return await StorageService.getMoodState();

    case 'TRIGGER_COMMENT':
      const triggerTabId = sender.tab?.id || currentTabId;
      console.log('[Muriel] TRIGGER_COMMENT received, tabId:', triggerTabId, 'trigger:', message.trigger);
      if (triggerTabId) {
        await triggerGhostComment(triggerTabId, message.trigger || 'manual', await tracker.getStats());
      } else {
        console.log('[Muriel] No tab ID available for comment');
      }
      return { success: true };

    case 'TAB_VISIBILITY_CHANGE':
      // Track tab visibility
      if (sender.tab?.id === currentTabId) {
        const now = Date.now();
        if (!message.isVisible) {
          await chrome.storage.local.set({ muriel_tab_hidden_start: now });
        } else {
          const stored = await chrome.storage.local.get('muriel_tab_hidden_start');
          if (stored.muriel_tab_hidden_start) {
            const hiddenDuration = now - stored.muriel_tab_hidden_start;
            if (hiddenDuration > 30000) {
              await tracker.loadDailyData();
              const today = tracker.getDateKey();
              tracker.dailyData[today].idleTime = (tracker.dailyData[today].idleTime || 0) + hiddenDuration;
              await tracker.save();
            }
            await chrome.storage.local.remove('muriel_tab_hidden_start');
          }
        }
      }
      return { success: true };

    case 'PAGE_ACTIVITY':
      // Track in-page activity
      if (sender.tab?.id === currentTabId) {
        const now = Date.now();
        if (!message.isActive) {
          await chrome.storage.local.set({ muriel_page_inactive_start: now });
        } else {
          const stored = await chrome.storage.local.get('muriel_page_inactive_start');
          if (stored.muriel_page_inactive_start) {
            const inactiveDuration = now - stored.muriel_page_inactive_start;
            if (inactiveDuration > 30000) {
              await tracker.loadDailyData();
              const today = tracker.getDateKey();
              tracker.dailyData[today].idleTime = (tracker.dailyData[today].idleTime || 0) + inactiveDuration;
              await tracker.save();
            }
            await chrome.storage.local.remove('muriel_page_inactive_start');
          }
        }
      }
      return { success: true };

    case 'ANALYZE_PAGE_PRODUCTIVITY':
      // AI-powered page content analysis
      return await analyzePageProductivity(message.pageInfo, sender.tab?.id);

    default:
      return { error: 'Unknown message type' };
  }
}

// Analyze page content with AI to determine productivity
async function analyzePageProductivity(pageInfo, tabId) {
  const tasks = await StorageService.getTasks();
  const settings = await StorageService.getSettings();
  
  // Only analyze if we have tasks and AI is available
  if (!tasks || tasks.length === 0) {
    return { analyzed: false, reason: 'No tasks set' };
  }

  // Check if AI analysis is possible
  if (!aiService.nanoAvailable && !settings.geminiApiKey) {
    return { analyzed: false, reason: 'No AI available' };
  }

  try {
    const result = await aiService.analyzePageProductivity(pageInfo, tasks);
    
    if (result && result.isProductive !== null) {
      // Store the AI assessment
      await chrome.storage.local.set({
        muriel_last_ai_assessment: {
          url: pageInfo.url,
          ...result,
          timestamp: Date.now()
        }
      });

      // Update the current session's productivity based on AI
      const stored = await chrome.storage.local.get('muriel_current_session');
      if (stored.muriel_current_session) {
        // Only override if AI has high confidence
        if (result.confidence >= 0.6) {
          stored.muriel_current_session.isProductive = result.isProductive;
          stored.muriel_current_session.aiReason = result.reason;
          await chrome.storage.local.set({ muriel_current_session: stored.muriel_current_session });
        }
      }

      // If AI says unproductive with high confidence, maybe trigger a comment
      if (!result.isProductive && result.confidence >= 0.7 && tabId) {
        const stats = await tracker.getStats();
        if (stats.distractedTime > 5 * 60 * 1000) {
          await triggerGhostComment(tabId, 'ai_detected_distraction', stats);
        }
      }

      console.log(`[Muriel] AI Analysis: ${result.isProductive ? 'Productive' : 'Distraction'} (${Math.round(result.confidence * 100)}%) - ${result.reason}`);
      return { analyzed: true, ...result };
    }
  } catch (e) {
    console.error('[Muriel] AI analysis error:', e);
  }

  return { analyzed: false, reason: 'Analysis failed' };
}
