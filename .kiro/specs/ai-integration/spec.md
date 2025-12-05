# AI Integration Specification

## Overview
Muriel uses AI to generate contextual, snarky commentary about user browsing behavior and task progress.

## Requirements

### REQUIREMENT-1: On-Device AI Priority
- Use Chrome's built-in Gemini Nano when available
- Fall back to Gemini API only when necessary
- Minimize cloud API calls for privacy

### REQUIREMENT-2: Context-Aware Comments
- AI should consider:
  - Current website being visited
  - User's task list
  - Time spent on current site
  - Overall productivity score
  - Configured snark level (1-10)

### REQUIREMENT-3: Voice Output
- Support Web Speech API (default)
- Support ElevenLabs TTS (optional, BYOK)
- Queue multiple speech requests

### REQUIREMENT-4: BYOK Model
- Users provide their own API keys
- No keys stored on external servers
- Clear documentation for key acquisition

## Design Decisions

### Decision 1: Gemini Nano First
Prioritize on-device AI to maintain privacy and reduce latency. Only use cloud API as fallback.

### Decision 2: Snark Level System
Implement 1-10 scale for comment tone, allowing users to customize from gentle encouragement to savage roasts.

### Decision 3: Audio Queue
Implement audio queue to prevent overlapping speech and ensure all comments are heard.

## Implementation Tasks

- [x] Create ai-service.js with Nano detection
- [x] Implement Gemini API fallback
- [x] Create speech-service.js with Web Speech
- [x] Add ElevenLabs integration
- [x] Implement snark level in prompts
