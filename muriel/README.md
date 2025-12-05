# 👻 Muriel - Your Productivity Ghost

Muriel is a Chrome extension that haunts your browser to keep you productive. She tracks your browsing, monitors your tasks, and delivers snarky AI-powered commentary when you stray from your goals.

## Features

- **Floating Ghost** - Muriel appears on every page, her mood reflecting your productivity
- **Task Management** - Daily to-do list that Muriel uses to judge your browsing
- **Smart Tracking** - Monitors sites visited, time spent, and productivity alignment
- **AI Comments** - Snarky, personalized remarks powered by Gemini Nano (on-device) or Gemini API
- **Voice Output** - Web Speech API or ElevenLabs for spoken commentary
- **Page Interventions** - Optional overlays when you've been distracted too long
- **Granular Insights** - Detailed stats on your browsing habits

## Privacy First

All data is stored locally on your device by default. API calls only happen when:
- On-device AI (Gemini Nano) isn't available AND you've provided a Gemini API key
- You've opted into ElevenLabs voice synthesis

## Installation

1. Clone or download this repository
2. Open Chrome and go to `chrome://extensions/`
3. Enable "Developer mode" (top right)
4. Click "Load unpacked" and select the `muriel` folder
5. Convert SVG icons to PNG (see below)

### Icon Conversion

The extension includes SVG icons that need to be converted to PNG:

```bash
# Using ImageMagick
convert assets/icons/muriel-16.svg assets/icons/muriel-16.png
convert assets/icons/muriel-48.svg assets/icons/muriel-48.png
convert assets/icons/muriel-128.svg assets/icons/muriel-128.png
```

Or use any SVG to PNG converter online.

## Configuration (BYOK)

Muriel is Bring Your Own Key:

1. Click the extension icon → Settings (⚙️)
2. Add your API keys:
   - **Gemini API Key** - For AI fallback when Nano isn't available
   - **ElevenLabs API Key** - For premium voice synthesis (optional)

## Usage

### Adding Tasks

- Click the extension icon to open the popup
- Type a task and press Enter
- Use `!high` or `!low` prefix for priority: `!high Finish report`

### Ghost Interactions

- **Drag** Muriel to reposition her
- **Click** her to trigger a comment
- **Hover** for quick actions (tasks, speak, hide)

### Snark Level

Adjust how sassy Muriel is in Settings (1 = gentle encouragement, 10 = savage roasts)

## Tech Stack

- Chrome Extension Manifest V3
- Gemini Nano (on-device AI via Chrome's built-in AI)
- Gemini API (cloud fallback)
- Web Speech API / ElevenLabs TTS
- Pure vanilla JS, no frameworks

## File Structure

```
muriel/
├── manifest.json           # Extension config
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

## License

MIT - Haunt responsibly! 👻
