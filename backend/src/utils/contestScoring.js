const Contest = require('../models/contest');
const Registration = require('../models/contestRegistration');
const Submission = require('../models/submissions');
const { id, fail } = require('./http');
const contestStatus = (contest, now = new Date()) =>
  now < contest.startsAt ? 'upcoming' : now < contest.endsAt ? 'live' : 'ended';
async function validateParticipation(contestId, userId, problemId) {
  const contest = await Contest.findById(id(contestId));
  if (!contest) fail(404, 'Contest not found');
  if (contestStatus(contest) !== 'live')
    fail(409, 'Submissions are only allowed while the contest is live');
  if (!contest.problems.some((p) => String(p) === String(problemId)))
    fail(400, 'This problem is not in the contest');
  if (!(await Registration.exists({ contestId, userId })))
    fail(403, 'Register for the contest before submitting');
  return contest;
}
function scoreContest(contest, registrations, submissions) {
  const problemIds = new Set(contest.problems.map(String));
  const rows = registrations
    .map((registration) => {
      const userId = String(registration.userId?._id || registration.userId);
      const attempts = submissions
        .filter(
          (s) =>
            String(s.userId) === userId &&
            problemIds.has(String(s.problemId)) &&
            s.createdAt >= contest.startsAt &&
            s.createdAt < contest.endsAt,
        )
        .sort(
          (a, b) =>
            a.createdAt - b.createdAt ||
            String(a._id).localeCompare(String(b._id)),
        );
      const problems = {},
        wrong = {};
      let solved = 0,
        penalty = 0;
      for (const submission of attempts) {
        const key = String(submission.problemId);
        if (problems[key]?.solved) continue;
        if (submission.status === 'accepted') {
          const minutes = Math.floor(
            (submission.createdAt - contest.startsAt) / 60000,
          );
          const problemPenalty = minutes + (wrong[key] || 0) * 20;
          problems[key] = {
            solved: true,
            wrong: wrong[key] || 0,
            minutes,
            penalty: problemPenalty,
          };
          solved++;
          penalty += problemPenalty;
        } else if (
          ['wrong', 'error'].includes(submission.status) &&
          !submission.errorMessage?.startsWith('Judge service unavailable')
        ) {
          wrong[key] = (wrong[key] || 0) + 1;
          problems[key] = { solved: false, wrong: wrong[key] };
        }
      }
      return {
        userId,
        firstName: registration.userId?.firstName || 'Deleted user',
        lastName: registration.userId?.lastName || '',
        solved,
        penalty,
        problems,
      };
    })
    .sort(
      (a, b) =>
        b.solved - a.solved ||
        a.penalty - b.penalty ||
        a.userId.localeCompare(b.userId),
    );
  let rank = 0;
  return rows.map((row, index) => {
    if (
      !index ||
      row.solved !== rows[index - 1].solved ||
      row.penalty !== rows[index - 1].penalty
    )
      rank = index + 1;
    return { ...row, rank };
  });
}
async function leaderboard(contest) {
  const [registrations, submissions] = await Promise.all([
    Registration.find({ contestId: contest._id })
      .populate('userId', 'firstName lastName')
      .lean(),
    Submission.find({
      contestId: contest._id,
      createdAt: { $gte: contest.startsAt, $lt: contest.endsAt },
    })
      .select('userId problemId status createdAt errorMessage')
      .lean(),
  ]);
  return scoreContest(contest, registrations, submissions);
}
module.exports = {
  contestStatus,
  validateParticipation,
  scoreContest,
  leaderboard,
};
