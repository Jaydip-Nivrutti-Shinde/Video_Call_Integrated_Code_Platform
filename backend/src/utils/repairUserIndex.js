// The old multikey unique index prevented two users from solving the same problem.
module.exports = async function repairUserIndex() {
  const User = require('../models/user');
  let indexes;
  try {
    indexes = await User.collection.indexes();
  } catch (error) {
    if (error.code === 26) return;
    throw error;
  }
  for (const index of indexes) {
    if (
      index.unique &&
      Object.keys(index.key).length === 1 &&
      index.key.problemSolved === 1
    ) {
      await User.collection.dropIndex(index.name);
    }
  }
};
