import { Link } from "react-router-dom";

const shapes = {
  home: <path d="m3 10 9-7 9 7v10H3zM9 20v-6h6v6" />,
  list: <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M8 3v4m8-4v4M3 10h18m-12 5h6" /></>,
  photo: <><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8" cy="8" r="1.5" /><path d="m4 20 6-7 4 4 3-3 4 4" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5m0-8h.01" /></>,
  users: <><circle cx="10" cy="8" r="4" /><path d="M3 21v-2a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v2m1-16a4 4 0 0 1 0 7m1 2a5 5 0 0 1 3 5" /></>,
  chart: <path d="M4 4v16h16M8 16v-4m5 4V8m5 8v-6" />,
  more: <><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>,
  arrow: <path d="M5 12h14m-5-5 5 5-5 5" />,
  pin: <><path d="M19 10c0 5-7 10-7 10S5 15 5 10a7 7 0 1 1 14 0Z" /><circle cx="12" cy="10" r="2" /></>,
  phone: <path d="M8 3H5a2 2 0 0 0-2 2c0 8.8 7.2 16 16 16a2 2 0 0 0 2-2v-3l-5-2-2 2a12 12 0 0 1-6-6l2-2z" />,
};

export function Icon({ name }) {
  return <svg className="vdo-icon" viewBox="0 0 24 24" aria-hidden="true">{shapes[name]}</svg>;
}

export function ScreenLink({ to, icon, children }) {
  return <Link className="front-trail" to={to}><span><Icon name={icon} />{children}</span><Icon name="arrow" /></Link>;
}
