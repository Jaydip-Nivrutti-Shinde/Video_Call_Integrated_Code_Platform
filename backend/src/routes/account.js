const router = require('express').Router();
const User = require('../models/user');
const Block = require('../models/userBlock');
const Follow = require('../models/follow');
const { route, id, fail } = require('../utils/http');
const {
  privacyOf,
  privacyDefaults,
  activeContest,
  noExam,
} = require('../utils/accessPolicy');
router.use(require('../middlewares/userMiddleware'));
router.get(
  '/exam',
  route(async (req, res) =>
    res.json({
      contest: await activeContest(req.user),
      serverTime: new Date(),
    }),
  ),
);
router.get(
  '/export',
  route(async (req, res) => {
    await noExam(req.user);
    const user = await User.findById(req.user._id)
      .select(
        'firstName lastName email bio location website github timezone privacy createdAt subscription.expiresAt',
      )
      .lean();
    const [submissions, registrations, follows, games] = await Promise.all([
      require('../models/submissions').find({ userId: req.user._id }).lean(),
      require('../models/contestRegistration')
        .find({ userId: req.user._id })
        .lean(),
      Follow.find({ follower: req.user._id })
        .select('following createdAt')
        .lean(),
      require('../models/gameSession')
        .find({ userId: req.user._id })
        .select('gameId status score createdAt finishedAt')
        .lean(),
    ]);
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="codearena-data.json"',
    );
    res.json({
      exportedAt: new Date(),
      user,
      submissions,
      registrations,
      following: follows,
      games,
    });
  }),
);
router.get(
  '/settings',
  route(async (req, res) => {
    const blocks = await Block.find({ blocker: req.user._id })
      .populate('blocked', 'firstName lastName')
      .sort({ createdAt: -1 })
      .lean();
    res.json({
      privacy: privacyOf(req.user),
      blocks: blocks.filter((b) => b.blocked).map((b) => b.blocked),
    });
  }),
);
router.patch(
  '/privacy',
  route(async (req, res) => {
    const patch = {};
    for (const key of Object.keys(privacyDefaults))
      if (Object.hasOwn(req.body || {}, key)) {
        const value = req.body[key];
        if (
          key === 'visibility'
            ? !['public', 'followers', 'private'].includes(value)
            : typeof value !== 'boolean'
        )
          fail(400, `Invalid ${key}`);
        patch[`privacy.${key}`] = value;
      }
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { $set: patch },
      { returnDocument: 'after', runValidators: true },
    );
    res.json({ privacy: privacyOf(user) });
  }),
);
router.put(
  '/blocks/:userId',
  route(async (req, res) => {
    const target = id(req.params.userId);
    if (target === String(req.user._id)) fail(400, 'You cannot block yourself');
    if (!(await User.exists({ _id: target }))) fail(404, 'User not found');
    await Block.init();
    try {
      await Block.updateOne(
        { blocker: req.user._id, blocked: target },
        { $setOnInsert: { blocker: req.user._id, blocked: target } },
        { upsert: true },
      );
    } catch (e) {
      if (e.code !== 11000) throw e;
    }
    await Follow.deleteMany({
      $or: [
        { follower: req.user._id, following: target },
        { follower: target, following: req.user._id },
      ],
    });
    res.json({ blocked: true });
  }),
);
router.delete(
  '/blocks/:userId',
  route(async (req, res) => {
    await Block.deleteOne({
      blocker: req.user._id,
      blocked: id(req.params.userId),
    });
    res.json({ blocked: false });
  }),
);
module.exports = router;
