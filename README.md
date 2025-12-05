# 👻 Muriel - Your Productivity Ghost

A Chrome extension that haunts your browser to keep you productive. Muriel tracks your browsing, monitors your tasks, and delivers snarky AI-powered commentary when you stray from your goals.

![Muriel Ghost](muriel/assets/icons/muriel-128.png)

## 🎯 Category

**Spooky Submission** - AI-powered productivity companion with a haunting personality

## ✨ Features

- **Floating Ghost** - Muriel appears on every page, her mood reflecting your productivity
- **Task Management** - Daily to-do list that Muriel uses to judge your browsing
- **Smart Tracking** - Monitors sites visited, time spent, and productivity alignment
- **AI Comments** - Snarky, personalized remarks powered by Gemini Nano (on-device) or Gemini API
- **Voice Output** - Web Speech API or ElevenLabs for spoken commentary
- **Page Interventions** - Optional overlays when you've been distracted too long
- **Snark Level** - Customize Muriel's sass from gentle encouragement (1) to savage roasts (10)

## 🔒 Privacy First

All data is stored locally on your device. API calls only happen when:
- On-device AI (Gemini Nano) isn't available AND you've provided a Gemini API key
- You've opted into ElevenLabs voice synthesis

## 🚀 Installation

1. Clone this repository
2. Open Chrome and go to `chrome://extensions/`
3. Enable "Developer mode" (top right)
4. Click "Load unpacked" and select the `muriel` folder

## ⚙️ Configuration (BYOK)

Muriel is Bring Your Own Key:

1. Click the extension icon → Settings (⚙️)
2. Add your API keys:
   - **Gemini API Key** - For AI fallback when Nano isn't available
   - **ElevenLabs API Key** - For premium voice synthesis (optional)

## 📁 Project Structure

```
muriel/
├── manifest.json           # Extension config (MV3)
├── background/
│   └── service-worker.js   # Background tracking & messaging
├── content/
│   ├── ghost.js           # Floating ghost UI
│   └── ghost.css          # Ghost styles
├── popup/
│   ├── popup.html         # Extension popup
│   ├── popup.css
│   └── popup.js
├── options/
│   ├── options.html       # Settings page
│   ├── options.css
│   └── options.js
├── lib/
│   ├── ai-service.js      # Gemini Nano + API
│   ├── speech-service.js  # TTS services
│   ├── tracker.js         # Browsing analytics
│   └── storage.js         # Local storage
└── assets/icons/          # Extension icons
```

## 🛠️ Tech Stack

- Chrome Extension Manifest V3
- Gemini Nano (on-device AI via Chrome's built-in AI)
- Gemini API (cloud fallback)
- ElevenLabs TTS (optional)
- Web Speech API
- Pure vanilla JavaScript

---

## 🎬 How Kiro Was Used

### Spec-Driven Development

The project was built using Kiro's spec-driven approach with three core specifications:

1. **AI Integration Spec** (`.kiro/specs/ai-integration/`)
   - Defined requirements for on-device AI priority
   - Specified BYOK model for API keys
   - Outlined voice output queue system

2. **Productivity Tracking Spec** (`.kiro/specs/productivity-tracking/`)
   - Defined privacy-first storage requirements
   - Specified task keyword matching logic
   - Outlined 30-day rolling data retention

3. **Ghost UI Spec** (`.kiro/specs/ghost-ui/`)
   - Defined mood state transitions
   - Specified draggable interaction patterns
   - Outlined accessibility requirements

The spec-driven approach helped maintain focus on requirements while allowing Kiro to implement features systematically. Each spec includes clear requirements, design decisions, and implementation tasks.

### Steering Documents

Two steering files guide Kiro's responses:

1. **coding-standards.md** - Enforces vanilla JS, ES6+ modules, Chrome extension patterns, and privacy requirements
2. **ai-prompts.md** - Defines Muriel's personality across snark levels and prompt structure for AI comments

These steering docs ensured consistent code style and character voice throughout development.

### Agent Hooks

Configured hooks for development workflow:

1. **manifest-validation.json** - Validates manifest.json for MV3 compliance on save
2. **test-on-save.json** - Linting hook for JavaScript files

### Vibe Coding Highlights

Key conversations with Kiro that shaped the project:

- **Ghost personality system** - Collaborated on the snark level scale (1-10) and how it affects AI prompt generation
- **Privacy architecture** - Discussed and implemented the BYOK model to ensure no data leaves the device without explicit user consent
- **ElevenLabs integration** - Added scary voice support with custom voice ID configuration

### Most Impressive Code Generation

Kiro helped generate:
- The complete `ai-service.js` with Gemini Nano detection and graceful API fallback
- The `speech-service.js` audio queue system preventing overlapping speech
- The mood state machine in `ghost.js` that transitions based on productivity scores

---

## 📄 License

MIT License - See [LICENSE](LICENSE) file

---

## 🔗 Links

- **Repository**: https://github.com/mizzleinetimi/Muriel
- **Demo Video**: [YouTube Link]
- **Live Extension**: Load unpacked from repository

---

Built with 👻 and [Kiro](https://kiro.dev)
