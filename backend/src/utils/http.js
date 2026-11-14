const mongoose = require('mongoose');
const fail = (status, message) => {
  throw Object.assign(new Error(message), { status });
};
const id = (value) => {
  if (!mongoose.isObjectIdOrHexString(value)) fail(400, 'Invalid ID');
  return String(value).toLowerCase();
};
const route = (handler) => async (req, res) => {
  try {
    await handler(req, res);
  } catch (error) {
    res
      .status(error.status || (error.name === 'ValidationError' ? 400 : 500))
      .json({
        message:
          error.status || error.name === 'ValidationError'
            ? error.message
            : 'Unable to complete this request. Please try again.',
      });
  }
};
module.exports = { fail, id, route };
