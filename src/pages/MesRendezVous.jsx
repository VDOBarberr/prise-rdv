import { Link } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { Icon } from "../components/ScreenUI";
import { supabase } from "../services/supabase";
import { appointmentClock, bookingDateLabel, bookingMonthLabel, parisClock } from "../services/parisBooking";

function Tickets({ label, items }) {
  if (items.length === 0) return null;
  return <section className="lookup-result">
    <h2>{label}</h2>
    <div className="lookup-tickets">
      {items.map(({ item }) => {
        const status = item.status || "Confirmé";
        return <article className="lookup-ticket" key={item.id}>
          <time className="lookup-ticket-date" dateTime={item.date} aria-label={bookingDateLabel(item.date)}>
            <b>{Number(item.date.slice(8, 10))}</b><small>{bookingMonthLabel(item.date)}</small>
          </time>
          <div className="lookup-ticket-detail">
            <div><h3>{item.service}</h3><p>{bookingDateLabel(item.date)} · {item.time}</p></div>
            <span className={"lookup-status" + (status === "Confirmé" ? "" : " inactive")}>{status}</span>
          </div>
        </article>;
      })}
    </div>
  </section>;
}

export default function MesRendezVous() {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [now, setNow] = useState(parisClock);
  useEffect(() => {
    const timer = setInterval(() => setNow(parisClock()), 60000);
    return () => clearInterval(timer);
  }, []);

  async function search(event) {
    event.preventDefault();
    if (loading) return;
    setMessage("");
    setAppointments([]);
    setLoading(true);
    try {
      const { data, error } = await supabase.rpc("find_booking", { p_name: name.trim(), p_phone: phone.trim() });
      if (error) throw error;
      setAppointments(data || []);
      if (!data?.length) setMessage("Aucun rendez-vous trouvé. Vérifiez le nom et le numéro de téléphone.");
    } catch {
      setMessage("La recherche est momentanément indisponible. Réessayez.");
    } finally {
      setLoading(false);
    }
  }

  const { upcoming, past } = useMemo(() => {
    const items = appointments.map(item => ({ item, at: appointmentClock(item.date, item.time) }));
    return {
      upcoming: items.filter(row => row.at >= now).sort((a, b) => a.at.localeCompare(b.at)),
      past: items.filter(row => row.at < now).sort((a, b) => b.at.localeCompare(a.at)),
    };
  }, [appointments, now]);

  return (
    <main className="inner screen lookup-screen">
      <div className="lookup-layout">
        <header className="lookup-intro">
          <div className="lookup-art" aria-hidden="true"><Icon name="calendar" /></div>
          <h1>Mes rendez-vous</h1><p>Utilisez les mêmes coordonnées que lors de votre réservation.</p>
          <Link to="/reservation">Prendre un rendez-vous</Link>
        </header>
        <div>
          <form className="lookup-form client-search" onSubmit={search}>
            <div className="lookup-fields">
              <label className="lookup-field">Nom et prénom<Icon name="users" />
                <input autoComplete="name" minLength={2} maxLength={120} required value={name} onChange={event => setName(event.target.value)} />
              </label>
              <label className="lookup-field">Numéro de téléphone<Icon name="phone" />
                <input type="tel" autoComplete="tel" maxLength={28} required value={phone} onChange={event => setPhone(event.target.value)} />
              </label>
            </div>
            <button type="submit" className="btn lookup-search" disabled={loading}>{loading ? "Recherche…" : "Rechercher"}<Icon name="arrow" /></button>
            {message && <p role="status">{message}</p>}
          </form>
          <div aria-live="polite">
            <Tickets label="À venir" items={upcoming} />
            <Tickets label="Historique" items={past} />
          </div>
        </div>
      </div>
    </main>
  );
}
