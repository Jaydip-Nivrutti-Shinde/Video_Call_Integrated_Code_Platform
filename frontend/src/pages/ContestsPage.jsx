import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useSelector } from 'react-redux';
import {
  CalendarDays,
  Check,
  Clock3,
  Code2,
  Plus,
  RefreshCw,
  Trophy,
  Users,
} from 'lucide-react';
import AppNav from '../components/AppNav';
import {
  Empty,
  ErrorBox,
  Loading,
  Stat,
  Status,
  dateTime,
} from '../components/ArenaUI';
import axiosClient from '../utils/axiosClient';
import { apiErrorMessage } from '../utils/apiErrorMessage';

export default function ContestsPage() {
  const { user } = useSelector((s) => s.auth);
  const [contests, setContests] = useState(null),
    [error, setError] = useState(''),
    [filter, setFilter] = useState('all');
  const load = useCallback(async () => {
    try {
      setContests((await axiosClient.get('/contests')).data);
      setError('');
    } catch (e) {
      setError(apiErrorMessage(e));
    }
  }, []);
  useEffect(() => {
    load();
    const timer = setInterval(load, 30000);
    return () => clearInterval(timer);
  }, [load]);
  const filtered = contests?.filter(
    (c) =>
      filter === 'all' ||
      (filter === 'registered' ? c.registered : c.status === filter),
  );
  return (
    <div className="arena-app">
      <AppNav />
      <main className="arena-main">
        <div className="arena-topline">
          <div>
            <p className="arena-kicker">Challenge your limits</p>
            <h1>Enter the arena.</h1>
            <p className="arena-muted">
              A little pressure. A lot of progress. Compete, learn, and climb
              the ranks.
            </p>
          </div>
          {user.role === 'admin' && (
            <Link to="/admin/contests/new" className="arena-button">
              <Plus size={18} />
              Create contest
            </Link>
          )}
        </div>
        <section className="arena-card profile-banner">
          <div className="arena-topline" style={{ margin: 0 }}>
            <div>
              <h2>Your next breakthrough is a challenge away.</h2>
              <p className="arena-muted">
                Register for an upcoming contest or join a live one. Results
                stay in your profile.
              </p>
            </div>
            <Trophy size={46} color="#c3a5ff" />
          </div>
        </section>
        {contests && (
          <div className="arena-stats">
            <Stat icon={Trophy} label="All contests" value={contests.length} />
            <Stat
              icon={Code2}
              label="Live now"
              value={contests.filter((c) => c.status === 'live').length}
              color="green"
            />
            <Stat
              icon={CalendarDays}
              label="Coming up"
              value={contests.filter((c) => c.status === 'upcoming').length}
              color="orange"
            />
            <Stat
              icon={Check}
              label="My registrations"
              value={contests.filter((c) => c.registered).length}
              color="blue"
            />
          </div>
        )}
        <div className="arena-tabs" aria-label="Filter contests">
          {['all', 'live', 'upcoming', 'ended', 'registered'].map((t) => (
            <button
              key={t}
              onClick={() => setFilter(t)}
              className={filter === t ? 'active' : ''}
            >
              {
                {
                  all: 'All contests',
                  live: 'Live',
                  upcoming: 'Upcoming',
                  ended: 'Past contests',
                  registered: 'My contests',
                }[t]
              }
            </button>
          ))}
        </div>
        {error && <ErrorBox message={error} retry={load} />}{' '}
        {!contests ? (
          !error && <Loading />
        ) : !filtered.length ? (
          <Empty title="No contests here yet">
            {filter === 'registered'
              ? 'Open a contest and register to save your place.'
              : user.role === 'admin'
                ? 'Create a contest and invite the community to compete.'
                : 'Check back soon for the next challenge.'}
          </Empty>
        ) : (
          <div className="arena-grid">
            {filtered.map((c) => (
              <article className="arena-card arena-contest-card" key={c._id}>
                <div className="contest-card-title">
                  <Trophy size={23} color="#b69bf7" />
                  <Status status={c.status} />
                </div>
                <Link to={`/contests/${c._id}`}>
                  <h2>{c.title}</h2>
                </Link>
                <p className="contest-card-description">{c.description}</p>
                <p className="arena-muted">
                  <CalendarDays
                    size={15}
                    style={{ display: 'inline', marginRight: 6 }}
                  />
                  {dateTime(c.startsAt)}
                </p>
                <div className="contest-card-meta">
                  <span>
                    <Clock3 size={15} />
                    {Math.round(
                      (new Date(c.endsAt) - new Date(c.startsAt)) / 60000,
                    )}{' '}
                    minutes
                  </span>
                  <span>
                    <Code2 size={15} />
                    {c.problemCount} problems
                  </span>
                  <span>
                    <Users size={15} />
                    {c.participantCount} registered
                  </span>
                </div>
                <div className="contest-card-footer">
                  <span className="arena-muted">
                    {c.resultsPublished
                      ? 'Final results published'
                      : c.registered
                        ? '✓ You’re registered'
                        : c.status === 'ended'
                          ? 'Results pending'
                          : 'Open registration'}
                  </span>
                  <Link
                    className="arena-button secondary"
                    to={`/contests/${c._id}`}
                  >
                    {c.status === 'ended'
                      ? 'View results'
                      : c.status === 'live'
                        ? 'Enter contest'
                        : 'View contest'}
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

function Countdown({ contest }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const offset =
    new Date(contest.serverTime).getTime() - (contest.receivedAt || Date.now());
  const target =
    contest.status === 'upcoming' ? contest.startsAt : contest.endsAt;
  const seconds = Math.max(
    0,
    Math.floor((new Date(target).getTime() - now - offset) / 1000),
  );
  return (
    <div>
      <p className="arena-muted">
        {contest.status === 'upcoming'
          ? 'Starts in'
          : contest.status === 'live'
            ? 'Time remaining'
            : 'Contest finished'}
      </p>
      {contest.status !== 'ended' && (
        <div className="arena-countdown">
          {String(Math.floor(seconds / 3600)).padStart(2, '0')}:
          {String(Math.floor(seconds / 60) % 60).padStart(2, '0')}:
          {String(seconds % 60).padStart(2, '0')}
        </div>
      )}
    </div>
  );
}

export function ContestDetail() {
  const { contestId } = useParams(),
    { user } = useSelector((s) => s.auth);
  const [contest, setContest] = useState(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [success, setSuccess] = useState('');
  const load = useCallback(async () => {
    try {
      const { data } = await axiosClient.get(`/contests/${contestId}`);
      setContest({ ...data, receivedAt: Date.now() });
    } catch (e) {
      setError(apiErrorMessage(e));
    }
  }, [contestId]);
  useEffect(() => {
    setContest(null);
    setError('');
    load();
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, [load]);
  async function action(type) {
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      if (type === 'withdraw')
        await axiosClient.delete(`/contests/${contestId}/register`);
      else if (type === 'publish')
        await axiosClient.post(`/contests/${contestId}/publish`);
      else await axiosClient.put(`/contests/${contestId}/register`);
      setSuccess(
        type === 'publish'
          ? 'Final results published for everyone.'
          : type === 'withdraw'
            ? 'Registration withdrawn.'
            : 'You’re registered. Good luck!',
      );
      await load();
    } catch (e) {
      setError(apiErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="arena-app">
      <AppNav />
      <main className="arena-main">
        <Link to="/contests" className="text-link">
          All contests
        </Link>
        {error && (
          <ErrorBox
            message={error}
            retry={() => {
              setError('');
              load();
            }}
          />
        )}{' '}
        {!contest ? (
          !error && <Loading />
        ) : (
          <>
            <section className="arena-card profile-banner space-top">
              <div className="arena-topline">
                <div>
                  <p className="arena-kicker">CodeArena contest</p>
                  <h1>{contest.title}</h1>
                  <div className="row-actions space-top">
                    <Status status={contest.status} />
                    {contest.registered && (
                      <span className="arena-badge accepted">✓ Registered</span>
                    )}
                    {contest.resultsPublished && (
                      <span className="arena-badge">Final results</span>
                    )}
                  </div>
                </div>
                <Countdown contest={contest} />
              </div>
              <div className="contest-card-meta">
                <span>
                  <CalendarDays size={16} />
                  Starts {dateTime(contest.startsAt)}
                </span>
                <span>
                  <Clock3 size={16} />
                  Ends {dateTime(contest.endsAt)}
                </span>
                <span>
                  <Code2 size={16} />
                  {contest.problemCount} problems
                </span>
                <span>
                  <Users size={16} />
                  {contest.participantCount} coders
                </span>
              </div>
              <div className="row-actions space-top">
                {user.role !== 'admin' &&
                  contest.status !== 'ended' &&
                  (!contest.registered ? (
                    <button
                      disabled={busy}
                      className="arena-button"
                      onClick={() => action('register')}
                    >
                      Register for contest
                    </button>
                  ) : contest.status === 'upcoming' ? (
                    <button
                      disabled={busy}
                      className="arena-button secondary"
                      onClick={() => action('withdraw')}
                    >
                      Withdraw registration
                    </button>
                  ) : (
                    <span className="arena-muted">
                      Choose a problem below to start competing.
                    </span>
                  ))}
                {user.role === 'admin' &&
                  contest.status === 'ended' &&
                  !contest.resultsPublished && (
                    <button
                      className="arena-button"
                      disabled={busy}
                      onClick={() => action('publish')}
                    >
                      Publish final results
                    </button>
                  )}
                <button onClick={load} className="arena-button secondary">
                  <RefreshCw size={15} />
                  Refresh standings
                </button>
              </div>
            </section>
            {success && (
              <p className="arena-success space-top" role="status">
                {success}
              </p>
            )}
            {contest.myResult && (
              <div className="arena-result-hero">
                <Trophy size={38} color="#c6a8ff" />
                <div>
                  <p className="arena-muted">
                    {contest.resultsPublished
                      ? 'Your final result'
                      : 'Your current standing'}
                  </p>
                  <strong>Rank #{contest.myResult.rank}</strong>
                  <p className="arena-muted">
                    {contest.myResult.solved} / {contest.problemCount} solved ·{' '}
                    {contest.myResult.penalty} penalty minutes
                  </p>
                </div>
              </div>
            )}
            <div className="arena-grid space-top">
              <section className="arena-card">
                <h2>About this contest</h2>
                <p className="arena-muted pre-wrap space-top">
                  {contest.description}
                </p>
              </section>
              <section className="arena-card">
                <h2>How scoring works</h2>
                <p className="arena-muted space-top">
                  Solve more problems to rank higher. Ties use the lowest total
                  penalty: minutes from the start to each first accepted solve,
                  plus 20 minutes per earlier incorrect attempt on that problem.
                  Equal scores share a rank.
                </p>
                <p className="arena-muted space-top">
                  Only submissions from this contest’s problem links, received
                  during the live window, count. Practice submissions do not
                  count. Problems come from the practice library. Times are
                  shown in your local timezone.
                </p>
              </section>
            </div>
            <section className="arena-card space-top">
              <div className="arena-card-head">
                <h2>Contest problems</h2>
                <span className="arena-muted">
                  {contest.problemCount} challenges
                </span>
              </div>
              {contest.status === 'upcoming' && user.role !== 'admin' ? (
                <Empty title="The challenge opens soon">
                  Problems will be revealed when the contest starts.
                </Empty>
              ) : (
                <div className="arena-table-wrap">
                  <table className="arena-table">
                    <thead>
                      <tr>
                        <th>Problem</th>
                        <th>Difficulty</th>
                        <th>Your progress</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {contest.problems.map((p, index) => {
                        const result = contest.myResult?.problems[p._id];
                        return (
                          <tr key={p._id}>
                            <td>
                              {String.fromCharCode(65 + index)} · {p.title}
                            </td>
                            <td>
                              <span className={`arena-badge ${p.difficulty}`}>
                                {p.difficulty}
                              </span>
                            </td>
                            <td>
                              {result?.solved
                                ? '✓ Accepted'
                                : result?.wrong
                                  ? `${result.wrong} incorrect attempts`
                                  : 'Not solved'}
                            </td>
                            <td>
                              {contest.status === 'live' &&
                              contest.registered ? (
                                <Link
                                  className="arena-button"
                                  to={`/problem/${p._id}?contest=${contestId}`}
                                >
                                  Solve problem
                                </Link>
                              ) : contest.status === 'ended' ? (
                                <Link
                                  className="text-link"
                                  to={`/problem/${p._id}`}
                                >
                                  Practice
                                </Link>
                              ) : (
                                <span className="arena-muted">
                                  {contest.status === 'upcoming'
                                    ? 'Opens at start'
                                    : user.role === 'admin'
                                      ? 'Admin preview'
                                      : 'Register to participate'}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
            <section className="arena-card space-top">
              <div className="arena-card-head">
                <div>
                  <h2>
                    {contest.resultsPublished
                      ? 'Final leaderboard'
                      : 'Live standings'}
                  </h2>
                  <p className="arena-muted">
                    {contest.resultsPublished
                      ? 'Published by the contest admin. Shared with all coders.'
                      : contest.status === 'ended'
                        ? 'Provisional results. Awaiting admin publication.'
                        : 'Refreshes every 15 seconds.'}
                  </p>
                </div>
                <Trophy size={23} color="#c5a5fb" />
              </div>
              {!contest.standings.length ? (
                <Empty
                  title={
                    contest.status === 'upcoming'
                      ? 'The leaderboard is warming up'
                      : 'No competitors yet'
                  }
                >
                  Standings appear once the contest starts and coders register.
                </Empty>
              ) : (
                <div className="arena-table-wrap">
                  <table className="arena-table">
                    <thead>
                      <tr>
                        <th>Rank</th>
                        <th>Coder</th>
                        <th>Solved</th>
                        <th>Penalty</th>
                        {contest.problems.map((p, i) => (
                          <th key={p._id} title={p.title}>
                            {String.fromCharCode(65 + i)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {contest.standings.map((row) => (
                        <tr
                          key={row.userId}
                          className={row.userId === user._id ? 'my-row' : ''}
                        >
                          <td>
                            <strong>#{row.rank}</strong>
                          </td>
                          <td>
                            <Link to={`/profile/${row.userId}`}>
                              {row.firstName} {row.lastName}
                              {row.userId === user._id ? ' (you)' : ''}
                            </Link>
                          </td>
                          <td>{row.solved}</td>
                          <td>{row.penalty} min</td>
                          {contest.problems.map((p) => (
                            <td key={p._id}>
                              {row.problems[p._id]?.solved ? (
                                <span className="arena-badge accepted">
                                  ✓ {row.problems[p._id].minutes}m
                                </span>
                              ) : row.problems[p._id]?.wrong ? (
                                <span className="arena-badge wrong">
                                  −{row.problems[p._id].wrong}
                                </span>
                              ) : (
                                '—'
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}

export function CreateContest() {
  const navigate = useNavigate();
  const [problems, setProblems] = useState(null),
    [selected, setSelected] = useState([]),
    [search, setSearch] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    startsAt: '',
    endsAt: '',
  });
  useEffect(() => {
    axiosClient
      .get('/problem/getAllProblem')
      .then((r) => setProblems(r.data))
      .catch((e) => setError(apiErrorMessage(e)));
  }, []);
  async function submit(e) {
    e.preventDefault();
    setError('');
    if (!selected.length) {
      setError('Choose at least one problem.');
      return;
    }
    setBusy(true);
    try {
      const { data } = await axiosClient.post('/contests', {
        ...form,
        startsAt: new Date(form.startsAt).toISOString(),
        endsAt: new Date(form.endsAt).toISOString(),
        problems: selected,
      });
      navigate(`/contests/${data._id}`);
    } catch (e) {
      setError(
        apiErrorMessage(
          e,
          'Unable to create contest. Check your dates and try again.',
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="arena-app">
      <AppNav />
      <main className="arena-main">
        <div className="arena-topline">
          <div>
            <p className="arena-kicker">Admin workspace</p>
            <h1>Create a contest</h1>
            <p className="arena-muted">
              Bring the community together for a new challenge.
            </p>
          </div>
          <Link to="/contests" className="arena-button secondary">
            Back to contests
          </Link>
        </div>
        <form onSubmit={submit} className="arena-card arena-form">
          {error && <ErrorBox message={error} />}
          <label className="arena-field">
            Contest title
            <input
              required
              minLength={3}
              maxLength={120}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Weekend Algorithm Sprint"
            />
          </label>
          <label className="arena-field">
            Description and rules
            <textarea
              required
              maxLength={5000}
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
              placeholder="Tell participants what to expect, who can join, and the contest rules…"
            />
          </label>
          <div className="arena-grid">
            {['startsAt', 'endsAt'].map((k) => (
              <label className="arena-field" key={k}>
                {k === 'startsAt' ? 'Starts at' : 'Ends at'}
                <input
                  required
                  type="datetime-local"
                  value={form[k]}
                  onChange={(e) => setForm({ ...form, [k]: e.target.value })}
                />
              </label>
            ))}
          </div>
          <p className="arena-muted">
            Dates use your local timezone. Choose a future start; the contest
            can run for up to seven days.
          </p>
          <h2 className="space-top">Choose problems · {selected.length}/20</h2>
          <p className="arena-muted">
            Selected problems stay in the practice library. They cannot be
            edited until the contest finishes.
          </p>
          <label className="arena-field space-top">
            Filter problems
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by title…"
            />
          </label>
          {!problems ? (
            !error && <Loading />
          ) : !problems.length ? (
            <Empty title="Add problems first">
              Create problems in the admin panel before scheduling a contest.
              <Link className="text-link" to="/admin/create">
                {' '}
                Create a problem
              </Link>
            </Empty>
          ) : (
            <div style={{ maxHeight: 360, overflowY: 'auto' }}>
              {problems
                .filter((p) =>
                  p.title.toLowerCase().includes(search.toLowerCase()),
                )
                .map((p) => (
                  <label key={p._id} className="arena-problem-pick">
                    <input
                      type="checkbox"
                      checked={selected.includes(p._id)}
                      disabled={
                        !selected.includes(p._id) && selected.length >= 20
                      }
                      onChange={(e) =>
                        setSelected(
                          e.target.checked
                            ? [...selected, p._id]
                            : selected.filter((id) => id !== p._id),
                        )
                      }
                    />
                    <span style={{ flex: 1 }}>{p.title}</span>
                    <span className={`arena-badge ${p.difficulty}`}>
                      {p.difficulty}
                    </span>
                  </label>
                ))}
            </div>
          )}
          <div className="arena-notice">
            Scoring is based on problems solved, with time and incorrect-attempt
            penalties breaking ties. After judging is complete, publish final
            results from the contest page.
          </div>
          <button
            disabled={busy || !problems?.length}
            className="arena-button"
            type="submit"
          >
            <Plus size={18} />
            {busy ? 'Creating…' : 'Create contest'}
          </button>
        </form>
      </main>
    </div>
  );
}
