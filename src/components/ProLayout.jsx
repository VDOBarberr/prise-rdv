import { Suspense } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import ProtectedRoute from "./ProtectedRoute";
import RouteLoading from "./RouteLoading";
import { Icon } from "./ScreenUI";
import "../pro-app.css";

const links = [
  ["/admin", "Accueil", "home"],
  ["/admin/agenda", "Agenda", "calendar"],
  ["/admin/clients", "Clients", "users"],
  ["/admin/chiffre-affaires", "Statistiques", "chart"],
  ["/admin/plus", "Plus", "more"],
];

function ProNavigation() {
  const { pathname } = useLocation();
  const related = ["/admin/disponibilites", "/admin/notifications", "/admin/prestations", "/admin/parametres", "/admin/fidelite"];
  return (
    <div className="pro-app">
      <header className="pro-app-top"><div className="pro-app-width">
        <Link className="app-brand" to="/admin"><img src="/images/vdo-app-180.png" alt="" width="36" height="36" />VDO Barber</Link>
        <span>Espace pro</span>
      </div></header>
      <nav className="pro-app-nav" aria-label="Gestion du salon">
        {links.map(([path, label, icon]) => (
          <NavLink key={path} to={path} end aria-current={path === "/admin/plus" && related.includes(pathname) ? "location" : undefined}
            className={path === "/admin/plus" && related.includes(pathname) ? "pro-app-related" : undefined}>
            <Icon name={icon} /><span>{label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="pro-app-content"><Suspense fallback={<RouteLoading />}><Outlet /></Suspense></div>
    </div>
  );
}

export default function ProLayout() {
  return <ProtectedRoute><ProNavigation /></ProtectedRoute>;
}
