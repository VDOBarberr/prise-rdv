import { Suspense } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { supabase } from "../services/supabase";
import ProtectedRoute from "./ProtectedRoute";
import RouteLoading from "./RouteLoading";
import AdminPush from "./AdminPush";

function ProNavigation() {
  return (
    <div className="pro-shell">
      <aside className="pro-rail">
        <Link to="/admin" className="pro-brand">VDO<span>ESPACE PRO</span></Link>
        <nav aria-label="Gestion du salon">
          <NavLink end to="/admin">Planning</NavLink>
          <NavLink to="/admin/rendez-vous">Rendez-vous</NavLink>
          <NavLink to="/admin/chiffre-affaires">Chiffre d’affaires</NavLink>
        </nav>
        <Link className="pro-back" to="/">Voir le site</Link>
        <button type="button" className="pro-signout" onClick={async () => {
          const { error } = await supabase.auth.signOut();
          if (error) window.alert("Impossible de vous déconnecter. Réessayez.");
        }}>Se déconnecter</button>
      </aside>
      <div className="pro-content">
        <AdminPush />
        <Suspense fallback={<RouteLoading />}><Outlet /></Suspense>
      </div>
    </div>
  );
}

export default function ProLayout() {
  return <ProtectedRoute><ProNavigation /></ProtectedRoute>;
}
