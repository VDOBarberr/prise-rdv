import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../services/supabase";
import { appointmentClock, bookingDateLabel, parisClock, todayInParis } from "../services/parisBooking";
import { occupiesTime } from "../services/schedule";
import { SERVICES } from "../services/menu";
import { ProLink, ProTitle } from "../components/ProUI";

const euro = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 2, minimumFractionDigits: 0 });
const menuPrices = new Map(SERVICES.map(service => [service.name.toLowerCase(), Number.parseFloat(service.price)]));
menuPrices.set("coupe + barbe", 20);
menuPrices.set("coupe transformation", 20);

function price(service) {
  const tagged = String(service || "").match(/\((\d+(?:[.,]\d+)?)\s*€\s*\)/);
  return tagged ? Number(tagged[1].replace(",", ".")) : menuPrices.get(service?.trim().toLowerCase()) ?? 0;
}

export default function ProHome() {
  const [state, setState] = useState(null);
  const day = todayInParis();
  useEffect(() => {
    let active = true;
    async function read() {
      try {
        const [today, future, slots] = await Promise.all([
          supabase.from("appointments").select("id,name,service,date,time,status").eq("date", day).order("time"),
          supabase.from("appointments").select("id,name,service,date,time,status").gte("date", day).eq("status", "Confirmé").order("date").order("time").limit(100),
          supabase.rpc("booking_slots", { p_day: day }),
        ]);
        if (today.error || future.error || slots.error) throw Error("Chargement de l’activité");
        if (active) setState({ today: today.data || [], future: future.data || [], slots: slots.data || [] });
      } catch {
        if (active) setState({ error: true });
      }
    }
    read();
    return () => { active = false; };
  }, [day]);
  const now = parisClock();
  const todayRows = state?.today || [];
  const remaining = todayRows.filter(a => (!a.status || a.status === "Confirmé") && appointmentClock(a.date, a.time) >= now);
  const next = remaining[0] || state?.future?.find(a => appointmentClock(a.date, a.time) >= now);
  const slots = (state?.slots || []).filter(slot => appointmentClock(slot.date || day, slot.time) >= now).slice(0, 4);
  const booked = todayRows.filter(occupiesTime);
  const realized = todayRows.filter(a => a.status === "Effectué");
  return <main className="pro-app-width pro-app-view">
    <ProTitle title="Aujourd’hui"><Link to="/admin/notifications" className="pro-button">Notifications</Link></ProTitle>
    <p className="pro-now-date">{bookingDateLabel(day)}</p>
    {!state ? <p role="status">Chargement du tableau de bord…</p> : state.error ? <p role="alert">Impossible de charger le tableau de bord. Rechargez la page pour réessayer.</p> : <>
      <div className="pro-home-layout">
        <div>
          <section className="pro-spotlight">
            <h2>Prochain rendez-vous</h2>
            {next ? <><strong className="pro-spotlight-time">{next.time}</strong><div className="spread">
              <div><h3>{next.name}</h3><p>{next.service}{next.date !== day ? " · " + bookingDateLabel(next.date) : ""}</p></div>
              <Link className="pro-button" to={"/admin/agenda?date=" + next.date + "&rdv=" + next.id}>Ouvrir</Link>
            </div></> : <p>Aucun rendez-vous à venir.</p>}
          </section>
          <dl className="pro-home-metrics">
            <div><dt>Rendez-vous</dt><dd>{booked.length}</dd></div>
            <div><dt>Restants</dt><dd>{remaining.length}</dd></div>
            <div><dt>Prévision</dt><dd>{euro.format(booked.reduce((sum, a) => sum + price(a.service), 0))}</dd></div>
            <div><dt>Prestations effectuées</dt><dd>{euro.format(realized.reduce((sum, a) => sum + price(a.service), 0))}</dd></div>
          </dl>
        </div>
        <div className="pro-home-side">
          <section><div className="spread"><h2>Prochaines disponibilités</h2><Link className="pro-button" to="/admin/agenda">Agenda</Link></div>
            {slots.length ? <div className="pro-home-slots">{slots.map(slot => <Link className="pro-button" key={slot.id} to={"/admin/agenda?date=" + day + "&creneau=" + slot.time}>{slot.time}</Link>)}</div> : <p>Aucun créneau libre aujourd’hui.</p>}
          </section>
          <section><h2>Rendez-vous du jour</h2>
            <div className="pro-app-lines">{todayRows.length ? todayRows.map(a => <ProLink key={a.id} to={"/admin/agenda?date=" + a.date + "&rdv=" + a.id}
              title={a.name} description={a.time + " · " + a.service} end={<small>{a.status || "Confirmé"}</small>} />) : <p>Aucun rendez-vous aujourd’hui.</p>}</div>
          </section>
        </div>
      </div>
    </>}
  </main>;
}
