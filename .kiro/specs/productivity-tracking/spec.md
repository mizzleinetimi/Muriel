# Productivity Tracking Specification

## Overview
Track user browsing behavior to provide meaningful productivity insights and trigger appropriate ghost reactions.

## Requirements

### REQUIREMENT-1: Site Time Tracking
- Track time spent on each domain
- Categorize sites as productive/neutral/distracting
- Calculate daily productivity score

### REQUIREMENT-2: Task Integration
- Extract keywords from user tasks
- Match browsing activity against task keywords
- Boost productivity score for task-aligned browsing

### REQUIREMENT-3: Privacy-First Storage
- All data stored locally in chrome.storage.local
- No external data transmission without explicit consent
- Data export functionality for user control

### REQUIREMENT-4: Idle Detection
- Detect when user is idle vs active
- Don't count idle time against productivity
- Use Chrome's idle API

## Design Decisions

### Decision 1: Domain-Level Tracking
Track at domain level rather than full URLs to balance usefulness with privacy.

### Decision 2: Rolling 30-Day History
Keep 30 days of historical data, automatically pruning older entries.

### Decision 3: Keyword Extraction
Use simple keyword extraction from tasks rather than complex NLP to keep extension lightweight.

## Implementation Tasks

- [x] Create tracker.js for site monitoring
- [x] Implement storage.js for local persistence
- [x] Add productivity score calculation
- [x] Create task keyword matching
- [x] Build data export functionality
