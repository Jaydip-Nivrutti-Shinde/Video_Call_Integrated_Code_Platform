import { RefreshCw } from 'lucide-react';
import { useRef } from 'react';
import useDialogFocus from '../utils/useDialogFocus';
export function Dialog({ children, onClose, label, labelledBy }) {
  const ref = useRef(null);
  useDialogFocus(ref, onClose);
  return (
    <section
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      aria-labelledby={labelledBy}
      className="arena-modal"
    >
      {children}
    </section>
  );
}
export const dateTime = (value) =>
  new Date(value).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
export function Empty({ title, children }) {
  return (
    <div className="arena-empty">
      <strong>{title}</strong>
      <p>{children}</p>
    </div>
  );
}
export function Loading() {
  return (
    <div role="status" className="arena-empty">
      <RefreshCw className="animate-spin" size={24} />
      <p>Loading your arena…</p>
    </div>
  );
}
export function ErrorBox({ message, retry }) {
  return (
    <div role="alert" className="arena-error">
      {message}
      {retry && <button onClick={retry}>Try again</button>}
    </div>
  );
}
export function Stat({ icon: Icon, label, value, detail, color = 'purple' }) {
  return (
    <article className={`arena-stat ${color}`}>
      <span className="stat-icon">
        <Icon size={20} />
      </span>
      <div>
        <span className="stat-label">{label}</span>
        <strong>{value}</strong>
        {detail && <small>{detail}</small>}
      </div>
    </article>
  );
}
export function Status({ status }) {
  return (
    <span className={`arena-badge ${status}`}>
      {{ upcoming: 'Upcoming', live: 'Live now', ended: 'Ended' }[status] ||
        status}
    </span>
  );
}
