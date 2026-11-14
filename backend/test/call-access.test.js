const { before, after, test } = require('node:test');
const assert = require('node:assert/strict');
const { startFixture, problemPayload } = require('./support/fixture');
const { io: connect } = require('../../frontend/node_modules/socket.io-client');
const {
  connectVideoCallSocket,
} = require('../src/controllers/videoCallSocket');
const Contest = require('../src/models/contest');
const Registration = require('../src/models/contestRegistration');
const Problem = require('../src/models/problem');
let fixture, serverIO;
before(async () => {
  fixture = await startFixture();
  serverIO = connectVideoCallSocket(fixture.server);
});
after(async () => {
  serverIO?.close();
  if (fixture) await fixture.close();
});
function socket(token) {
  return connect(fixture.baseURL, {
    path: '/video-call-socket',
    transports: ['websocket'],
    reconnection: false,
    timeout: 2000,
    ...(token ? { extraHeaders: { Cookie: `token=${token}` } } : {}),
  });
}
const event = (target, name) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`Timed out waiting for ${name}`)),
      3000,
    );
    target.once(name, (...args) => {
      clearTimeout(timer);
      resolve(args);
    });
  });
test('calls require authentication and signaling stays inside the caller’s room', async () => {
  const guest = socket();
  const [error] = await event(guest, 'connect_error');
  assert.match(error.message, /Sign in/);
  guest.disconnect();
  const first = socket(fixture.userToken),
    second = socket(fixture.adminToken);
  try {
    await Promise.all([event(first, 'connect'), event(second, 'connect')]);
    let joined = event(first, 'user-joined');
    first.emit('join-call', 'private-room-a');
    await joined;
    joined = event(second, 'user-joined');
    second.emit('join-call', 'private-room-b');
    await joined;
    let leaked = false;
    second.on('signal', () => {
      leaked = true;
    });
    first.emit('signal', second.id, 'private signaling payload');
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(leaked, false);
  } finally {
    first.disconnect();
    second.disconnect();
  }
});
test('live contest participants cannot open calls or continue an existing call', async () => {
  const caller = socket(fixture.userToken);
  await event(caller, 'connect');
  const problem = await Problem.create({
    ...problemPayload(),
    problemCreator: fixture.admin._id,
  });
  const contest = await Contest.create({
    title: 'Strict live exam',
    description: 'Independent work',
    startsAt: new Date(Date.now() - 1000),
    endsAt: new Date(Date.now() + 3600000),
    problems: [problem._id],
    createdBy: fixture.admin._id,
  });
  await Registration.create({
    userId: fixture.user._id,
    contestId: contest._id,
  });
  const rejected = socket(fixture.userToken);
  try {
    const [error] = await event(rejected, 'connect_error');
    assert.match(error.message, /contest/);
    const disconnected = event(caller, 'disconnect');
    caller.emit('join-call', 'another-room');
    await disconnected;
    assert.equal(caller.connected, false);
  } finally {
    caller.disconnect();
    rejected.disconnect();
  }
});
