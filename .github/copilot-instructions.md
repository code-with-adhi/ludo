# Multiplayer Ludo — Copilot instructions

- Spec: `docs/DESIGN.md`. Follow its schema, rules, file layout and names exactly. Ask before changing the schema.
- JavaScript (ES2022) + JSDoc types. React 18 function components and hooks only.
- Mobile first: design for a 380px-wide portrait phone; tap targets >= 44px; then scale up to desktop.
- Seat count N is 4..8. Never hard-code 4 seats, 52 squares or colour names; derive from N (DESIGN.md Game logic).
- Seats are keyed `s0`..`s7` in the DB, never numeric keys (RTDB turns those into arrays).
- Styling: Tailwind CSS, dark theme. The board is SVG.
- Firebase modular SDK (import from `firebase/app`, `firebase/database`, `firebase/auth`). Never the compat SDK.
- `src/game/` is pure: no React, no Firebase imports. Every exported function there has Vitest tests, run for N = 4 and N = 8.
- Components never import `firebase/*`; they use hooks, which use `src/services/`.
- Every write to `rooms/{id}/state` uses `runTransaction` and sets `seq = seq + 1` and `lastActionAt = serverTimestamp()`.
- Inside a transaction updater, if the current value is null, return it unchanged (do not abort).
- Use `serverTimestamp()` for stored times; never `Date.now()` in DB data.
- Every `onValue`/`onChildAdded` subscription is unsubscribed in the `useEffect` cleanup.
- Treat missing RTDB fields as defaults (empty arrays/objects are not stored).
- Never use `dangerouslySetInnerHTML`. Keep components under ~150 lines.
