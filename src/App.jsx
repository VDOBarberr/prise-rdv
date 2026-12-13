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
const CustomerAccount = lazy(() => import("./pages/CustomerAccount"));
const Login = lazy(() => import("./pages/Login"));
const ProLayout = lazy(() => import("./components/ProLayout"));
const Admin = lazy(() => import("./pages/Admin"));
const ProHome = lazy(() => import("./pages/ProHome"));
const ProClients = lazy(() => import("./pages/ProClients"));
const ProLoyalty = lazy(() => import("./pages/ProLoyalty"));
const ProMore = lazy(() => import("./pages/ProMore"));
const ProNotifications = lazy(() => import("./pages/ProMore").then(module => ({ default: module.ProNotifications })));
const ProServices = lazy(() => import("./pages/ProMore").then(module => ({ default: module.ProServices })));
const ProSettings = lazy(() => import("./pages/ProMore").then(module => ({ default: module.ProSettings })));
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
            <Route path="mon-espace" element={<CustomerAccount />} />
            <Route path="login" element={<Login />} />
          </Route>
          <Route path="admin" element={<ProLayout />}>
            <Route index element={<ProHome />} />
            <Route path="agenda" element={<Admin />} />
            <Route path="disponibilites" element={<Admin availabilityOnly />} />
            <Route path="clients" element={<ProClients />} />
            <Route path="fidelite" element={<ProLoyalty />} />
            <Route path="plus" element={<ProMore />} />
            <Route path="notifications" element={<ProNotifications />} />
            <Route path="prestations" element={<ProServices />} />
            <Route path="parametres" element={<ProSettings />} />
            <Route path="rendez-vous" element={<AllAppointments />} />
            <Route path="chiffre-affaires" element={<ChiffreAffaires />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
