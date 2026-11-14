const Problem = require('../models/problem');
const Submission = require('../models/submissions');
const User = require('../models/user');
const { getLanguageById, submitBatch, submitToken } = require('../utils/problemUtility');
const { id, fail } = require('../utils/http');
const { validateParticipation } = require('../utils/contestScoring');
const { activeContest } = require('../utils/accessPolicy');

const submitCode = async (req, res) => {
    let submittedResult;
    try {
        const userId = req.user._id;
        const problemId = id(req.params.id);
        let { code, language, contestId = null } = req.body || {};
        language = typeof language === 'string' ? language.toLowerCase() : '';
        if (language === 'cpp') language = 'c++';
        if (typeof code !== 'string' || !code.trim() || code.length > 100000) fail(400, 'Enter code up to 100,000 characters');
        const languageId = getLanguageById(language);
        if (!languageId) fail(400, 'Unsupported language');
        let contest;
        const live = await activeContest(req.user);
        if (live && String(contestId) !== String(live._id)) fail(409, 'Use the contest workspace to submit while your contest is live.');
        if (contestId) {
            if (req.user.role === 'admin') fail(403, 'Administrators cannot compete');
            contest = await validateParticipation(contestId, userId, problemId);
        }
        const problem = await Problem.findById(problemId);
        if (!problem) fail(404, 'Problem not found');
        if (!problem.hiddenTestCases.length) fail(400, 'This problem has no judging tests');
        if (!process.env.JUDGE0_KEY) fail(503, 'Code judging is not configured');
        const submittedAt = new Date();
        if (contest && submittedAt >= contest.endsAt) fail(409, 'The contest has ended');
        // Record receipt time before judging: a verdict may arrive after the contest closes.
        submittedResult = await Submission.create({ userId, problemId, contestId, code, language,
            createdAt: submittedAt, status: 'pending', testCasesTotal: problem.hiddenTestCases.length });
        const batch = await submitBatch(problem.hiddenTestCases.map(test => ({
            source_code: code, language_id: languageId, stdin: test.input, expected_output: test.output
        })));
        const results = await submitToken(batch.map(result => result.token));
        let passed = 0, runtime = 0, memory = 0, status = 'accepted', errorMessage = '';
        for (const test of results) {
            runtime += (parseFloat(test.time) || 0) * 1000;
            memory = Math.max(memory, test.memory || 0);
            if (test.status_id === 3) { passed++; continue; }
            if ([13, 14].includes(test.status_id)) {
                status = 'error'; errorMessage = 'Judge service unavailable. Please retry.';
                break;
            }
            status = test.status_id === 4 ? 'wrong' : 'error';
            errorMessage = test.stderr || test.compile_output || test.message || (status === 'wrong' ? 'Wrong answer' : 'Execution error');
        }
        Object.assign(submittedResult, { status, testCasesPassed: passed, runtime, memory, errorMessage });
        await submittedResult.save();
        if (status === 'accepted') await User.updateOne({ _id: userId }, { $addToSet: { problemSolved: problemId } });
        return res.status(201).json({ accepted: status === 'accepted', status,
            totalTestCases: submittedResult.testCasesTotal, passedTestCases: passed, runtime, memory,
            error: status === 'accepted' ? null : errorMessage });
    } catch (error) {
        if (submittedResult) {
            await Submission.updateOne({ _id: submittedResult._id, status: 'pending' },
                { $set: { status: 'error', errorMessage: 'Judge service unavailable. Please retry.' } });
        }
        return res.status(error.status || 502).json({ message: error.status ? error.message : 'Code judging failed. Please try again.' });
    }
};

const runCode = async (req, res) => {

    try {

        const userId = req.user._id;
        const problemId = req.params.id;
        const live = await activeContest(req.user);
        if (live && String(req.body.contestId) !== String(live._id)) fail(409, 'Use the contest workspace while your contest is live.');
        if (req.body.contestId) await validateParticipation(req.body.contestId, userId, problemId);

        let { code, language } = req.body;

        if (!userId || !code || !problemId || !language) {
            return res.status(400).send("Some field missing");
        }

        // Fetch the problem from database
        const problem = await Problem.findById(problemId);

        if (!problem) {
            return res.status(404).send("Problem not found");
        }

        // Convert cpp to c++
        if (language === "cpp") {
            language = "c++";
        }

        // Get Judge0 language ID
        const languageId = getLanguageById(language);

        if (!languageId) {
            return res.status(400).send("Unsupported language");
        }

        // Check visible test cases
        if (!problem.visibleTestCases || problem.visibleTestCases.length === 0) {
            return res.status(400).send("No visible test cases found");
        }

        // Prepare submissions
        const submissions = problem.visibleTestCases.map((testcase) => ({
            source_code: code,
            language_id: languageId,
            stdin: testcase.input,
            expected_output: testcase.output
        }));

        // Submit code to Judge0
        const submitResult = await submitBatch(submissions);

        const resultToken = submitResult.map(
            (value) => value.token
        );

        // Get result from Judge0
        const testResult = await submitToken(resultToken);

        let testCasesPassed = 0;
        let runtime = 0;
        let memory = 0;
        let status = true;
        let errorMessage = null;

        // Check test cases
        for (const test of testResult) {

            if (test.status_id == 3) {

                testCasesPassed++;

                runtime += parseFloat(test.time || 0);

                memory = Math.max(
                    memory,
                    test.memory || 0
                );

            } else {

                status = false;

                errorMessage =
                    test.stderr ||
                    test.compile_output ||
                    test.message ||
                    "Wrong Answer";
            }
        }

        return res.status(201).json({
            success: status,
            testCases: testResult,
            testCasesPassed,
            totalTestCases: problem.visibleTestCases.length,
            runtime,
            memory,
            errorMessage
        });

    } catch (err) {

        console.error("Run Code Error:", err);

        return res.status(err.status || 502).json({ message: err.status ? err.message : 'Code execution is temporarily unavailable.' });
    }
};  


module.exports = {submitCode,runCode};


