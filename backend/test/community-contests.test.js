const { before, after, test } = require('node:test');
const assert = require('node:assert/strict');
const { startFixture, problemPayload } = require('./support/fixture');
const User = require('../src/models/user');
const Problem = require('../src/models/problem');
const Submission = require('../src/models/submissions');
const Contest = require('../src/models/contest');
const Registration = require('../src/models/contestRegistration');
const Follow = require('../src/models/follow');
const { profileStats } = require('../src/utils/profileStats');
const { scoreContest } = require('../src/utils/contestScoring');
let fixture, problem, contest;
before(async () => {
  fixture = await startFixture();
  await Promise.all([Follow.init(), Registration.init()]);
});
after(async () => {
  if (fixture) await fixture.close();
});
async function request(method, path, body, token) {
  const response = await fetch(fixture.baseURL + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token !== ''
        ? { Cookie: `token=${token || fixture.userToken}` }
        : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const text = await response.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { status: response.status, data };
}

test('streaks use accepted local calendar days, tolerate yesterday, and count unique solves', () => {
  const problem = { _id: 'p', difficulty: 'easy', tags: 'array' };
  const submissions = [
    {
      problemId: 'p',
      language: 'java',
      status: 'accepted',
      createdAt: '2026-06-01T20:00:00Z',
    },
    {
      problemId: 'p',
      language: 'java',
      status: 'accepted',
      createdAt: '2026-06-02T20:00:00Z',
    },
    {
      problemId: 'p',
      language: 'java',
      status: 'accepted',
      createdAt: '2026-06-02T21:00:00Z',
    },
    {
      problemId: 'q',
      language: 'java',
      status: 'wrong',
      createdAt: '2026-06-03T20:00:00Z',
    },
  ];
  const stats = profileStats(
    submissions,
    [problem],
    'Asia/Kolkata',
    new Date('2026-06-04T06:00:00Z'),
  );
  assert.equal(stats.solved, 1);
  assert.equal(stats.accepted, 3);
  assert.equal(stats.currentStreak, 2);
  assert.equal(stats.longestStreak, 2);
  assert.equal(stats.activeDays, 2);
  assert.equal(stats.acceptanceRate, 75);
  assert.equal(
    profileStats(
      submissions,
      [problem],
      'Asia/Kolkata',
      new Date('2026-06-05T06:00:00Z'),
    ).currentStreak,
    0,
  );
  assert.equal(profileStats([], [], 'UTC').currentStreak, 0);
});

test('profiles require auth, protect private data, and validate editable fields', async () => {
  assert.equal(
    (await request('GET', '/profiles/me', undefined, '')).status,
    401,
  );
  const own = await request('GET', '/profiles/me');
  assert.equal(own.status, 200);
  assert.equal(own.data.user.email, fixture.user.email);
  assert.equal(own.data.user.password, undefined);
  const other = await request('GET', `/profiles/${fixture.admin._id}`);
  for (const key of ['email', 'password', 'age'])
    assert.equal(other.data.user[key], undefined);
  const update = await request('PATCH', '/profiles/me', {
    bio: 'Learning graphs',
    website: 'https://example.com',
    lastName: 'Coder',
    role: 'admin',
    email: 'spoof@example.com',
  });
  assert.equal(update.status, 200);
  assert.equal(update.data.role, 'user');
  assert.equal(update.data.email, fixture.user.email);
  assert.equal(
    (await request('PATCH', '/profiles/me', { website: 'javascript:alert(1)' }))
      .status,
    400,
  );
  assert.equal(
    (await request('PATCH', '/profiles/me', { timezone: 'Not/AZone' })).status,
    400,
  );
  assert.equal(
    (await request('PATCH', '/profiles/me', { bio: 'a'.repeat(501) })).status,
    400,
  );
  assert.equal(
    (await request('PATCH', '/profiles/me', { lastName: '' })).status,
    200,
  );
  assert.equal((await User.findById(fixture.user._id)).lastName, undefined);
  assert.equal((await request('GET', '/profiles/bad')).status, 400);
  assert.equal(
    (await request('GET', '/profiles/111111111111111111111111')).status,
    404,
  );
  const search = await request('GET', '/profiles?search=%5B');
  assert.equal(search.status, 200);
  assert.deepEqual(search.data, []);
});

test('follow/unfollow is idempotent, concurrent-safe, and reflected in both profiles', async () => {
  assert.equal(
    (await request('PUT', `/profiles/${fixture.user._id}/follow`)).status,
    400,
  );
  const path = `/profiles/${fixture.admin._id}/follow`;
  const responses = await Promise.all(
    Array.from({ length: 5 }, () => request('PUT', path)),
  );
  responses.forEach((r) => assert.equal(r.status, 200));
  assert.equal(await Follow.countDocuments(), 1);
  let own = (await request('GET', '/profiles/me')).data;
  assert.equal(own.following, 1);
  const target = (await request('GET', `/profiles/${fixture.admin._id}`)).data;
  assert.equal(target.followers, 1);
  assert.equal(target.isFollowing, true);
  const connections = await request(
    'GET',
    `/profiles/${fixture.admin._id}/connections?type=followers`,
  );
  assert.equal(connections.data[0]._id, String(fixture.user._id));
  assert.equal(connections.data[0].email, undefined);
  assert.equal((await request('DELETE', path)).status, 200);
  assert.equal((await request('DELETE', path)).status, 200);
  assert.equal((await request('GET', '/profiles/me')).data.following, 0);
});

test('legacy solved index is removed without changing other unique indexes', async () => {
  await User.collection.createIndex({ problemSolved: 1 }, { unique: true });
  await require('../src/utils/repairUserIndex')();
  const indexes = await User.collection.indexes();
  assert.equal(
    indexes.some((index) => index.unique && index.key.problemSolved),
    false,
  );
  assert.equal(
    indexes.some((index) => index.unique && index.key.email),
    true,
  );
});

test('failed solves stay unsolved; accepted solves are shared safely across users', async () => {
  problem = await Problem.create({
    ...problemPayload(),
    problemCreator: fixture.admin._id,
  });
  const fail = await request('POST', `/submission/submit/${problem._id}`, {
    code: 'FAIL_ALL',
    language: 'javascript',
  });
  assert.equal(fail.status, 201, JSON.stringify(fail.data));
  assert.equal(fail.data.accepted, false);
  assert.deepEqual(
    (await request('GET', '/problem/problemSolvedByUser')).data,
    [],
  );
  assert.equal((await request('GET', '/profiles/me')).data.stats.solved, 0);
  assert.equal(
    (
      await request('POST', '/submission/submit/bad', {
        code: 'ok',
        language: 'java',
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await request('POST', `/submission/submit/${problem._id}`, {
        code: 'ok',
        language: 'python',
      })
    ).status,
    400,
  );
  for (const token of [fixture.userToken, fixture.adminToken]) {
    assert.equal(
      (
        await request(
          'POST',
          `/submission/submit/${problem._id}`,
          { code: '// pass', language: 'javascript' },
          token,
        )
      ).data.accepted,
      true,
    );
  }
  await request('POST', `/submission/submit/${problem._id}`, {
    code: '// pass again',
    language: 'cpp',
  });
  const profile = (await request('GET', '/profiles/me')).data;
  assert.equal(profile.stats.solved, 1);
  assert.equal(profile.stats.totalSubmissions, 3);
  assert.equal(profile.stats.accepted, 2);
  assert.equal(profile.stats.currentStreak, 1);
  assert.equal(profile.recentSubmissions[0].code, undefined);
  assert.equal(
    (await request('GET', '/problem/problemSolvedByUser')).data.length,
    1,
  );
});

test('contest creation permissions, validation, registration, and timing are enforced', async () => {
  const payload = {
    title: 'Weekend Sprint',
    description: 'Library practice contest',
    startsAt: new Date(Date.now() + 3600000),
    endsAt: new Date(Date.now() + 7200000),
    problems: [String(problem._id)],
  };
  assert.equal((await request('POST', '/contests', payload)).status, 403);
  for (const patch of [
    { problems: [] },
    { problems: [String(problem._id), String(problem._id)] },
    { endsAt: payload.startsAt },
    { startsAt: new Date(0) },
  ]) {
    assert.equal(
      (
        await request(
          'POST',
          '/contests',
          { ...payload, ...patch },
          fixture.adminToken,
        )
      ).status,
      400,
    );
  }
  const created = await request(
    'POST',
    '/contests',
    payload,
    fixture.adminToken,
  );
  assert.equal(created.status, 201, JSON.stringify(created.data));
  contest = created.data;
  assert.equal(
    (await request('GET', `/contests/${contest._id}`)).data.problems.length,
    0,
  );
  assert.equal(
    (
      await request(
        'PUT',
        `/problem/update/${problem._id}`,
        { title: 'Changed' },
        fixture.adminToken,
      )
    ).status,
    409,
  );
  assert.equal(
    (
      await request(
        'DELETE',
        `/problem/delete/${problem._id}`,
        undefined,
        fixture.adminToken,
      )
    ).status,
    409,
  );
  const registration = `/contests/${contest._id}/register`;
  assert.equal(
    (await request('PUT', registration, undefined, fixture.adminToken)).status,
    403,
  );
  const responses = await Promise.all([
    request('PUT', registration),
    request('PUT', registration),
  ]);
  responses.forEach((r) => assert.equal(r.status, 200));
  assert.equal(
    await Registration.countDocuments({ contestId: contest._id }),
    1,
  );
  assert.equal((await request('DELETE', registration)).status, 200);
  await request('PUT', registration);
  assert.equal(
    (
      await request('POST', `/submission/submit/${problem._id}`, {
        code: '// pass',
        language: 'java',
        contestId: contest._id,
      })
    ).status,
    409,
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
    409,
  );
});

test('live contest scores only contest attempts, excludes practice, and publishes stable final ranks', async () => {
  await Contest.updateOne(
    { _id: contest._id },
    { $set: { startsAt: new Date(Date.now() - 600000) } },
  );
  const payload = {
    code: 'FAIL_ALL',
    language: 'javascript',
    contestId: contest._id,
  };
  assert.equal(
    (await request('DELETE', `/contests/${contest._id}/register`)).status,
    409,
  );
  await Registration.deleteOne({ contestId: contest._id });
  assert.equal(
    (await request('POST', `/submission/submit/${problem._id}`, payload))
      .status,
    403,
  );
  await request('PUT', `/contests/${contest._id}/register`);
  let detail = (await request('GET', `/contests/${contest._id}`)).data;
  assert.equal(detail.myResult.solved, 0, 'Practice solves must not count');
  fixture.state.judgeDown = true;
  const serviceFailure = await request(
    'POST',
    `/submission/submit/${problem._id}`,
    { ...payload, code: '// service failure' },
  );
  fixture.state.judgeDown = false;
  assert.equal(serviceFailure.status, 502);
  assert.equal(
    await Submission.countDocuments({
      contestId: contest._id,
      status: 'pending',
    }),
    0,
  );
  assert.equal(
    (await request('POST', `/submission/submit/${problem._id}`, payload)).data
      .accepted,
    false,
  );
  await request('POST', `/submission/submit/${problem._id}`, {
    ...payload,
    code: '// pass',
  });
  await request('POST', `/submission/submit/${problem._id}`, {
    ...payload,
    code: '// duplicate pass',
  });
  detail = (await request('GET', `/contests/${contest._id}`)).data;
  assert.equal(detail.myResult.solved, 1);
  assert.equal(detail.myResult.rank, 1);
  assert.equal(detail.myResult.penalty, 30);
  await Contest.updateOne(
    { _id: contest._id },
    { $set: { endsAt: new Date(Date.now() - 1) } },
  );
  assert.equal(
    (
      await request('POST', `/submission/submit/${problem._id}`, {
        ...payload,
        code: '// late pass',
      })
    ).status,
    409,
  );
  assert.equal(
    (await request('PUT', `/contests/${contest._id}/register`)).status,
    409,
  );
  assert.equal(
    (await request('POST', `/contests/${contest._id}/publish`)).status,
    403,
  );
  const pending = await Submission.create({
    userId: fixture.user._id,
    problemId: problem._id,
    contestId: contest._id,
    code: 'pending',
    language: 'java',
  });
  assert.equal(
    (
      await request(
        'POST',
        `/contests/${contest._id}/publish`,
        undefined,
        fixture.adminToken,
      )
    ).status,
    409,
  );
  await Submission.deleteOne({ _id: pending._id });
  const interrupted = await Submission.create({
    userId: fixture.user._id,
    problemId: problem._id,
    contestId: contest._id,
    code: '// interrupted',
    language: 'java',
    createdAt: new Date(Date.now() - 15 * 60000),
  });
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
  const published = (await request('GET', `/contests/${contest._id}`)).data;
  assert.equal((await Submission.findById(interrupted._id)).status, 'error');
  assert.equal(published.resultsPublished, true);
  assert.equal(published.myResult.solved, 1);
  await Submission.deleteMany({ contestId: contest._id });
  assert.deepEqual(
    (await request('GET', `/contests/${contest._id}`)).data.standings,
    published.standings,
    'Published results must be a stable snapshot',
  );
  assert.equal(
    (await request('GET', '/profiles/me')).data.contests[0].result.rank,
    1,
  );
});

test('scoring gives equal ranks for ties and ignores out-of-window, pending, and duplicate solves', () => {
  const startsAt = new Date('2026-01-01T00:00:00Z'),
    endsAt = new Date('2026-01-01T01:00:00Z');
  const contest = { startsAt, endsAt, problems: ['p'] };
  const registrations = ['a', 'b', 'c'].map((_id) => ({
    userId: { _id, firstName: _id },
  }));
  const attempt = (userId, status, time) => ({
    userId,
    problemId: 'p',
    status,
    createdAt: new Date(time),
  });
  const scores = scoreContest(contest, registrations, [
    attempt('a', 'accepted', '2026-01-01T00:10:00Z'),
    attempt('a', 'accepted', '2026-01-01T00:15:00Z'),
    attempt('b', 'accepted', '2026-01-01T00:10:00Z'),
    attempt('c', 'accepted', '2026-01-01T01:00:00Z'),
    attempt('c', 'pending', '2026-01-01T00:20:00Z'),
  ]);
  assert.deepEqual(
    scores.map((r) => r.rank),
    [1, 1, 3],
  );
  assert.equal(scores[2].solved, 0);
});
