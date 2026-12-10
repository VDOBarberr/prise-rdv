import { Link, NavLink } from "react-router-dom";
import { Icon } from "./ScreenUI";

const links = [
  ["/", "Accueil", "home"],
  ["/prestations", "Prestations", "list"],
  ["/reservation", "Réserver", "calendar"],
  ["/mes-rendez-vous", "Mes RDV", "users"],
  ["/infos", "Infos", "info"],
];

export default function Navbar() {
  return (
    <header className="app-top">
      <div className="inner app-top-inner">
        <Link className="app-brand" to="/"><img src="/images/vdo-app-180.png" alt="" width="36" height="36" />VDO Barber</Link>
        <nav className="app-nav" aria-label="Navigation principale">
          {links.map(([path, label, icon]) => (
            <NavLink key={path} to={path} end className={path === "/reservation" ? "app-reserve" : undefined}>
              <Icon name={icon} /><span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <Link className="btn app-pro-access" to="/admin">Espace pro</Link>
      </div>
    </header>
  );
}
