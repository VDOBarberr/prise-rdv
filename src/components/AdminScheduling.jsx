import { useState } from "react";
import PreviewDialog from "./PreviewDialog";
import { SERVICES } from "../services/menu";
import { appointmentDuration, occupiesTime, overlaps, timeInMinutes } from "../services/schedule";
import { supabase } from "../services/supabase";

export function ManualAppointment({ date, times, initialTime, onClose, onCreated }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    const form = new FormData(event.currentTarget);
    const name = form.get("name").trim();
    if (!name) {
      setError("Saisis le nom du client.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const { error: saveError } = await supabase.from("appointments").insert({
        date,
        time: form.get("time"),
        name,
        service: form.get("service"),
        phone: form.get("phone").trim(),
        email: form.get("email").trim(),
        status: "Confirmé",
      });
      if (saveError) throw saveError;
      await onCreated();
    } catch (saveError) {
      setError(["23P01", "23514"].includes(saveError.code)
        ? "Ce créneau n’est plus disponible."
        : "Le rendez-vous n’a pas pu être ajouté.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <PreviewDialog label="Ajouter un rendez-vous" onClose={() => { if (!saving) onClose(); }}>
      <div className="pro-panel pro-schedule-dialog">
        <h2>Ajouter un rendez-vous</h2>
        <p>{new Date(date + "T12:00:00").toLocaleDateString("fr-FR", { dateStyle: "long" })} · 45 min</p>
        <form onSubmit={submit}>
          <label>Créneau<select name="time" required defaultValue={initialTime}>
            <option value="">Choisir une heure</option>
            {times.map(time => <option key={time}>{time}</option>)}
          </select></label>
          <label>Nom du client<input name="name" required /></label>
          <label>Prestation<select name="service" required defaultValue="">
            <option value="">Choisir une prestation</option>
            {SERVICES.map(({ name, price }) => <option key={name}>{name} ({price})</option>)}
          </select></label>
          <label>Téléphone (facultatif)<input name="phone" type="tel" /></label>
          <label>E-mail (facultatif)<input name="email" type="email" /></label>
          {error && <p role="alert">{error}</p>}
          <div className="pro-inline">
            <button type="submit" className="pro-button pro-primary" disabled={saving}>{saving ? "Enregistrement…" : "Ajouter le rendez-vous"}</button>
            <button type="button" className="pro-button" disabled={saving} onClick={onClose}>Annuler</button>
          </div>
        </form>
      </div>
    </PreviewDialog>
  );
}

export function OpenRange({ date, onOpened }) {
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const startMinute = timeInMinutes(start);
  const endMinute = timeInMinutes(end);
  const valid = startMinute % 15 === 0 && endMinute % 15 === 0 && endMinute - startMinute >= 45;

  function chooseDuration(minutes, from = startMinute) {
    const until = from + minutes;
    setEnd(Number.isFinite(until) && until < 1440
      ? String(Math.floor(until / 60)).padStart(2, "0") + ":" + String(until % 60).padStart(2, "0")
      : "");
    setMessage("");
  }

  async function submit(event) {
    event.preventDefault();
    if (!valid || saving) return;
    setSaving(true);
    setMessage("");
    try {
      const { error } = await supabase.rpc("open_booking_range", { p_day: date, p_start: start, p_end: end });
      if (error) throw error;
      onOpened();
      setMessage("Plage ouverte. Consulte les créneaux libres dans « Gérer les créneaux en ligne ».");
    } catch (error) {
      setMessage(error.code === "22023" ? "Choisis une plage à venir d’au moins 45 min." : "Impossible d’ouvrir la plage. Réessaie.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="pro-open-range" onSubmit={submit}>
      <div className="pro-time-grid">
        <label>Début<input type="time" step="900" required value={start}
          onChange={event => {
            const value = event.target.value;
            setStart(value);
            chooseDuration(45, timeInMinutes(value));
          }} /></label>
        <label>Fin<input type="time" step="900" required value={end}
          onChange={event => { setEnd(event.target.value); setMessage(""); }} /></label>
      </div>
      {start && startMinute + 45 >= 1440 && <p>Choisis un début qui laisse 45 min avant minuit.</p>}
      <div className="pro-duration" aria-label="Durée de la plage">
        {[[45, "45 min"], [90, "1 h 30"], [180, "3 h"]].map(([minutes, label]) => (
          <button key={minutes} type="button" className="pro-button"
            disabled={!start || startMinute % 15 !== 0 || startMinute + minutes >= 1440 || saving}
            aria-pressed={valid && endMinute - startMinute === minutes}
            onClick={() => chooseDuration(minutes)}>{label}</button>
        ))}
      </div>
      {start && end && !valid && <p>Choisis des heures au quart d’heure, espacées d’au moins 45 min.</p>}
      <button type="submit" className="pro-button pro-primary" disabled={!valid || saving}>
        {saving ? "Ouverture…" : "Ouvrir la plage"}
      </button>
      {message && <p role="status">{message}</p>}
    </form>
  );
}

export function BlockRange({ date, appointments, onBlocked }) {
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const valid = start && end && end > start;
  const kept = valid ? appointments.filter(item => {
    const time = timeInMinutes(item.time);
    return occupiesTime(item) && overlaps(timeInMinutes(start), timeInMinutes(end), time, time + appointmentDuration(item));
  }) : [];

  async function submit(event) {
    event.preventDefault();
    if (!valid || saving) return;
    setSaving(true);
    try {
      const { data, error } = await supabase.rpc("block_booking_range", { p_day: date, p_start: start, p_end: end });
      if (error) throw error;
      onBlocked();
      setMessage(data ? `${data} créneau(x) fermé(s).` : "Aucun créneau ouvert dans cette plage.");
    } catch {
      setMessage("Impossible de bloquer la plage.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="pro-block-range" onSubmit={submit}>
      <h3>Bloquer une plage entière</h3>
      <div className="pro-inline">
        <label>De <input type="time" aria-label="Début de la plage" required value={start} onChange={event => { setStart(event.target.value); setMessage(""); }} /></label>
        <label>À <input type="time" aria-label="Fin de la plage" required value={end} onChange={event => { setEnd(event.target.value); setMessage(""); }} /></label>
        <button type="submit" className="pro-button" disabled={!valid || saving}>Bloquer la plage</button>
      </div>
      {start && end && !valid && <p>La fin doit être après le début.</p>}
      {kept.length > 0 && <p className="pro-range-warning">{kept.length === 1 ? "1 rendez-vous sera conservé" : kept.length + " rendez-vous seront conservés"} dans cette plage.</p>}
      {message && <p role="status">{message}</p>}
    </form>
  );
}
