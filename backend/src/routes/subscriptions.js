const router = require('express').Router();
const User = require('../models/user');
const Event = require('../models/subscriptionEvent');
const { subscribed } = require('../utils/accessPolicy');
const { notify } = require('../utils/notifications');
const { route, id, fail } = require('../utils/http');
router.use(require('../middlewares/userMiddleware'));
router.get(
  '/me',
  route(async (req, res) =>
    res.json({
      active: subscribed(req.user),
      expiresAt: req.user.subscription?.expiresAt || null,
      activation: 'admin',
      features: ['Reference solutions', 'Video editorials'],
    }),
  ),
);
router.use((req, res, next) =>
  req.user.role === 'admin'
    ? next()
    : res.status(403).json({ message: 'Administrator access is required' }),
);
router.get(
  '/users',
  route(async (req, res) => {
    const search = String(req.query.search || '')
      .trim()
      .slice(0, 100)
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const users = await User.find({
      role: 'user',
      ...(search
        ? {
            $or: [
              { firstName: { $regex: search, $options: 'i' } },
              { email: { $regex: search, $options: 'i' } },
            ],
          }
        : {}),
    })
      .select('firstName lastName email subscription.expiresAt')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    res.json(users.map((user) => ({ ...user, active: subscribed(user) })));
  }),
);
router.put(
  '/users/:userId',
  route(async (req, res) => {
    const user = await User.findById(id(req.params.userId));
    if (!user) fail(404, 'User not found');
    const revoke = req.body?.revoke === true;
    const expiresAt = revoke ? null : new Date(req.body?.expiresAt);
    if (
      !revoke &&
      (!Number.isFinite(+expiresAt) ||
        expiresAt <= new Date() ||
        expiresAt > new Date(Date.now() + 2 * 366 * 86400000))
    )
      fail(400, 'Choose an expiry in the future, within two years');
    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          'subscription.expiresAt': expiresAt,
          'subscription.grantedBy': req.user._id,
        },
      },
    );
    const event = await Event.create({
      userId: user._id,
      adminId: req.user._id,
      action: revoke ? 'revoke' : 'grant',
      expiresAt,
    });
    await notify({
      key: `subscription:${event._id}`,
      userId: user._id,
      type: 'subscription',
      title: revoke ? 'Pro access ended' : 'Your Pro access is active',
      message: revoke
        ? 'Your account is now on the free plan.'
        : `Solutions and videos are available until ${expiresAt.toISOString().slice(0, 10)}.`,
      href: '/subscription',
    });
    res.json({
      active: !revoke && subscribed({ subscription: { expiresAt } }),
      expiresAt,
    });
  }),
);
module.exports = router;
