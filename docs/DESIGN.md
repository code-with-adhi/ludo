# Multiplayer Ludo with chat: technical design

Dec 11, 2026 · @Adhithya

## Review of the original design

The stack (React + Firebase RTDB + Vercel) is the right call for a zero-cost friends-only game, but eight gaps in the original plan will cause frozen games, double moves or a wiped database. Fix these before adding chat.

| # | Gap in original doc | What goes wrong | Fix in this doc |
| --- | --- | --- | --- |
| 1 | Track positions 1–56 per colour, no shared board index | Captures need to compare squares across colours; per-colour numbers can't be compared | Keep relative 0–57 per colour, convert to absolute 0–51 for collisions (Game logic) |
| 2 | Dice and move are separate, unguarded writes | Double-click or two tabs roll twice or move twice; last write silently wins | `phase` field (roll then move) + `seq` counter; every state write via `runTransaction` |
| 3 | Next turn is passed only by the mover | Active player closes the tab, game freezes forever | Presence with `onDisconnect()` + 30 s turn timeout that any seated client can claim |
| 4 | `.write: true`, no auth | Anyone with the DB URL can delete every room with one request | Anonymous Auth + per-path security rules (Security) |
| 5 | One `games/{room}` node for everything | A room listener re-downloads every chat message and WebRTC signal on each change | Split into `rooms`, `chats`, `presence`, `signals` top-level trees |
| 6 | Rules incomplete | No extra turn on 6, no three-sixes forfeit, no exact roll to finish, no auto-pass when no move exists | Rules config + pure, unit-tested rule functions |
| 7 | `Date.now()` timestamps | Client clock skew breaks timeouts | `serverTimestamp()` on write, `.info/serverTimeOffset` on read |
| 8 | No cleanup | Chat and signalling data pile up in free-tier storage | Delete chats and signals on game end; prune stale rooms |

Smaller notes:

- **Connection cap.** Firebase's free Spark plan allows 100 simultaneous connections and the cap can't be raised; each open browser tab counts as one ([Firebase FAQ](https://firebase.google.com/docs/database/faq-and-troubleshooting)). Plenty for friends, a hard wall for a public launch.
- **Cold starts.** RTDB listeners have none. The only serverless piece added here is a Vercel function that issues TURN credentials, called once per voice session.
- **SPA routing.** `/room/K7Q2PX` 404s on refresh on Vercel without a rewrite to `index.html`.
- **Room ID collisions.** Generate 6 chars from an unambiguous alphabet (no 0/O, 1/I) and let the security rule refuse overwrites of an existing room.
- **Empty values vanish.** RTDB does not store empty arrays, empty objects or `null`; `finished: []` reads back as `undefined`. Every reader must default missing fields.
- **Dice honesty.** A client-side roll can be faked by a modified client. Acceptable among friends; a public version needs the roll on a server.

## Architecture

RTDB stays the single source of truth for game state and chat, and doubles as the signalling channel for voice; audio itself flows browser to browser and never touches Firebase.

&#91;embedded content: architecture · 2 of 4 browsers, Firebase, Vercel, TURN\]

- **React client**: renders the board, runs the pure rule functions, writes state via transactions, owns the voice mesh.
- **Firebase Auth (anonymous)**: gives every browser a stable uid that security rules check.
- **Firebase RTDB**: four trees — `rooms` (game), `chats`, `presence`, `signals` (WebRTC handshake).
- **Vercel**: serves the static build and one serverless function, `/api/turn`, that mints short-lived TURN credentials.
- **Cloudflare STUN/TURN**: STUN finds a direct path; TURN relays audio only when NAT blocks it.

## Database schema (RTDB)

Four top-level trees, each keyed by `roomId`, so a client listens only to what it needs. Seats are keyed `s0`…`s7`, never `0`…`7`: RTDB turns objects with sequential numeric keys into arrays, and sparse ones into arrays full of `null`.

```json
{
  "rooms": {
    "K7Q2PX": {
      "meta": {
        "hostUid": "uidA",
        "createdAt": 1765400000000,
        "status": "waiting",
        "seatCount": 6,
        "mode": "teams",
        "teamSize": 2,
        "rules": {
          "extraTurnOnSix": true,
          "extraTurnOnCapture": true,
          "extraTurnOnHome": true,
          "threeSixesForfeit": true,
          "autoMoveSingleOption": true,
          "partnerRolls": true,
          "turnTimeoutMs": 30000
        }
      },
      "seats": {
        "uidA": { "seat": 0, "team": 0 },
        "uidB": { "seat": 3, "team": 0 }
      },
      "players": {
        "s0": { "uid": "uidA", "name": "Adhi", "joinedAt": 1765400000000 },
        "s3": { "uid": "uidB", "name": "Ravi", "joinedAt": 1765400005000 }
      },
      "state": {
        "seq": 42,
        "turn": "s0",
        "phase": "move",
        "dice": 6,
        "lastRoll": { "seat": "s0", "value": 6 },
        "sixesInRow": 1,
        "tokens": { "s0": [0, 14, 78, 83], "s3": [3, 0, 0, 0] },
        "finished": ["s1"],
        "winner": null,
        "skips": { "s4": 0 },
        "lastActionAt": 1765400123456
      }
    }
  },
  "presence": {
    "K7Q2PX": { "uidA": { "online": true, "lastSeen": 1765400123000, "inVoice": true, "micMode": "team" } }
  },
  "chats": {
    "K7Q2PX": {
      "all":  { "-Nx1a2b3": { "uid": "uidA", "seat": "s0", "name": "Adhi", "type": "text", "text": "gg", "ts": 1765400100000 } },
      "team": { "0": { "-Nx1c4d5": { "uid": "uidA", "seat": "s0", "name": "Adhi", "type": "text", "text": "go for green", "ts": 1765400101000 } } }
    }
  },
  "signals": {
    "K7Q2PX": { "uidB": { "uidA": { "-Nx9z": { "type": "offer", "sdp": "v=0 ..." } } } }
  }
}
```

| Path | Written by | Purpose |
| --- | --- | --- |
| `rooms/{id}/meta` | Host only | Seat count (4–8), mode (`ffa` or `teams`), team size, house rules, lobby status |
| `rooms/{id}/seats/{uid}` | That user | uid → `{ seat, team }`, used by security rules |
| `rooms/{id}/players/s{n}` | That user | seat → player, used for rendering; written together with `seats` |
| `rooms/{id}/state` | Seated players, via transaction | The whole game; `seq` increments by exactly 1 per write |
| `presence/{id}/{uid}` | That user; cleared by `onDisconnect` | Online, in-voice, `micMode` (`off`, `team`, `all`) |
| `chats/{id}/all/{pushId}` | Seated players, create only | Messages everyone reads |
| `chats/{id}/team/{teamId}/{pushId}` | That team's players, create only | Messages only that team can read |
| `signals/{id}/{toUid}/{fromUid}/{pushId}` | Sender writes, receiver deletes | WebRTC offer, answer and ICE candidate messages |

Field notes:

- `seatCount` N is fixed at room creation and decides the board. In `ffa`, seats may stay empty; in `teams`, every seat must be filled before Start.
- `team` is a number `0…T−1` with `T = seatCount / teamSize`, derived from the seat (Team mode). It is absent in `ffa`.
- `tokens.s{n}[i]`: relative position — 0 base, 1…L−1 main track, L…L+4 home lane, L+5 finished, where L = 13 × N (52 for 4 seats, 104 for 8).
- `phase`: `roll` or `move`. `dice` is set only during `move`; `lastRoll` keeps the value visible after an auto-pass.
- `winner`: a seat key in `ffa`, a team number in `teams`.
- `skips.s{n}`: consecutive timed-out turns; at 3 that seat is forfeited.
- Colour is not stored: seat n uses `PALETTE[n]` = red, green, yellow, blue, purple, orange, cyan, pink.

## Game logic

Every board, from 4 to 8 seats, is built from the same 13-square "arm", so one set of formulas covers all of them. All rules live in `src/game/` as pure functions with no React or Firebase imports, and nothing hard-codes 4 seats or 52 squares.

### Coordinate model (N seats, L = 13 × N)

| Relative `r` | Meaning | Absolute square |
| --- | --- | --- |
| 0 | In base | none |
| 1 … L−1 | Main track | `(13 × seat + r − 1) % L` |
| L … L+4 | Own home lane | none (private) |
| L+5 | Finished | none |

| Seats N | Board | Track L | Home lane | Finished | Approx. cell size on a 380 px phone |
| --- | --- | --- | --- | --- | --- |
| 4 | Square | 52 | 52–56 | 57 | 25 px |
| 5 | Pentagon | 65 | 65–69 | 70 | 23 px |
| 6 | Hexagon | 78 | 78–82 | 83 | 22 px |
| 7 | Heptagon | 91 | 91–95 | 96 | 20 px |
| 8 | Octagon | 104 | 104–108 | 109 | 19 px |

- Seat n starts on absolute `13n`. Safe squares: every `abs` with `abs % 13 === 0` (start squares) or `abs % 13 === 8` (stars).
- Turn order is clockwise by seat index, skipping empty and forfeited seats.
- Checks: N = 4, seat 3, r = 14 → `(39 + 13) % 52 = 0`. N = 8, seat 7, r = 14 → `(91 + 13) % 104 = 0`.
- Cell sizes are estimates for a fitted board; all are under the 44 px tap target, which is why the mobile view below exists.

### Board generator

The centre is a regular N-gon with 3-cell sides. Arm j is a 3 × 6 strip attached to side j: columns A, mid, B across it, rows k = 0 (next to the centre) to 5 (outer end). Adjacent arms touch at a centre corner, so the step from one arm to the next is always one diagonal square, as on a normal board.

```js
// cell units, screen coords (y down). Arm 0 points left; arms go clockwise.
const r   = 1.5 / Math.tan(Math.PI / N);          // centre inradius (1.5 for N = 4)
const phi = (j) => Math.PI + (2 * Math.PI * j) / N; // outward angle of arm j
const u = (j) => [Math.cos(phi(j)), Math.sin(phi(j))];   // outward
const v = (j) => [-Math.sin(phi(j)), Math.cos(phi(j))];  // across: B = +v, A = -v
const cellCenter = (j, col /* -1 A, 0 mid, +1 B */, k) =>
  add(scale(u(j), r + k + 0.5), scale(v(j), col));

// arm j's 13 track squares, in path order, start at abs 13j - 8 (mod L):
//   A k0..k5 (6) -> mid k5 (1) -> B k5..k0 (6); seat j's start = B k4 = abs 13j
// home lane r = L..L+4 -> mid k4..k0
// base j: circle on the bisector between arm j and j+1 (angle phi(j) + PI/N), outside k = 5
```

- Each cell is a square of side 1 rotated by `phi(j)`; the generator returns `{ id, polygon, center }` for every track, home and base cell, plus the SVG viewBox from their bounds.
- The hand-checked 4-seat table below is the test fixture: for N = 4 the generator's centre for `abs` i must equal `(col − 7, row − 7)` of `TRACK[i]`.

### 4-seat reference layout (test fixture, 15×15 `[row, col]`)

Red base top-left, green top-right, yellow bottom-right, blue bottom-left. Seats 0–3 map to red, green, yellow, blue.

```js
// index = absolute square 0..51
export const TRACK = [
  [6,1],[6,2],[6,3],[6,4],[6,5],          // 0-4   red start row
  [5,6],[4,6],[3,6],[2,6],[1,6],[0,6],    // 5-10
  [0,7],[0,8],                            // 11-12
  [1,8],[2,8],[3,8],[4,8],[5,8],          // 13-17 green start col
  [6,9],[6,10],[6,11],[6,12],[6,13],[6,14], // 18-23
  [7,14],[8,14],                          // 24-25
  [8,13],[8,12],[8,11],[8,10],[8,9],      // 26-30 yellow start row
  [9,8],[10,8],[11,8],[12,8],[13,8],[14,8], // 31-36
  [14,7],[14,6],                          // 37-38
  [13,6],[12,6],[11,6],[10,6],[9,6],      // 39-43 blue start col
  [8,5],[8,4],[8,3],[8,2],[8,1],[8,0],    // 44-49
  [7,0],[6,0],                            // 50-51
];
// relative 52..56
export const HOME_COLUMN = {
  red:    [[7,1],[7,2],[7,3],[7,4],[7,5]],
  green:  [[1,7],[2,7],[3,7],[4,7],[5,7]],
  yellow: [[7,13],[7,12],[7,11],[7,10],[7,9]],
  blue:   [[13,7],[12,7],[11,7],[10,7],[9,7]],
};
// center 3x3 = rows 6-8, cols 6-8 (finished tokens, r = 57)
```

### Mobile board view

Most players are on phones, so the board is drawn as SVG and adapts per viewer.

- **Rotate to my seat.** The whole board group is rotated so the viewer's base sits at the bottom: rotation = `PI/2 − (phi(mySeat) + PI/N)`. Text and dice counter-rotate so they stay upright.
- **Pinch-zoom and pan** on the SVG viewBox (pointer events, two-finger pinch, one-finger drag), with a **Fit** button and double-tap to zoom on a point. Default view is fitted.
- **Token picker strip.** Under the board, a row of large buttons (≥ 44 px), one per legal token, labelled by where it will land. Tapping a token on the board also works; its invisible hit circle is at least 22 CSS px in radius, and a tap selects the nearest legal token.
- **Landscape** puts chat and voice controls in a side column; **portrait** puts them in a bottom bar, with chat as a sheet.
- Highlight the landing square of a token when it's pressed, before releasing, so a mis-tap is visible.
- The board fills the available viewport width on phones. Token moves animate through each intermediate `rel` at 120 ms per step; captures fly back to base over 300 ms. Disable these transitions for `prefers-reduced-motion`.
- Load the pixel-art token and tile sprites from `/sprites/`, use `image-rendering: pixelated`, and retain the CSS-coloured SVG shapes as image-load fallbacks.

### Rules

| Rule | Default | Behaviour |
| --- | --- | --- |
| Leave base | Always | Only on a 6; token goes to `r = 1` |
| Exact finish | Always | `r + dice > L + 5` is illegal |
| Capture | Always | Landing on a non-safe square sends every **opponent** token there to 0 |
| Safe squares | Always | Any number of seats may share them |
| Stacking | Allowed | Own and teammate tokens may share a square; no blockades in MVP |
| Teammates | Team mode | Never captured by each other |
| Partner rolls | On (team mode) | Once all your tokens are finished, you keep taking turns and move a teammate's tokens |
| Extra turn on 6 / capture / reaching home | On | Same player rolls again |
| Three sixes in a row | Forfeit | Third 6 ends the turn with no move |
| No legal move | Auto-pass | Turn passes; `lastRoll` keeps the value visible |
| Single legal move | Auto-move | Optional; saves a tap |
| Win (FFA) | First seat to finish | All 4 tokens at L+5 |
| Win (teams) | First full team | Every seat in the team finished |

### Team mode

- Offered only when N is even (4, 6, 8) and every seat is filled. 5 and 7 seats are FFA only.
- Team sizes: 2 per team, or two halves. Valid sizes = `[2, N/2]` without duplicates: 4 → 2v2; 6 → 2v2v2 or 3v3; 8 → 2v2v2v2 or 4v4.
- `T = N / teamSize`; `team = seat % T`. This alternates teams around the board, so partners in pairs sit opposite each other and turns always alternate teams.
- Partner rolls: when it's your turn and all your tokens are finished, `legalMoves` returns your unfinished teammates' tokens as `{ owner, index }` pairs. In 4v4, you pick which teammate to help.
- A forfeited player's turns are skipped; teammates move their tokens through partner rolls once their own tokens are home.

### Turn flow

1. `phase = roll`, `turn = mySeat` → Roll button enabled for me only.
2. **Roll** (transaction): verify `turn`, `phase`, `seq`; roll with `crypto.getRandomValues`; update `sixesInRow`. Third six with forfeit on → next turn. No legal moves (own tokens, or teammates' under partner rolls) → next turn. Otherwise `phase = move`, `dice = n`.
3. **Move** (transaction): payload `{ owner, index }`; verify it is in `legalMoves`; apply the move and captures; set `extraTurn`; check the win (seat in FFA, team in teams); else set `turn` (same or next), `phase = roll`, `dice = null`.
4. Every write sets `seq = seq + 1`, `lastActionAt = serverTimestamp()`, and resets the actor's `skips` to 0.
5. **Timeout**: any seated client sees `serverNow − lastActionAt > turnTimeoutMs` and runs a skip transaction. Only one client's skip lands.

After a win, the host can choose **Play Again**. This keeps the room seats but resets the state to a fresh `phase = roll` game with `seq = 0`, through a transaction authorized only when the current state has a winner.

```js
export async function moveToken(roomId, mySeat, pick /* { owner, index } */, expectedSeq) {
  const stateRef = ref(db, `rooms/${roomId}/state`);
  const res = await runTransaction(stateRef, (s) => {
    if (!s) return s;                                   // first call may be null: return as-is
    if (s.seq !== expectedSeq || s.turn !== mySeat || s.phase !== 'move') return; // abort
    if (!legalMoves(s, CTX, mySeat, s.dice).some((m) => m.owner === pick.owner && m.index === pick.index)) return;
    const { state, extraTurn, won } = applyMove(s, CTX, mySeat, pick, s.dice);
    return { ...state, seq: s.seq + 1, lastActionAt: serverTimestamp(), /* turn/phase/dice */ };
  });
  return res.committed;
}
```

Note the `if (!s) return s;` line: RTDB transactions often run once with `null` from local cache before the server value arrives. Aborting there (returning `undefined`) silently drops the move.

### Edge cases

- **Capture across the wrap**: N = 4, seat 3 at `r = 16` is absolute 2, so it captures seat 0 at `r = 3`. Test the same at N = 8.
- **Home lane is private**: `r` from L to L+4 never collides with anyone.
- **Opponent on your start square**: start squares are safe, so both tokens coexist.
- **Partner moves a token onto an opponent**: capture rules apply as if the owner moved it.
- **Team game with an empty seat**: Start is disabled until all N seats are filled.
- **Reconnect**: anonymous auth persists in IndexedDB; the same uid gets its seat back automatically.
- **Two tabs, same user**: same uid, so both may act; `seq` checks keep moves single.
- **Host leaves in lobby**: the seated player with the earliest `joinedAt` becomes host.
- **Missing data**: absent `tokens.s{n}` → `[0,0,0,0]`, absent `finished` → `[]`, absent `skips` → `{}`.

## Text chat

Text chat has two channels per room: **All** at `chats/{roomId}/all` and **Team** at `chats/{roomId}/team/{teamId}`. Both are append-only lists written with `push()` and read with `limitToLast(50)`. Security rules make team messages unreadable to other teams, even from a modified client.

### Message shape

| Field | Type | Rule |
| --- | --- | --- |
| `uid` | string | Must equal `auth.uid` |
| `seat`, `name` | string | Copied from the sender's seat for rendering without a lookup |
| `type` | `text` or `emote` | Quick chat emotes and the fixed in-game reaction set are sent as plain text |
| `text` | string | Trimmed, 1–300 characters |
| `targetSeat` | seat key, optional | Emote-only gift target in the All channel; must identify another occupied seat |
| `ts` | number | `serverTimestamp()`; rule requires `=== now` |

### Channels UI

- **Tabs: All / Team**, each with its own unread badge. FFA rooms show only All.
- **Send target follows the open tab.** On mobile, a chip beside the input shows "To: Team" or "To: All" in the team's colour, so a message is never sent to the wrong channel by accident.
- Team messages are tinted with the team colour in a combined view; the All tab never shows team messages.
- Chat history shows text messages only. Emote records deliver reactions but are excluded from the message list and unread counts.
- Two listeners per player at most: `all` and `team/{myTeam}`.
- Profile gifts use the All channel and carry `targetSeat`; clients animate them from the sender profile to the selected recipient without adding them to chat history. Team-channel messages cannot include a target.

### Behaviour

- **Read**: `query(ref(db, 'chats/' + id), limitToLast(50))` with `onChildAdded`. It fires for the last 50 existing messages, then once per new message, so the list is never re-downloaded whole.
- **Send**: trim, reject empty, cap at 300; disable Send for 1 s after each message (client rate limit).
- **Game events are not chat writes.** "Ravi captured your token" toasts are derived locally by diffing the previous and next `state`. Writing them to the DB would double the write load for no benefit.
- **Auto-scroll** only when the user is within \~80 px of the bottom; otherwise show a "New messages" pill.
- **Unread badge** on the collapsed chat button, counted from messages received while collapsed.
- **Received text** appears in a three-second popup beside the sender's profile.
- **Layout**: right-side panel on desktop (≥ 1024 px), bottom sheet on mobile so it never covers the board.
- **Rendering**: plain text through React, which escapes HTML. Never `dangerouslySetInnerHTML`, no link previews in MVP.
- **Cleanup**: when `meta.status` becomes `finished`, the host deletes `chats/{id}` and `signals/{id}` after a 10-minute grace period if still on the page, or on the next room creation. Creating a room also removes that host's rooms older than 24 hours and their chat/signalling data.

### Edge cases

- Messages arrive in `pushId` order, which is client-clock-based; sort by `ts` if strict order matters.
- A message sent while offline is queued by the SDK and sent on reconnect; show it greyed until the server echo arrives (`onChildAdded` fires locally first, then `ts` resolves from a placeholder).
- Long words with no spaces: use `break-words` / `overflow-wrap: anywhere` so they don't widen the panel.

## Voice chat

Voice uses a WebRTC peer-to-peer audio mesh, with RTDB as the signalling channel and a free TURN relay as fallback. Each browser holds one connection per other voice user (up to 7 at 8 seats), so no media server is needed for MVP.

### Why a mesh

- Each voice stream is capped at 24 kbps (`sender.setParameters` with `maxBitrate: 24000`), plenty for speech and gentle on mobile data.
- Media never touches Firebase or Vercel; only small signalling messages go through RTDB.
- Connections grow with seats: 4 players = 6 connections, 6 = 15, 8 = 28. At 8, each phone uploads up to 7 streams (about 170 kbps, roughly 75 MB per hour up plus the same down).
- Team mode sends only to teammates when talking on Team, which cuts that upload sharply.
- If 7–8 player voice is choppy on mobile data, switch to an SFU (Cloudflare Realtime SFU shares the 1,000 GB/month free allowance with TURN): each phone then uploads one stream. The channel logic below stays the same; only the transport changes.

### ICE servers

| Server | Role | Cost |
| --- | --- | --- |
| `stun:stun.cloudflare.com:3478`, `stun:stun.l.google.com:19302` | Discover public address for direct connection | Cloudflare states its STUN is free and unlimited ([Cloudflare TURN FAQ](https://developers.cloudflare.com/realtime/turn/faq/)) |
| Cloudflare Realtime TURN (primary) | Relay when direct connection fails | First 1,000 GB/month free, then $0.05/GB ([pricing](https://developers.cloudflare.com/realtime/pricing/)) |
| Metered Open Relay (alternative) | Relay | Free tier; Metered's pages disagree (20 GB/month on the [Open Relay page](https://metered.ca/tools/openrelay/), 500 MB on the [pricing page](https://metered.ca/pricing)) — confirm on signup |

Relay cost check: a \~32 kbps voice stream is about 14 MB per hour, so even heavy play stays far below 1,000 GB. TURN matters most on mobile data, where carrier-grade NAT often blocks direct peer-to-peer connections.

**TURN credentials must not ship in the bundle.** Cloudflare TURN keys mint short-lived credentials through its API, so add one Vercel serverless function, `api/turn.js`, that holds the API token in a Vercel env var and returns an `iceServers` array with a TTL of a few hours. The client calls it once when joining voice and falls back to STUN-only if it fails.

### Who calls whom

To avoid both peers sending offers at once ("glare"), the peer with the **lexicographically smaller uid makes the offer**. Tracks are added before the offer, and mute uses `track.enabled = false`, so no renegotiation is ever needed in MVP.

### Signalling flow

1. User taps **Join voice** (a user gesture is required for mic access and audio autoplay).
2. `getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })`.
3. Fetch `iceServers` from `/api/turn`; set `presence/{id}/{me}/inVoice = true`; register `onDisconnect` to clear `inVoice` and remove `signals/{id}/{me}`.
4. Watch `presence/{id}`. For each other uid with `inVoice` and no existing connection: if `myUid < theirUid`, create `RTCPeerConnection`, add the mic track, `createOffer` → `setLocalDescription` → push `{type:'offer', sdp}` to `signals/{id}/{theirUid}/{myUid}`.
5. Listen with `onChildAdded` on `signals/{id}/{myUid}/{fromUid}`:
   - `offer` → create connection, `setRemoteDescription`, add track, `createAnswer`, push `{type:'answer'}` back.
   - `answer` → `setRemoteDescription`.
   - `candidate` → `addIceCandidate`; queue candidates that arrive before the remote description is set.
6. `onicecandidate` → push `{type:'candidate', candidate: e.candidate.toJSON()}`.
7. `ontrack` → attach `e.streams[0]` to a hidden `<audio autoplay playsinline>` per peer.
8. Delete each signal message after handling it, so the inbox stays near-empty.
9. **Leave**: close every connection, stop mic tracks, clear `inVoice`, remove own inbox.

### Failure handling

| Situation | Handling |
| --- | --- |
| Mic permission denied | Toast "Mic blocked — voice off"; text chat still works; show how to re-enable |
| `connectionState = disconnected` | Wait 5 s; often recovers on its own |
| `connectionState = failed` | Offerer calls `pc.restartIce()` and sends a new offer; after 2 failures, close and rebuild |
| Peer leaves voice (`inVoice` false) or goes offline | Close that connection, remove its audio element |
| Peer rejoins while an old connection exists | Close the old one first, then build fresh |
| `/api/turn` fails | Continue with STUN only; log it |
| iOS Safari | Needs HTTPS, a user gesture, `playsinline`, and `AudioContext.resume()` inside the click |

### Channels: All and Team

Every voice user keeps one connection to every other voice user. The channel only decides **which connections your mic is sent on**, so switching is instant and needs no renegotiation.

| Mic mode | Your audio is sent to | How |
| --- | --- | --- |
| Off | Nobody | `sender.replaceTrack(null)` on every peer |
| Team | Teammates only | `replaceTrack(micTrack)` for teammates, `replaceTrack(null)` for everyone else |
| All | Everyone | `replaceTrack(micTrack)` on every peer |

| Speaker mode | You hear | How |
| --- | --- | --- |
| Off | Nobody | Every remote `<audio>` muted |
| Team | Teammates only | Opponents' `<audio>` muted locally |
| All | Everyone who is sending to you | Nothing muted |

- **Team audio is private by construction**: opponents' browsers never receive it, because it is never sent on their connections.
- `presence.micMode` is written on each change (rare), so avatars show a **TEAM** or **ALL** badge while that player is talking.
- FFA rooms hide Team options; mic modes are just Off / All.

### Mobile-first voice controls

Most players are on phones, so the primary controls are two toggles in the bottom bar, the pattern mobile shooter games use:

- **Mic** button: tap cycles Off → Team → All (FFA: Off → All); long-press opens the three options. Shows the current mode as an icon plus a coloured label.
- **Speaker** button: same pattern, Off → Team → All. Default: All.
- Both are ≥ 48 px, placed in the thumb zone away from the token picker strip, and never covered by the chat sheet.
- Default mic on joining voice: **Off**, so nobody broadcasts by accident.
- Optional **hold-to-talk** button in settings for noisy places: holding sends to the last-chosen channel.
- **Desktop extras**: hold V to talk to all, hold B to talk to team (ignored while typing in an input); the same toggles are shown.
- Speaking ring on each avatar, computed locally from each remote stream with an `AnalyserNode`. Never sync "speaking" through RTDB.
- Per-player local volume and mute (long-press an avatar), stored in `localStorage`.

### Mobile edge cases

| Situation | Handling |
| --- | --- |
| Screen locks mid-game | Request `navigator.wakeLock.request('screen')` while in a game; re-request on `visibilitychange` back to visible |
| App switched away (WhatsApp, a call) | Mobile browsers may stop the mic. On return, if `micTrack.readyState === 'ended'`, call `getUserMedia` again and `replaceTrack` on every sender (no renegotiation) |
| Incoming phone call | Track fires `mute`; show "Mic interrupted" and restore on `unmute` |
| No earphones (speakerphone) | Echo cancellation is on; show a one-time "earphones recommended" tip |
| Weak mobile data | 24 kbps cap; if a peer's connection stays `disconnected`, show a weak-signal icon on their avatar |
| iOS Safari | HTTPS, user gesture to join, `playsinline`, `AudioContext.resume()` inside the tap |

## Security rules and auth

Every client signs in with Firebase Anonymous Auth (free, no login screen), and the rules below tie each write to `auth.uid`. This stops strangers and accidental overwrites; it does not stop a friend running a modified client from faking dice.

### Auth

- On app load: `onAuthStateChanged`; if no user, `signInAnonymously(auth)`. Persistence defaults to IndexedDB, so the uid survives refresh and reconnect.
- Enable Anonymous sign-in in Firebase Console → Authentication → Sign-in method.
- Player name is a separate field (stored in `localStorage` and on the seat), not tied to auth.

### `database.rules.json`

```json
{
  "rules": {
    ".read": false,
    ".write": false,
    "rooms": {
      ".read": "auth != null && query.orderByChild === 'meta/hostUid' && query.equalTo === auth.uid",
      ".indexOn": ["meta/hostUid"],
      "$roomId": {
        ".read": "auth != null",
        ".write": "auth != null && !newData.exists() && data.child('meta/hostUid').val() === auth.uid",
        "meta": {
          ".write": "auth != null && $roomId.matches(/^[A-HJ-NP-Z2-9]{6}$/) && (data.exists() ? data.child('hostUid').val() === auth.uid : newData.child('hostUid').val() === auth.uid)",
          ".validate": "newData.child('seatCount').isNumber() && newData.child('seatCount').val() >= 4 && newData.child('seatCount').val() <= 8 && (newData.child('mode').val() === 'ffa' || (newData.child('mode').val() === 'teams' && newData.child('seatCount').val() % 2 === 0 && (newData.child('teamSize').val() === 2 || newData.child('teamSize').val() === newData.child('seatCount').val() / 2)))"
        },
        "seats": {
          "$uid": {
            ".write": "auth != null && auth.uid === $uid",
            ".validate": "newData.child('seat').isNumber() && newData.child('seat').val() >= 0 && newData.child('seat').val() < root.child('rooms/' + $roomId + '/meta/seatCount').val() && newData.parent().parent().child('players/s' + newData.child('seat').val() + '/uid').val() === auth.uid && (root.child('rooms/' + $roomId + '/meta/mode').val() === 'teams' ? newData.child('team').val() === newData.child('seat').val() % (root.child('rooms/' + $roomId + '/meta/seatCount').val() / root.child('rooms/' + $roomId + '/meta/teamSize').val()) : !newData.child('team').exists())"
          }
        },
        "players": {
          "$seatKey": {
            ".write": "auth != null && (data.exists() ? data.child('uid').val() === auth.uid : newData.child('uid').val() === auth.uid)",
            ".validate": "$seatKey.matches(/^s[0-7]$/) && newData.child('name').isString() && newData.child('name').val().length <= 20"
          }
        },
        "state": {
          ".write": "auth != null && ((root.child('rooms/' + $roomId + '/seats/' + auth.uid).exists() && (!data.exists() || data.child('turn').val() === 's' + root.child('rooms/' + $roomId + '/seats/' + auth.uid + '/seat').val() || now - data.child('lastActionAt').val() > 30000)) || (auth.uid === root.child('rooms/' + $roomId + '/meta/hostUid').val() && data.child('winner').exists() && newData.child('seq').val() === 0))",
          ".validate": "newData.child('lastActionAt').val() === now && (!data.exists() || newData.child('seq').val() === data.child('seq').val() + 1 || (data.child('winner').exists() && newData.child('seq').val() === 0))"
        }
      }
    },
    "presence": {
      "$roomId": {
        ".read": "auth != null",
        "$uid": { ".write": "auth != null && auth.uid === $uid" }
      }
    },
    "chats": {
      "$roomId": {
        ".write": "!newData.exists() && root.child('rooms/' + $roomId + '/meta/hostUid').val() === auth.uid",
        "all": {
          ".read": "root.child('rooms/' + $roomId + '/seats/' + auth.uid).exists()",
          "$msgId": {
            ".write": "!data.exists() && root.child('rooms/' + $roomId + '/seats/' + auth.uid).exists()",
            ".validate": "newData.hasChildren(['uid', 'type', 'text', 'ts']) && newData.child('uid').val() === auth.uid && newData.child('text').isString() && newData.child('text').val().length >= 1 && newData.child('text').val().length <= 300 && newData.child('ts').val() === now"
          }
        },
        "team": {
          "$teamId": {
            ".read": "root.child('rooms/' + $roomId + '/seats/' + auth.uid + '/team').exists() && (root.child('rooms/' + $roomId + '/seats/' + auth.uid + '/team').val() + '') === $teamId",
            "$msgId": {
              ".write": "!data.exists() && root.child('rooms/' + $roomId + '/seats/' + auth.uid + '/team').exists() && (root.child('rooms/' + $roomId + '/seats/' + auth.uid + '/team').val() + '') === $teamId",
              ".validate": "newData.hasChildren(['uid', 'type', 'text', 'ts']) && newData.child('uid').val() === auth.uid && newData.child('text').isString() && newData.child('text').val().length >= 1 && newData.child('text').val().length <= 300 && newData.child('ts').val() === now"
            }
          }
        }
      }
    },
    "signals": {
      "$roomId": {
        ".write": "!newData.exists() && root.child('rooms/' + $roomId + '/meta/hostUid').val() === auth.uid",
        "$toUid": {
          ".read": "auth != null && auth.uid === $toUid",
          ".write": "auth != null && auth.uid === $toUid",
          "$fromUid": {
            ".write": "auth != null && auth.uid === $fromUid && root.child('rooms/' + $roomId + '/seats/' + auth.uid).exists()"
          }
        }
      }
    }
  }
}
```

### What each rule enforces

| Path | Enforces |
| --- | --- |
| Root | No listing of all rooms; nothing outside the four trees |
| `meta` | Room ID format; only the creator writes it; seat count 4–8; teams only with an even seat count and team size 2 or N/2 |
| `seats` + `players` | You claim only a free seat for yourself; seat index below seat count; in team mode your team must equal `seat % (N / teamSize)`, so nobody can join another team's chat; seat and player written in one multi-path `update()` |
| `state` | Only seated players; only the player whose turn it is (`'s' + seat`), unless 30 s stale; `seq` +1; server time |
| `chats/all` | Seated players create (never edit) messages as themselves, 1–300 chars |
| `chats/team/{t}` | Only players whose seat record says team `t` can read or write |
| `signals` | Only the recipient reads or clears its inbox; senders write only into their own sub-folder |

### Notes

- Rules cascade: a `.write` granted on a parent can't be taken away by a child. That's why the host-delete grants require `!newData.exists()` (delete only).
- Room deletion is host-only; finished-state sequence resets to 0 are allowed only for the host when the previous state has a winner.
- `rooms` indexes `meta/hostUid` for the per-host stale-room cleanup query.
- Use the 30000 literal in the `state` rule; keep `meta.rules.turnTimeoutMs` equal to it.
- Test with the Firebase Emulator Suite (`firebase emulators:start --only database,auth`) and `@firebase/rules-unit-testing` before deploying with `firebase deploy --only database`.
- Public launch later: move roll and move validation into a server (Cloud Functions needs the paid Blaze plan) and turn on App Check.

## Project structure

Three layers keep Copilot's output contained: pure game logic in `game/`, Firebase calls in `services/`, React in `hooks/` and `components/`. Components never import from `firebase/*` directly.

```text
ludo/
├─ .github/copilot-instructions.md   # repo-wide rules for Copilot
├─ docs/DESIGN.md                    # this document
├─ api/turn.js                       # Vercel function: TURN credentials
├─ database.rules.json
├─ public/sprites/                   # pixel-art token.svg and tile.svg
├─ firebase.json                     # emulator + rules deploy config
├─ vercel.json                       # SPA rewrite
├─ .env.example
└─ src/
   ├─ firebase.js                    # init, db, auth, ensureSignedIn()
   ├─ game/                          # PURE: no React, no Firebase
   │  ├─ constants.js                # PALETTE, ARM, HOME_LEN, DEFAULT_RULES
   │  ├─ track.js                    # trackLength(N), toAbsolute(), isSafe(), seatKey()
   │  ├─ teams.js                    # validTeamSizes(N), teamOf(), teammates()
   │  ├─ boardGeometry.js            # boardGeometry(N): cells, polygons, viewBox
   │  ├─ fixtures/board4.js          # hand-checked 4-seat TRACK + HOME_COLUMN
   │  ├─ rules.js                    # legalMoves, applyMove, nextTurn, winnerOf
   │  ├─ turnEngine.js               # reduceRoll, reduceMove, reduceSkip
   │  ├─ dice.js                     # rollDie() via crypto
   │  └─ *.test.js
   ├─ services/                      # Firebase only, no React
   │  ├─ roomService.js              # createRoom, claimSeat, leaveSeat, startGame, playAgain
   │  ├─ gameService.js              # rollDice, moveToken, skipTurn (transactions)
   │  ├─ presenceService.js          # goOnline, onDisconnect, serverNow()
   │  ├─ chatService.js              # sendMessage(channel), subscribe(channel)
   │  └─ voice/
   │     ├─ signaling.js             # send/listen/clear signal messages
   │     ├─ peerManager.js           # connections, setSendTargets, bitrate cap
   │     ├─ micRecovery.js           # re-acquire mic after backgrounding
   │     └─ iceServers.js            # fetch /api/turn with STUN fallback
   ├─ hooks/
   │  ├─ useAuth.js  useRoom.js  useGame.js  usePresence.js
   │  ├─ useChat.js  useVoice.js  useTurnTimer.js  useSpeaking.js
   │  ├─ useWakeLock.js  usePinchZoom.js  useRoomVoice.js
   ├─ components/
   │  ├─ lobby/   Lobby.jsx  CreateRoomForm.jsx  SeatPicker.jsx  TeamPreview.jsx
   │  ├─ board/   Board.jsx  Cell.jsx  Token.jsx  Dice.jsx  TokenPicker.jsx  useTokenAnimation.js
   │  ├─ hud/     PlayerList.jsx  TurnBanner.jsx  Toasts.jsx  BottomBar.jsx
   │  ├─ chat/    ChatPanel.jsx  ChannelTabs.jsx  MessageList.jsx  ChatInput.jsx  EmoteBar.jsx
   │  └─ voice/   MicToggle.jsx  SpeakerToggle.jsx  PeerAudio.jsx  SpeakingRing.jsx
   ├─ pages/  Home.jsx  Room.jsx
   └─ main.jsx  App.jsx
```

## Phased plan

Build in this order; each phase ends with something you can test with two browser tabs. Chat comes before voice because voice reuses presence and room membership.

| Phase | Build | Done when | Prompts |
| --- | --- | --- | --- |
| 0 | Repo, Vite, Tailwind, Firebase init, anonymous auth, Vercel deploy | Blank app live on Vercel with a uid in the console | P0, P1 |
| 1 | Pure game logic for N seats + teams, with tests | `npx vitest` green for N = 4…8, FFA and teams | P2, P3 |
| 2 | Board generator | N = 4 matches the fixture; N = 5…8 pass adjacency tests | P4 |
| 3 | SVG board, rotation, zoom, token picker; local hot-seat | Hot-seat game playable on a phone at 8 seats | P5, P6 |
| 4 | Rooms, lobby, seat count, mode, seats | Phones join one room, pick seats, see team preview | P7 |
| 5 | Sync + turn engine | Full team game across devices; double-taps never double-move | P8 |
| 6 | Presence, disconnect, timeouts | Closing a tab skips that player after 30 s | P9 |
| 7 | Text chat, All + Team | Team messages invisible to the other team | P10 |
| 8 | Security rules | Emulator tests pass, including team chat isolation; rules deployed | P11 |
| 9 | Voice: TURN endpoint, mesh, channels, mobile controls | Two teams on mobile data hear the right channels; mic survives app switch | P12, P13, P14 |
| 10 | Polish: animations, pixel-art assets, cleanup | Tokens slide; finished rooms clean themselves up | P15 |

## GitHub Copilot prompts

Run these in Copilot Chat in **Agent mode**, one per new chat, in order. Save this document as `docs/DESIGN.md` first and attach it to each prompt with `#file:docs/DESIGN.md`, so Copilot works from the spec instead of guessing.

Workflow per prompt: paste → review the diff → run tests or the app → commit → next prompt. If output drifts from the spec, reply: "This violates docs/DESIGN.md §\<section>: \<what>. Fix only that."

### P0 — Repository instructions (create by hand)

Copilot reads `.github/copilot-instructions.md` on every request in the repo.

```markdown
# Multiplayer Ludo — Copilot instructions
- Spec: docs/DESIGN.md. Follow its schema, rules, file layout and names exactly. Ask before changing the schema.
- JavaScript (ES2022) + JSDoc types. React 18 function components and hooks only.
- Mobile first: design for a 380px-wide portrait phone; tap targets >= 44px; then scale up to desktop.
- Seat count N is 4..8. Never hard-code 4 seats, 52 squares or colour names; derive from N (DESIGN.md Game logic).
- Seats are keyed 's0'..'s7' in the DB, never numeric keys (RTDB turns those into arrays).
- Styling: Tailwind CSS, dark theme. The board is SVG.
- Firebase modular SDK (import from 'firebase/app', 'firebase/database', 'firebase/auth'). Never the compat SDK.
- src/game/ is pure: no React, no Firebase imports. Every exported function there has Vitest tests, run for N = 4 and N = 8.
- Components never import firebase/*; they use hooks, which use src/services/.
- Every write to rooms/{id}/state uses runTransaction and sets seq = seq + 1 and lastActionAt = serverTimestamp().
- Inside a transaction updater, if the current value is null, return it unchanged (do not abort).
- Use serverTimestamp() for stored times; never Date.now() in DB data.
- Every onValue/onChildAdded subscription is unsubscribed in the useEffect cleanup.
- Treat missing RTDB fields as defaults (empty arrays/objects are not stored).
- Never use dangerouslySetInnerHTML. Keep components under ~150 lines.
```

### P1 — Scaffold, Firebase init, deploy config

```text
#file:docs/DESIGN.md
Scaffold a Vite + React 18 JavaScript app in this folder.
- Add: tailwindcss with the @tailwindcss/vite plugin, react-router-dom, firebase, vitest, @testing-library/react, jsdom.
- Create every folder and file from DESIGN.md "Project structure" as empty placeholders exporting nothing yet.
- src/firebase.js: initialise from import.meta.env.VITE_FIREBASE_* (apiKey, authDomain, databaseURL, projectId, appId). Export db (getDatabase), auth (getAuth), and ensureSignedIn(): Promise<User> that waits for onAuthStateChanged and calls signInAnonymously if there is no user.
- If import.meta.env.VITE_USE_EMULATOR === 'true', connect db to localhost:9000 and auth to localhost:9099.
- .env.example listing all VITE_* keys.
- vercel.json rewriting all non-/api paths to /index.html.
- firebase.json with database rules file database.rules.json and emulators for database (9000) and auth (9099).
- Routes: "/" -> pages/Home.jsx, "/room/:roomId" -> pages/Room.jsx. Dark app shell (bg #0f1115, text slate-100).
- Add npm scripts: dev, build, test (vitest run), emu (firebase emulators:start --only database,auth).
Show me the final file tree when done.
```

### P2 — Constants and track math

```text
#file:docs/DESIGN.md
Implement src/game/constants.js, track.js and teams.js per DESIGN.md "Coordinate model" and "Team mode". Nothing may hard-code 4 seats or 52 squares.
- constants.js: PALETTE = ['red','green','yellow','blue','purple','orange','cyan','pink'], MIN_SEATS = 4, MAX_SEATS = 8, ARM = 13, HOME_LEN = 5, DEFAULT_RULES (every field of meta.rules, including partnerRolls: true).
- track.js: seatKey(i) -> 's' + i; seatIndex('s3') -> 3; trackLength(N) = 13N; homeStart(N) = 13N; finishedPos(N) = 13N + 5; startAbs(seat) = 13 * seat; toAbsolute(N, seat, rel) = (13 * seat + rel - 1) % (13N) when 1 <= rel <= 13N - 1, else null; isSafeAbsolute(abs) = abs % 13 === 0 || abs % 13 === 8.
- teams.js: validTeamSizes(N) -> N even ? unique [2, N / 2] : []; teamCount(N, size) = N / size; teamOf(seat, N, size) = seat % (N / size); teammates(seat, N, size) -> the other seats with the same team.
Tests: N=4 seat 0 rel 1 -> 0; N=4 seat 3 rel 14 -> 0; N=8 seat 7 rel 1 -> 91; N=8 seat 7 rel 14 -> 0; N=6 rel 77 on track, rel 78 -> null; finishedPos(8) = 109; validTeamSizes 4 -> [2], 5 -> [], 6 -> [2,3], 8 -> [2,4]; teamOf N=4 size 2 -> 0,1,0,1; N=6 size 2 -> 0,1,2,0,1,2; N=8 size 4 -> 0,1,0,1,0,1,0,1.
Run the tests and fix until green.
```

### P3 — Rules engine

```text
#file:docs/DESIGN.md #file:src/game/constants.js #file:src/game/track.js #file:src/game/teams.js
Create src/game/rules.js and src/game/dice.js as pure functions per DESIGN.md "Rules", "Team mode" and "Turn flow".
All functions take ctx = { N, mode: 'ffa' | 'teams', teamSize, rules, seated: ['s0', 's3', ...] }.
- normalizeState(state, ctx): tokens default [0,0,0,0] for every seated seat; finished []; skips {}; sixesInRow 0.
- isFinishedSeat(state, ctx, seat): all 4 tokens === finishedPos(N).
- legalMoves(state, ctx, actor, dice) -> [{ owner, index }]. Candidates = actor's tokens; if mode === 'teams' && rules.partnerRolls && actor is finished, candidates = unfinished teammates' tokens instead. A token can move if (rel === 0 && dice === 6) or (rel > 0 && rel + dice <= finishedPos(N)).
- applyMove(state, ctx, actor, { owner, index }, dice) -> { state, captured: [{ seat, index }], reachedHome, extraTurn, winner }. New rel = 1 from base, else rel + dice. If the new rel is on the main track and its absolute square is not safe, send every OPPONENT token on that square to 0 (opponent = another seat in ffa, another team in teams; teammates never). extraTurn from the rules flags. winner: ffa -> owner seat if it just finished; teams -> team number if every seat of that team is finished; else null.
- nextTurn(state, ctx, current) -> next seated seat clockwise by index, skipping forfeited seats (skips >= 3); in ffa also skip finished seats; in teams finished seats still play (partner rolls). null if none.
- dice.js: rollDie() using crypto.getRandomValues with rejection sampling (no modulo bias).
- Never mutate inputs (structuredClone first).
rules.test.js, each case for N = 4 and N = 8: base exit only on 6; overshoot illegal; exact finish; capture on a normal square; no capture on start or star squares; two opponent tokens both captured; capture across the wrap (N=4: seat 3 rel 16 hits seat 0 rel 3; N=8: seat 7 rel 16 is abs 2); home lane never captures; teams: teammate on the square is not captured, opponent is; partner rolls: finished actor gets teammates' tokens, unfinished actor never does; nextTurn skips empty, forfeited and (ffa only) finished seats; winner for ffa and teams; missing token arrays default. rollDie only returns 1-6 over 10,000 rolls.
```

### P4 — Board generator

```text
#file:docs/DESIGN.md (sections "Board generator" and "4-seat reference layout")
1) Copy the TRACK and HOME_COLUMN tables from DESIGN.md EXACTLY into src/game/fixtures/board4.js. Do not regenerate them.
2) Create src/game/boardGeometry.js exporting boardGeometry(N) for N = 4..8, using the formulas in "Board generator" (r = 1.5 / tan(PI / N); phi(j) = PI + 2 * PI * j / N; u, v; cellCenter(j, col, k)). Cell side = 1 unit. Return:
 - track: L = 13N items { abs, center: [x, y], polygon: 4 points, angle } in abs order. Arm j's 13 squares start at abs (13j - 8) mod L, in the order A k0..k5, mid k5, B k5..k0.
 - home: { s0: 5 cells for rel L..L+4 = mid k4..k0, ... }.
 - bases: { s0: { center, radius, slots: 4 points } } on the bisector angle phi(j) + PI / N, beyond k = 5, radius as large as fits without touching any arm cell (max 2.6).
 - centerPolygon (the N-gon), finishSlots per seat inside it, viewBox [minX, minY, width, height] from all bounds + 0.5 padding.
3) boardGeometry.test.js:
 - N=4: every track[i].center equals [col - 7, row - 7] of board4 TRACK[i] (within 1e-9); home lanes equal board4 HOME_COLUMN the same way.
 - N=4..8: exactly L track cells; consecutive centres (including L-1 -> 0) are between 0.99 and 1.5 units apart; no two track or home cells closer than 0.99; seat j starts on abs 13j; base circles overlap no cell; viewBox contains every point.
```

### P5 — Board UI (local hot-seat)

```text
#file:docs/DESIGN.md (sections "Mobile board view", "Rules") #file:src/game/boardGeometry.js #file:src/game/rules.js
Build components/board/Board.jsx, Cell.jsx, Token.jsx, Dice.jsx, TokenPicker.jsx and hooks/usePinchZoom.js. Mobile first.
- Board renders one <svg> from boardGeometry(N): track cells, home lanes and start squares in PALETTE colours (muted tones on a dark board), a star on squares with abs % 13 === 8, the centre N-gon split into N coloured triangles, base circles with 4 slots.
- Rotate the board group so mySeat's base is at the bottom: rotation = PI/2 - (phi(mySeat) + PI/N). Counter-rotate any text.
- Tokens are circles positioned from the geometry (base slot, track cell, home cell, finish slot); stacked tokens offset and shrink. Each token has an invisible hit circle of at least 22 CSS px radius at the current zoom. Legal tokens pulse; a tap selects the nearest legal token within the hit radius.
- usePinchZoom: pointer-events pinch and pan on the viewBox, double-tap to zoom, a Fit button, clamped so the board can't be lost off-screen; touch-action: none on the svg.
- TokenPicker: under the board, one >= 44px button per legal move, labelled e.g. "Leave base" or "Token 2: 5 squares"; during partner rolls it shows the teammate's colour. Press highlights the landing cell; release moves.
- Dice: >= 64px, in the thumb zone, value or "?", 400 ms rolling animation with face changes before the roll action, disabled prop.
- Portrait: board, then picker, then BottomBar. Landscape: board left, side column right.
- pages/HotSeat.jsx at /dev/hotseat: local game with a seat-count selector (4-8) and an FFA/Teams toggle, using rules.js only, plus a debug toggle that prints abs indexes on cells.
```

### P6 — Hot-seat turn engine as a reducer

```text
#file:docs/DESIGN.md #file:src/game/rules.js
Extract the turn logic into src/game/turnEngine.js as pure functions over the full state object (same shape as rooms/{id}/state, minus server fields), each taking ctx:
- reduceRoll(state, ctx, seat, dieValue): sixesInRow, three-sixes forfeit, auto-pass when legalMoves is empty, else phase 'move'; keeps lastRoll.
- reduceMove(state, ctx, seat, pick): applyMove, extra turn, winner, nextTurn.
- reduceSkip(state, ctx): skips[turn] + 1 and next turn; seats with skips >= 3 count as forfeited.
Each returns null if the action is illegal for the current turn or phase. turnEngine.test.js covers every branch for N = 4 ffa, N = 6 teams of 2 with partner rolls, and N = 8 teams of 4. Refactor HotSeat to use it.
```

### P7 — Rooms, lobby and seats

```text
#file:docs/DESIGN.md #file:src/firebase.js #file:src/game/teams.js #file:src/game/boardGeometry.js
Implement services/roomService.js and the lobby UI.
- generateRoomId(): 6 chars from 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' via crypto.
- createRoom({ name, seatCount, mode, teamSize }): validate with validTeamSizes; ensureSignedIn; create meta via a transaction that aborts if it already exists (retry up to 5 ids); then claimSeat(id, 0, name).
- claimSeat(roomId, seatIndex, name): ONE multi-path update writing players/s{n} = { uid, name, joinedAt: serverTimestamp() } and seats/{uid} = { seat: n, team }, where team = teamOf(n, N, teamSize) in teams mode and is omitted in ffa. If the user held another seat, remove that players node in the same update. Throw 'SEAT_TAKEN' if occupied.
- leaveSeat, joinRoom (returns the existing seat on reconnect), host migration to the earliest joinedAt.
- startGame(roomId): host only; ffa needs >= 2 players; teams needs all N seats filled. Writes initial state (seq 0, turn = lowest seated seat key, phase 'roll', tokens for seated seats) and status 'playing'.
- hooks/useRoom(roomId) -> { meta, players, seats, mySeat, myTeam, isHost, loading, error }.
- CreateRoomForm: seat-count chips 4-8; FFA/Teams toggle (Teams disabled with a hint for 5 and 7); team size options from validTeamSizes shown as "2v2v2" / "3v3" etc.
- SeatPicker: a mini board from boardGeometry with each base tappable to claim it, player names on taken seats, and in teams mode every seat outlined in its team colour. TeamPreview lists teams and members. Copy-link and WhatsApp share buttons; Start for the host, disabled with a reason when not allowed.
```

### P8 — Sync and transactions

```text
#file:docs/DESIGN.md #file:src/game/turnEngine.js #file:src/services/roomService.js
Implement services/gameService.js and hooks/useGame.js.
- Build ctx from meta + players: { N: seatCount, mode, teamSize, rules, seated }.
- rollDice(roomId, mySeat, expectedSeq), moveToken(roomId, mySeat, { owner, index }, expectedSeq), skipTurn(roomId, expectedSeq): runTransaction on rooms/{id}/state. Updater: if current is null return it unchanged; if seq !== expectedSeq return undefined (abort); call reduceRoll / reduceMove / reduceSkip with ctx; abort if that returns null; else return { ...next, seq: current.seq + 1, lastActionAt: serverTimestamp() }. rollDie() runs OUTSIDE the updater (updaters can re-run) and is passed in.
- After a winning commit, set meta/status = 'finished'.
- useGame(roomId, mySeat, ctx): onValue on rooms/{id}/state only; returns { state, isMyTurn, legalMoves, roll, move, pending }. Lock the dice and tokens while a transaction is pending.
- autoMoveSingleOption: exactly one legal move -> move after 600 ms.
- Room.jsx 'playing' view: Board, TokenPicker, Dice, TurnBanner ("Rolling for <teammate>" during partner rolls), PlayerList grouped by team in teams mode, BottomBar.
- Local toasts (capture, home, six, skip, team win) from diffing previous and next state; never written to the DB.
Test with two phones, or a phone and a desktop.
```

### P9 — Presence and turn timeout

```text
#file:docs/DESIGN.md #file:src/services/gameService.js
Implement services/presenceService.js, hooks/usePresence.js and hooks/useTurnTimer.js.
- On entering a room: listen to '.info/connected'; when true, register onDisconnect(presence/{id}/{uid}).update({ online:false, inVoice:false, lastSeen: serverTimestamp() }) THEN set { online:true, inVoice:false, muted:false, lastSeen: serverTimestamp() }. Re-register on every reconnect.
- serverNow(): Date.now() + offset from '.info/serverTimeOffset' (subscribe once, cache).
- usePresence(roomId) -> map uid -> presence.
- useTurnTimer(state, rules): returns seconds left = turnTimeoutMs - (serverNow() - lastActionAt), ticking every 250 ms. When it reaches 0, wait a random 0-1500 ms (so clients don't all fire at once), then call skipTurn(roomId, state.seq). The transaction ensures only one skip lands.
- PlayerList shows online dot, timer ring on the active player, and "left" for forfeited colours.
```

### P10 — Text chat

```text
#file:docs/DESIGN.md (section "Text chat")
Implement services/chatService.js, hooks/useChat.js and components/chat/*.
- channel = 'all' | 'team'. Path: chats/{id}/all or chats/{id}/team/{myTeam}.
- sendMessage(roomId, channel, team, { type, text }, seat): trim, reject empty, max 300; push { uid, seat, name, type, text, ts: serverTimestamp() }.
- subscribe(roomId, channel, team, cb): query limitToLast(50) + onChildAdded + onChildRemoved; returns unsubscribe.
- useChat(roomId, seat, team, mode): subscribes to all, and to team when mode === 'teams'; returns { messages: { all, team }, activeChannel, setActiveChannel, send, unread: { all, team }, markRead }. 1 s cooldown after sending.
- ChannelTabs: All / Team with unread badges (Team hidden in ffa). ChatInput shows a "To: Team" or "To: All" chip in the channel colour; send always goes to activeChannel.
- Mobile: bottom sheet opened from the BottomBar chat button (badge = total unread), never covering the dice or token picker when closed. lg+: right sidebar.
- MessageList: auto-scroll only within 80px of the bottom, else a "New messages" pill; seat colour dot + name; own messages right-aligned; team messages tinted with the team colour.
- EmoteBar includes ['gg','nice','oops','hurry'] and quick game reactions (tomato, bomb, handshake, clap, laugh, celebrate); emote events animate locally and are not shown in chat history.
- A newly received quick game reaction flies across the board locally; reaction animation state is never written to game state.
- Plain React text with break-words; no dangerouslySetInnerHTML; no link parsing.
```

### P11 — Security rules and emulator tests

```text
#file:docs/DESIGN.md (section "Security rules and auth")
Create database.rules.json with EXACTLY the rules in DESIGN.md, then tests/rules.test.js with @firebase/rules-unit-testing against the database emulator:
- unauthenticated read of rooms/X denied; root read denied.
- meta: A creates ABCDEF with seatCount 6, mode 'teams', teamSize 3 -> ok; seatCount 9 -> denied; teams with seatCount 5 -> denied; teamSize 4 with seatCount 6 -> denied; B overwriting A's meta -> denied.
- seats: A claims s0 via one update of players/s0 + seats/A { seat: 0, team: 0 } -> ok; { seat: 0, team: 1 } -> denied; seat 6 when seatCount is 6 -> denied; B claiming s0 -> denied; a team field in an ffa room -> denied.
- state: seated player whose turn it is ('s' + seat) with seq + 1 -> ok; seq + 2 -> denied; another seated player -> denied unless lastActionAt is older than 30 s; non-seated -> denied.
- chats/all: seated user posts as self ok; as another uid denied; 301 chars denied; editing an existing message denied.
- chats/team: team 0 member reads and writes team/0 ok; team 1 member reading or writing team/0 denied; ffa player (no team) denied; host deleting chats/ROOM ok, non-host denied.
- signals: B writes signals/R/A/B ok; B reads signals/R/A denied; A deletes signals/R/A ok.
Add npm script test:rules running vitest via firebase emulators:exec.
```

### P12 — TURN credentials endpoint

```text
#file:docs/DESIGN.md (section "Voice chat > ICE servers")
Create api/turn.js as a Vercel Node serverless function (export default async function handler(req, res)).
- Only GET. Read CLOUDFLARE_TURN_KEY_ID and CLOUDFLARE_TURN_API_TOKEN from process.env (never VITE_ prefixed).
- Call Cloudflare Realtime TURN's generate-credentials endpoint for that key with a ttl of 14400 seconds (check the current Cloudflare docs for the exact URL and response shape and leave a comment linking them).
- Respond { iceServers: [...] } combining Cloudflare's returned servers with STUN fallbacks stun:stun.cloudflare.com:3478 and stun:stun.l.google.com:19302. Set Cache-Control: no-store.
- On any error respond 200 with STUN-only iceServers and a 'degraded: true' flag, and console.error the cause.
- Basic abuse guard: require a Firebase ID token in the Authorization header and verify it with firebase-admin (service account JSON from FIREBASE_SERVICE_ACCOUNT env var); reject with 401 otherwise.
Create src/services/voice/iceServers.js: getIceServers() fetches /api/turn with the current user's ID token, caches the result for 1 hour, falls back to STUN-only on failure.
```

### P13 — Voice peer manager

```text
#file:docs/DESIGN.md (section "Voice chat")
Implement src/services/voice/signaling.js and src/services/voice/peerManager.js (no React).
signaling.js:
- sendSignal(roomId, toUid, msg) pushes to signals/{roomId}/{toUid}/{myUid}.
- listenSignals(roomId, myUid, onMessage) uses onChildAdded on signals/{roomId}/{myUid} and on each fromUid child; calls onMessage(fromUid, msg) then removes that message. Returns unsubscribe.
- clearInbox(roomId, myUid) and registerInboxCleanup via onDisconnect().remove().
peerManager.js: createPeerManager({ roomId, myUid, localStream, iceServers, onRemoteStream(uid, stream), onPeerClosed(uid), onStateChange(uid, state) }) returning { connectTo(uid), handleSignal(fromUid, msg), closePeer(uid), closeAll() }.
- One RTCPeerConnection per remote uid in a Map. Add local audio tracks before creating offers.
- connectTo(uid) only creates an offer if myUid < uid (glare avoidance); otherwise waits for their offer.
- handleSignal: offer -> (close existing pc for that uid if any) create pc, setRemoteDescription, createAnswer, setLocalDescription, send answer. answer -> setRemoteDescription. candidate -> addIceCandidate, but queue candidates in a per-peer array until remoteDescription is set, then flush.
- onicecandidate -> send {type:'candidate', candidate: e.candidate.toJSON()}. ontrack -> onRemoteStream(uid, e.streams[0]).
- connectionstatechange: 'disconnected' -> start 5 s timer; 'failed' -> if offerer, restartIce() + new offer (max 2 attempts) else wait; after max attempts closePeer.
- Keep each peer's audio RTCRtpSender in the Map. setSendTargets(uidSet, micTrack): for every peer, sender.replaceTrack(uidSet.has(uid) ? micTrack : null). replaceMicTrack(newTrack): swap the track on every sender currently sending (used after mic recovery).
- After creating each connection, cap the bitrate: params = sender.getParameters(); params.encodings[0].maxBitrate = 24000; sender.setParameters(params).
- All async errors caught and logged with the peer uid.
```

### P14 — useVoice hook and voice UI

```text
#file:docs/DESIGN.md (sections "Voice chat", "Channels: All and Team", "Mobile-first voice controls", "Mobile edge cases") #file:src/services/voice/peerManager.js #file:src/hooks/usePresence.js
Implement hooks/useVoice.js, hooks/useSpeaking.js, hooks/useWakeLock.js, services/voice/micRecovery.js and components/voice/*. Mobile first.
- useVoice(roomId, myUid, presence, { mode, teammateUids }): status 'idle' | 'joining' | 'live' | 'error'. join() runs from a tap: getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }), AudioContext.resume(), getIceServers(), create the peer manager, listenSignals, presence { inVoice: true, micMode: 'off' }, inbox cleanup on disconnect. Connect to every online inVoice uid without a peer; close peers that leave.
- micMode 'off' | 'team' | 'all' (ffa: 'off' | 'all'). On change call peerManager.setSendTargets(targets, micTrack) with targets = nobody | teammates | everyone connected, and write presence.micMode. Re-apply whenever a peer joins. Default 'off'.
- speakerMode 'off' | 'team' | 'all': mutes remote <audio> elements locally ('team' = only teammates audible). Default 'all'. Persist both modes in localStorage.
- Desktop only: hold V = temporary 'all', hold B = temporary 'team', restored on keyup; ignored while an input is focused. Optional hold-to-talk button setting for mobile.
- micRecovery: on visibilitychange back to visible and on track 'ended', re-acquire the mic and call peerManager.replaceMicTrack; on track 'mute' show "Mic interrupted", clear on 'unmute'.
- useWakeLock(active): request a screen wake lock while in a game; re-request on visibilitychange; silently skip unsupported browsers.
- useSpeaking(stream): AnalyserNode RMS; speaking after 150 ms above threshold.
- MicToggle and SpeakerToggle: >= 48px icon buttons in BottomBar; tap cycles modes, long-press opens a 3-option popover; label and colour show the mode (team colour for Team). PeerAudio: hidden <audio autoPlay playsInline> per peer with local volume and mute (long-press an avatar). SpeakingRing plus a TEAM / ALL badge from presence.micMode on avatars.
- One-time "Earphones recommended" tip on first join. Mic denied -> clear message; game and chat keep working. No voice error may break the game.
```

### P15 — Polish and cleanup

```text
#file:docs/DESIGN.md
1) Animate token moves: when a token's rel changes by +n (not a capture), step it through each intermediate cell at 120 ms per step using boardGeometry(N) (CSS transform transitions). Captures fly back to base in 300 ms. Respect prefers-reduced-motion.
2) Pixel-art assets: load token and tile sprites from /public/sprites with image-rendering: pixelated; keep the CSS-coloured fallback when an image fails.
3) Cleanup: when meta.status becomes 'finished', the host schedules deletion of chats/{id} and signals/{id} after 10 minutes (if still on the page). On createRoom, also delete any rooms where this user is host and createdAt is older than 24 h.
4) Add a Play Again button for the host that resets state (new seq 0 state) and keeps seats.
5) Mobile: board fits the viewport width with chat as a bottom sheet; tap targets >= 44px.
```

### Review prompt (use after any phase)

```text
#file:docs/DESIGN.md #file:<the files you just changed>
Review these files against DESIGN.md. List, as a table, every place the code differs from the spec (schema fields, transaction rules, listener cleanup, missing-field defaults, security assumptions), with file:line and a one-line fix. Do not change code yet.
```

## Testing and anti-patterns

Most multiplayer bugs only show up with two clients and a bad network, so test every phase with two tabs (one in a private window, giving a second uid) and with throttling on.

### Test checklist

- [ ] Rules and geometry tests green (`npm test`) for N = 4…8, FFA and teams, including wrap captures and partner rolls
- [ ] Hot-seat at 8 seats on a real phone: every token tappable via the picker strip; pinch, pan and Fit work; my base is at the bottom
- [ ] Double-tap Roll and a token rapidly: exactly one roll, one move (check `seq` in the console)
- [ ] Two devices act at the same instant: one transaction wins, the other UI recovers without error
- [ ] Team game: Start disabled until all seats are filled; teammates never capture each other; partner rolls kick in after finishing
- [ ] Close the active player's tab: turn skips after 30 s; reopen: same seat restored
- [ ] Phone offline for 20 s mid-turn, then back: state resyncs, queued chat sends
- [ ] Refresh mid-game on `/room/ID`: no 404, rejoins seat
- [ ] Chat: team messages never appear on the other team's device; All/Team badges correct; 300-char limit; long unbroken word
- [ ] Voice: Team mic is heard only by teammates (check with an opponent's phone); All heard by everyone; Speaker Team mutes opponents
- [ ] Voice on mobile data vs Wi-Fi; `chrome://webrtc-internals` shows a `relay` candidate pair on mobile data
- [ ] Switch to WhatsApp for 30 s and back: mic still works; screen didn't sleep during the game
- [ ] Deny mic permission: game and chat still work
- [ ] iPhone Safari: join voice, lock screen, unlock
- [ ] Rules emulator tests green before every `firebase deploy --only database`

### Anti-patterns

| Anti-pattern | Why it hurts | Do instead |
| --- | --- | --- |
| `set()` on `state` from a click handler | Races between clients overwrite each other | `runTransaction` with `seq` check |
| Rolling the die inside the transaction updater | Updaters re-run on conflict, so the value changes between attempts | Roll once outside, pass the value in |
| Aborting when the transaction sees `null` | First run often sees cached `null`; move is silently lost | Return the value unchanged |
| One `onValue` on the whole room | Every chat line and ICE candidate re-downloads the board | Separate listeners per subtree |
| Hard-coding 4 seats, 52 squares or colour names | Breaks the 5–8 seat boards | Derive everything from N |
| Numeric seat keys (`players/0`) | RTDB returns arrays, with `null` holes for empty seats | `s0`…`s7` keys |
| Hand-drawing each board size | Five layouts to debug, easy coordinate slips | One generator, 4-seat table as fixture |
| Hiding team chat only in the UI | Anyone can read it from the database | Team paths + security rules |
| Muting opponents on the receiving side for team voice | Team audio still reaches their browser | Don't send it: `replaceTrack(null)` per peer |
| Renegotiating to switch channel or mute | Extra signalling, audio gaps | `replaceTrack` / `track.enabled` |
| Relying on tiny board taps on phones | 19–25 px cells cause mis-taps | Token picker strip + large hit circles + zoom |
| Writing "speaking" or timer ticks to RTDB | Several writes per second per player | Compute locally |
| Writing game-event toasts into chat | Doubles writes, clutters chat | Derive from state diffs |
| Trusting `Date.now()` for timeouts | Clock skew between phones | `serverTimestamp()` + server offset |
| Forgetting listener cleanup in `useEffect` | Duplicate handlers; double signals break WebRTC | Return the unsubscribe from every effect |
| Offers from both sides | Glare: two offers, neither connects | Smaller uid offers |
| Adding ICE candidates before the remote description | `addIceCandidate` throws | Queue, then flush |
| TURN secret in `VITE_*` env | Shipped to every browser | Vercel function holds it |
| Letting Copilot regenerate the 4-seat table | Generated coordinates are often off by a cell | Copy the fixture; test the generator against it |

## Sources

- [Firebase Realtime Database FAQ](https://firebase.google.com/docs/database/faq-and-troubleshooting) — Spark plan limit of 100 simultaneous connections
- [Firebase Realtime Database limits](https://firebase.google.com/docs/database/usage/limits)
- [Cloudflare Realtime TURN FAQ](https://developers.cloudflare.com/realtime/turn/faq/) — free STUN, TURN pricing
- [Cloudflare Realtime pricing](https://developers.cloudflare.com/realtime/pricing/) — 1,000 GB/month free shared by SFU and TURN
- [Metered Open Relay](https://metered.ca/tools/openrelay/) and [Metered pricing](https://metered.ca/pricing) — alternative TURN free tier
