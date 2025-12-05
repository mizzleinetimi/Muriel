// Storage service - all data stays on device by default
export class StorageService {
  static KEYS = {
    TASKS: 'muriel_tasks',
    SETTINGS: 'muriel_settings',
    TRACKING: 'muriel_tracking',
    DAILY_STATS: 'muriel_daily_stats',
    MOOD_STATE: 'muriel_mood'
  };

  static DEFAULT_SETTINGS = {
    geminiApiKey: '',
    elevenLabsApiKey: '',
    preferElevenLabs: false,
    enableNotifications: true,
    enablePageModifications: true,
    enableVoice: true,
    snarkLevel: 5, // 1-10 scale
    ghostEnabled: true,
    trackingEnabled: true
  };

  static async get(key) {
    const result = await chrome.storage.local.get(key);
    return result[key];
  }

  static async set(key, value) {
    await chrome.storage.local.set({ [key]: value });
  }

  static async getSettings() {
    const settings = await this.get(this.KEYS.SETTINGS);
    return { ...this.DEFAULT_SETTINGS, ...settings };
  }

  static async saveSettings(settings) {
    await this.set(this.KEYS.SETTINGS, settings);
  }

  static async getTasks() {
    const tasks = await this.get(this.KEYS.TASKS);
    return tasks || [];
  }

  static async saveTasks(tasks) {
    await this.set(this.KEYS.TASKS, tasks);
  }

  static async addTask(task) {
    const tasks = await this.getTasks();
    const newTask = {
      id: Date.now().toString(),
      text: task.text,
      completed: false,
      createdAt: new Date().toISOString(),
      keywords: task.keywords || [],
      priority: task.priority || 'medium'
    };
    tasks.push(newTask);
    await this.saveTasks(tasks);
    return newTask;
  }


  static async toggleTask(taskId) {
    const tasks = await this.getTasks();
    const task = tasks.find(t => t.id === taskId);
    if (task) {
      task.completed = !task.completed;
      task.completedAt = task.completed ? new Date().toISOString() : null;
      await this.saveTasks(tasks);
    }
    return tasks;
  }

  static async deleteTask(taskId) {
    const tasks = await this.getTasks();
    const filtered = tasks.filter(t => t.id !== taskId);
    await this.saveTasks(filtered);
    return filtered;
  }

  static async getMoodState() {
    const mood = await this.get(this.KEYS.MOOD_STATE);
    return mood || { current: 'neutral', lastUpdate: Date.now() };
  }

  static async setMoodState(mood) {
    await this.set(this.KEYS.MOOD_STATE, {
      current: mood,
      lastUpdate: Date.now()
    });
  }

  static async clearDailyData() {
    // Archive yesterday's data and start fresh
    const tracking = await this.get(this.KEYS.TRACKING) || {};
    const today = new Date().toISOString().split('T')[0];
    
    // Keep last 30 days of data
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const cutoff = thirtyDaysAgo.toISOString().split('T')[0];
    
    const filtered = {};
    for (const [date, data] of Object.entries(tracking)) {
      if (date >= cutoff) {
        filtered[date] = data;
      }
    }
    
    await this.set(this.KEYS.TRACKING, filtered);
  }
}
