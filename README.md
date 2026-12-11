# Multiplayer Ludo

A mobile-first multiplayer Ludo game built with React, Vite, Tailwind CSS, and Firebase Realtime Database.

## Requirements

- Node.js and npm
- Firebase project credentials for online play, or the Firebase emulators for local development

## Setup

```powershell
npm install
Copy-Item .env.example .env
```

Fill in the Firebase values in `.env` for online play. To use the local emulators, set `VITE_USE_EMULATOR=true`.

## Scripts

```powershell
npm run dev
npm test
npm run test:rules
npm run build
npm run emu
```

See [docs/DESIGN.md](docs/DESIGN.md) for the application behavior, data model, and project structure.
