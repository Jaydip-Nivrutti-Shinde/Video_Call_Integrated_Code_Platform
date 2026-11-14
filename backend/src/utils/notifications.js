const Notification = require('../models/notification');
const { privacyOf } = require('./accessPolicy');
async function notify(event) {
  await Notification.init();
  try {
    await Notification.updateOne(
      { key: event.key },
      { $setOnInsert: event },
      { upsert: true },
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
}
function feedQuery(user) {
  const types = privacyOf(user).notifyContests ? ['contest', 'results'] : [];
  return {
    $or: [
      {
        userId: user._id,
        ...(privacyOf(user).notifyFollows ? {} : { type: { $ne: 'follow' } }),
      },
      {
        userId: null,
        type: { $in: types },
        createdAt: { $gte: user.createdAt },
      },
    ],
  };
}
module.exports = { notify, feedQuery };
