import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { useDispatch } from 'react-redux';
import {
  Award,
  CalendarDays,
  CheckCheck,
  Flame,
  Github,
  Globe,
  MapPin,
  Pencil,
  Target,
  Trophy,
  X,
} from 'lucide-react';
import AppNav from '../components/AppNav';
import {
  Empty,
  Dialog,
  ErrorBox,
  Loading,
  Stat,
  dateTime,
} from '../components/ArenaUI';
import axiosClient from '../utils/axiosClient';
import { apiErrorMessage } from '../utils/apiErrorMessage';
import { updateAuthProfile } from '../authSlice';

function Activity({ stats }) {
  const calendarRef = useRef(null);
  useEffect(() => {
    if (calendarRef.current)
      calendarRef.current.scrollLeft = calendarRef.current.scrollWidth;
  }, [stats.today]);
  const map = new Map(stats.activity.map((d) => [d.date, d]));
  const today = new Date(`${stats.today}T00:00:00Z`);
  const start = new Date(today);
  start.setUTCDate(start.getUTCDate() - 364 - today.getUTCDay());
  const cells = [];
  for (
    let day = new Date(start);
    day <= today;
    day.setUTCDate(day.getUTCDate() + 1)
  ) {
    const key = day.toISOString().slice(0, 10),
      count = map.get(key)?.accepted || 0;
    cells.push(
      <div
        key={key}
        className="heatmap-cell"
        data-level={Math.min(count, 4)}
        title={`${key}: ${count} accepted, ${map.get(key)?.submissions || 0} total submissions`}
        role="img"
        aria-label={`${key}: ${count} accepted submissions`}
      />,
    );
  }
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(today);
    d.setUTCMonth(d.getUTCMonth() - 5 + i, 1);
    const key = d.toISOString().slice(0, 7);
    return {
      label: d.toLocaleDateString(undefined, {
        month: 'short',
        timeZone: 'UTC',
      }),
      count: stats.activity
        .filter((a) => a.date.startsWith(key))
        .reduce((sum, a) => sum + a.accepted, 0),
    };
  });
  const max = Math.max(...months.map((m) => m.count), 1);
  return (
    <>
      <section className="arena-card">
        <div className="arena-card-head">
          <div>
            <h2>Consistency, one day at a time</h2>
            <p className="arena-muted">
              Accepted submissions · {stats.timezone}
            </p>
          </div>
          <CalendarDays size={20} color="#b3a0ff" />
        </div>
        <div className="heatmap-labels">
          <span>
            {start.toLocaleDateString(undefined, {
              month: 'short',
              year: 'numeric',
              timeZone: 'UTC',
            })}
          </span>
          <span>Today · {stats.today}</span>
        </div>
        <div
          className="heatmap-scroll"
          ref={calendarRef}
          tabIndex={0}
          aria-label="Activity calendar. Scroll horizontally to explore earlier dates."
        >
          <div className="heatmap">{cells}</div>
        </div>
        <div className="heatmap-legend">
          Less{' '}
          {[0, 1, 2, 3, 4].map((n) => (
            <i
              key={n}
              style={{
                background: [
                  '#222e40',
                  '#3f3868',
                  '#6e59a6',
                  '#9b7fe1',
                  '#c2a6ff',
                ][n],
              }}
            />
          ))}{' '}
          More
        </div>
        <p className="arena-muted space-top">
          {stats.activeDays} active days overall · Solve at least one problem
          each day to keep your streak alive.
        </p>
      </section>
      <div className="arena-grid">
        <section className="arena-card">
          <div className="arena-card-head">
            <h2>Monthly momentum</h2>
            <span className="arena-muted">Accepted</span>
          </div>
          <div
            className="activity-chart"
            role="img"
            aria-label={`Monthly accepted submissions: ${months.map((m) => `${m.label} ${m.count}`).join(', ')}`}
          >
            {months.map((m) => (
              <div className="activity-bar-wrap" key={m.label}>
                <span>{m.count}</span>
                <div
                  className="activity-bar"
                  style={{ height: `${(m.count / max) * 90}px` }}
                />
                <span>{m.label}</span>
              </div>
            ))}
          </div>
        </section>
        <section className="arena-card">
          <h2>Difficulty breakdown</h2>
          {stats.difficulty.map((d) => (
            <div className="arena-chart-row" key={d.name}>
              <div className="arena-chart-label">
                <span>{d.name}</span>
                <span className="arena-muted">
                  {d.solved} / {d.total}
                </span>
              </div>
              <div
                className={`arena-progress ${d.name}`}
                role="progressbar"
                aria-label={`${d.name} problems solved`}
                aria-valuenow={d.solved}
                aria-valuemin={0}
                aria-valuemax={d.total || 1}
              >
                <span
                  style={{
                    width: `${d.total ? (d.solved / d.total) * 100 : 0}%`,
                  }}
                />
              </div>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}

function EditProfile({ user, onClose, onSaved }) {
  const [form, setForm] = useState(
    Object.fromEntries(
      [
        'firstName',
        'lastName',
        'bio',
        'location',
        'website',
        'github',
        'timezone',
      ].map((k) => [k, user[k] || '']),
    ),
  );
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { data } = await axiosClient.patch('/profiles/me', form);
      onSaved(data);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div
      className="arena-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <Dialog labelledBy="edit-profile-title" onClose={onClose}>
        <div className="arena-card-head">
          <h2 id="edit-profile-title">Make it your profile</h2>
          <button
            className="icon-button"
            onClick={onClose}
            aria-label="Close edit profile"
          >
            <X />
          </button>
        </div>
        <form onSubmit={save}>
          {error && <ErrorBox message={error} />}
          <div className="arena-grid">
            {['firstName', 'lastName'].map((key, i) => (
              <label className="arena-field" key={key}>
                {i ? 'Last name' : 'First name'}
                <input
                  autoFocus={!i}
                  required={!i}
                  minLength={3}
                  maxLength={20}
                  value={form[key]}
                  onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                />
              </label>
            ))}
          </div>
          <label className="arena-field">
            About you
            <textarea
              value={form.bio}
              maxLength={500}
              onChange={(e) => setForm({ ...form, bio: e.target.value })}
              placeholder="What are you learning or building?"
            />
            <small>{form.bio.length}/500 characters</small>
          </label>
          {['location', 'website', 'github', 'timezone'].map((key) => (
            <label className="arena-field" key={key}>
              {
                {
                  location: 'Location',
                  website: 'Website',
                  github: 'GitHub URL',
                  timezone: 'Timezone for your streak',
                }[key]
              }
              <input
                maxLength={key === 'location' ? 100 : 200}
                type={['website', 'github'].includes(key) ? 'url' : 'text'}
                value={form[key]}
                placeholder={
                  key === 'timezone'
                    ? 'Asia/Kolkata'
                    : key === 'location'
                      ? 'City, country'
                      : 'https://…'
                }
                onChange={(e) => setForm({ ...form, [key]: e.target.value })}
              />
            </label>
          ))}
          <div className="row-actions">
            <button className="arena-button" disabled={busy}>
              {busy ? 'Saving…' : 'Save profile'}
            </button>
            <button
              type="button"
              className="arena-button secondary"
              onClick={onClose}
            >
              Cancel
            </button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}

export default function ProfilePage() {
  const { userId } = useParams();
  const dispatch = useDispatch();
  const [data, setData] = useState(null),
    [error, setError] = useState(''),
    [tab, setTab] = useState('overview');
  const [edit, setEdit] = useState(false),
    [busy, setBusy] = useState(false),
    [connections, setConnections] = useState(null),
    [connectionType, setConnectionType] = useState(''),
    [success, setSuccess] = useState('');
  const load = useCallback(async () => {
    setError('');
    try {
      setData((await axiosClient.get(`/profiles/${userId || 'me'}`)).data);
    } catch (e) {
      setError(apiErrorMessage(e));
    }
  }, [userId]);
  useEffect(() => {
    setData(null);
    setConnections(null);
    setConnectionType('');
    setTab('overview');
    setSuccess('');
    load();
  }, [load]);
  async function follow() {
    setBusy(true);
    setError('');
    try {
      await axiosClient[data.isFollowing ? 'delete' : 'put'](
        `/profiles/${data.user._id}/follow`,
      );
      await load();
    } catch (e) {
      setError(apiErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function showConnections(type) {
    setConnectionType(type);
    setConnections(null);
    try {
      setConnections(
        (
          await axiosClient.get(
            `/profiles/${data.user._id}/connections?type=${type}`,
          )
        ).data,
      );
    } catch (e) {
      setConnectionType('');
      setError(apiErrorMessage(e));
    }
  }
  const stats = data?.stats;
  return (
    <div className="arena-app">
      <AppNav />
      <main className="arena-main">
        {error && <ErrorBox message={error} retry={load} />}{' '}
        {!data ? (
          !error && <Loading />
        ) : (
          <>
            {success && (
              <p className="arena-success" role="status">
                {success}
              </p>
            )}
            <div className="arena-topline">
              <div>
                <p className="arena-kicker">Your journey, in focus</p>
                <h1>{data.own ? 'My profile' : 'Coder profile'}</h1>
              </div>
              <Link className="arena-button secondary" to="/community">
                Explore community
              </Link>
            </div>
            <div className="arena-profile-layout">
              <aside className="arena-stack">
                <section className="arena-card profile-summary">
                  <div className="arena-avatar">
                    {data.user.firstName[0].toUpperCase()}
                  </div>
                  <h1>
                    {data.user.firstName} {data.user.lastName}
                  </h1>
                  <span className="arena-badge">
                    {data.user.role === 'admin'
                      ? 'Arena admin'
                      : (stats?.solved || 0) >= 100
                        ? 'Problem solver'
                        : 'Arena coder'}
                  </span>
                  <p className="arena-muted pre-wrap">
                    {data.user.bio ||
                      (data.own
                        ? 'Tell the community a little about yourself. Edit your profile to get started.'
                        : 'Building skills, one problem at a time.')}
                  </p>
                  {data.user.location && (
                    <p className="profile-detail">
                      <MapPin size={16} />
                      {data.user.location}
                    </p>
                  )}
                  {data.own && (
                    <p className="profile-detail">{data.user.email}</p>
                  )}
                  {data.user.createdAt && (
                    <p className="profile-detail">
                      <CalendarDays size={16} />
                      Joined{' '}
                      {new Date(data.user.createdAt).toLocaleDateString(
                        undefined,
                        { month: 'long', year: 'numeric' },
                      )}
                    </p>
                  )}
                  {['website', 'github'].map(
                    (key) =>
                      data.user[key] && (
                        <a
                          className="profile-detail"
                          href={data.user[key]}
                          key={key}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {key === 'github' ? (
                            <Github size={16} />
                          ) : (
                            <Globe size={16} />
                          )}{' '}
                          {key === 'github' ? 'GitHub' : 'Personal website'}
                        </a>
                      ),
                  )}
                  {data.followers != null && (
                    <div className="profile-social">
                      <button onClick={() => showConnections('followers')}>
                        <strong>{data.followers}</strong>Followers
                      </button>
                      <button onClick={() => showConnections('following')}>
                        <strong>{data.following}</strong>Following
                      </button>
                    </div>
                  )}
                  {data.own ? (
                    <button
                      className="arena-button secondary full-width"
                      onClick={() => setEdit(true)}
                    >
                      <Pencil size={15} />
                      Edit profile
                    </button>
                  ) : (
                    <button
                      className={`arena-button full-width ${data.isFollowing ? 'secondary' : ''}`}
                      disabled={busy}
                      onClick={follow}
                    >
                      {data.isFollowing ? 'Unfollow' : 'Follow coder'}
                    </button>
                  )}
                  {data.own && (
                    <div className="row-actions space-top">
                      <Link className="text-link" to="/settings">
                        Privacy & notifications
                      </Link>
                      <Link className="text-link" to="/subscription">
                        My subscription
                      </Link>
                    </div>
                  )}
                  {!data.own && (
                    <button
                      className="text-link space-top"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await axiosClient.put(
                            `/account/blocks/${data.user._id}`,
                          );
                          setData(null);
                          setError(
                            'User blocked. Manage blocked accounts in Privacy settings.',
                          );
                        } catch (e) {
                          setError(apiErrorMessage(e));
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      Block this coder
                    </button>
                  )}
                </section>
                {stats && (
                  <section className="arena-card">
                    <h2>Skills in progress</h2>
                    {stats.topics.length ? (
                      stats.topics.map((t) => (
                        <div className="arena-chart-row" key={t.name}>
                          <div className="arena-chart-label">
                            <span>
                              {t.name === 'dp'
                                ? 'Dynamic programming'
                                : t.name === 'linkedList'
                                  ? 'Linked lists'
                                  : t.name}
                            </span>
                            <span>{t.solved}</span>
                          </div>
                          <div className="arena-progress">
                            <span
                              style={{
                                width: `${t.total ? (t.solved / t.total) * 100 : 0}%`,
                              }}
                            />
                          </div>
                        </div>
                      ))
                    ) : (
                      <p className="arena-muted space-top">
                        Topics appear when problems are added.
                      </p>
                    )}
                    <h3 className="space-top">Languages used</h3>
                    <div className="row-actions space-top">
                      {stats.languages.length ? (
                        stats.languages.map((l) => (
                          <span className="arena-badge" key={l.name}>
                            {l.name} · {l.count}
                          </span>
                        ))
                      ) : (
                        <span className="arena-muted">
                          Submit a solution to get started.
                        </span>
                      )}
                    </div>
                  </section>
                )}
              </aside>
              {stats ? (
                <div>
                  <section className="arena-card profile-banner">
                    <p className="arena-kicker">Keep showing up</p>
                    <h2>
                      {stats.currentStreak
                        ? `You're on a ${stats.currentStreak} day streak.`
                        : 'Your next chapter starts with one solve.'}
                    </h2>
                    <p className="arena-muted">
                      {stats.currentStreak
                        ? 'Small wins add up. Keep the momentum going today.'
                        : 'Practice a problem, learn something new, and build your rhythm.'}
                    </p>
                  </section>
                  <div className="arena-stats">
                    <Stat
                      icon={CheckCheck}
                      label="Problems solved"
                      value={stats.solved}
                      detail={`of ${stats.totalProblems} available`}
                      color="green"
                    />
                    <Stat
                      icon={Flame}
                      label="Current streak"
                      value={`${stats.currentStreak}d`}
                      detail={`Best: ${stats.longestStreak} days`}
                      color="orange"
                    />
                    <Stat
                      icon={Target}
                      label="Acceptance"
                      value={`${stats.acceptanceRate}%`}
                      detail={`${stats.totalSubmissions} submissions`}
                      color="blue"
                    />
                    <Stat
                      icon={Trophy}
                      label="Contests joined"
                      value={data.contests.length}
                      detail={`${data.contests.filter((c) => c.resultsPublished).length} results published`}
                    />
                  </div>
                  <div
                    className="arena-tabs"
                    role="tablist"
                    aria-label="Profile sections"
                  >
                    {['overview', 'solved', 'submissions', 'contests'].map(
                      (t) => (
                        <button
                          role="tab"
                          aria-selected={tab === t}
                          className={tab === t ? 'active' : ''}
                          key={t}
                          onClick={() => setTab(t)}
                        >
                          {
                            {
                              overview: 'Overview',
                              solved: 'Solved problems',
                              submissions: 'Recent activity',
                              contests: 'Contest history',
                            }[t]
                          }
                        </button>
                      ),
                    )}
                  </div>
                  <div className="arena-stack">
                    {tab === 'overview' && (
                      <>
                        <Activity stats={stats} />
                        <section className="arena-card">
                          <div className="arena-card-head">
                            <h2>Milestones</h2>
                            <Award color="#b6a0fb" size={21} />
                          </div>
                          <div className="arena-checklist">
                            {[
                              [1, 'First solve', stats.solved],
                              [10, '10 problems', stats.solved],
                              [50, '50 problems', stats.solved],
                              [7, '7 day streak', stats.longestStreak],
                              [1, 'First contest', data.contests.length],
                            ].map(([goal, label, count]) => (
                              <span
                                key={label}
                                title={
                                  count >= goal
                                    ? 'Achieved'
                                    : `${count} / ${goal}`
                                }
                                className={`arena-achievement ${count >= goal ? '' : 'locked'}`}
                              >
                                <Award size={17} />
                                {label}
                                {count >= goal ? ' ✓' : ''}
                              </span>
                            ))}
                          </div>
                        </section>
                      </>
                    )}
                    {tab === 'solved' && (
                      <section className="arena-card">
                        <h2>Solved problems · {stats.solved}</h2>
                        {!stats.solved ? (
                          <Empty title="Your first solve is waiting">
                            Pick a problem from the practice library and submit
                            an accepted solution.
                            <Link className="text-link" to="/">
                              {' '}
                              Explore problems
                            </Link>
                          </Empty>
                        ) : (
                          <div className="arena-table-wrap">
                            <table className="arena-table">
                              <thead>
                                <tr>
                                  <th>Problem</th>
                                  <th>Difficulty</th>
                                  <th>Topic</th>
                                </tr>
                              </thead>
                              <tbody>
                                {stats.solvedProblems.map((p) => (
                                  <tr key={p._id}>
                                    <td>
                                      <Link to={`/problem/${p._id}`}>
                                        {p.title}
                                      </Link>
                                    </td>
                                    <td>
                                      <span
                                        className={`arena-badge ${p.difficulty}`}
                                      >
                                        {p.difficulty}
                                      </span>
                                    </td>
                                    <td>{p.tags}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </section>
                    )}
                    {tab === 'submissions' && (
                      <section className="arena-card">
                        <h2>Recent submissions</h2>
                        {!data.recentSubmissions.length ? (
                          <Empty title="A fresh start">
                            Your latest 15 submissions will appear here.
                          </Empty>
                        ) : (
                          <div className="arena-table-wrap">
                            <table className="arena-table">
                              <thead>
                                <tr>
                                  <th>Problem</th>
                                  <th>Result</th>
                                  <th>Language</th>
                                  <th>Submitted</th>
                                </tr>
                              </thead>
                              <tbody>
                                {data.recentSubmissions.map((s) => (
                                  <tr key={s._id}>
                                    <td>
                                      {s.problem ? (
                                        <Link to={`/problem/${s.problemId}`}>
                                          {s.problem.title}
                                        </Link>
                                      ) : (
                                        'Removed problem'
                                      )}
                                    </td>
                                    <td>
                                      <span
                                        className={`arena-badge ${s.status}`}
                                      >
                                        {s.status}
                                      </span>
                                    </td>
                                    <td>{s.language}</td>
                                    <td>{dateTime(s.createdAt)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </section>
                    )}
                    {tab === 'contests' && (
                      <section className="arena-card">
                        <h2>Contest journey</h2>
                        {!data.contests.length ? (
                          <Empty title="Step into the arena">
                            Join a contest, test your skills, and find your
                            place on the leaderboard.
                            <Link className="text-link" to="/contests">
                              {' '}
                              Browse contests
                            </Link>
                          </Empty>
                        ) : (
                          <div className="arena-table-wrap">
                            <table className="arena-table">
                              <thead>
                                <tr>
                                  <th>Contest</th>
                                  <th>Date</th>
                                  <th>Rank</th>
                                  <th>Solved</th>
                                </tr>
                              </thead>
                              <tbody>
                                {data.contests.map((c) => (
                                  <tr key={c._id}>
                                    <td>
                                      <Link to={`/contests/${c._id}`}>
                                        {c.title}
                                      </Link>
                                    </td>
                                    <td>
                                      {new Date(
                                        c.startsAt,
                                      ).toLocaleDateString()}
                                    </td>
                                    <td>
                                      {c.result
                                        ? `#${c.result.rank}`
                                        : c.resultsPublished
                                          ? '—'
                                          : 'Awaiting results'}
                                    </td>
                                    <td>{c.result?.solved ?? '—'}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </section>
                    )}
                  </div>
                </div>
              ) : (
                <section className="arena-card">
                  <Empty
                    title={
                      data.restricted
                        ? 'This profile is private'
                        : 'Activity is private'
                    }
                  >
                    This coder controls which details they share with the
                    community.
                  </Empty>
                </section>
              )}
            </div>
            {edit && (
              <EditProfile
                user={data.user}
                onClose={() => setEdit(false)}
                onSaved={(user) => {
                  dispatch(updateAuthProfile(user));
                  setEdit(false);
                  setSuccess('Profile updated successfully.');
                  load();
                }}
              />
            )}
            {connectionType && (
              <div
                className="arena-modal-backdrop"
                onClick={(e) => {
                  if (e.target === e.currentTarget) setConnectionType('');
                }}
              >
                <Dialog
                  label={connectionType}
                  onClose={() => setConnectionType('')}
                >
                  <div className="arena-card-head">
                    <h2 style={{ textTransform: 'capitalize' }}>
                      {connectionType}
                    </h2>
                    <button
                      aria-label="Close connections"
                      className="icon-button"
                      onClick={() => setConnectionType('')}
                    >
                      <X />
                    </button>
                  </div>
                  {connections === null ? (
                    <Loading />
                  ) : !connections.length ? (
                    <Empty title="No connections yet">
                      Discover coders in the community.
                    </Empty>
                  ) : (
                    connections.map((u) => (
                      <Link
                        key={u._id}
                        to={`/profile/${u._id}`}
                        onClick={() => setConnectionType('')}
                        className="community-card space-top"
                      >
                        <span className="arena-avatar small">
                          {u.firstName[0]}
                        </span>
                        <span>
                          {u.firstName} {u.lastName}
                        </span>
                      </Link>
                    ))
                  )}
                  {connections?.length === 100 && (
                    <p className="arena-muted space-top">
                      Showing the 100 most recent connections.
                    </p>
                  )}
                </Dialog>
              </div>
            )}
            <footer className="arena-footer">
              Built through practice. Measured by progress.
            </footer>
          </>
        )}
      </main>
    </div>
  );
}
