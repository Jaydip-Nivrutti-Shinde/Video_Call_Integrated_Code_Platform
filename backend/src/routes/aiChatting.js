const express = require('express');
const aiRouter =  express.Router();
const userMiddleware = require("../middlewares/userMiddleware");
const solveDoubt = require('../controllers/solveDoubt');
const { noExam } = require('../utils/accessPolicy');
const { route } = require('../utils/http');

aiRouter.post('/chat', userMiddleware, route(async (req, res) => { await noExam(req.user); await solveDoubt(req, res); }));

module.exports = aiRouter;
