const express = require('express');

const problemRouter =  express.Router();
const adminMiddleware = require("../middlewares/adminMiddleware");
const {createProblem,updateProblem,deleteProblem,getProblemById,getProblemForEdit,getAllProblem,solvedAllProblembyUser,submittedProblem} = require("../controllers/problemControllers");
const userMiddleware = require("../middlewares/userMiddleware");
const { route, id, fail } = require('../utils/http');
const { resourcesAllowed } = require('../utils/accessPolicy');
problemRouter.get('/resources/:id', userMiddleware, route(async (req, res) => {
    const problemId = id(req.params.id);
    await resourcesAllowed(req.user, problemId);
    const problem = await require('../models/problem').findById(problemId).select('referenceSolution').lean();
    if (!problem) fail(404, 'Problem not found');
    const video = await require('../models/solutionVideo').findOne({ problemId }).select('_id duration');
    res.json({ referenceSolution: problem.referenceSolution, ...(video ? { videoUrl: `/video/stream/${problemId}`, duration: video.duration } : {}) });
}));

problemRouter.post("/create", adminMiddleware ,createProblem);
problemRouter.put("/update/:id",adminMiddleware, updateProblem);
problemRouter.delete("/delete/:id",adminMiddleware, deleteProblem);
problemRouter.get("/edit/:id",adminMiddleware, getProblemForEdit);


problemRouter.get("/problemById/:id",userMiddleware,getProblemById);
problemRouter.get("/getAllProblem",userMiddleware, getAllProblem);
problemRouter.get("/problemSolvedByUser",userMiddleware, solvedAllProblembyUser);
problemRouter.get("/submittedProblem/:pid",userMiddleware,submittedProblem);


module.exports = problemRouter ;
