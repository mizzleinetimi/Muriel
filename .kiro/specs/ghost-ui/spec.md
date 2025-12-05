# Ghost UI Specification

## Overview
The floating ghost (Muriel) is the core visual element of the extension, appearing on every webpage to provide productivity feedback and snarky commentary.

## Requirements

### REQUIREMENT-1: Floating Ghost Display
- Ghost must appear as a draggable floating element on all web pages
- Position should persist across page loads
- Ghost should not interfere with page functionality

### REQUIREMENT-2: Mood States
- Ghost displays different visual states based on user productivity:
  - Happy (productive browsing)
  - Neutral (mixed activity)
  - Disappointed (distracted browsing)
  - Angry (prolonged distraction)

### REQUIREMENT-3: Interaction
- Click to trigger AI commentary
- Hover to show quick action menu
- Drag to reposition

### REQUIREMENT-4: Accessibility
- Ghost should be dismissible
- Should not block critical page content
- Respects reduced motion preferences

## Design Decisions

### Decision 1: Pure CSS Animation
Using CSS animations instead of JavaScript for ghost movements to ensure smooth performance and reduce CPU usage.

### Decision 2: Shadow DOM Isolation
Ghost UI is isolated using Shadow DOM to prevent style conflicts with host pages.

### Decision 3: Local Position Storage
Ghost position stored in chrome.storage.local for persistence without server dependency.

## Implementation Tasks

- [x] Create ghost.js content script
- [x] Implement draggable functionality
- [x] Add mood state transitions
- [x] Create hover action menu
- [x] Style with ghost.css
