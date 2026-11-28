# Installation Guide (Local & Development)

## Prerequisites
- Node.js 20+ (tested on Node v22.22.3)
- npm 10+

## Steps
1. Clone or enter the repository directory:
   ```bash
   cd civic-atlas-pro
   npm install
   ```
2. Optional: Collect fresh public RSS items into `public/feed-index.json`:
   ```bash
   npm run collect:feeds
   ```
3. Run development server:
   ```bash
   npm run dev
   ```
4. Run typecheck, production build, and automated tests:
   ```bash
   npm run typecheck
   npm run build
   npm test
   npm run test:e2e
   ```
