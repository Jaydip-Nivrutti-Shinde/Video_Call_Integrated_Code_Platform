import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useSelector } from 'react-redux';
import { Search, Users } from 'lucide-react';
import AppNav from '../components/AppNav';
import { Empty, ErrorBox, Loading } from '../components/ArenaUI';
import axiosClient from '../utils/axiosClient';
import { apiErrorMessage } from '../utils/apiErrorMessage';
export default function CommunityPage() {
  const { user } = useSelector((s) => s.auth);
  const [search, setSearch] = useState(''),
    [users, setUsers] = useState(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState('');
  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const { data } = await axiosClient.get('/profiles', {
          params: { search },
        });
        if (active) {
          setUsers(data);
          setError('');
        }
      } catch (e) {
        if (active) setError(apiErrorMessage(e));
      }
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [search]);
  async function follow(u) {
    setBusy(u._id);
    setError('');
    try {
      await axiosClient[u.isFollowing ? 'delete' : 'put'](
        `/profiles/${u._id}/follow`,
      );
      setUsers((list) =>
        list.map((row) =>
          row._id === u._id ? { ...row, isFollowing: !u.isFollowing } : row,
        ),
      );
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
        <div className="arena-topline">
          <div>
            <p className="arena-kicker">Better together</p>
            <h1>Find your coding circle</h1>
            <p className="arena-muted">
              Explore profiles, follow fellow coders, and grow alongside the
              community.
            </p>
          </div>
          <Users size={40} color="#a28be7" />
        </div>
        <label className="arena-search">
          <Search size={19} />
          <input
            aria-label="Search coders"
            placeholder="Search coders by name…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        {error && <ErrorBox message={error} />}
        {!users ? (
          !error && <Loading />
        ) : !users.length ? (
          <Empty title="No coders found">Try a different name.</Empty>
        ) : (
          <>
            <div className="arena-grid space-top">
              {users.map((u) => (
                <article className="arena-card community-card" key={u._id}>
                  <Link to={`/profile/${u._id}`} className="arena-avatar">
                    {u.firstName[0].toUpperCase()}
                  </Link>
                  <div>
                    <Link to={`/profile/${u._id}`}>
                      <h2>
                        {u.firstName} {u.lastName}
                      </h2>
                    </Link>
                    <p>
                      {u.bio || u.location || 'Learning. Solving. Growing.'}
                    </p>
                    <Link className="text-link" to={`/profile/${u._id}`}>
                      View profile
                    </Link>
                  </div>
                  {u._id !== user._id && (
                    <button
                      disabled={!!busy}
                      className={`arena-button ${u.isFollowing ? 'secondary' : ''}`}
                      onClick={() => follow(u)}
                    >
                      {busy === u._id
                        ? 'Saving…'
                        : u.isFollowing
                          ? 'Unfollow'
                          : 'Follow'}
                    </button>
                  )}
                </article>
              ))}
            </div>
            {users.length === 60 && (
              <p className="arena-muted space-top">
                Showing up to 60 coders. Search by name to find someone
                specific.
              </p>
            )}
          </>
        )}
      </main>
    </div>
  );
}
