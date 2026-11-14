const router = require('express').Router();
const Notification = require('../models/notification');
const Read = require('../models/notificationRead');
const { feedQuery } = require('../utils/notifications');
const { blockedIds } = require('../utils/accessPolicy');
const { route, id, fail } = require('../utils/http');
router.use(require('../middlewares/userMiddleware'));
router.use((req, res, next) =>
  Read.init()
    .then(() => next())
    .catch(() =>
      res
        .status(503)
        .json({ message: 'Your inbox is temporarily unavailable.' }),
    ),
);
async function visible(user) {
  return { ...feedQuery(user), actorId: { $nin: await blockedIds(user._id) } };
}
router.get(
  '/',
  route(async (req, res) => {
    const query = await visible(req.user);
    const reads = await Read.find({ userId: req.user._id })
      .select('notificationId')
      .lean();
    const readSet = new Set(reads.map((r) => String(r.notificationId)));
    const cursor = req.query.before
      ? { _id: { $lt: id(req.query.before) } }
      : {};
    const [items, unreadCount] = await Promise.all([
      Notification.find({ ...query, ...cursor })
        .sort({ _id: -1 })
        .limit(21)
        .lean(),
      Notification.countDocuments({
        ...query,
        _id: { $nin: reads.map((r) => r.notificationId) },
      }),
    ]);
    res.json({
      items: items.slice(0, 20).map((n) => ({
        ...n,
        key: undefined,
        userId: undefined,
        actorId: undefined,
        read: readSet.has(String(n._id)),
      })),
      unreadCount,
      nextCursor: items.length > 20 ? items[19]._id : null,
    });
  }),
);
router.put(
  '/read-all',
  route(async (req, res) => {
    // Only events that existed when this request began are marked read.
    const items = await Notification.find({
      ...(await visible(req.user)),
      createdAt: { $lte: new Date() },
    }).select('_id');
    if (items.length)
      await Read.bulkWrite(
        items.map((n) => ({
          updateOne: {
            filter: { userId: req.user._id, notificationId: n._id },
            update: {
              $setOnInsert: { userId: req.user._id, notificationId: n._id },
            },
            upsert: true,
          },
        })),
        { ordered: false },
      );
    res.json({ success: true });
  }),
);
router.put(
  '/:notificationId/read',
  route(async (req, res) => {
    const notificationId = id(req.params.notificationId);
    if (
      !(await Notification.exists({
        ...(await visible(req.user)),
        _id: notificationId,
      }))
    )
      fail(404, 'Notification not found');
    await Read.updateOne(
      { userId: req.user._id, notificationId },
      { $setOnInsert: { userId: req.user._id, notificationId } },
      { upsert: true },
    );
    res.json({ success: true });
  }),
);
module.exports = router;
