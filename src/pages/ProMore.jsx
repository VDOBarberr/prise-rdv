import { useState } from "react";
import AdminPush from "../components/AdminPush";
import { ProLink, ProTitle } from "../components/ProUI";
import { SERVICES } from "../services/menu";
import { supabase } from "../services/supabase";

export default function ProMore() {
  return <main className="pro-app-width pro-app-view">
    <ProTitle title="Plus" />
    <div className="pro-app-lines">
      <ProLink to="/admin/disponibilites" title="Disponibilités" description="Horaires par semaine et blocages" />
      <ProLink to="/admin/prestations" title="Prestations" description="Tarifs, durées et conditions" />
      <ProLink to="/admin/fidelite" title="Fidélité" description="Récompense, objectif et cartes clients" />
      <ProLink to="/admin/notifications" title="Notifications" description="Activation et test sur cet appareil" />
      <ProLink to="/admin/parametres" title="Paramètres" description="Site public et compte administrateur" />
    </div>
  </main>;
}

export function ProNotifications() {
  return <main className="pro-app-width pro-app-view"><ProTitle title="Notifications" /><AdminPush /></main>;
}

export function ProServices() {
  return <main className="pro-app-width pro-app-view"><ProTitle title="Prestations" />
    <div className="pro-app-lines">{SERVICES.map(service => <div className="pro-app-row" key={service.name}>
      <span><strong>{service.name}</strong><small>{service.description} · 45 min</small></span><b>{service.price.replace("€", " €")}</b>
    </div>)}</div>
  </main>;
}

export function ProSettings() {
  const [message, setMessage] = useState("");
  async function signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) setMessage("Impossible de vous déconnecter. Réessayez.");
  }
  return <main className="pro-app-width pro-app-view"><ProTitle title="Paramètres" />
    <div className="pro-app-lines"><ProLink to="/" title="Voir le site public" /></div>
    <button className="pro-button pro-settings-action" type="button" onClick={signOut}>Se déconnecter</button>
    {message && <p role="alert">{message}</p>}
  </main>;
}
