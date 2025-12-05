# Muriel Coding Standards

## General Principles

- Use vanilla JavaScript (no frameworks)
- ES6+ modules with explicit imports/exports
- All data stored locally by default (privacy-first)
- BYOK (Bring Your Own Key) model for external APIs

## File Organization

```
muriel/
├── background/     # Service worker and background tasks
├── content/        # Content scripts injected into pages
├── popup/          # Extension popup UI
├── options/        # Settings page
├── lib/            # Shared utilities and services
└── assets/         # Icons and static resources
```

## Code Style

- Use `const` by default, `let` when reassignment needed
- Async/await over raw promises
- Descriptive variable names
- Comment complex logic
- Keep functions small and focused

## Chrome Extension Patterns

- Use chrome.storage.local for persistence
- Message passing between contexts via chrome.runtime
- Service worker for background tasks (MV3)
- Content scripts for page interaction

## AI Integration

- Always try Gemini Nano (on-device) first
- Fall back to Gemini API only when Nano unavailable
- Include snark level in all AI prompts
- Queue speech output to prevent overlap

## Privacy Requirements

- No external API calls without user-provided keys
- No tracking data sent to external servers
- Clear data export and deletion options
