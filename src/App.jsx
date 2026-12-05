import { useEffect } from "react";
import { BrowserRouter, Link, NavLink, Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import Navbar from "./components/Navbar";
import Home from "./pages/Home";
import Admin from "./pages/Admin";
import Prestations from "./pages/Prestations";
import Booking from "./pages/Booking";
import MesRendezVous from "./pages/MesRendezVous";
import AllAppointments from "./pages/AllAppointments";
import ChiffreAffaires from "./pages/ChiffreAffaires";
import Login from "./pages/Login";
import ProtectedRoute from "./components/ProtectedRoute";
import { supabase } from "./services/supabase";

function PublicLayout() {
  return <><Navbar /><Outlet /></>;
}

function ProLayout() {
  return (
    <div className="pro-shell">
      <aside className="pro-rail">
        <Link to="/admin" className="pro-brand">VDO<span>ESPACE PRO</span></Link>
        <nav aria-label="Gestion du salon">
          <NavLink end to="/admin">Planning</NavLink>
          <NavLink to="/admin/rendez-vous">Rendez-vous</NavLink>
          <NavLink to="/admin/chiffre-affaires">Chiffre d’affaires</NavLink>
        </nav>
        <Link className="pro-back" to="/">↖ Voir le site</Link>
        <button type="button" className="pro-signout" onClick={async () => {
          const { error } = await supabase.auth.signOut();
          if (error) window.alert("Impossible de vous déconnecter. Réessayez.");
        }}>Se déconnecter</button>
      </aside>
      <div className="pro-content">
        <Outlet />
      </div>
    </div>
  );
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo({ top: 0, behavior: "instant" }); }, [pathname]);
  return null;
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<Home />} />
          <Route path="reservation" element={<Booking />} />
          <Route path="prestations" element={<Prestations />} />
          <Route path="mes-rendez-vous" element={<MesRendezVous />} />
          <Route path="login" element={<Login />} />
        </Route>
        <Route path="admin" element={<ProtectedRoute><ProLayout /></ProtectedRoute>}>
          <Route index element={<Admin />} />
          <Route path="rendez-vous" element={<AllAppointments />} />
          <Route path="chiffre-affaires" element={<ChiffreAffaires />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
