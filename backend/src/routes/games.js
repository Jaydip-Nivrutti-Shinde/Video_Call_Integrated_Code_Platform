const router = require('express').Router();
const Game = require('../models/gameSession');
const { catalog, createGame, act, view } = require('../games/engine');
const { noExam } = require('../utils/accessPolicy');
const { route, id, fail } = require('../utils/http');
router.use(require('../middlewares/userMiddleware'));
router.use((req, res, next) =>
  noExam(req.user)
    .then(() => next())
    .catch((e) => res.status(e.status || 500).json({ message: e.message })),
);
const serialize = (session) => ({
  _id: session._id,
  gameId: session.gameId,
  state: view(session.gameId, session.state),
  status: session.status,
  score: session.score,
  version: session.version,
  createdAt: session.createdAt,
  finishedAt: session.finishedAt,
  serverTime: new Date(),
});
router.get(
  '/',
  route(async (req, res) => {
    const sessions = await Game.find({ userId: req.user._id })
      .select('gameId status score createdAt finishedAt')
      .sort({ createdAt: -1 })
      .lean();
    res.json({
      games: catalog.map((game) => {
        const records = sessions.filter((s) => s.gameId === game.id);
        return {
          ...game,
          played: records.filter((s) => ['won', 'lost'].includes(s.status))
            .length,
          wins: records.filter((s) => s.status === 'won').length,
          best: Math.max(0, ...records.map((s) => s.score)),
          activeSession:
            records.find((s) => s.status === 'active')?._id || null,
        };
      }),
      history: sessions
        .filter((s) => ['won', 'lost'].includes(s.status))
        .slice(0, 12),
    });
  }),
);
router.post(
  '/start',
  route(async (req, res) => {
    await Game.init();
    const gameId = req.body?.gameId;
    if (!catalog.some((g) => g.id === gameId)) fail(404, 'Game not found');
    await Game.updateMany(
      {
        userId: req.user._id,
        gameId,
        status: 'active',
        createdAt: { $lt: new Date(Date.now() - 86400000) },
      },
      { $set: { status: 'abandoned', finishedAt: new Date() } },
    );
    let session = await Game.findOne({
      userId: req.user._id,
      gameId,
      status: 'active',
    });
    if (!session) {
      try {
        session = await Game.create({
          userId: req.user._id,
          gameId,
          state: createGame(gameId),
        });
      } catch (e) {
        if (e.code !== 11000) throw e;
        session = await Game.findOne({
          userId: req.user._id,
          gameId,
          status: 'active',
        });
      }
    }
    res.json(serialize(session));
  }),
);
router.get(
  '/sessions/:sessionId',
  route(async (req, res) => {
    const session = await Game.findOne({
      _id: id(req.params.sessionId),
      userId: req.user._id,
    });
    if (!session) fail(404, 'Game session not found');
    res.json(serialize(session));
  }),
);
router.post(
  '/sessions/:sessionId/action',
  route(async (req, res) => {
    const session = await Game.findOne({
      _id: id(req.params.sessionId),
      userId: req.user._id,
    });
    if (!session) fail(404, 'Game session not found');
    if (
      !Number.isInteger(req.body?.version) ||
      req.body.version !== session.version
    )
      fail(409, 'This game changed in another tab. Reload the saved game.');
    if (session.status !== 'active')
      fail(409, 'This round has finished. Start a new game.');
    const abandon = req.body.action?.type === 'abandon';
    if (!abandon && Date.now() - session.createdAt > 86400000)
      fail(409, 'This round expired. Start a new game.');
    const state = abandon
      ? { ...session.state, status: 'abandoned' }
      : act(session.gameId, session.state, req.body.action);
    const updated = await Game.findOneAndUpdate(
      {
        _id: session._id,
        userId: req.user._id,
        version: session.version,
        status: 'active',
      },
      {
        $set: {
          state,
          score: state.score,
          status: state.status,
          finishedAt: state.status === 'active' ? null : new Date(),
        },
        $inc: { version: 1 },
      },
      { returnDocument: 'after' },
    );
    if (!updated)
      fail(409, 'This move was already processed. Reload the saved game.');
    res.json(serialize(updated));
  }),
);
module.exports = router;
