// @vitest-environment node
import { readFileSync } from 'node:fs';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  get,
  equalTo,
  orderByChild,
  query,
  ref,
  remove,
  serverTimestamp,
  set,
  update,
} from 'firebase/database';

const projectId = 'demo-ludo-rules';
const rules = readFileSync(new URL('../database.rules.json', import.meta.url), 'utf8');
const roomId = 'ABCDEF';
let testEnv;

function dbFor(uid) {
  return testEnv.authenticatedContext(uid).database();
}

function unauthenticatedDb() {
  return testEnv.unauthenticatedContext().database();
}

async function seed(path, value) {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await set(ref(context.database(), path), value);
  });
}

async function seedMeta({ hostUid = 'A', seatCount = 6, mode = 'teams', teamSize = 3 } = {}) {
  await seed(`rooms/${roomId}/meta`, { hostUid, seatCount, mode, teamSize });
}

async function seedRoom(options) {
  await seedMeta(options);
  await seed(`rooms/${roomId}/players`, {
    s0: { uid: 'A', name: 'Alice' },
    s1: { uid: 'B', name: 'Bob' },
    s2: { uid: 'C', name: 'Casey' },
  });
  await seed(`rooms/${roomId}/seats`, {
    A: { seat: 0, team: 0 },
    B: { seat: 1, team: 1 },
    C: { seat: 2, team: 0 },
  });
}

function seatClaim(uid, seat, team) {
  return {
    [`players/s${seat}`]: { uid, name: `Player ${uid}` },
    [`seats/${uid}`]: team === undefined ? { seat } : { seat, team },
  };
}

function chatMessage(uid, text = 'hello') {
  return {
    uid,
    seat: 's0',
    name: 'Alice',
    type: 'text',
    text,
    ts: serverTimestamp(),
  };
}

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId,
    database: { host: '127.0.0.1', port: 9000, rules },
  });
}, 30000);

beforeEach(async () => {
  await testEnv.clearDatabase();
});

afterAll(async () => {
  await testEnv?.cleanup();
});

describe('Realtime Database security rules', () => {
  it('denies unauthenticated room reads and root reads', async () => {
    await seedMeta();

    await assertFails(get(ref(unauthenticatedDb(), `rooms/${roomId}`)));
    await assertFails(get(ref(unauthenticatedDb())));
  });

  it('limits room-list queries to the authenticated host uid', async () => {
    await seedRoom();

    await assertSucceeds(get(query(
      ref(dbFor('A'), 'rooms'),
      orderByChild('meta/hostUid'),
      equalTo('A'),
    )));
    await assertFails(get(query(
      ref(dbFor('A'), 'rooms'),
      orderByChild('meta/hostUid'),
      equalTo('B'),
    )));
  });

  it('allows valid room metadata creation', async () => {
    await assertSucceeds(set(ref(dbFor('A'), `rooms/${roomId}/meta`), {
      hostUid: 'A',
      seatCount: 6,
      mode: 'teams',
      teamSize: 3,
    }));
  });

  it('rejects a seat count above eight', async () => {
    await assertFails(set(ref(dbFor('A'), `rooms/${roomId}/meta`), {
      hostUid: 'A',
      seatCount: 9,
      mode: 'teams',
      teamSize: 3,
    }));
  });

  it('rejects odd seat counts in team mode', async () => {
    await assertFails(set(ref(dbFor('A'), `rooms/${roomId}/meta`), {
      hostUid: 'A',
      seatCount: 5,
      mode: 'teams',
      teamSize: 2,
    }));
  });

  it('rejects an unsupported team size', async () => {
    await assertFails(set(ref(dbFor('A'), `rooms/${roomId}/meta`), {
      hostUid: 'A',
      seatCount: 6,
      mode: 'teams',
      teamSize: 4,
    }));
  });

  it('prevents another user from overwriting room metadata', async () => {
    await seedMeta();

    await assertFails(set(ref(dbFor('B'), `rooms/${roomId}/meta`), {
      hostUid: 'B',
      seatCount: 6,
      mode: 'teams',
      teamSize: 3,
    }));
  });

  it('allows only the host to delete the whole room', async () => {
    await seedRoom();

    await assertFails(remove(ref(dbFor('B'), `rooms/${roomId}`)));
    await assertSucceeds(remove(ref(dbFor('A'), `rooms/${roomId}`)));
  });

  it('allows a valid seat claim in one multi-path update', async () => {
    await seedMeta();

    await assertSucceeds(update(ref(dbFor('A'), `rooms/${roomId}`), seatClaim('A', 0, 0)));
  });

  it('rejects a seat claim with the wrong team number', async () => {
    await seedMeta();

    await assertFails(update(ref(dbFor('A'), `rooms/${roomId}`), seatClaim('A', 0, 1)));
  });

  it('rejects a seat index equal to the seat count', async () => {
    await seedMeta();

    await assertFails(update(ref(dbFor('A'), `rooms/${roomId}`), seatClaim('A', 6, 0)));
  });

  it('prevents a second user from claiming an occupied seat', async () => {
    await seedRoom();

    await assertFails(update(ref(dbFor('B'), `rooms/${roomId}`), seatClaim('B', 0, 0)));
  });

  it('rejects a team field in an FFA seat record', async () => {
    await seedMeta({ mode: 'ffa' });

    await assertFails(update(ref(dbFor('A'), `rooms/${roomId}`), seatClaim('A', 0, 0)));
  });

  it('allows the seated player whose turn it is to advance seq by one', async () => {
    await seedRoom();
    await seed(`rooms/${roomId}/state`, {
      turn: 's0',
      seq: 4,
      lastActionAt: Date.now(),
    });

    await assertSucceeds(set(ref(dbFor('A'), `rooms/${roomId}/state`), {
      turn: 's0',
      seq: 5,
      lastActionAt: serverTimestamp(),
    }));
  });

  it('rejects a state update that advances seq by two', async () => {
    await seedRoom();
    await seed(`rooms/${roomId}/state`, {
      turn: 's0',
      seq: 4,
      lastActionAt: Date.now(),
    });

    await assertFails(set(ref(dbFor('A'), `rooms/${roomId}/state`), {
      turn: 's0',
      seq: 6,
      lastActionAt: serverTimestamp(),
    }));
  });

  it('rejects a different seated player before the stale-action timeout', async () => {
    await seedRoom();
    await seed(`rooms/${roomId}/state`, {
      turn: 's0',
      seq: 4,
      lastActionAt: Date.now(),
    });

    await assertFails(set(ref(dbFor('B'), `rooms/${roomId}/state`), {
      turn: 's1',
      seq: 5,
      lastActionAt: serverTimestamp(),
    }));
  });

  it('allows a different seated player after the state is stale', async () => {
    await seedRoom();
    await seed(`rooms/${roomId}/state`, {
      turn: 's0',
      seq: 4,
      lastActionAt: Date.now() - 40000,
    });

    await assertSucceeds(set(ref(dbFor('B'), `rooms/${roomId}/state`), {
      turn: 's1',
      seq: 5,
      lastActionAt: serverTimestamp(),
    }));
  });

  it('rejects state writes from a non-seated user', async () => {
    await seedRoom();
    await seed(`rooms/${roomId}/state`, {
      turn: 's0',
      seq: 4,
      lastActionAt: Date.now() - 40000,
    });

    await assertFails(set(ref(dbFor('D'), `rooms/${roomId}/state`), {
      turn: 's0',
      seq: 5,
      lastActionAt: serverTimestamp(),
    }));
  });

  it('allows the host to reset a finished state for a rematch', async () => {
    await seedRoom();
    await seed(`rooms/${roomId}/meta/status`, 'finished');
    await seed(`rooms/${roomId}/state`, {
      turn: 's0',
      seq: 12,
      phase: 'finished',
      winner: 's0',
      lastActionAt: Date.now(),
    });

    await assertSucceeds(set(ref(dbFor('A'), `rooms/${roomId}/state`), {
      turn: 's0',
      seq: 0,
      phase: 'roll',
      winner: null,
      lastActionAt: serverTimestamp(),
    }));
    await assertFails(set(ref(dbFor('B'), `rooms/${roomId}/state`), {
      turn: 's1',
      seq: 0,
      phase: 'roll',
      winner: null,
      lastActionAt: serverTimestamp(),
    }));
  });

  it('allows a seated user to post a message as themselves', async () => {
    await seedRoom();

    await assertSucceeds(set(
      ref(dbFor('A'), `chats/${roomId}/all/message-1`),
      chatMessage('A'),
    ));
  });

  it('allows an all-channel emote targeted at another occupied seat', async () => {
    await seedRoom();
    const gift = { ...chatMessage('A', '🍅'), type: 'emote', targetSeat: 's1' };

    await assertSucceeds(set(
      ref(dbFor('A'), `chats/${roomId}/all/gift-1`),
      gift,
    ));
  });

  it('rejects self, unoccupied, non-emote, and team-channel gift targets', async () => {
    await seedRoom();
    const selfGift = { ...chatMessage('A', '🍅'), type: 'emote', targetSeat: 's0' };
    const openSeatGift = { ...chatMessage('A', '🍅'), type: 'emote', targetSeat: 's7' };
    const textGift = { ...chatMessage('A', 'hello'), targetSeat: 's1' };
    const teamGift = { ...chatMessage('A', '🍅'), type: 'emote', targetSeat: 's1' };

    await assertFails(set(ref(dbFor('A'), `chats/${roomId}/all/self-gift`), selfGift));
    await assertFails(set(ref(dbFor('A'), `chats/${roomId}/all/open-seat-gift`), openSeatGift));
    await assertFails(set(ref(dbFor('A'), `chats/${roomId}/all/text-gift`), textGift));
    await assertFails(set(ref(dbFor('A'), `chats/${roomId}/team/0/team-gift`), teamGift));
  });

  it('rejects a chat message posted as another uid', async () => {
    await seedRoom();

    await assertFails(set(
      ref(dbFor('B'), `chats/${roomId}/all/message-1`),
      chatMessage('A'),
    ));
  });

  it('rejects chat messages longer than 300 characters', async () => {
    await seedRoom();

    await assertFails(set(
      ref(dbFor('A'), `chats/${roomId}/all/message-1`),
      chatMessage('A', 'x'.repeat(301)),
    ));
  });

  it('prevents editing an existing chat message', async () => {
    await seedRoom();
    await seed(`chats/${roomId}/all/message-1`, {
      uid: 'A',
      seat: 's0',
      name: 'Alice',
      type: 'text',
      text: 'old message',
      ts: Date.now(),
    });

    await assertFails(set(
      ref(dbFor('A'), `chats/${roomId}/all/message-1`),
      chatMessage('A', 'edited message'),
    ));
  });

  it('allows a team member to read and write their team channel', async () => {
    await seedRoom();

    await assertSucceeds(get(ref(dbFor('A'), `chats/${roomId}/team/0`)));
    await assertSucceeds(set(
      ref(dbFor('A'), `chats/${roomId}/team/0/message-1`),
      chatMessage('A'),
    ));
  });

  it('denies another team from reading or writing a team channel', async () => {
    await seedRoom();

    await assertFails(get(ref(dbFor('B'), `chats/${roomId}/team/0`)));
    await assertFails(set(
      ref(dbFor('B'), `chats/${roomId}/team/0/message-1`),
      chatMessage('B'),
    ));
  });

  it('denies team channels to an FFA player', async () => {
    await seedMeta({ mode: 'ffa' });
    await seed(`rooms/${roomId}/seats/A`, { seat: 0 });

    await assertFails(get(ref(dbFor('A'), `chats/${roomId}/team/0`)));
    await assertFails(set(
      ref(dbFor('A'), `chats/${roomId}/team/0/message-1`),
      chatMessage('A'),
    ));
  });

  it('allows the host to delete room chats', async () => {
    await seedRoom();
    await seed(`chats/${roomId}`, {
      all: { message: { uid: 'A', type: 'text', text: 'hi', ts: 1 } },
    });

    await assertSucceeds(remove(ref(dbFor('A'), `chats/${roomId}`)));
  });

  it('denies a non-host from deleting room chats', async () => {
    await seedRoom();
    await seed(`chats/${roomId}`, {
      all: { message: { uid: 'A', type: 'text', text: 'hi', ts: 1 } },
    });

    await assertFails(remove(ref(dbFor('B'), `chats/${roomId}`)));
  });

  it('allows a seated sender to write to another user inbox', async () => {
    await seedRoom();

    await assertSucceeds(set(ref(dbFor('B'), `signals/${roomId}/A/B`), {
      type: 'offer',
      sdp: 'offer-data',
    }));
  });

  it('denies senders from reading another user inbox', async () => {
    await seedRoom();
    await seed(`signals/${roomId}/A/B`, { type: 'offer', sdp: 'offer-data' });

    await assertFails(get(ref(dbFor('B'), `signals/${roomId}/A`)));
  });

  it('allows the recipient to delete their inbox', async () => {
    await seedRoom();
    await seed(`signals/${roomId}/A/B`, { type: 'offer', sdp: 'offer-data' });

    await assertSucceeds(remove(ref(dbFor('A'), `signals/${roomId}/A`)));
  });
});
