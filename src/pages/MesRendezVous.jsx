import { Link } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "../services/supabase";

// ---------------------------------------------------------------------------
// Fonctions pures hors du composant (jamais recréées au rendu)
// ---------------------------------------------------------------------------

// FORMATAGE LISIBLE DE LA DATE (YYYY-MM-DD -> DD/MM/YYYY)
function formatDate(rawDate) {
  if (!rawDate) return "";
  const cleanDate = rawDate.split("T")[0];
  const [year, month, day] = cleanDate.split("-");
  if (!year || !month || !day) return rawDate;
  return `${day}/${month}/${year}`;
}

// DATE + HEURE -> timestamp en heure locale ("11h00", "11:00", "9h"…)
function getAppointmentTime(item) {
  if (!item?.date || !item?.time) return 0;

  const [year, month, day] = String(item.date).split("T")[0].split("-").map(Number);
  if (!year || !month || !day) return 0;

  const match = String(item.time).match(/^(\d{1,2})\s*[h:]?\s*(\d{2})?$/i);
  if (!match) return 0;

  return new Date(year, month - 1, day, Number(match[1]), Number(match[2] || 0), 0).getTime();
}

function MesRendezVous() {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");

  const [appointments, setAppointments] = useState([]);

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");


  // "Maintenant" stable, rafraîchi chaque minute (avant : recalculé à chaque rendu)
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);

  // RECHERCHE DE RDV
  async function runSearch() {
    setMessage("");
    setAppointments([]);

    if (!name.trim() || !phone.trim()) {
      setMessage("Veuillez renseigner votre nom et votre téléphone.");
      return;
    }

    setLoading(true);

    try {
      const { data, error } = await supabase.rpc("find_booking", { p_name: name.trim(), p_phone: phone.trim() });
      if (error) {
        setMessage("La recherche est momentanément indisponible.");
        return;
      }

      if ((data || []).length === 0) {
        setAppointments([]);
        setMessage("Aucun rendez-vous trouvé. Vérifiez le nom et le numéro de téléphone.");
        return;
      }

      setAppointments(data);
    } catch (error) {
      console.error(error);
      setMessage("Une erreur inattendue est survenue.");
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    runSearch();
  }

  // Dates calculées une seule fois, puis tri (avant : dates recréées à chaque rendu et à chaque comparaison)
  const { upcomingAppointments, pastAppointments } = useMemo(() => {
    const rows = appointments.map((item) => ({ item, at: getAppointmentTime(item) }));

    const upcoming = rows.filter((row) => row.at >= nowMs).sort((a, b) => a.at - b.at);
    const past = rows.filter((row) => row.at < nowMs).sort((a, b) => b.at - a.at);

    return { upcomingAppointments: upcoming, pastAppointments: past };
  }, [appointments, nowMs]);

  return (
    <main className="client-area studio-wrap">
      <div className="client-lead">
        <h1>Mes rendez-vous<span>.</span></h1>
        <p>Retrouve ta réservation avec le nom et le numéro utilisés à la réservation.</p>
        <Link className="studio-text-link" to="/reservation">Prendre un rendez-vous ↗</Link>
      </div>
      <div className="client-main">
        <form className="client-search" onSubmit={handleSubmit}>
          <label>Nom complet<input type="text" autoComplete="name" required value={name} onChange={event => setName(event.target.value)} /></label>
          <label>Téléphone<input type="tel" autoComplete="tel" required value={phone} onChange={event => setPhone(event.target.value)} /></label>
          <button type="submit" className="studio-button" disabled={loading}>{loading ? "Recherche…" : "Rechercher ↗"}</button>
          {message && <p role="status">{message}</p>}
        </form>
        {[["À venir", upcomingAppointments], ["Historique", pastAppointments]].map(([label, items]) => items.length > 0 && (
          <section className="client-results" key={label}>
            <h2>{label}</h2>
            {items.map(({ item }) => <article key={item.id}>
              <div><strong>{item.service}</strong><p>{formatDate(item.date)} à {item.time} · {item.status || "Confirmé"}</p></div>
            </article>)}
          </section>
        ))}
      </div>
    </main>
  );
}

export default MesRendezVous;
