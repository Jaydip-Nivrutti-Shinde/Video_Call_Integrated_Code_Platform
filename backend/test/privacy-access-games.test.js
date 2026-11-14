const { before, after, test } = require('node:test');
const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const { startFixture, problemPayload } = require('./support/fixture');
const User = require('../src/models/user');
const Problem = require('../src/models/problem');
const Contest = require('../src/models/contest');
const Notification = require('../src/models/notification');
const Read = require('../src/models/notificationRead');
const Game = require('../src/models/gameSession');
const Video = require('../src/models/solutionVideo');
const Follow = require('../src/models/follow');
let fixture, problem, contest;
before(async () => {
  fixture = await startFixture();
  await Promise.all([
    Notification.init(),
    Read.init(),
    Follow.init(),
    Game.init(),
  ]);
  problem = await Problem.create({
    ...problemPayload(),
    problemCreator: fixture.admin._id,
  });
});
after(async () => {
  if (fixture) await fixture.close();
});
async function request(method, path, body, token) {
  const response = await fetch(fixture.baseURL + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token === ''
        ? {}
        : { Cookie: `token=${token || fixture.userToken}` }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { status: response.status, data, headers: response.headers };
}
test('privacy defaults hide activity/location, respect visibility, and never reveal owner settings', async () => {
  await request('PATCH', '/profiles/me', {
    location: 'Mumbai',
    bio: 'Keep learning',
  });
  let publicProfile = await request(
    'GET',
    `/profiles/${fixture.user._id}`,
    undefined,
    fixture.adminToken,
  );
  assert.equal(publicProfile.status, 200);
  assert.equal(publicProfile.data.stats, null);
  assert.equal(publicProfile.data.user.location, undefined);
  assert.equal(publicProfile.data.user.privacy, undefined);
  assert.equal(publicProfile.data.user.email, undefined);
  assert.equal(
    (await request('PATCH', '/account/privacy', { visibility: 'invalid' }))
      .status,
    400,
  );
  assert.equal(
    (await request('PATCH', '/account/privacy', { showActivity: 'true' }))
      .status,
    400,
  );
  await request('PATCH', '/account/privacy', {
    visibility: 'private',
    discoverable: false,
  });
  publicProfile = await request(
    'GET',
    `/profiles/${fixture.user._id}`,
    undefined,
    fixture.adminToken,
  );
  assert.equal(publicProfile.data.restricted, true);
  assert.equal(publicProfile.data.user.bio, undefined);
  assert.equal(
    (
      await request(
        'GET',
        `/profiles/${fixture.user._id}/connections`,
        undefined,
        fixture.adminToken,
      )
    ).status,
    403,
  );
  const search = await request(
    'GET',
    '/profiles?search=Test%20User',
    undefined,
    fixture.adminToken,
  );
  assert.equal(search.data.length, 0);
  assert.equal(
    (await request('GET', '/profiles/me')).data.user.email,
    fixture.user.email,
  );
  await request('PATCH', '/account/privacy', {
    visibility: 'followers',
    discoverable: true,
    showActivity: true,
    showConnections: false,
    showLocation: true,
  });
  assert.equal(
    (
      await request(
        'GET',
        `/profiles/${fixture.user._id}`,
        undefined,
        fixture.adminToken,
      )
    ).data.restricted,
    true,
  );
  await request(
    'PUT',
    `/profiles/${fixture.user._id}/follow`,
    undefined,
    fixture.adminToken,
  );
  publicProfile = await request(
    'GET',
    `/profiles/${fixture.user._id}`,
    undefined,
    fixture.adminToken,
  );
  assert.equal(publicProfile.data.user.location, 'Mumbai');
  assert.ok(publicProfile.data.stats);
  assert.equal(publicProfile.data.followers, null);
  assert.equal(
    (
      await request(
        'GET',
        `/profiles/${fixture.user._id}/connections`,
        undefined,
        fixture.adminToken,
      )
    ).status,
    403,
  );
});
test('follow notifications are durable, deduplicated, private and independently read', async () => {
  await request(
    'PUT',
    `/profiles/${fixture.user._id}/follow`,
    undefined,
    fixture.adminToken,
  );
  const feed = await request('GET', '/notifications');
  assert.equal(feed.status, 200);
  assert.equal(feed.data.items.length, 1);
  assert.equal(feed.data.unreadCount, 1);
  const notification = feed.data.items[0];
  assert.equal(notification.type, 'follow');
  assert.equal(notification.actorId, undefined);
  assert.equal(notification.key, undefined);
  assert.equal(
    (
      await request(
        'PUT',
        `/notifications/${notification._id}/read`,
        undefined,
        fixture.adminToken,
      )
    ).status,
    404,
  );
  assert.equal(
    (await request('PUT', `/notifications/${notification._id}/read`)).status,
    200,
  );
  assert.equal((await request('GET', '/notifications')).data.unreadCount, 0);
  await request(
    'DELETE',
    `/profiles/${fixture.user._id}/follow`,
    undefined,
    fixture.adminToken,
  );
  await request(
    'PUT',
    `/profiles/${fixture.user._id}/follow`,
    undefined,
    fixture.adminToken,
  );
  assert.equal(
    (await request('GET', '/notifications')).data.unreadCount,
    1,
    'A new follow after unfollowing produces a new event',
  );
  assert.equal(
    (await request('GET', '/notifications', undefined, '')).status,
    401,
  );
});
test('blocking removes connections in both directions and prevents follow/profile/notification leaks', async () => {
  await request('PUT', `/profiles/${fixture.admin._id}/follow`);
  await request('PUT', `/account/blocks/${fixture.admin._id}`);
  assert.equal(await Follow.countDocuments(), 0);
  assert.equal(
    (
      await request(
        'GET',
        `/profiles/${fixture.user._id}`,
        undefined,
        fixture.adminToken,
      )
    ).status,
    404,
  );
  assert.equal(
    (
      await request(
        'PUT',
        `/profiles/${fixture.user._id}/follow`,
        undefined,
        fixture.adminToken,
      )
    ).status,
    404,
  );
  assert.equal((await request('GET', '/notifications')).data.items.length, 0);
  assert.equal(
    (await request('GET', '/account/settings')).data.blocks.length,
    1,
  );
  await request('DELETE', `/account/blocks/${fixture.admin._id}`);
  await request('PATCH', '/account/privacy', {
    visibility: 'public',
    showConnections: true,
  });
});
test('Pro resources require unexpired admin grants, keep raw video URLs private, and proxy playback', async (t) => {
  assert.equal(
    (await request('GET', `/problem/resources/${problem._id}`)).status,
    402,
  );
  assert.equal(
    (await request('GET', `/video/stream/${problem._id}`)).status,
    402,
  );
  assert.equal(
    (
      await request('PUT', `/subscriptions/users/${fixture.user._id}`, {
        expiresAt: new Date(Date.now() + 86400000),
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await request(
        'PUT',
        `/subscriptions/users/${fixture.user._id}`,
        { expiresAt: new Date(0) },
        fixture.adminToken,
      )
    ).status,
    400,
  );
  const grant = await request(
    'PUT',
    `/subscriptions/users/${fixture.user._id}`,
    { expiresAt: new Date(Date.now() + 86400000) },
    fixture.adminToken,
  );
  assert.equal(grant.status, 200);
  assert.equal((await request('GET', '/subscriptions/me')).data.active, true);
  await request('PATCH', '/profiles/me', {
    subscription: { expiresAt: new Date('2099-01-01') },
  });
  assert.ok(
    new Date(
      (await User.findById(fixture.user._id)).subscription.expiresAt,
    ).getFullYear() < 2099,
  );
  await Video.create({
    problemId: problem._id,
    userId: fixture.admin._id,
    cloudinaryPublicId: 'private/test',
    secureUrl: 'https://example.test/private.webm',
    duration: 60,
  });
  const detail = await request('GET', `/problem/problemById/${problem._id}`);
  assert.equal(detail.data.referenceSolution, undefined);
  assert.equal(detail.data.secureUrl, undefined);
  assert.equal(detail.data.learningAccess, true);
  const resource = await request('GET', `/problem/resources/${problem._id}`);
  assert.equal(resource.status, 200);
  assert.ok(resource.data.referenceSolution.length);
  assert.equal(resource.data.videoUrl, `/video/stream/${problem._id}`);
  assert.equal(JSON.stringify(resource.data).includes('example.test'), false);
  const axios = require('axios');
  t.mock.method(axios, 'get', async (_url, options) => {
    assert.equal(options.responseType, 'stream');
    return {
      status: 206,
      headers: {
        'content-type': 'video/webm',
        'content-length': '4',
        'accept-ranges': 'bytes',
        'content-range': 'bytes 0-3/4',
      },
      data: Readable.from(Buffer.from('test')),
    };
  });
  const stream = await request('GET', `/video/stream/${problem._id}`);
  assert.equal(stream.status, 206);
  assert.equal(stream.data, 'test');
  await User.updateOne(
    { _id: fixture.user._id },
    { $set: { 'subscription.expiresAt': new Date(0) } },
  );
  assert.equal(
    (await request('GET', `/problem/resources/${problem._id}`)).status,
    402,
  );
  await request(
    'PUT',
    `/subscriptions/users/${fixture.user._id}`,
    { expiresAt: new Date(Date.now() + 86400000) },
    fixture.adminToken,
  );
});
test('all games persist private sessions, reject forged scores and stale moves, and resume safely', async () => {
  const catalog = await request('GET', '/games');
  assert.equal(catalog.status, 200);
  assert.equal(catalog.data.games.length, 10);
  for (const game of catalog.data.games) {
    const started = await request('POST', '/games/start', {
      gameId: game.id,
      score: 999999,
    });
    assert.equal(started.status, 200, game.id);
    assert.equal(started.data.score, 0);
    assert.equal(started.data.state.solution, undefined);
    assert.equal(started.data.state.question?.answer, undefined);
    assert.equal(
      (await request('POST', '/games/start', { gameId: game.id })).data._id,
      started.data._id,
    );
    assert.equal(
      (
        await request(
          'GET',
          `/games/sessions/${started.data._id}`,
          undefined,
          fixture.adminToken,
        )
      ).status,
      404,
    );
  }
  let session = (
    await request('POST', '/games/start', { gameId: 'number-order' })
  ).data;
  const move = {
    version: session.version,
    action: { type: 'cell', index: session.state.board.indexOf(1) },
    score: 999999,
  };
  const results = await Promise.all([
    request('POST', `/games/sessions/${session._id}/action`, move),
    request('POST', `/games/sessions/${session._id}/action`, move),
  ]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  session = (await request('GET', `/games/sessions/${session._id}`)).data;
  assert.equal(session.score, 100);
  for (let n = 2; n <= 16; n++)
    session = (
      await request('POST', `/games/sessions/${session._id}/action`, {
        version: session.version,
        action: { type: 'cell', index: session.state.board.indexOf(n) },
      })
    ).data;
  assert.equal(session.status, 'won');
  assert.equal(session.score, 1600);
  assert.equal(
    (await request('GET', '/games')).data.games.find(
      (g) => g.id === 'number-order',
    ).wins,
    1,
  );
  assert.equal(
    (await request('GET', '/games', undefined, fixture.adminToken)).data.history
      .length,
    0,
  );
});
test('legacy video protection is admin-only, invalidates public delivery, and is safe to retry', async (t) => {
  assert.equal(
    (await request('POST', `/video/protect/${problem._id}`)).status,
    403,
  );
  let calls = 0;
  const cloud = require('cloudinary').v2;
  t.mock.method(cloud.uploader, 'rename', async (from, to, options) => {
    calls++;
    assert.equal(from, to);
    assert.equal(options.to_type, 'authenticated');
    assert.equal(options.overwrite, false);
    assert.equal(options.invalidate, true);
    return {
      public_id: from,
      type: 'authenticated',
      format: 'webm',
      secure_url: 'https://example.test/private/authenticated.webm',
    };
  });
  for (let attempt = 0; attempt < 2; attempt++)
    assert.equal(
      (
        await request(
          'POST',
          `/video/protect/${problem._id}`,
          undefined,
          fixture.adminToken,
        )
      ).status,
      200,
    );
  assert.equal(calls, 1);
  assert.equal(
    (await Video.findOne({ problemId: problem._id })).deliveryType,
    'authenticated',
  );
  assert.equal(
    (
      await request(
        'GET',
        '/problem/getAllProblem',
        undefined,
        fixture.adminToken,
      )
    ).data.find((p) => p._id === String(problem._id)).videoProtected,
    true,
  );
});
test('contest announcements obey preferences and strict mode blocks every learning bypass', async () => {
  const create = await request(
    'POST',
    '/contests',
    {
      title: 'Strict exam',
      description: 'Independent work only',
      startsAt: new Date(Date.now() + 3600000),
      endsAt: new Date(Date.now() + 7200000),
      problems: [String(problem._id)],
    },
    fixture.adminToken,
  );
  assert.equal(create.status, 201);
  contest = create.data;
  assert.ok(
    (await request('GET', '/notifications')).data.items.some(
      (n) => n.type === 'contest',
    ),
  );
  await request('PATCH', '/account/privacy', { notifyContests: false });
  assert.equal(
    (await request('GET', '/notifications')).data.items.some(
      (n) => n.type === 'contest',
    ),
    false,
  );
  await request('PATCH', '/account/privacy', { notifyContests: true });
  assert.equal(
    (await request('GET', `/problem/resources/${problem._id}`)).status,
    403,
  );
  assert.equal(
    (await request('GET', `/problem/problemById/${problem._id}`)).status,
    403,
  );
  await request('PUT', `/contests/${contest._id}/register`);
  await Contest.updateOne(
    { _id: contest._id },
    { $set: { startsAt: new Date(Date.now() - 60000) } },
  );
  const detail = await request('GET', `/problem/problemById/${problem._id}`);
  assert.equal(detail.status, 200);
  assert.equal(detail.data.exam._id, contest._id);
  assert.equal(detail.data.learningAccess, false);
  assert.equal(detail.data.referenceSolution, undefined);
  assert.equal(detail.data.secureUrl, undefined);
  for (const path of [
    `/problem/resources/${problem._id}`,
    `/video/stream/${problem._id}`,
    `/problem/submittedProblem/${problem._id}`,
    '/account/export',
    '/games',
  ])
    assert.equal((await request('GET', path)).status, 403, path);
  assert.equal(
    (await request('POST', '/ai/chat', { messages: [] })).status,
    403,
  );
  assert.equal(
    (
      await request('POST', `/submission/submit/${problem._id}`, {
        code: '// pass',
        language: 'java',
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await request('POST', `/submission/run/${problem._id}`, {
        code: '// pass',
        language: 'java',
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await request('POST', `/submission/submit/${problem._id}`, {
        code: '// pass',
        language: 'java',
        contestId: contest._id,
      })
    ).data.accepted,
    true,
  );
  await Contest.updateOne(
    { _id: contest._id },
    { $set: { endsAt: new Date(Date.now() - 1) } },
  );
  assert.equal(
    (
      await request(
        'POST',
        `/contests/${contest._id}/publish`,
        undefined,
        fixture.adminToken,
      )
    ).status,
    200,
  );
  assert.ok(
    (await request('GET', '/notifications')).data.items.some(
      (n) => n.type === 'results',
    ),
  );
  assert.equal(
    (await request('GET', `/problem/resources/${problem._id}`)).status,
    200,
  );
  assert.equal((await request('GET', '/account/export')).status, 200);
});
