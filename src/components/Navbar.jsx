import { useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";

const links = [
  ["/", "Accueil"],
  ["/prestations", "Prestations"],
  ["/mes-rendez-vous", "Mes rendez-vous"],
  ["/admin", "Espace pro"],
];

export default function Navbar() {
  const { pathname } = useLocation();
  const [openPath, setOpenPath] = useState(null);
  const expanded = openPath === pathname;

  return (
    <header className="studio-nav">
      <div className="studio-wrap studio-nav-inner">
        <Link className="studio-brand" to="/" onClick={() => setOpenPath(null)}>
          VDO<span>BARBER STUDIO</span>
        </Link>
        <button type="button" className="studio-menu" aria-expanded={expanded} aria-controls="studio-links"
          onClick={() => setOpenPath(expanded ? null : pathname)}>
          {expanded ? "Fermer" : "Menu"}
        </button>
        <nav id="studio-links" aria-label="Navigation principale" className={expanded ? "is-open" : ""}>
          {links.map(([path, label]) => (
            <NavLink key={path} to={path} end onClick={() => setOpenPath(null)}>{label}</NavLink>
          ))}
        </nav>
        <Link className="studio-button nav-book" to="/reservation" onClick={() => setOpenPath(null)}>
          Réserver <span aria-hidden="true">↗</span>
        </Link>
      </div>
    </header>
  );
}
