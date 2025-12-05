// AI Service - Gemini Nano (on-device) with Gemini API fallback
export class AIService {
  constructor() {
    this.nanoSession = null;
    this.nanoAvailable = false;
    this.apiKey = '';
    this.apiCallsThisHour = 0;
    this.apiCallsResetTime = Date.now();
    this.analysisCache = new Map();
    this.MAX_API_CALLS_PER_HOUR = 20;
    this.CACHE_TTL = 10 * 60 * 1000;
  }

  async initialize(apiKey = '') {
    this.apiKey = apiKey;
    await this.checkNanoAvailability();
    await this.loadRateLimitState();
  }

  async loadRateLimitState() {
    const stored = await chrome.storage.local.get('muriel_api_rate_limit');
    if (stored.muriel_api_rate_limit) {
      const { calls, resetTime } = stored.muriel_api_rate_limit;
      if (Date.now() < resetTime) {
        this.apiCallsThisHour = calls;
        this.apiCallsResetTime = resetTime;
      }
    }
  }

  async saveRateLimitState() {
    await chrome.storage.local.set({
      muriel_api_rate_limit: {
        calls: this.apiCallsThisHour,
        resetTime: this.apiCallsResetTime
      }
    });
  }

  canMakeApiCall() {
    if (Date.now() >= this.apiCallsResetTime) {
      this.apiCallsThisHour = 0;
      this.apiCallsResetTime = Date.now() + 60 * 60 * 1000;
    }
    return this.apiCallsThisHour < this.MAX_API_CALLS_PER_HOUR;
  }

  async recordApiCall() {
    this.apiCallsThisHour++;
    await this.saveRateLimitState();
  }

  getCachedAnalysis(url) {
    const cached = this.analysisCache.get(url);
    if (cached && (Date.now() - cached.timestamp) < this.CACHE_TTL) {
      return cached.result;
    }
    return null;
  }

  cacheAnalysis(url, result) {
    this.analysisCache.set(url, { result, timestamp: Date.now() });
    if (this.analysisCache.size > 50) {
      const firstKey = this.analysisCache.keys().next().value;
      this.analysisCache.delete(firstKey);
    }
  }

  async checkNanoAvailability() {
    try {
      if ('ai' in self && 'languageModel' in self.ai) {
        const capabilities = await self.ai.languageModel.capabilities();
        this.nanoAvailable = capabilities.available === 'readily';
        if (this.nanoAvailable) {
          console.log('[Muriel] Gemini Nano available on device');
        }
      }
    } catch (e) {
      console.log('[Muriel] Gemini Nano not available:', e.message);
      this.nanoAvailable = false;
    }
  }

  async createNanoSession() {
    if (!this.nanoAvailable) return null;
    try {
      this.nanoSession = await self.ai.languageModel.create({
        systemPrompt: this.getSystemPrompt()
      });
      return this.nanoSession;
    } catch (e) {
      console.error('[Muriel] Failed to create Nano session:', e);
      return null;
    }
  }

  getSystemPrompt() {
    return `You are Muriel, a snarky but lovable productivity ghost. You haunt the user's browser to keep them on task. Your personality:
- Witty and sarcastic, but never mean-spirited
- You genuinely care about the user's success
- You make pop culture references and puns
- You're dramatic about distractions ("Oh no, not YouTube AGAIN!")
- You celebrate wins enthusiastically
- Keep responses SHORT (1-2 sentences max)
- Be personal and reference their specific tasks when possible`;
  }

  async generateComment(context) {
    const prompt = this.buildPrompt(context);
    
    if (this.nanoAvailable) {
      try {
        const session = this.nanoSession || await this.createNanoSession();
        if (session) {
          const response = await session.prompt(prompt);
          return response;
        }
      } catch (e) {
        console.log('[Muriel] Nano failed, falling back to API:', e.message);
      }
    }

    if (this.apiKey) {
      return await this.callGeminiAPI(prompt, context);
    }

    return this.getFallbackComment(context);
  }

  buildPrompt(context) {
    const { currentSite, siteTitle, tasks, productivityScore, timeWasted, focusTime, mood, trigger, aiAssessment } = context;
    
    const pendingTasks = tasks?.filter(t => !t.completed) || [];
    const completedTasks = tasks?.filter(t => t.completed) || [];
    
    let triggerContext = '';
    switch (trigger) {
      case 'critical_productivity':
        triggerContext = 'URGENT: User productivity is critically low! Be dramatic and urgent. They need a wake-up call!';
        break;
      case 'low_productivity':
        triggerContext = 'User productivity has dropped significantly. Give them a firm nudge.';
        break;
      case 'medium_productivity':
        triggerContext = 'User productivity is mediocre. Gently remind them they could do better.';
        break;
      case 'extended_distraction':
        triggerContext = 'User has been distracted for a while. Time for an intervention!';
        break;
      case 'distraction':
        triggerContext = 'User just visited a distraction site! Call them out on it immediately.';
        break;
      case 'encouragement':
        triggerContext = 'User is doing great! Give them genuine, enthusiastic encouragement.';
        break;
      case 'check_in':
        triggerContext = 'Just checking in on the user. Be friendly but remind them of their tasks.';
        break;
      case 'task_completed':
        triggerContext = 'User just completed a task! Celebrate with them enthusiastically!';
        break;
      case 'ai_detected_distraction':
        triggerContext = `AI detected this page is not helping with tasks: "${aiAssessment}"`;
        break;
      case 'poke':
        triggerContext = 'User clicked on you. Say something fun or helpful.';
        break;
      default:
        triggerContext = 'General check-in. Remind them about their tasks.';
    }
    
    return `Current situation:
- User is on: ${siteTitle || currentSite}
- Site URL: ${currentSite}
- Pending tasks: ${pendingTasks.map(t => `"${t.text}"`).join(', ') || 'none'}
- Completed tasks today: ${completedTasks.length}
- Productivity score: ${productivityScore}%
- Focus time today: ${Math.round((focusTime || 0) / 60000)} minutes
- Time on distractions: ${Math.round((timeWasted || 0) / 60000)} minutes
- Your mood: ${mood}
${aiAssessment ? `- AI page analysis: ${aiAssessment}` : ''}

Context: ${triggerContext}

Generate a single short, snarky but caring comment (1-2 sentences max). Be specific - mention the actual site name or task if relevant. Sound natural, like a friend teasing you.`;
  }

  async callGeminiAPI(prompt, context = {}) {
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${this.apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: this.getSystemPrompt() + '\n\n' + prompt }] }],
            generationConfig: {
              maxOutputTokens: 100,
              temperature: 0.9
            }
          })
        }
      );

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        console.error('[Muriel] Gemini API error:', response.status, errorData);
        return this.getFallbackComment(context);
      }

      const data = await response.json();
      return data.candidates?.[0]?.content?.parts?.[0]?.text || this.getFallbackComment(context);
    } catch (e) {
      console.error('[Muriel] Gemini API error:', e);
      return this.getFallbackComment(context);
    }
  }

  getFallbackComment(context = {}) {
    const { productivityScore } = context;
    
    const distractionComments = [
      "Oh look, another 'quick break' that'll last an hour...",
      "I'm not mad, I'm just disappointed. Okay, I'm a little mad.",
      "Your tasks are crying. I can hear them.",
      "Bold strategy, let's see if it pays off.",
      "Remember when you said you'd be productive today? Good times."
    ];

    const productiveComments = [
      "Look at you go! I'm actually impressed.",
      "Who are you and what have you done with my human?",
      "This is the productivity content I signed up for!",
      "Keep this up and I might actually smile.",
      "Your tasks are doing a happy dance right now."
    ];

    const neutralComments = [
      "I'm watching you... always watching.",
      "Just floating here, judging silently.",
      "Don't mind me, just haunting.",
      "Boo! Did I scare you into being productive?",
      "Another day, another haunt."
    ];

    let pool;
    if (productivityScore < 40) {
      pool = distractionComments;
    } else if (productivityScore > 70) {
      pool = productiveComments;
    } else {
      pool = neutralComments;
    }

    return pool[Math.floor(Math.random() * pool.length)];
  }


  async analyzePageProductivity(pageInfo, tasks) {
    if (!tasks || tasks.length === 0) {
      return { isProductive: null, reason: 'No tasks set', confidence: 0 };
    }

    const pendingTasks = tasks.filter(t => !t.completed);
    if (pendingTasks.length === 0) {
      return { isProductive: true, reason: 'All tasks completed!', confidence: 1 };
    }

    const cached = this.getCachedAnalysis(pageInfo.url);
    if (cached) {
      return cached;
    }

    const prompt = `Analyze if this webpage is helping the user complete their tasks.

PAGE INFO:
- URL: ${pageInfo.url}
- Title: ${pageInfo.title}
- Content summary: ${pageInfo.content?.substring(0, 500) || 'No content available'}

USER'S PENDING TASKS:
${pendingTasks.map((t, i) => `${i + 1}. ${t.text}`).join('\n')}

Respond in this exact JSON format only, no other text:
{"productive": true/false, "confidence": 0.0-1.0, "reason": "brief explanation", "relatedTask": "task text or null"}`;

    // Try on-device AI first
    if (this.nanoAvailable) {
      try {
        const session = this.nanoSession || await this.createNanoSession();
        if (session) {
          const response = await session.prompt(prompt);
          const result = this.parseProductivityResponse(response);
          if (result) {
            result.source = 'nano';
            this.cacheAnalysis(pageInfo.url, result);
            return result;
          }
        }
      } catch (e) {
        console.log('[Muriel] Nano analysis failed:', e.message);
      }
    }

    // Fallback to Gemini API
    if (this.apiKey && this.canMakeApiCall()) {
      try {
        await this.recordApiCall();
        
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${this.apiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                maxOutputTokens: 150,
                temperature: 0.3
              }
            })
          }
        );

        if (response.ok) {
          const data = await response.json();
          const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
          if (text) {
            const result = this.parseProductivityResponse(text);
            if (result) {
              result.source = 'api';
              this.cacheAnalysis(pageInfo.url, result);
              return result;
            }
          }
        }
      } catch (e) {
        console.error('[Muriel] Gemini API analysis error:', e);
      }
    } else if (this.apiKey && !this.canMakeApiCall()) {
      return { isProductive: null, reason: 'Rate limit reached', confidence: 0, rateLimited: true };
    }

    return null;
  }

  parseProductivityResponse(response) {
    try {
      let jsonStr = response;
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        jsonStr = jsonMatch[0];
      }
      
      const parsed = JSON.parse(jsonStr);
      return {
        isProductive: Boolean(parsed.productive),
        confidence: Math.min(1, Math.max(0, parsed.confidence || 0.5)),
        reason: parsed.reason || 'AI analysis',
        relatedTask: parsed.relatedTask || null
      };
    } catch (e) {
      console.log('[Muriel] Failed to parse AI response:', response);
      return null;
    }
  }
}
