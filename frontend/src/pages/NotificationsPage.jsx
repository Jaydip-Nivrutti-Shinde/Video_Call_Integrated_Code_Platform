import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { Bell, CheckCheck } from 'lucide-react';
import AppNav from '../components/AppNav';
import { Empty, ErrorBox, Loading, dateTime } from '../components/ArenaUI';
import axiosClient from '../utils/axiosClient';
import { apiErrorMessage } from '../utils/apiErrorMessage';
export default function NotificationsPage() {
  const navigate = useNavigate();
  const [feed, setFeed] = useState(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try {
      setFeed((await axiosClient.get('/notifications')).data);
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
  async function open(item) {
    setBusy(true);
    try {
      await axiosClient.put(`/notifications/${item._id}/read`);
      window.dispatchEvent(new Event('arena:notifications-changed'));
      navigate(item.href);
    } catch (e) {
      setError(apiErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function readAll() {
    setBusy(true);
    try {
      await axiosClient.put('/notifications/read-all');
      await load();
      window.dispatchEvent(new Event('arena:notifications-changed'));
    } catch (e) {
      setError(apiErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function more() {
    setBusy(true);
    try {
      const { data } = await axiosClient.get('/notifications', {
        params: { before: feed.nextCursor },
      });
      setFeed((f) => ({ ...data, items: [...f.items, ...data.items] }));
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
            <p className="arena-kicker">Stay in the loop</p>
            <h1>Your notifications</h1>
            <p className="arena-muted">
              Followers, upcoming challenges, and your latest account updates.
            </p>
          </div>
          <button
            disabled={busy || !feed?.unreadCount}
            className="arena-button secondary"
            onClick={readAll}
          >
            <CheckCheck size={17} />
            Mark all as read
          </button>
        </div>
        {error && <ErrorBox message={error} retry={load} />}{' '}
        {!feed ? (
          !error && <Loading />
        ) : !feed.items.length ? (
          <Empty title="You’re all caught up">
            Your notifications will appear here.
          </Empty>
        ) : (
          <section className="arena-card">
            <div className="arena-card-head">
              <h2>Inbox</h2>
              <span className="arena-badge">{feed.unreadCount} unread</span>
            </div>
            {feed.items.map((item) => (
              <button
                key={item._id}
                onClick={() => open(item)}
                disabled={busy}
                className={`notification-item ${item.read ? '' : 'unread'}`}
              >
                <span className="notification-symbol">
                  <Bell size={19} />
                </span>
                <span>
                  <strong>{item.title}</strong>
                  <span className="notification-message">{item.message}</span>
                  <small>{dateTime(item.createdAt)}</small>
                </span>
                {!item.read && (
                  <span className="unread-marker" aria-label="Unread" />
                )}
              </button>
            ))}
            {feed.nextCursor && (
              <button
                className="arena-button secondary space-top"
                disabled={busy}
                onClick={more}
              >
                Load older notifications
              </button>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
