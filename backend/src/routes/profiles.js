const router = require('express').Router();
const User = require('../models/user');
const Submission = require('../models/submissions');
const Problem = require('../models/problem');
const Follow = require('../models/follow');
const Contest = require('../models/contest');
const Registration = require('../models/contestRegistration');
const { profileStats } = require('../utils/profileStats');
const { route, id, fail } = require('../utils/http');
const {
  privacyOf,
  blockedIds,
  profileAccess,
  publicProfile,
} = require('../utils/accessPolicy');
const { notify } = require('../utils/notifications');
router.use(require('../middlewares/userMiddleware'));
const publicFields =
  '_id firstName lastName bio location website github createdAt role privacy';

router.get(
  '/',
  route(async (req, res) => {
    const search =
      typeof req.query.search === 'string'
        ? req.query.search.trim().slice(0, 80)
        : '';
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const excluded = await blockedIds(req.user._id);
    const users = await User.find({
      _id: { $nin: excluded },
      'privacy.discoverable': { $ne: false },
      ...(search
        ? {
            $or: [
              { firstName: { $regex: escaped, $options: 'i' } },
              { lastName: { $regex: escaped, $options: 'i' } },
            ],
          }
        : {}),
    })
      .select(publicFields)
      .sort({ createdAt: -1 })
      .limit(60)
      .lean();
    const follows = await Follow.find({ follower: req.user._id })
      .select('following')
      .lean();
    const following = new Set(follows.map((f) => String(f.following)));
    res.json(
      users.map((user) => ({
        ...publicProfile(
          user,
          privacyOf(user).visibility === 'public' ||
            String(user._id) === String(req.user._id) ||
            (privacyOf(user).visibility === 'followers' &&
              following.has(String(user._id))),
        ),
        isFollowing: following.has(String(user._id)),
      })),
    );
  }),
);

router.patch(
  '/me',
  route(async (req, res) => {
    const patch = {};
    for (const [key, max] of Object.entries({
      firstName: 20,
      lastName: 20,
      bio: 500,
      location: 100,
      website: 200,
      github: 200,
      timezone: 100,
    })) {
      if (req.body[key] === undefined) continue;
      if (
        typeof req.body[key] !== 'string' ||
        req.body[key].trim().length > max
      )
        fail(400, `Invalid ${key}`);
      patch[key] = req.body[key].trim();
    }
    if (patch.firstName !== undefined && patch.firstName.length < 3)
      fail(400, 'First name must have at least 3 characters');
    if (patch.lastName && patch.lastName.length < 3)
      fail(400, 'Last name must have at least 3 characters');
    for (const key of ['website', 'github'])
      if (patch[key]) {
        let url;
        try {
          url = new URL(patch[key]);
        } catch {
          fail(400, `${key} must be a valid https:// URL`);
        }
        if (!['https:', 'http:'].includes(url.protocol))
          fail(400, `${key} must use HTTP or HTTPS`);
      }
    if (patch.timezone !== undefined) {
      try {
        new Intl.DateTimeFormat('en', { timeZone: patch.timezone });
      } catch {
        fail(400, 'Invalid timezone');
      }
    }
    const clearLastName = patch.lastName === '';
    if (clearLastName) delete patch.lastName;
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { $set: patch, ...(clearLastName ? { $unset: { lastName: 1 } } : {}) },
      { runValidators: true, returnDocument: 'after' },
    ).select('-password -problemSolved');
    res.json(user);
  }),
);

router.get(
  '/:userId/connections',
  route(async (req, res) => {
    const userId = id(req.params.userId);
    const owner = await User.findById(userId).select(publicFields).lean();
    if (!owner) fail(404, 'User not found');
    if (
      String(userId) !== String(req.user._id) &&
      (!(await profileAccess(owner, req.user._id)) ||
        !privacyOf(owner).showConnections)
    )
      fail(403, 'This connection list is private');
    const followers = req.query.type !== 'following';
    const relations = await Follow.find(
      followers ? { following: userId } : { follower: userId },
    )
      .populate({
        path: followers ? 'follower' : 'following',
        select: publicFields,
      })
      .sort({ createdAt: -1 })
      .limit(100);
    const excluded = new Set((await blockedIds(req.user._id)).map(String));
    res.json(
      relations
        .map((f) => (followers ? f.follower : f.following))
        .filter((u) => u && !excluded.has(String(u._id)))
        .map((u) => publicProfile(u, privacyOf(u).visibility === 'public')),
    );
  }),
);
router.put(
  '/:userId/follow',
  route(async (req, res) => {
    const target = id(req.params.userId);
    if (String(req.user._id) === target)
      fail(400, 'You cannot follow yourself');
    const targetUser = await User.findById(target).lean();
    if (!targetUser) fail(404, 'User not found');
    await profileAccess(targetUser, req.user._id);
    let inserted = false;
    let followId;
    await Follow.init();
    try {
      const result = await Follow.updateOne(
        { follower: req.user._id, following: target },
        { $setOnInsert: { follower: req.user._id, following: target } },
        { upsert: true },
      );
      inserted = result.upsertedCount === 1;
      followId = result.upsertedId;
    } catch (error) {
      if (error.code !== 11000) throw error;
    }
    if (inserted && privacyOf(targetUser).notifyFollows)
      await notify({
        key: `follow:${followId}`,
        userId: target,
        actorId: req.user._id,
        type: 'follow',
        title: 'A new follower',
        message: `${req.user.firstName} started following you.`,
        href: `/profile/${req.user._id}`,
      });
    res.json({ isFollowing: true });
  }),
);
router.delete(
  '/:userId/follow',
  route(async (req, res) => {
    await Follow.deleteOne({
      follower: req.user._id,
      following: id(req.params.userId),
    });
    res.json({ isFollowing: false });
  }),
);
router.get(
  '/:userId',
  route(async (req, res) => {
    const userId =
      req.params.userId === 'me' ? req.user._id : id(req.params.userId);
    const own = String(userId) === String(req.user._id);
    const user = await User.findById(userId)
      .select(
        `${publicFields} timezone ${own ? 'email age subscription.expiresAt' : ''}`,
      )
      .lean();
    if (!user) fail(404, 'User not found');
    const allowed = await profileAccess(user, req.user._id);
    if (!allowed)
      return res.json({
        user: publicProfile(user, false),
        own: false,
        restricted: true,
        stats: null,
        recentSubmissions: [],
        contests: [],
        isFollowing: !!(await Follow.exists({
          follower: req.user._id,
          following: userId,
        })),
      });
    const [
      submissions,
      problems,
      followers,
      following,
      relationship,
      registrations,
    ] = await Promise.all([
      Submission.find({ userId })
        .select('problemId language status createdAt')
        .sort({ createdAt: -1 })
        .lean(),
      Problem.find().select('title difficulty tags').lean(),
      Follow.countDocuments({ following: userId }),
      Follow.countDocuments({ follower: userId }),
      Follow.exists({ follower: req.user._id, following: userId }),
      Registration.find({ userId }).select('contestId').lean(),
    ]);
    const contests = await Contest.find({
      _id: { $in: registrations.map((r) => r.contestId) },
    })
      .select('title startsAt endsAt resultsPublished results')
      .sort({ startsAt: -1 })
      .lean();
    const contestHistory = contests.map((c) => ({
      _id: c._id,
      title: c.title,
      startsAt: c.startsAt,
      endsAt: c.endsAt,
      resultsPublished: c.resultsPublished,
      result: c.resultsPublished
        ? c.results.find((r) => String(r.userId) === String(userId)) || null
        : null,
    }));
    res.json({
      user: own ? user : publicProfile(user),
      own,
      followers: own || privacyOf(user).showConnections ? followers : null,
      following: own || privacyOf(user).showConnections ? following : null,
      isFollowing: !!relationship,
      activityPrivate: !own && !privacyOf(user).showActivity,
      stats:
        own || privacyOf(user).showActivity
          ? profileStats(submissions, problems, user.timezone)
          : null,
      recentSubmissions:
        own || privacyOf(user).showActivity
          ? submissions.slice(0, 15).map((s) => ({
              ...s,
              problem:
                problems.find((p) => String(p._id) === String(s.problemId)) ||
                null,
            }))
          : [],
      contests: own || privacyOf(user).showActivity ? contestHistory : [],
    });
  }),
);
module.exports = router;
