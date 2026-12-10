import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import Navbar from "./components/Navbar";
import RouteLoading from "./components/RouteLoading";
import Home from "./pages/Home";

const Booking = lazy(() => import("./pages/Booking"));
const Prestations = lazy(() => import("./pages/Prestations"));
const Infos = lazy(() => import("./pages/Infos"));
const Galerie = lazy(() => import("./pages/Galerie"));
const MesRendezVous = lazy(() => import("./pages/MesRendezVous"));
const Login = lazy(() => import("./pages/Login"));
const ProLayout = lazy(() => import("./components/ProLayout"));
const Admin = lazy(() => import("./pages/Admin"));
const AllAppointments = lazy(() => import("./pages/AllAppointments"));
const ChiffreAffaires = lazy(() => import("./pages/ChiffreAffaires"));

function PublicLayout() {
  return (
    <div className="public-app">
      <Navbar />
      <Suspense fallback={<RouteLoading />}><Outlet /></Suspense>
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
      <Suspense fallback={<RouteLoading />}>
        <Routes>
          <Route element={<PublicLayout />}>
            <Route index element={<Home />} />
            <Route path="reservation" element={<Booking />} />
            <Route path="prestations" element={<Prestations />} />
            <Route path="infos" element={<Infos />} />
            <Route path="galerie" element={<Galerie />} />
            <Route path="mes-rendez-vous" element={<MesRendezVous />} />
            <Route path="login" element={<Login />} />
          </Route>
          <Route path="admin" element={<ProLayout />}>
            <Route index element={<Admin />} />
            <Route path="rendez-vous" element={<AllAppointments />} />
            <Route path="chiffre-affaires" element={<ChiffreAffaires />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
