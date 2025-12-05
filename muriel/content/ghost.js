// Muriel Ghost - Content Script
(function() {
  'use strict';

  // Prevent multiple injections
  if (window.murielGhostInitialized) return;
  window.murielGhostInitialized = true;

  let ghostContainer = null;
  let speechBubble = null;
  let isDragging = false;
  let dragOffset = { x: 0, y: 0 };
  let position = { x: window.innerWidth - 120, y: window.innerHeight - 150 };
  let currentMood = 'neutral';
  let speechTimeout = null;
  let isContextValid = true;
  let statsInterval = null;
  let activityCheckInterval = null;

  // Safe message sender that handles extension context invalidation
  function safeSendMessage(message, callback) {
    if (!isContextValid) return;
    
    try {
      chrome.runtime.sendMessage(message, (response) => {
        if (chrome.runtime.lastError) {
          // Extension context invalidated - clean up
          if (chrome.runtime.lastError.message?.includes('Extension context invalidated')) {
            handleContextInvalidated();
          }
          return;
        }
        if (callback) callback(response);
      });
    } catch (e) {
      if (e.message?.includes('Extension context invalidated')) {
        handleContextInvalidated();
      }
    }
  }

  // Clean up when extension is reloaded/updated
  function handleContextInvalidated() {
    isContextValid = false;
    console.log('[Muriel] Extension context invalidated, cleaning up...');
    
    // Clear intervals
    if (statsInterval) clearInterval(statsInterval);
    if (activityCheckInterval) clearInterval(activityCheckInterval);
    
    // Remove ghost from page
    if (ghostContainer && ghostContainer.parentNode) {
      ghostContainer.remove();
    }
    
    // Reset initialization flag so new script can run
    window.murielGhostInitialized = false;
  }

  // Smart analysis state
  let lastAnalyzedUrl = '';
  let lastAnalyzedTitle = '';
  let lastContentHash = '';
  let analysisInterval = null;

  // Extract page content for AI analysis
  function extractPageContent() {
    const title = document.title || '';
    const metaDesc = document.querySelector('meta[name="description"]')?.content || '';
    
    let contentText = '';
    const mainContent = document.querySelector('article, main, [role="main"], .content, #content');
    
    if (mainContent) {
      contentText = mainContent.innerText;
    } else {
      const body = document.body.cloneNode(true);
      const excludeSelectors = ['script', 'style', 'nav', 'footer', 'header', 'aside', '.ad', '[role="banner"]', '[role="navigation"]'];
      excludeSelectors.forEach(sel => {
        body.querySelectorAll(sel).forEach(el => el.remove());
      });
      contentText = body.innerText;
    }
    
    contentText = contentText.replace(/\s+/g, ' ').trim().substring(0, 1500);
    
    const headings = Array.from(document.querySelectorAll('h1, h2, h3'))
      .slice(0, 5)
      .map(h => h.innerText.trim())
      .filter(h => h.length > 0)
      .join(' | ');

    return {
      url: window.location.href,
      title,
      description: metaDesc,
      headings,
      content: contentText
    };
  }

  // Simple hash for content change detection
  function hashContent(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return hash.toString();
  }

  // Check if page has changed enough to warrant re-analysis
  function hasPageChanged() {
    const currentUrl = window.location.href;
    const currentTitle = document.title;
    
    // URL changed (SPA navigation)
    if (currentUrl !== lastAnalyzedUrl) return true;
    
    // Title changed significantly (video changed, new content loaded)
    if (currentTitle !== lastAnalyzedTitle) return true;
    
    // Content hash changed (for dynamic pages)
    const pageInfo = extractPageContent();
    const currentHash = hashContent(pageInfo.title + pageInfo.headings);
    if (currentHash !== lastContentHash) return true;
    
    return false;
  }

  // Send page content for AI productivity analysis
  function sendPageContentForAnalysis(force = false) {
    if (!isContextValid) return;
    
    // Check if analysis is needed
    if (!force && !hasPageChanged()) return;
    
    const pageInfo = extractPageContent();
    
    // Update tracking
    lastAnalyzedUrl = pageInfo.url;
    lastAnalyzedTitle = pageInfo.title;
    lastContentHash = hashContent(pageInfo.title + pageInfo.headings);
    
    safeSendMessage({
      type: 'ANALYZE_PAGE_PRODUCTIVITY',
      pageInfo
    });
  }

  // Setup smart analysis with SPA detection and periodic checks
  function setupSmartAnalysis() {
    // Initial analysis after page load
    setTimeout(() => sendPageContentForAnalysis(true), 2000);
    
    // Watch for URL changes (SPA navigation)
    let lastUrl = window.location.href;
    const urlObserver = new MutationObserver(() => {
      if (window.location.href !== lastUrl) {
        lastUrl = window.location.href;
        // Delay to let new content load
        setTimeout(() => sendPageContentForAnalysis(), 1500);
      }
    });
    urlObserver.observe(document.body, { childList: true, subtree: true });
    
    // Watch for title changes (YouTube video change, etc.)
    let lastTitle = document.title;
    const titleObserver = new MutationObserver(() => {
      const newTitle = document.title;
      if (newTitle !== lastTitle) {
        lastTitle = newTitle;
        setTimeout(() => sendPageContentForAnalysis(), 1000);
      }
    });
    const titleEl = document.querySelector('title');
    if (titleEl) {
      titleObserver.observe(titleEl, { childList: true });
    }
    
    // Periodic check for distraction sites (every 3 minutes)
    const distractionDomains = ['youtube.com', 'twitter.com', 'x.com', 'reddit.com', 'tiktok.com', 'facebook.com', 'instagram.com'];
    const isDistractionSite = distractionDomains.some(d => window.location.hostname.includes(d));
    
    if (isDistractionSite) {
      // More frequent checks on distraction sites
      analysisInterval = setInterval(() => {
        if (hasPageChanged()) {
          sendPageContentForAnalysis();
        }
      }, 60000); // Every minute on distraction sites
    } else {
      // Less frequent on other sites
      analysisInterval = setInterval(() => {
        if (hasPageChanged()) {
          sendPageContentForAnalysis();
        }
      }, 180000); // Every 3 minutes on other sites
    }
  }

  // Ghost SVG for different moods
  const ghostSVGs = {
    happy: `<svg viewBox="0 0 100 120" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="ghostGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" style="stop-color:#ffffff"/>
          <stop offset="100%" style="stop-color:#e8f5e9"/>
        </linearGradient>
      </defs>
      <path d="M50 10 C20 10 10 40 10 60 L10 100 Q20 90 25 100 Q30 90 35 100 Q40 90 45 100 Q50 90 55 100 Q60 90 65 100 Q70 90 75 100 Q80 90 90 100 L90 60 C90 40 80 10 50 10Z" fill="url(#ghostGrad)" stroke="#ccc" stroke-width="2"/>
      <ellipse cx="35" cy="50" rx="8" ry="10" fill="#333"/>
      <ellipse cx="65" cy="50" rx="8" ry="10" fill="#333"/>
      <ellipse cx="37" cy="48" rx="3" ry="4" fill="#fff"/>
      <ellipse cx="67" cy="48" rx="3" ry="4" fill="#fff"/>
      <path d="M35 70 Q50 85 65 70" stroke="#4CAF50" stroke-width="3" fill="none" stroke-linecap="round"/>
      <ellipse cx="25" cy="60" rx="8" ry="5" fill="#ffcdd2" opacity="0.6"/>
      <ellipse cx="75" cy="60" rx="8" ry="5" fill="#ffcdd2" opacity="0.6"/>
    </svg>`,
    
    neutral: `<svg viewBox="0 0 100 120" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="ghostGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" style="stop-color:#ffffff"/>
          <stop offset="100%" style="stop-color:#f5f5f5"/>
        </linearGradient>
      </defs>
      <path d="M50 10 C20 10 10 40 10 60 L10 100 Q20 90 25 100 Q30 90 35 100 Q40 90 45 100 Q50 90 55 100 Q60 90 65 100 Q70 90 75 100 Q80 90 90 100 L90 60 C90 40 80 10 50 10Z" fill="url(#ghostGrad)" stroke="#ccc" stroke-width="2"/>
      <ellipse cx="35" cy="50" rx="8" ry="10" fill="#333"/>
      <ellipse cx="65" cy="50" rx="8" ry="10" fill="#333"/>
      <ellipse cx="37" cy="48" rx="3" ry="4" fill="#fff"/>
      <ellipse cx="67" cy="48" rx="3" ry="4" fill="#fff"/>
      <line x1="38" y1="72" x2="62" y2="72" stroke="#666" stroke-width="3" stroke-linecap="round"/>
    </svg>`,
    
    concerned: `<svg viewBox="0 0 100 120" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="ghostGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" style="stop-color:#ffffff"/>
          <stop offset="100%" style="stop-color:#fff8e1"/>
        </linearGradient>
      </defs>
      <path d="M50 10 C20 10 10 40 10 60 L10 100 Q20 90 25 100 Q30 90 35 100 Q40 90 45 100 Q50 90 55 100 Q60 90 65 100 Q70 90 75 100 Q80 90 90 100 L90 60 C90 40 80 10 50 10Z" fill="url(#ghostGrad)" stroke="#ccc" stroke-width="2"/>
      <ellipse cx="35" cy="50" rx="8" ry="10" fill="#333"/>
      <ellipse cx="65" cy="50" rx="8" ry="10" fill="#333"/>
      <ellipse cx="37" cy="48" rx="3" ry="4" fill="#fff"/>
      <ellipse cx="67" cy="48" rx="3" ry="4" fill="#fff"/>
      <path d="M38 75 Q50 68 62 75" stroke="#FF9800" stroke-width="3" fill="none" stroke-linecap="round"/>
      <line x1="28" y1="38" x2="42" y2="42" stroke="#333" stroke-width="2" stroke-linecap="round"/>
      <line x1="72" y1="38" x2="58" y2="42" stroke="#333" stroke-width="2" stroke-linecap="round"/>
    </svg>`,
    
    disappointed: `<svg viewBox="0 0 100 120" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="ghostGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" style="stop-color:#ffffff"/>
          <stop offset="100%" style="stop-color:#ffebee"/>
        </linearGradient>
      </defs>
      <path d="M50 10 C20 10 10 40 10 60 L10 100 Q20 90 25 100 Q30 90 35 100 Q40 90 45 100 Q50 90 55 100 Q60 90 65 100 Q70 90 75 100 Q80 90 90 100 L90 60 C90 40 80 10 50 10Z" fill="url(#ghostGrad)" stroke="#ccc" stroke-width="2"/>
      <ellipse cx="35" cy="50" rx="8" ry="10" fill="#333"/>
      <ellipse cx="65" cy="50" rx="8" ry="10" fill="#333"/>
      <ellipse cx="37" cy="48" rx="3" ry="4" fill="#fff"/>
      <ellipse cx="67" cy="48" rx="3" ry="4" fill="#fff"/>
      <path d="M35 78 Q50 68 65 78" stroke="#f44336" stroke-width="3" fill="none" stroke-linecap="round"/>
      <ellipse cx="25" cy="65" rx="6" ry="8" fill="#bbdefb" opacity="0.5"/>
    </svg>`
  };

  function createGhost() {
    // Load saved position
    const savedPos = localStorage.getItem('muriel_position');
    if (savedPos) {
      position = JSON.parse(savedPos);
    }

    ghostContainer = document.createElement('div');
    ghostContainer.id = 'muriel-ghost-container';
    ghostContainer.className = `muriel-${currentMood}`;
    ghostContainer.style.cssText = `left: ${position.x}px; top: ${position.y}px;`;

    ghostContainer.innerHTML = `
      <div id="muriel-speech"></div>
      <div id="muriel-ghost">${ghostSVGs[currentMood]}</div>
      <div id="muriel-productivity-ring" data-score="--"></div>
      <div id="muriel-actions">
        <button class="muriel-action-btn" data-action="tasks" title="View Tasks">📝</button>
        <button class="muriel-action-btn" data-action="speak" title="Say Something">💬</button>
        <button class="muriel-action-btn" data-action="hide" title="Hide Muriel">👻</button>
      </div>
    `;

    document.body.appendChild(ghostContainer);
    speechBubble = ghostContainer.querySelector('#muriel-speech');

    setupDragging();
    setupActions();
    requestStats();
  }


  function setupDragging() {
    const ghost = ghostContainer.querySelector('#muriel-ghost');
    
    ghost.addEventListener('mousedown', (e) => {
      isDragging = true;
      dragOffset.x = e.clientX - position.x;
      dragOffset.y = e.clientY - position.y;
      ghost.style.cursor = 'grabbing';
    });

    document.addEventListener('mousemove', (e) => {
      if (!isDragging) return;
      
      position.x = Math.max(0, Math.min(window.innerWidth - 100, e.clientX - dragOffset.x));
      position.y = Math.max(0, Math.min(window.innerHeight - 120, e.clientY - dragOffset.y));
      
      ghostContainer.style.left = `${position.x}px`;
      ghostContainer.style.top = `${position.y}px`;
    });

    document.addEventListener('mouseup', () => {
      if (isDragging) {
        isDragging = false;
        ghostContainer.querySelector('#muriel-ghost').style.cursor = 'grab';
        localStorage.setItem('muriel_position', JSON.stringify(position));
      }
    });
  }

  function setupActions() {
    ghostContainer.querySelectorAll('.muriel-action-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const action = e.target.dataset.action;
        switch (action) {
          case 'tasks':
            safeSendMessage({ type: 'OPEN_POPUP' });
            break;
          case 'speak':
            safeSendMessage({ type: 'TRIGGER_COMMENT', trigger: 'user_request' });
            break;
          case 'hide':
            hideGhost();
            break;
        }
      });
    });

    // Click ghost to toggle speech
    ghostContainer.querySelector('#muriel-ghost').addEventListener('click', () => {
      if (!isDragging) {
        safeSendMessage({ type: 'TRIGGER_COMMENT', trigger: 'poke' });
      }
    });
  }

  function hideGhost() {
    ghostContainer.style.display = 'none';
    // Show again after 30 seconds
    setTimeout(() => {
      ghostContainer.style.display = 'block';
      showSpeech("You can't get rid of me that easily! 👻");
    }, 30000);
  }

  function showSpeech(text, duration = 5000) {
    if (speechTimeout) clearTimeout(speechTimeout);
    
    speechBubble.textContent = text;
    speechBubble.classList.add('visible');
    
    speechTimeout = setTimeout(() => {
      speechBubble.classList.remove('visible');
    }, duration);
  }

  function updateMood(mood) {
    currentMood = mood;
    ghostContainer.className = `muriel-${mood}`;
    ghostContainer.querySelector('#muriel-ghost').innerHTML = ghostSVGs[mood];
  }

  function updateProductivityRing(score) {
    const ring = ghostContainer.querySelector('#muriel-productivity-ring');
    ring.dataset.score = score;
    
    let color = '#4CAF50'; // Green
    if (score < 40) color = '#f44336'; // Red
    else if (score < 70) color = '#FF9800'; // Orange
    
    ring.style.setProperty('--muriel-prod-percent', `${score}%`);
    ring.style.setProperty('--muriel-prod-color', color);
  }

  function requestStats() {
    safeSendMessage({ type: 'GET_STATS' }, (stats) => {
      if (stats) {
        updateProductivityRing(stats.productivityScore);
      }
    });

    safeSendMessage({ type: 'GET_MOOD' }, (moodState) => {
      if (moodState) {
        updateMood(moodState.current);
      }
    });
  }

  // Speech synthesis for comments - supports ElevenLabs and Web Speech
  async function speakComment(text, settings) {
    console.log('[Muriel] speakComment called with:', { text: text?.substring(0, 50), settings });
    
    if (!settings) {
      // Get settings from storage
      const stored = await chrome.storage.local.get('muriel_settings');
      settings = stored.muriel_settings || {};
      console.log('[Muriel] Loaded settings from storage:', settings);
    }

    // Try ElevenLabs if preferred and API key exists
    if (settings.preferElevenLabs && settings.elevenLabsApiKey) {
      console.log('[Muriel] Attempting ElevenLabs speech...');
      try {
        await speakWithElevenLabs(text, settings.elevenLabsApiKey);
        console.log('[Muriel] ElevenLabs speech completed');
        return;
      } catch (e) {
        console.log('[Muriel] ElevenLabs failed, falling back to Web Speech:', e.message);
      }
    } else {
      console.log('[Muriel] ElevenLabs not configured, using Web Speech. preferElevenLabs:', settings.preferElevenLabs, 'hasKey:', !!settings.elevenLabsApiKey);
    }

    // Fallback to Web Speech
    console.log('[Muriel] Using Web Speech');
    speakWithWebSpeech(text);
  }

  async function speakWithElevenLabs(text, apiKey) {
    console.log('[Muriel] speakWithElevenLabs called, text length:', text?.length);
    const voiceId = 'EXAVITQu4vr4xnSDxMaL'; // Default voice (Sarah)
    
    const response = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'xi-api-key': apiKey
        },
        body: JSON.stringify({
          text,
          model_id: 'eleven_monolingual_v1',
          voice_settings: { stability: 0.5, similarity_boost: 0.75 }
        })
      }
    );

    if (!response.ok) {
      const errorText = await response.text().catch(() => 'Unknown error');
      console.error('[Muriel] ElevenLabs API error:', response.status, errorText);
      throw new Error(`ElevenLabs API failed: ${response.status}`);
    }

    console.log('[Muriel] ElevenLabs response OK, creating audio...');
    const audioBlob = await response.blob();
    const audioUrl = URL.createObjectURL(audioBlob);
    const audio = new Audio(audioUrl);
    
    return new Promise((resolve, reject) => {
      audio.onended = () => {
        console.log('[Muriel] ElevenLabs audio playback completed');
        URL.revokeObjectURL(audioUrl);
        resolve();
      };
      audio.onerror = (e) => {
        console.error('[Muriel] Audio playback error:', e);
        reject(e);
      };
      audio.play().then(() => {
        console.log('[Muriel] ElevenLabs audio playing...');
      }).catch((e) => {
        console.error('[Muriel] Failed to play audio:', e);
        reject(e);
      });
    });
  }

  function speakWithWebSpeech(text) {
    if ('speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.0;
      utterance.pitch = 1.1;
      speechSynthesis.speak(utterance);
    }
  }

  // Listen for messages from background
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    console.log('[Muriel] Content script received message:', message.type);
    
    switch (message.type) {
      case 'GHOST_COMMENT':
        console.log('[Muriel] GHOST_COMMENT received:', { 
          comment: message.comment?.substring(0, 50), 
          speak: message.speak, 
          hasSettings: !!message.settings,
          settings: message.settings 
        });
        showSpeech(message.comment, 6000);
        if (message.mood) updateMood(message.mood);
        if (message.speak) {
          console.log('[Muriel] Calling speakComment...');
          speakComment(message.comment, message.settings);
        } else {
          console.log('[Muriel] speak is false, not speaking');
        }
        break;

      case 'MOOD_UPDATE':
        updateMood(message.mood);
        if (message.stats) {
          updateProductivityRing(message.stats.productivityScore);
        }
        break;

      case 'PRODUCTIVITY_UPDATE':
        // Could show visual feedback when switching between productive/unproductive
        if (!message.isProductive) {
          ghostContainer.classList.add('muriel-alert');
          setTimeout(() => ghostContainer.classList.remove('muriel-alert'), 1000);
        }
        break;

      case 'SHOW_DISTRACTION_OVERLAY':
        showDistractionOverlay(message.task);
        break;
    }
    sendResponse({ received: true });
    return true;
  });

  function showDistractionOverlay(suggestedTask) {
    const overlay = document.createElement('div');
    overlay.className = 'muriel-distraction-overlay';
    overlay.innerHTML = `
      <h2>👻 Muriel is concerned...</h2>
      <p>You've been here a while. Don't you have things to do?</p>
      ${suggestedTask ? `<p>Like maybe: <strong>${suggestedTask}</strong>?</p>` : ''}
      <div>
        <button class="muriel-overlay-btn primary" data-action="leave">Get Back to Work</button>
        <button class="muriel-overlay-btn secondary" data-action="stay">5 More Minutes</button>
      </div>
    `;

    overlay.querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', () => {
        overlay.remove();
        if (btn.dataset.action === 'leave') {
          window.history.back();
        }
      });
    });

    document.body.appendChild(overlay);
  }

  // Track tab visibility changes
  function setupVisibilityTracking() {
    document.addEventListener('visibilitychange', () => {
      safeSendMessage({
        type: 'TAB_VISIBILITY_CHANGE',
        isVisible: !document.hidden
      });
    });

    // Also track window blur/focus for this specific tab
    window.addEventListener('blur', () => {
      safeSendMessage({
        type: 'TAB_VISIBILITY_CHANGE',
        isVisible: false
      });
    });

    window.addEventListener('focus', () => {
      safeSendMessage({
        type: 'TAB_VISIBILITY_CHANGE',
        isVisible: true
      });
    });
  }

  // Track user activity within the page (mouse, keyboard, scroll)
  function setupActivityTracking() {
    const IDLE_THRESHOLD = 30000; // 30 seconds of no activity = idle
    let lastActivityTime = Date.now();
    let isPageIdle = false;
    let activityCheckInterval = null;

    const reportActivity = () => {
      lastActivityTime = Date.now();
      
      // If we were idle, report that we're active again
      if (isPageIdle) {
        isPageIdle = false;
        safeSendMessage({
          type: 'PAGE_ACTIVITY',
          isActive: true
        });
      }
    };

    // Throttle activity reports to avoid spam
    let throttleTimeout = null;
    const throttledActivity = () => {
      if (throttleTimeout) return;
      throttleTimeout = setTimeout(() => {
        throttleTimeout = null;
        reportActivity();
      }, 1000); // Max once per second
    };

    // Listen for user activity
    document.addEventListener('mousemove', throttledActivity, { passive: true });
    document.addEventListener('mousedown', reportActivity, { passive: true });
    document.addEventListener('keydown', reportActivity, { passive: true });
    document.addEventListener('scroll', throttledActivity, { passive: true });
    document.addEventListener('touchstart', reportActivity, { passive: true });
    document.addEventListener('click', reportActivity, { passive: true });

    // Check for idle periodically
    activityCheckInterval = setInterval(() => {
      if (!isContextValid) return;
      
      const timeSinceActivity = Date.now() - lastActivityTime;
      
      if (timeSinceActivity >= IDLE_THRESHOLD && !isPageIdle) {
        isPageIdle = true;
        safeSendMessage({
          type: 'PAGE_ACTIVITY',
          isActive: false,
          idleDuration: timeSinceActivity
        });
      }
    }, 5000); // Check every 5 seconds
  }

  // Initialize when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      createGhost();
      setupVisibilityTracking();
      setupActivityTracking();
      setupSmartAnalysis();
    });
  } else {
    createGhost();
    setupVisibilityTracking();
    setupActivityTracking();
    setupSmartAnalysis();
  }

  // Update stats periodically
  statsInterval = setInterval(() => {
    if (isContextValid) requestStats();
  }, 60000);
})();
