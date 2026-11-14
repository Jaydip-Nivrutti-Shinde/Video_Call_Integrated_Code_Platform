const jwt = require('jsonwebtoken');
const User = require('../models/user');
const redis = require('../config/redis');
module.exports = async function authenticateToken(token) {
  if (!token || (await redis.exists(`token:${token}`)))
    throw new Error('Authentication required');
  const payload = jwt.verify(token, process.env.JWT_KEY);
  if (!payload._id) throw new Error('Authentication required');
  const user = await User.findById(payload._id).select('-password');
  if (!user) throw new Error('Authentication required');
  return user;
};
