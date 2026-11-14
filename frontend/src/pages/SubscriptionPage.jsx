import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Check, Crown, Search } from 'lucide-react';
import AppNav from '../components/AppNav';
import { ErrorBox, Loading, Empty, dateTime } from '../components/ArenaUI';
import axiosClient from '../utils/axiosClient';
import { apiErrorMessage } from '../utils/apiErrorMessage';
export default function SubscriptionPage() {
  const [plan, setPlan] = useState(null),
    [error, setError] = useState('');
  useEffect(() => {
    axiosClient
      .get('/subscriptions/me')
      .then((r) => setPlan(r.data))
      .catch((e) => setError(apiErrorMessage(e)));
  }, []);
  return (
    <div className="arena-app">
      <AppNav />
      <main className="arena-main">
        <p className="arena-kicker">Learn from every attempt</p>
        <h1>Your learning plan</h1>
        <p className="arena-muted">
          Practice is free. Pro adds reference solutions and video explanations.
        </p>
        {error && <ErrorBox message={error} />}{' '}
        {!plan ? (
          !error && <Loading />
        ) : (
          <>
            <div className="arena-grid space-top">
              <section className="arena-card">
                <h2>Arena Free</h2>
                <p className="arena-muted space-top">
                  A strong foundation for your next breakthrough.
                </p>
                {[
                  'Practice problems and code submissions',
                  'Contests and shared rankings',
                  'Profiles, community and activity graphs',
                  'All ten brain games and saved progress',
                ].map((text) => (
                  <p className="plan-feature" key={text}>
                    <Check size={17} />
                    {text}
                  </p>
                ))}
                <Link className="arena-button secondary space-top" to="/">
                  Keep practicing
                </Link>
              </section>
              <section className="arena-card profile-banner">
                <div className="arena-card-head">
                  <h2>
                    <Crown
                      size={22}
                      style={{ display: 'inline', marginRight: 8 }}
                    />
                    Arena Pro
                  </h2>
                  <span
                    className={`arena-badge ${plan.active ? 'accepted' : ''}`}
                  >
                    {plan.active ? 'Active' : 'Not active'}
                  </span>
                </div>
                {[
                  'Everything in Free',
                  'Reference solutions in supported languages',
                  'Video editorials for problems with videos',
                ].map((text) => (
                  <p key={text} className="plan-feature">
                    <Check size={17} />
                    {text}
                  </p>
                ))}
                <p className="arena-muted space-top">
                  {plan.active
                    ? plan.expiresAt
                      ? `Your access is active until ${dateTime(plan.expiresAt)}.`
                      : 'Pro learning resources are included with your administrator account.'
                    : 'Contact your platform administrator to activate or renew Pro access.'}
                </p>
                <p className="arena-muted space-top">
                  Subscriptions are activated by the platform admin. No online
                  payment is collected on this page.
                </p>
              </section>
            </div>
            <p className="arena-notice">
              Contest mode is an exam environment. Solutions, video editorials
              and AI are unavailable during your live contest, including for Pro
              members. Resources for scheduled contest problems stay locked
              until the contest ends.
            </p>
          </>
        )}
      </main>
    </div>
  );
}
export function AdminSubscriptions() {
  const [expiries, setExpiries] = useState({});
  const defaultExpiry = (user) => {
    const date = new Date(
      Math.max(
        Date.now(),
        new Date(user.subscription?.expiresAt || 0).getTime(),
      ) +
        30 * 86400000,
    );
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
  };
  const [search, setSearch] = useState(''),
    [users, setUsers] = useState(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(''),
    [message, setMessage] = useState('');
  const load = useCallback(async () => {
    try {
      setUsers(
        (await axiosClient.get('/subscriptions/users', { params: { search } }))
          .data,
      );
    } catch (e) {
      setError(apiErrorMessage(e));
    }
  }, [search]);
  useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [load]);
  async function change(user, revoke = false) {
    setBusy(user._id);
    setMessage('');
    setError('');
    try {
      await axiosClient.put(
        `/subscriptions/users/${user._id}`,
        revoke
          ? { revoke: true }
          : {
              expiresAt: new Date(
                expiries[user._id] || defaultExpiry(user),
              ).toISOString(),
            },
      );
      setMessage(
        revoke
          ? 'Pro access revoked. The user has been notified.'
          : 'Pro access updated. The user has been notified.',
      );
      await load();
    } catch (e) {
      setError(apiErrorMessage(e));
    } finally {
      setBusy('');
    }
  }
  return (
    <div className="arena-app">
      <AppNav />
      <main className="arena-main">
        <p className="arena-kicker">Admin workspace</p>
        <h1>Manage subscriptions</h1>
        <p className="arena-muted">
          Activate, extend or revoke Pro access. Every change is recorded in the
          subscription audit trail.
        </p>
        <label className="arena-search space-top">
          <Search size={18} />
          <input
            aria-label="Search subscription users"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Find a user by name or email…"
          />
        </label>
        {error && <ErrorBox message={error} />}{' '}
        {message && (
          <p role="status" className="arena-success space-top">
            {message}
          </p>
        )}
        {!users ? (
          !error && <Loading />
        ) : !users.length ? (
          <Empty title="No users found">
            Try another name or email address.
          </Empty>
        ) : (
          <section className="arena-card space-top">
            <div className="arena-table-wrap">
              <table className="arena-table">
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Plan</th>
                    <th>Expires</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((user) => (
                    <tr key={user._id}>
                      <td>
                        <strong>
                          {user.firstName} {user.lastName}
                        </strong>
                        <p className="arena-muted">{user.email}</p>
                      </td>
                      <td>
                        <span
                          className={`arena-badge ${user.active ? 'accepted' : ''}`}
                        >
                          {user.active ? 'Pro' : 'Free'}
                        </span>
                      </td>
                      <td>
                        {user.subscription?.expiresAt
                          ? dateTime(user.subscription.expiresAt)
                          : '—'}
                        <label className="arena-field space-top">
                          Set expiry
                          <input
                            type="datetime-local"
                            aria-label={`Expiry for ${user.firstName}`}
                            value={expiries[user._id] || defaultExpiry(user)}
                            onChange={(e) =>
                              setExpiries((dates) => ({
                                ...dates,
                                [user._id]: e.target.value,
                              }))
                            }
                          />
                          <small>Your local timezone</small>
                        </label>
                      </td>
                      <td>
                        <div className="row-actions">
                          <button
                            className="arena-button"
                            disabled={!!busy}
                            onClick={() => change(user)}
                          >
                            {user.active ? 'Update access' : 'Grant Pro'}
                          </button>
                          {user.active && (
                            <button
                              className="arena-button secondary"
                              disabled={!!busy}
                              onClick={() => change(user, true)}
                            >
                              Revoke access
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
