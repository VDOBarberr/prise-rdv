import { useEffect, useRef, useState } from "react";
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
  const menuButton = useRef(null);

  useEffect(() => {
    if (!expanded) return;
    function dismiss(event) {
      if (event.key !== "Escape") return;
      setOpenPath(null);
      menuButton.current?.focus();
    }
    window.addEventListener("keydown", dismiss);
    return () => window.removeEventListener("keydown", dismiss);
  }, [expanded]);

  return (
    <header className="studio-nav">
      <div className="studio-wrap studio-nav-inner">
        <Link className="studio-brand" to="/" onClick={() => setOpenPath(null)}>
          VDO<span>BARBER STUDIO</span>
        </Link>
        <button ref={menuButton} type="button" className="studio-menu" aria-expanded={expanded} aria-controls="studio-links"
          onClick={() => setOpenPath(expanded ? null : pathname)}>
          <span className="studio-menu-icon" aria-hidden="true"><i /><i /></span>
          {expanded ? "Fermer" : "Menu"}
        </button>
        {expanded && <div className="studio-menu-scrim" aria-hidden="true" onClick={() => setOpenPath(null)} />}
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
