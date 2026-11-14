import { NavLink, useLocation } from 'react-router';
import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  Code2,
  LogOut,
  Shield,
  Trophy,
  Users,
  UserRound,
  Bell,
  Gamepad2,
  Settings,
  Crown,
} from 'lucide-react';
import axiosClient from '../utils/axiosClient';
import { logoutUser } from '../authSlice';
export default function AppNav() {
  const { user, exam } = useSelector((s) => s.auth);
  const location = useLocation();
  const [unread, setUnread] = useState(0);
  const inExam = exam && new Date(exam.endsAt) > new Date();
  useEffect(() => {
    if (inExam) return;
    let active = true;
    const refresh = async () => {
      try {
        const { data } = await axiosClient.get('/notifications');
        if (active) setUnread(data.unreadCount);
      } catch {
        /* The inbox has a retryable error view. */
      }
    };
    refresh();
    window.addEventListener('arena:notifications-changed', refresh);
    const timer = setInterval(refresh, 30000);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('arena:notifications-changed', refresh);
    };
  }, [location.pathname, inExam]);
  const dispatch = useDispatch();
  return (
    <header className="arena-nav">
      <div className="arena-nav-inner">
        <NavLink to="/" className="arena-brand">
          <span className="brand-symbol">
            <Code2 size={23} />
          </span>
          <span>
            Code<span>Arena</span>
          </span>
        </NavLink>
        <nav aria-label="Main navigation" className="arena-links">
          {inExam ? (
            <NavLink to={`/contests/${exam._id}`}>Contest workspace</NavLink>
          ) : (
            <>
              <NavLink to="/" end>
                Practice
              </NavLink>
              <NavLink to="/contests">
                <Trophy size={17} /> Contests
              </NavLink>
              <NavLink to="/community">
                <Users size={17} /> Community
              </NavLink>
              <NavLink to="/games">
                <Gamepad2 size={17} />
                Games
              </NavLink>
            </>
          )}
        </nav>
        <div className="arena-account">
          {inExam ? (
            <span className="arena-badge">Exam in progress</span>
          ) : (
            <>
              <NavLink
                to="/subscription"
                className="icon-button"
                aria-label="My subscription"
                title="My subscription"
              >
                <Crown size={19} />
              </NavLink>
              <NavLink
                to="/notifications"
                className="icon-button notification-bell"
                aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
                title="Notifications"
              >
                <Bell size={19} />
                {unread > 0 && (
                  <span className="notification-count">
                    {unread > 99 ? '99+' : unread}
                  </span>
                )}
              </NavLink>
              <NavLink
                to="/settings"
                className="icon-button"
                aria-label="Privacy settings"
                title="Privacy settings"
              >
                <Settings size={18} />
              </NavLink>
              {user?.role === 'admin' && (
                <NavLink
                  to="/admin"
                  className="icon-button"
                  aria-label="Admin panel"
                >
                  <Shield size={19} />
                </NavLink>
              )}
              <NavLink
                to="/profile"
                className="profile-link"
                aria-label="Open my profile"
              >
                <span className="arena-avatar small">
                  {user?.firstName?.[0]?.toUpperCase() || (
                    <UserRound size={18} />
                  )}
                </span>
                <span className="account-name">{user?.firstName}</span>
              </NavLink>
              <button
                className="icon-button"
                aria-label="Log out"
                title="Log out"
                onClick={() => dispatch(logoutUser())}
              >
                <LogOut size={18} />
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
