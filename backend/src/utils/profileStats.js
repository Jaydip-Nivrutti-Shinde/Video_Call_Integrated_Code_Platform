const dayKey = (date, timezone) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(date));
function profileStats(
  submissions,
  problems,
  timezone = 'Asia/Kolkata',
  now = new Date(),
) {
  const activity = {},
    languages = {},
    solvedIds = new Set();
  let accepted = 0;
  for (const submission of submissions) {
    const day = dayKey(submission.createdAt, timezone);
    activity[day] ||= { date: day, submissions: 0, accepted: 0 };
    activity[day].submissions++;
    languages[submission.language] = (languages[submission.language] || 0) + 1;
    if (submission.status === 'accepted') {
      accepted++;
      activity[day].accepted++;
      solvedIds.add(String(submission.problemId));
    }
  }
  const active = Object.values(activity)
    .filter((day) => day.accepted > 0)
    .map((day) => day.date)
    .sort();
  let longestStreak = 0,
    streak = 0,
    previous;
  for (const day of active) {
    streak =
      previous && Date.parse(day) - Date.parse(previous) === 86400000
        ? streak + 1
        : 1;
    longestStreak = Math.max(streak, longestStreak);
    previous = day;
  }
  const today = dayKey(now, timezone);
  const yesterday = new Date(Date.parse(today) - 86400000)
    .toISOString()
    .slice(0, 10);
  let currentStreak = 0,
    cursor = active.includes(today) ? today : yesterday;
  const days = new Set(active);
  while (days.has(cursor)) {
    currentStreak++;
    cursor = new Date(Date.parse(cursor) - 86400000).toISOString().slice(0, 10);
  }
  const solved = problems.filter((problem) =>
    solvedIds.has(String(problem._id)),
  );
  return {
    solved: solved.length,
    totalProblems: problems.length,
    totalSubmissions: submissions.length,
    accepted,
    acceptanceRate: submissions.length
      ? Math.round((accepted / submissions.length) * 100)
      : 0,
    currentStreak,
    longestStreak,
    activeDays: active.length,
    today,
    timezone,
    difficulty: ['easy', 'medium', 'hard'].map((name) => ({
      name,
      solved: solved.filter((p) => p.difficulty === name).length,
      total: problems.filter((p) => p.difficulty === name).length,
    })),
    topics: [...new Set(problems.map((p) => p.tags))].map((name) => ({
      name,
      solved: solved.filter((p) => p.tags === name).length,
      total: problems.filter((p) => p.tags === name).length,
    })),
    languages: Object.entries(languages).map(([name, count]) => ({
      name,
      count,
    })),
    activity: Object.values(activity).sort((a, b) =>
      a.date.localeCompare(b.date),
    ),
    solvedProblems: solved,
  };
}
module.exports = { profileStats, dayKey };
