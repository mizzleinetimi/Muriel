// Tracker - monitors browsing activity and productivity
// Uses storage-based approach to survive service worker suspension

export class Tracker {
  constructor() {
    this.dailyData = {};
  }

  async initialize() {
    await this.loadDailyData();
    await this.checkForIdleGap();
    this.setupIdleDetection();
    
    // Record that we're active now
    await this.recordHeartbeat();
  }

  // Record a heartbeat timestamp - used to detect gaps (idle time)
  async recordHeartbeat() {
    await chrome.storage.local.set({ 
      muriel_last_heartbeat: Date.now(),
      muriel_is_active: true
    });
  }

  // Check if there was a gap since last heartbeat (indicates idle/sleep)
  async checkForIdleGap() {
    const stored = await chrome.storage.local.get(['muriel_last_heartbeat', 'muriel_is_active']);
    const lastHeartbeat = stored.muriel_last_heartbeat;
    const wasActive = stored.muriel_is_active;
    
    if (lastHeartbeat && wasActive) {
      const now = Date.now();
      const gap = now - lastHeartbeat;
      
      // If gap is more than 2 minutes, count it as idle time
      // (normal sync is every 5 seconds, alarm every 1 minute)
      if (gap > 2 * 60 * 1000) {
        const today = this.getDateKey();
        if (!this.dailyData[today]) {
          await this.loadDailyData();
        }
        this.dailyData[today].idleTime = (this.dailyData[today].idleTime || 0) + gap;
        await this.save();
        console.log(`[Muriel] Detected idle gap: ${Math.round(gap / 60000)} minutes`);
      }
    }
  }

  setupIdleDetection() {
    chrome.idle.setDetectionInterval(60);
    
    chrome.idle.onStateChanged.addListener(async (state) => {
      const now = Date.now();
      
      if (state === 'idle' || state === 'locked') {
        // Mark as inactive and record when idle started
        await chrome.storage.local.set({ 
          muriel_is_active: false,
          muriel_idle_start: now
        });
        console.log('[Muriel] User went idle');
      } else if (state === 'active') {
        // User came back - calculate idle duration
        const stored = await chrome.storage.local.get(['muriel_idle_start', 'muriel_is_active']);
        
        if (stored.muriel_idle_start && !stored.muriel_is_active) {
          const idleDuration = now - stored.muriel_idle_start;
          const today = this.getDateKey();
          
          if (!this.dailyData[today]) {
            await this.loadDailyData();
          }
          this.dailyData[today].idleTime = (this.dailyData[today].idleTime || 0) + idleDuration;
          await this.save();
          console.log(`[Muriel] User returned after ${Math.round(idleDuration / 60000)} minutes idle`);
        }
        
        // Mark as active again
        await chrome.storage.local.set({ 
          muriel_is_active: true,
          muriel_idle_start: null
        });
        await this.recordHeartbeat();
      }
    });
  }

  async loadDailyData() {
    const today = this.getDateKey();
    const stored = await chrome.storage.local.get('muriel_tracking');
    this.dailyData = stored.muriel_tracking || {};
    
    if (!this.dailyData[today]) {
      this.dailyData[today] = {
        sites: {},
        totalTime: 0,
        productiveTime: 0,
        distractedTime: 0,
        idleTime: 0,
        taskCompletions: 0,
        ghostInteractions: 0
      };
    }
  }

  getDateKey() {
    return new Date().toISOString().split('T')[0];
  }

  async trackPageVisit(url, tasks = []) {
    const now = Date.now();
    const domain = this.extractDomain(url);
    const today = this.getDateKey();
    
    if (!this.dailyData[today]) {
      await this.loadDailyData();
    }

    // Get current session from storage
    const stored = await chrome.storage.local.get('muriel_current_session');
    const prevSession = stored.muriel_current_session;

    // End previous session if exists
    if (prevSession?.startTime) {
      const duration = now - (prevSession.lastSync || prevSession.startTime);
      
      if (prevSession.domain && this.dailyData[today].sites[prevSession.domain]) {
        this.dailyData[today].sites[prevSession.domain].totalTime += duration;
      }
      
      this.dailyData[today].totalTime += duration;
      if (prevSession.isProductive) {
        this.dailyData[today].productiveTime += duration;
      } else {
        this.dailyData[today].distractedTime += duration;
      }
    }

    // Start new session
    const isProductive = this.assessProductivity(url, domain, tasks);
    const newSession = {
      url,
      domain,
      startTime: now,
      lastSync: now,
      isProductive
    };

    // Update site visit count
    if (!this.dailyData[today].sites[domain]) {
      this.dailyData[today].sites[domain] = {
        visits: 0,
        totalTime: 0,
        productive: false
      };
    }
    this.dailyData[today].sites[domain].visits++;
    this.dailyData[today].sites[domain].productive = isProductive;
    
    await chrome.storage.local.set({ muriel_current_session: newSession });
    await this.save();
    await this.recordHeartbeat();
    
    return newSession;
  }

  async syncCurrentSession() {
    // Check if we're idle
    const idleState = await chrome.idle.queryState(60);
    if (idleState === 'idle' || idleState === 'locked') {
      return; // Don't sync while idle
    }

    const stored = await chrome.storage.local.get(['muriel_current_session', 'muriel_is_active']);
    const session = stored.muriel_current_session;
    
    if (!session?.startTime || !stored.muriel_is_active) return;

    const now = Date.now();
    const today = this.getDateKey();
    const domain = session.domain;

    if (!this.dailyData[today]) {
      await this.loadDailyData();
    }

    // Calculate incremental time since last sync
    const lastSync = session.lastSync || session.startTime;
    const duration = now - lastSync;

    if (duration > 0 && domain) {
      if (this.dailyData[today].sites[domain]) {
        this.dailyData[today].sites[domain].totalTime += duration;
      }

      this.dailyData[today].totalTime += duration;
      if (session.isProductive) {
        this.dailyData[today].productiveTime += duration;
      } else {
        this.dailyData[today].distractedTime += duration;
      }

      // Update session last sync time
      session.lastSync = now;
      await chrome.storage.local.set({ muriel_current_session: session });
      await this.save();
    }

    await this.recordHeartbeat();
  }

  extractDomain(url) {
    try {
      return new URL(url).hostname.replace('www.', '');
    } catch {
      return 'unknown';
    }
  }

  // Initial productivity assessment (basic rules, AI will override later)
  assessProductivity(url, domain, tasks) {
    // Known distraction sites - default to unproductive
    const distractions = [
      'youtube.com', 'twitter.com', 'x.com', 'facebook.com', 
      'instagram.com', 'tiktok.com', 'reddit.com', 'netflix.com',
      'twitch.tv', 'discord.com'
    ];

    if (distractions.includes(domain)) {
      // Check if any task keywords match the URL
      const isTaskRelated = tasks.some(t => 
        t.keywords?.some(k => url.toLowerCase().includes(k.toLowerCase()))
      );
      // Also check if task text contains domain-related words
      const taskTexts = tasks.map(t => t.text.toLowerCase()).join(' ');
      const domainKeywords = {
        'youtube.com': ['video', 'tutorial', 'watch', 'learn'],
        'twitter.com': ['twitter', 'tweet', 'social'],
        'x.com': ['twitter', 'tweet', 'social'],
        'reddit.com': ['reddit', 'research', 'community'],
        'discord.com': ['discord', 'chat', 'community']
      };
      const keywords = domainKeywords[domain] || [];
      const taskMentionsDomain = keywords.some(k => taskTexts.includes(k));
      
      return isTaskRelated || taskMentionsDomain;
    }

    // Known productive sites
    const productive = [
      'github.com', 'stackoverflow.com', 'docs.', 'learn.',
      'coursera.org', 'udemy.com', 'notion.so', 'figma.com',
      'developer.', 'api.', 'console.', 'cloud.'
    ];

    // Default: productive if matches productive list or not in distractions
    return productive.some(p => domain.includes(p)) || !distractions.includes(domain);
  }

  async save() {
    await chrome.storage.local.set({ muriel_tracking: this.dailyData });
  }

  async getStats() {
    // Always reload from storage to get latest
    await this.loadDailyData();
    
    const today = this.getDateKey();
    const data = this.dailyData[today] || {};
    
    const totalTime = data.totalTime || 0;
    const productiveTime = data.productiveTime || 0;
    const idleTime = data.idleTime || 0;
    
    return {
      totalTime,
      productiveTime,
      distractedTime: data.distractedTime || 0,
      idleTime,
      productivityScore: totalTime > 0 ? Math.round((productiveTime / totalTime) * 100) : 100,
      topSites: this.getTopSites(data.sites || {}),
      taskCompletions: data.taskCompletions || 0
    };
  }

  getTopSites(sites) {
    return Object.entries(sites)
      .sort((a, b) => b[1].totalTime - a[1].totalTime)
      .slice(0, 5)
      .map(([domain, data]) => ({ domain, ...data }));
  }
}
