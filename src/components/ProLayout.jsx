import { Suspense } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { supabase } from "../services/supabase";
import ProtectedRoute from "./ProtectedRoute";
import RouteLoading from "./RouteLoading";
import AdminPush from "./AdminPush";
import { Icon } from "./ScreenUI";

function ProNavigation() {
  return (
    <div className="pro-shell">
      <aside className="pro-rail">
        <Link to="/admin" className="pro-brand">VDO<span>ESPACE PRO</span></Link>
        <nav className="pro-quick-nav" aria-label="Gestion du salon">
          <NavLink end to="/admin"><Icon name="calendar" /><span>Planning</span></NavLink>
          <NavLink to="/admin/rendez-vous"><Icon name="list" /><span>Rendez-vous</span></NavLink>
          <NavLink to="/admin/chiffre-affaires"><Icon name="chart" /><span>Statistiques</span></NavLink>
          <a href="#pro-options"><Icon name="more" /><span>Plus</span></a>
        </nav>
      </aside>
      <div className="pro-content">
        <Suspense fallback={<RouteLoading />}><Outlet /></Suspense>
        <section className="pro-options pro-panel" id="pro-options" aria-label="Options de l’espace pro">
          <AdminPush />
          <Link className="pro-back" to="/">Voir le site</Link>
          <button type="button" className="pro-signout" onClick={async () => {
            const { error } = await supabase.auth.signOut();
            if (error) window.alert("Impossible de vous déconnecter. Réessayez.");
          }}>Se déconnecter</button>
        </section>
      </div>
    </div>
  );
}

export default function ProLayout() {
  return <ProtectedRoute><ProNavigation /></ProtectedRoute>;
}
