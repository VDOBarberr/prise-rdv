import { useState } from "react";
import BookingTimeSelect from "./BookingTimeSelect";
import { APPOINTMENT_STATUSES } from "../services/schedule";
import { bookingDateLabel } from "../services/parisBooking";
import { supabase } from "../services/supabase";
import { bookingPrice, euro } from "../services/bookingPrice";

export default function AppointmentPanel({ appointment, onSave, onDelete, onClose }) {
  const details = appointment.booking_staff_details;
  const [view, setView] = useState("details");
  const [draft, setDraft] = useState(appointment);
  const [note, setNote] = useState(details?.private_note || "");
  const [paid, setPaid] = useState(details?.paid_amount ?? null);
  const [paidAt, setPaidAt] = useState(details?.paid_at ?? null);
  const [arrived, setArrived] = useState(Boolean(details?.arrived_at));
  const [amount, setAmount] = useState(() => String(details?.paid_amount ?? bookingPrice(appointment)));
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [nextStatus, setNextStatus] = useState("");
  const status = appointment.status || "Confirmé";
  const phone = appointment.phone?.replace(/[^+\d]/g, "");

  function show(next) {
    setMessage("");
    setView(next);
  }
  async function write(values, success) {
    if (busy) return false;
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.from("booking_staff_details")
        .upsert({ appointment_id: appointment.id, ...values }, { onConflict: "appointment_id", defaultToNull: false });
      if (error) throw error;
      setMessage(success);
      return true;
    } catch {
      setMessage("Impossible d’enregistrer la modification. Réessayez.");
      return false;
    } finally { setBusy(false); }
  }
  function statusAction(value) {
    if (value === "Annulé" || value === "Absent") {
      setNextStatus(value);
      show("confirm");
    } else onSave({ ...appointment, status: value });
  }
  function updateDraft(key, value) {
    setDraft(previous => ({ ...previous, [key]: value, ...(key === "date" && value !== previous.date ? { time: "" } : {}) }));
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText([appointment.name, appointment.phone, appointment.email].filter(Boolean).join(" · "));
      setMessage("Coordonnées copiées.");
    } catch {
      show("copy");
    }
  }

  return <section className="pro-panel pro-app-sheet pro-appointment-sheet">
    <header className="spread"><h2>{view === "edit" ? "Modifier le rendez-vous" : appointment.name}</h2><button className="pro-button" type="button" onClick={onClose}>Fermer</button></header>
    {view === "edit" ? <form className="pro-sheet-fields" onSubmit={event => {
      event.preventDefault();
      if (!draft.time) { setMessage("Choisissez une heure."); return; }
      if (draft.status !== status && ["Annulé", "Absent"].includes(draft.status)) {
        setNextStatus(draft.status); show("confirm-edit"); return;
      }
      onSave(draft);
    }}>
      {[["name", "Nom", "text"], ["phone", "Téléphone", "tel"], ["email", "E-mail", "email"], ["date", "Date", "date"], ["service", "Prestation", "text"]].map(([key, title, type]) =>
        <label key={key}>{title}<input type={type} required={["name", "date", "service"].includes(key)} value={draft[key] || ""}
          onChange={event => updateDraft(key, event.target.value)} /></label>)}
      <label>Heure<BookingTimeSelect appointment={appointment} date={draft.date} time={draft.time || ""}
        onChange={value => updateDraft("time", value)} className="pro-input" /></label>
      <label>Statut<select value={draft.status || "Confirmé"} onChange={event => updateDraft("status", event.target.value)}>
        {APPOINTMENT_STATUSES.map(value => <option key={value}>{value}</option>)}
      </select></label>
      <div className="pro-inline"><button className="pro-button" type="button" onClick={() => show("details")}>Retour</button>
        <button className="pro-button pro-primary" type="submit">Enregistrer</button></div>
      <button className="pro-button pro-danger" type="button" onClick={onDelete}>Supprimer le rendez-vous</button>
    </form> : view === "payment" ? <form className="pro-sheet-fields" onSubmit={async event => {
      event.preventDefault();
      const timestamp = paidAt || new Date().toISOString();
      if (await write({ paid_amount: Number(amount), paid_at: timestamp }, "Paiement enregistré.")) {
        setPaid(Number(amount)); setPaidAt(timestamp); setView("details");
      }
    }}>
      <label>Montant encaissé (€)<input type="number" min="0" max="9999" step=".01" required value={amount} onChange={event => setAmount(event.target.value)} /></label>
      <div className="pro-inline"><button className="pro-button" type="button" onClick={() => show("details")}>Retour</button>
        <button className="pro-button pro-primary" type="submit" disabled={busy}>Enregistrer le paiement</button></div>
    </form> : view === "copy" ? <>
      <label>Coordonnées<textarea readOnly value={[appointment.name, appointment.phone, appointment.email].filter(Boolean).join(" · ")} /></label>
      <button type="button" className="pro-button" onClick={() => show("details")}>Retour</button>
    </> : view.startsWith("confirm") ? <>
      <p>{nextStatus === "Absent" ? "Confirmer l’absence de ce client ?" : "Confirmer l’annulation de ce rendez-vous ?"}</p>
      <div className="pro-inline"><button type="button" className="pro-button" onClick={() => show(view === "confirm-edit" ? "edit" : "details")}>Retour</button>
        <button type="button" className="pro-button pro-danger" onClick={() => onSave({ ...(view === "confirm-edit" ? draft : appointment), status: nextStatus })}>Confirmer</button></div>
    </> : <>
      <dl className="pro-app-lines">
        {[
          ["Rendez-vous", bookingDateLabel(appointment.date) + " · " + appointment.time],
          ["Prestation", appointment.service],
          ["Tarif", euro.format(bookingPrice(appointment))],
          ["Statut", arrived && status === "Confirmé" ? "Arrivé" : status],
          ["Paiement", paid == null ? "À enregistrer" : euro.format(paid)],
        ].map(([label, value]) => <div className="pro-app-row" key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
      <div className="pro-inline">
        <button type="button" className="pro-button pro-primary" onClick={() => show("edit")}>Modifier / déplacer</button>
        <button type="button" className="pro-button" disabled={busy || arrived || status !== "Confirmé"} onClick={async () => {
          if (await write({ arrived_at: new Date().toISOString() }, "Arrivée enregistrée.")) setArrived(true);
        }}>Arrivé</button>
        <button type="button" className="pro-button" disabled={status !== "Confirmé"} onClick={() => statusAction("Effectué")}>Terminé</button>
        <button type="button" className="pro-button" onClick={() => show("payment")}>Paiement</button>
      </div>
      <h3>Coordonnées</h3><p>{[appointment.phone, appointment.email].filter(Boolean).join(" · ") || "Aucune coordonnée."}</p>
      <div className="pro-inline">
        {phone && <><a className="pro-button" href={"tel:" + phone}>Appeler</a><a className="pro-button" href={"sms:" + phone}>SMS</a></>}
        <button type="button" className="pro-button" onClick={copy}>Copier</button>
      </div>
      <form className="pro-sheet-fields" onSubmit={event => { event.preventDefault(); write({ private_note: note }, "Note enregistrée."); }}>
        <label>Note privée<textarea maxLength={300} value={note} onChange={event => setNote(event.target.value)} /></label>
        <button className="pro-button" type="submit" disabled={busy}>Enregistrer la note</button>
      </form>
      <div className="pro-inline">
        <button type="button" className="pro-button pro-danger" disabled={status === "Annulé"} onClick={() => statusAction("Annulé")}>Annuler le rendez-vous</button>
        <button type="button" className="pro-button" disabled={status !== "Confirmé"} onClick={() => statusAction("Absent")}>Signaler une absence</button>
      </div>
    </>}
    {message && <p role="status">{message}</p>}
  </section>;
}
