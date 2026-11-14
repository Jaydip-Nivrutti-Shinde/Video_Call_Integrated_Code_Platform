const router = require('express').Router();
const Contest = require('../models/contest');
const Registration = require('../models/contestRegistration');
const Submission = require('../models/submissions');
const Problem = require('../models/problem');
const { route, id, fail } = require('../utils/http');
const { contestStatus, leaderboard } = require('../utils/contestScoring');
const { notify } = require('../utils/notifications');
router.use(require('../middlewares/userMiddleware'));
const admin = (req, res, next) =>
  req.user.role === 'admin'
    ? next()
    : res.status(403).json({ message: 'Administrator access is required' });
router.get(
  '/',
  route(async (req, res) => {
    const contests = await Contest.find()
      .select('-results')
      .sort({ startsAt: -1 })
      .lean();
    const registrations = await Registration.find({
      contestId: { $in: contests.map((c) => c._id) },
    })
      .select('contestId userId')
      .lean();
    res.json(
      contests.map((c) => ({
        ...c,
        problemCount: c.problems.length,
        problems: undefined,
        status: contestStatus(c),
        participantCount: registrations.filter(
          (r) => String(r.contestId) === String(c._id),
        ).length,
        registered: registrations.some(
          (r) =>
            String(r.contestId) === String(c._id) &&
            String(r.userId) === String(req.user._id),
        ),
      })),
    );
  }),
);
router.post(
  '/',
  admin,
  route(async (req, res) => {
    const { title, description, startsAt, endsAt, problems } = req.body;
    if (
      typeof title !== 'string' ||
      title.trim().length < 3 ||
      title.trim().length > 120
    )
      fail(400, 'Title must be between 3 and 120 characters');
    if (
      typeof description !== 'string' ||
      !description.trim() ||
      description.length > 5000
    )
      fail(
        400,
        'Enter contest rules and a description (up to 5000 characters)',
      );
    const start = new Date(startsAt),
      end = new Date(endsAt);
    if (
      !Number.isFinite(+start) ||
      !Number.isFinite(+end) ||
      start <= new Date() ||
      end <= start ||
      end - start > 7 * 86400000
    )
      fail(400, 'Choose a future start and a later end, within seven days');
    if (
      !Array.isArray(problems) ||
      !problems.length ||
      problems.length > 20 ||
      new Set(problems).size !== problems.length
    )
      fail(400, 'Choose 1–20 unique problems');
    problems.forEach(id);
    if (
      (await Problem.countDocuments({ _id: { $in: problems } })) !==
      problems.length
    )
      fail(400, 'One or more problems no longer exist');
    const contest = await Contest.create({
      title,
      description,
      startsAt: start,
      endsAt: end,
      problems,
      createdBy: req.user._id,
    });
    await notify({
      key: `contest:${contest._id}`,
      type: 'contest',
      title: 'New contest announced',
      message: contest.title,
      href: `/contests/${contest._id}`,
    });
    res.status(201).json(contest);
  }),
);
router.get(
  '/:contestId',
  route(async (req, res) => {
    const contest = await Contest.findById(id(req.params.contestId)).lean();
    if (!contest) fail(404, 'Contest not found');
    const status = contestStatus(contest);
    const [registered, participantCount, problems] = await Promise.all([
      Registration.exists({ contestId: contest._id, userId: req.user._id }),
      Registration.countDocuments({ contestId: contest._id }),
      status === 'upcoming' && req.user.role !== 'admin'
        ? []
        : Problem.find({ _id: { $in: contest.problems } })
            .select('title difficulty tags')
            .lean(),
    ]);
    const standings =
      status === 'upcoming'
        ? []
        : contest.resultsPublished
          ? contest.results
          : await leaderboard(contest);
    res.json({
      ...contest,
      results: undefined,
      status,
      registered: !!registered,
      participantCount,
      problemCount: contest.problems.length,
      problems: problems.sort(
        (a, b) =>
          contest.problems.map(String).indexOf(String(a._id)) -
          contest.problems.map(String).indexOf(String(b._id)),
      ),
      standings,
      myResult:
        standings.find((r) => String(r.userId) === String(req.user._id)) ||
        null,
      serverTime: new Date(),
    });
  }),
);
router.put(
  '/:contestId/register',
  route(async (req, res) => {
    const contest = await Contest.findById(id(req.params.contestId));
    if (!contest) fail(404, 'Contest not found');
    if (req.user.role === 'admin')
      fail(403, 'Administrators manage contests and cannot compete');
    if (contestStatus(contest) === 'ended')
      fail(409, 'Registration has closed');
    await Registration.init();
    const otherRegistrations = await Registration.find({
      userId: req.user._id,
      contestId: { $ne: contest._id },
    }).select('contestId');
    if (
      await Contest.exists({
        _id: { $in: otherRegistrations.map((r) => r.contestId) },
        startsAt: { $lt: contest.endsAt },
        endsAt: { $gt: contest.startsAt },
      })
    )
      fail(409, 'You are already registered for a contest at this time.');
    try {
      await Registration.updateOne(
        { contestId: contest._id, userId: req.user._id },
        { $setOnInsert: { contestId: contest._id, userId: req.user._id } },
        { upsert: true },
      );
    } catch (error) {
      if (error.code !== 11000) throw error;
    }
    res.json({ registered: true });
  }),
);
router.delete(
  '/:contestId/register',
  route(async (req, res) => {
    const contest = await Contest.findById(id(req.params.contestId));
    if (!contest) fail(404, 'Contest not found');
    if (contestStatus(contest) !== 'upcoming')
      fail(409, 'You can withdraw only before the contest starts');
    await Registration.deleteOne({
      contestId: contest._id,
      userId: req.user._id,
    });
    res.json({ registered: false });
  }),
);
router.post(
  '/:contestId/publish',
  admin,
  route(async (req, res) => {
    const contest = await Contest.findById(id(req.params.contestId));
    if (!contest) fail(404, 'Contest not found');
    if (contestStatus(contest) !== 'ended')
      fail(409, 'Results can be published after the contest ends');
    // Recover work interrupted by a server restart; judging normally finishes
    // well inside ten minutes. Infrastructure failures do not add penalties.
    await Submission.updateMany(
      {
        contestId: contest._id,
        status: 'pending',
        createdAt: { $lt: new Date(Date.now() - 10 * 60000) },
      },
      {
        $set: {
          status: 'error',
          errorMessage: 'Judge service unavailable. Please retry.',
        },
      },
    );
    if (await Submission.exists({ contestId: contest._id, status: 'pending' }))
      fail(
        409,
        'Some submissions are still being judged. Retry once judging completes.',
      );
    if (!contest.resultsPublished) {
      const results = await leaderboard(contest);
      await Contest.updateOne(
        { _id: contest._id, resultsPublished: false },
        { $set: { results, resultsPublished: true } },
      );
    }
    await notify({
      key: `results:${contest._id}`,
      type: 'results',
      title: 'Contest results are published',
      message: contest.title,
      href: `/contests/${contest._id}`,
    });
    res.json({ resultsPublished: true });
  }),
);
module.exports = router;
