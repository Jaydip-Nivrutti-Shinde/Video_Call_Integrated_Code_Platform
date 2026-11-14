import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useSelector } from 'react-redux';
import {
  BookOpen,
  CheckCheck,
  CheckCircle2,
  Circle,
  Flame,
  Search,
  Target,
  Trophy,
} from 'lucide-react';
import AppNav from '../components/AppNav';
import { Empty, ErrorBox, Loading, Stat } from '../components/ArenaUI';
import axiosClient from '../utils/axiosClient';
import { apiErrorMessage } from '../utils/apiErrorMessage';

export default function HomePage() {
  const { user } = useSelector((s) => s.auth);
  const [problems, setProblems] = useState(null),
    [profile, setProfile] = useState(null),
    [error, setError] = useState('');
  const [filters, setFilters] = useState({
    difficulty: 'all',
    tag: 'all',
    status: 'all',
    search: '',
  });
  const load = useCallback(async () => {
    setError('');
    const results = await Promise.allSettled([
      axiosClient.get('/problem/getAllProblem'),
      axiosClient.get('/profiles/me'),
    ]);
    if (results[0].status === 'fulfilled') setProblems(results[0].value.data);
    if (results[1].status === 'fulfilled') setProfile(results[1].value.data);
    const failed = results.find((r) => r.status === 'rejected');
    if (failed)
      setError(
        apiErrorMessage(
          failed.reason,
          'Unable to load your practice dashboard.',
        ),
      );
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  const solved = new Set(profile?.stats.solvedProblems.map((p) => p._id) || []);
  const filtered = problems?.filter(
    (p) =>
      (filters.difficulty === 'all' || filters.difficulty === p.difficulty) &&
      (filters.tag === 'all' || filters.tag === p.tags) &&
      (filters.status === 'all' ||
        (filters.status === 'solved'
          ? solved.has(p._id)
          : !solved.has(p._id))) &&
      p.title.toLowerCase().includes(filters.search.toLowerCase()),
  );
  const next = problems?.find((p) => !solved.has(p._id));
  const set = (key, value) => setFilters((f) => ({ ...f, [key]: value }));
  return (
    <div className="arena-app">
      <AppNav />
      <main className="arena-main">
        <div className="arena-topline">
          <div>
            <p className="arena-kicker">Make progress, every day</p>
            <h1>Welcome back, {user?.firstName}.</h1>
            <p className="arena-muted">
              A new problem. A fresh perspective. Let’s build your next
              breakthrough.
            </p>
          </div>
          <Link to="/profile" className="arena-button secondary">
            View my progress
          </Link>
        </div>
        {error && <ErrorBox message={error} retry={load} />}
        <div className="arena-stats">
          <Stat
            icon={BookOpen}
            label="Practice library"
            value={problems?.length ?? '—'}
            detail="Problems to explore"
          />
          <Stat
            icon={CheckCheck}
            label="Problems solved"
            value={profile?.stats.solved ?? '—'}
            detail="Accepted solutions"
            color="green"
          />
          <Stat
            icon={Flame}
            label="Daily streak"
            value={profile ? `${profile.stats.currentStreak} days` : '—'}
            detail={
              profile
                ? `Best: ${profile.stats.longestStreak} days`
                : 'Keep your momentum'
            }
            color="orange"
          />
          <Stat
            icon={Target}
            label="Acceptance rate"
            value={profile ? `${profile.stats.acceptanceRate}%` : '—'}
            detail={
              profile
                ? `${profile.stats.totalSubmissions} submissions`
                : 'Your solving journey'
            }
            color="blue"
          />
        </div>
        <div className="arena-grid">
          <section className="arena-card profile-banner">
            <p className="arena-kicker">Your next challenge</p>
            <h2>
              {next?.title ||
                (problems?.length
                  ? 'You’ve solved the whole library!'
                  : 'Your practice journey starts here')}
            </h2>
            <p className="arena-muted space-top">
              {next
                ? `A ${next.difficulty} problem to keep you moving. Take your time, try an approach, and learn as you go.`
                : 'Explore the library below or put your skills to the test in a contest.'}
            </p>
            <div className="row-actions space-top">
              <Link
                to={next ? `/problem/${next._id}` : '/contests'}
                className="arena-button"
              >
                {next ? 'Start solving' : 'Explore contests'}
              </Link>
              <Link to="/profile" className="text-link">
                See your activity
              </Link>
            </div>
          </section>
          <section className="arena-card">
            <div className="arena-card-head">
              <h2>Find your competitive edge</h2>
              <Trophy size={24} color="#c2a2ff" />
            </div>
            <p className="arena-muted">
              Join timed contests, challenge fellow coders, and see where you
              stand. Your contest results become part of your story.
            </p>
            <div className="row-actions space-top">
              <Link to="/contests" className="arena-button secondary">
                Browse contests
              </Link>
              <Link to="/community" className="text-link">
                Meet the community
              </Link>
            </div>
          </section>
        </div>
        <section className="arena-card space-top">
          <div className="arena-card-head">
            <div>
              <h2>Problem library</h2>
              <p className="arena-muted">
                Build confidence, one solution at a time.
              </p>
            </div>
            <span className="arena-badge">
              {filtered?.length ?? 0} problems
            </span>
          </div>
          <div className="row-actions">
            <label className="arena-search" style={{ flex: 1, minWidth: 180 }}>
              <Search size={18} />
              <input
                placeholder="Search problems…"
                aria-label="Search problems"
                value={filters.search}
                onChange={(e) => set('search', e.target.value)}
              />
            </label>
            {[
              [
                'status',
                'Status',
                [
                  ['all', 'All statuses'],
                  ['solved', 'Solved'],
                  ['unsolved', 'Unsolved'],
                ],
              ],
              [
                'difficulty',
                'Difficulty',
                [
                  ['all', 'All difficulties'],
                  ['easy', 'Easy'],
                  ['medium', 'Medium'],
                  ['hard', 'Hard'],
                ],
              ],
              [
                'tag',
                'Topic',
                [
                  ['all', 'All topics'],
                  ['array', 'Arrays'],
                  ['linkedList', 'Linked lists'],
                  ['graph', 'Graphs'],
                  ['dp', 'Dynamic programming'],
                ],
              ],
            ].map(([key, label, options]) => (
              <label className="arena-field" key={key} style={{ margin: 0 }}>
                <span className="sr-only">{label}</span>
                <select
                  value={filters[key]}
                  onChange={(e) => set(key, e.target.value)}
                >
                  {options.map(([value, title]) => (
                    <option key={value} value={value}>
                      {title}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          {!problems ? (
            !error && <Loading />
          ) : !filtered.length ? (
            <Empty
              title={
                problems.length
                  ? 'No matching problems'
                  : 'The library is getting ready'
              }
            >
              {problems.length
                ? 'Try another search or reset your filters.'
                : user.role === 'admin'
                  ? 'Add a coding problem from the admin panel to get started.'
                  : 'New challenges will appear here when the admin adds them.'}
              {problems.length > 0 && (
                <button
                  className="text-link"
                  onClick={() =>
                    setFilters({
                      difficulty: 'all',
                      tag: 'all',
                      status: 'all',
                      search: '',
                    })
                  }
                >
                  Reset filters
                </button>
              )}
            </Empty>
          ) : (
            <div className="arena-table-wrap space-top">
              <table className="arena-table">
                <thead>
                  <tr>
                    <th>Status</th>
                    <th>Problem</th>
                    <th>Difficulty</th>
                    <th>Topic</th>
                    <th>Editorial</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((p) => (
                    <tr key={p._id}>
                      <td>
                        {solved.has(p._id) ? (
                          <CheckCircle2
                            size={18}
                            color="#67dbae"
                            aria-label="Solved"
                          />
                        ) : (
                          <Circle
                            size={17}
                            color="#5b6880"
                            aria-label="Unsolved"
                          />
                        )}
                      </td>
                      <td>
                        <Link to={`/problem/${p._id}`}>{p.title}</Link>
                      </td>
                      <td>
                        <span className={`arena-badge ${p.difficulty}`}>
                          {p.difficulty}
                        </span>
                      </td>
                      <td className="arena-muted">
                        {
                          {
                            array: 'Arrays',
                            linkedList: 'Linked lists',
                            graph: 'Graphs',
                            dp: 'Dynamic programming',
                          }[p.tags]
                        }
                      </td>
                      <td>
                        {p.hasVideo ? (
                          <Link className="text-link" to={`/problem/${p._id}`}>
                            Video available
                          </Link>
                        ) : (
                          <span className="arena-muted">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <footer className="arena-footer">
          Stay curious. Keep practicing. Make it count.
        </footer>
      </main>
    </div>
  );
}
