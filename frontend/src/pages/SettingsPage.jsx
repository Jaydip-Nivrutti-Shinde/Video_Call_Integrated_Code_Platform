import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Download, LockKeyhole, ShieldCheck } from 'lucide-react';
import AppNav from '../components/AppNav';
import { ErrorBox, Loading, Empty } from '../components/ArenaUI';
import axiosClient from '../utils/axiosClient';
import { apiErrorMessage } from '../utils/apiErrorMessage';
const controls = [
  [
    'discoverable',
    'Appear in community search',
    'Let other coders find your profile by name.',
  ],
  [
    'showActivity',
    'Share my coding activity',
    'Show your graphs, streaks, solved problems and contest history to people allowed to view your profile.',
  ],
  [
    'showConnections',
    'Show followers and following',
    'Allow profile visitors to see your connection lists and counts.',
  ],
  [
    'showLocation',
    'Show my location',
    'Your location stays hidden unless you turn this on.',
  ],
  [
    'notifyFollows',
    'New follower notifications',
    'Get an in-app notification when someone follows you.',
  ],
  [
    'notifyContests',
    'Contest announcements and results',
    'Hear about new contests and published final results.',
  ],
];
export default function SettingsPage() {
  const [data, setData] = useState(null),
    [error, setError] = useState(''),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    axiosClient
      .get('/account/settings')
      .then((r) => setData(r.data))
      .catch((e) => setError(apiErrorMessage(e)));
  }, []);
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const { data: result } = await axiosClient.patch(
        '/account/privacy',
        data.privacy,
      );
      setData((d) => ({ ...d, privacy: result.privacy }));
      setMessage('Your privacy preferences are saved.');
    } catch (e) {
      setError(apiErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function unblock(userId) {
    setBusy(true);
    try {
      await axiosClient.delete(`/account/blocks/${userId}`);
      setData((d) => ({
        ...d,
        blocks: d.blocks.filter((b) => b._id !== userId),
      }));
    } catch (e) {
      setError(apiErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function download() {
    setBusy(true);
    try {
      const { data: result } = await axiosClient.get('/account/export');
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(result, null, 2)], {
          type: 'application/json',
        }),
      );
      const a = document.createElement('a');
      a.href = url;
      a.download = 'codearena-data.json';
      a.click();
      URL.revokeObjectURL(url);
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
        <div className="arena-topline">
          <div>
            <p className="arena-kicker">Your account, your choices</p>
            <h1>Privacy & notifications</h1>
            <p className="arena-muted">
              Choose what you share and what you hear about.
            </p>
          </div>
          <ShieldCheck size={40} color="#ae98f3" />
        </div>
        {error && <ErrorBox message={error} />}{' '}
        {message && (
          <p className="arena-success" role="status">
            {message}
          </p>
        )}
        {!data ? (
          !error && <Loading />
        ) : (
          <div className="arena-stack">
            <form onSubmit={save} className="arena-card arena-form">
              <h2>
                <LockKeyhole
                  size={20}
                  style={{ display: 'inline', marginRight: 8 }}
                />
                Profile visibility
              </h2>
              <label className="arena-field space-top">
                Who can view my profile?
                <select
                  value={data.privacy.visibility}
                  onChange={(e) =>
                    setData({
                      ...data,
                      privacy: { ...data.privacy, visibility: e.target.value },
                    })
                  }
                >
                  <option value="public">All signed-in coders</option>
                  <option value="followers">My followers</option>
                  <option value="private">Only me</option>
                </select>
                <small>
                  Your name and profile icon can still identify you. Email and
                  age are never shared with other users.
                </small>
              </label>
              {controls.map(([key, label, detail]) => (
                <label className="settings-toggle" key={key}>
                  <div>
                    <strong>{label}</strong>
                    <p>{detail}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={data.privacy[key]}
                    onChange={(e) =>
                      setData({
                        ...data,
                        privacy: { ...data.privacy, [key]: e.target.checked },
                      })
                    }
                  />
                </label>
              ))}
              <p className="arena-notice">
                Contest display names and ranks remain visible on shared
                leaderboards. Your game history stays private to your account.
              </p>
              <button className="arena-button" disabled={busy}>
                {busy ? 'Saving…' : 'Save preferences'}
              </button>
            </form>
            <section className="arena-card arena-form">
              <h2>Blocked accounts</h2>
              <p className="arena-muted">
                Blocking removes follows in both directions and prevents profile
                access. You can unblock at any time.
              </p>
              {!data.blocks.length ? (
                <Empty title="No blocked accounts">
                  You can block a coder from their profile.
                </Empty>
              ) : (
                data.blocks.map((user) => (
                  <div key={user._id} className="settings-toggle">
                    <span>
                      {user.firstName} {user.lastName}
                    </span>
                    <button
                      className="arena-button secondary"
                      disabled={busy}
                      onClick={() => unblock(user._id)}
                    >
                      Unblock
                    </button>
                  </div>
                ))
              )}
            </section>
            <section className="arena-card arena-form">
              <h2>Your data</h2>
              <p className="arena-muted space-top">
                Download your profile, submissions, contest registrations,
                following list and game results as JSON.
              </p>
              <div className="row-actions space-top">
                <button
                  className="arena-button secondary"
                  disabled={busy}
                  onClick={download}
                >
                  <Download size={16} />
                  Download my data
                </button>
                <Link to="/profile" className="text-link">
                  Back to my profile
                </Link>
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
