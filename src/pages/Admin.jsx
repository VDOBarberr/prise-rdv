import PreviewDialog from "../components/PreviewDialog";
import { BlockRange, ManualAppointment } from "../components/AdminScheduling";
import { APPOINTMENT_STATUSES, appointmentDuration, occupiesTime } from "../services/schedule";
import BookingTimeSelect from "../components/BookingTimeSelect";
import { useEffect, useState, useMemo, useCallback, useRef } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../services/supabase";

// ---------------------------------------------------------------------------
// Constantes et fonctions pures hors du composant (jamais recréées au rendu)
// ---------------------------------------------------------------------------
const DAYS_ORDER = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];

const OPENING_MINUTES = 45;

function formatOpeningTime(minutes) {
  const hours = String(Math.floor(minutes / 60)).padStart(2, "0");
  return hours + "h" + String(minutes % 60).padStart(2, "0");
}

function formatDuration(minutes) {
  const hours = Math.floor(minutes / 60) + " h";
  return minutes % 60 ? hours + " " + String(minutes % 60).padStart(2, "0") : hours;
}

const OPENING_STARTS = new Map();
for (let start = 9 * 60; start + OPENING_MINUTES <= 19 * 60; start += 15) {
  OPENING_STARTS.set(formatOpeningTime(start), start);
}

// Seulement les colonnes réellement utilisées par la page
const APPOINTMENT_COLUMNS = "id,name,phone,email,service,date,time,status,duration_minutes";

const EDIT_FIELDS = [
  { key: "name", label: "Nom", type: "text" },
  { key: "phone", label: "Téléphone", type: "tel" },
  { key: "email", label: "Email", type: "email" },
  { key: "date", label: "Date", type: "date" },
];

const INPUT_CLASS =
  "w-full bg-[#FAFAF8] border border-black/10 p-3.5 rounded-xl text-sm font-medium outline-none focus:border-black focus:bg-white transition-colors";

function addDays(date, n) {
  const result = new Date(date);
  result.setDate(result.getDate() + n);
  return result;
}

function getMonday(date) {
  const day = date.getDay();
  return addDays(date, day === 0 ? -6 : 1 - day);
}

function formatDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function toDateTime(item) {
  return new Date(`${item.date.split("T")[0]}T${item.time.replace("h", ":")}:00`);
}

// Styles hors du composant : chaîne constante.
// - plus de backdrop-filter sur chaque carte, plus de halo flouté animé
// - plus de "transition: all"
// - animations coupées si l'utilisateur demande moins de mouvement
function EditModal({ appointment, onSave, onDelete, onClose }) {
  const [draft, setDraft] = useState(appointment);

  const setField = (key, value) => setDraft((prev) => ({
    ...prev,
    [key]: value,
    ...(key === "date" && value !== prev.date ? { time: "" } : {}),
  }));

  return (
    <PreviewDialog label="Modifier le rendez-vous" onClose={onClose}>
      <div className="w-full max-w-lg card-dash rounded-[2.5rem] p-8 sm:p-10 shadow-2xl max-h-[90vh] overflow-y-auto bg-white border border-black/10">
        <div className="flex items-start justify-between mb-8">
          <div>
            <span className="text-[9px] uppercase tracking-[0.35em] text-gray-600 font-extrabold block mb-1">
              Administration
            </span>
            <h2 className="font-serif text-2xl sm:text-3xl font-black text-[#070709]">
              Modifier le RDV
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full border border-black/10 flex items-center justify-center font-bold text-lg hover:bg-black hover:text-white transition-colors"
          >
            ×
          </button>
        </div>

        <div className="space-y-4">
          {EDIT_FIELDS.map(({ key, label, type }) => (
            <div key={key}>
              <label className="block text-[10px] uppercase tracking-[0.25em] text-gray-600 font-bold mb-1.5">
                {label}
              </label>
              <input
                type={type}
                value={(key === "date" ? draft.date?.split("T")[0] : draft[key]) || ""}
                onChange={(e) => setField(key, e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
          ))}

          <div>
            <label className="block text-[10px] uppercase tracking-[0.25em] text-gray-600 font-bold mb-1.5">
              Heure
            </label>
            <BookingTimeSelect
                appointment={appointment}
                date={draft.date?.split("T")[0] || ""}
                time={draft.time || ""}
                onChange={(value) => setField("time", value)}
                className={INPUT_CLASS}
              />
          </div>

          <div>
            <label className="block text-[10px] uppercase tracking-[0.25em] text-gray-600 font-bold mb-1.5">
              Prestation
            </label>
            <input
              type="text"
              value={draft.service || ""}
              onChange={(e) => setField("service", e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <label className="block text-sm font-bold">
            Statut
            <select className={INPUT_CLASS} value={draft.status || "Confirmé"} onChange={event => setField("status", event.target.value)}>
              {APPOINTMENT_STATUSES.map(status => <option key={status}>{status}</option>)}
            </select>
          </label>
          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 border border-black/10 py-4 rounded-xl text-xs font-black uppercase tracking-wider hover:bg-gray-100 transition-colors"
            >
              Annuler
            </button>

            <button
              type="button"
              onClick={() => onSave(draft)}
              className="btn-badass flex-1 bg-[#070709] text-white py-4 rounded-xl text-xs font-black uppercase tracking-wider shadow-lg"
            >
              Enregistrer
            </button>
          </div>

          <button
            type="button"
            onClick={onDelete}
            className="w-full border border-red-500/20 text-red-600 hover:bg-red-500 hover:text-white py-3.5 rounded-xl text-xs font-black uppercase tracking-wider transition-colors mt-2"
          >
            Supprimer le rendez-vous
          </button>
        </div>
      </div>
    </PreviewDialog>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
function Admin() {
  const [manualBooking, setManualBooking] = useState(null);
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [appointments, setAppointments] = useState([]); // semaine affichée
  const [upcomingRaw, setUpcomingRaw] = useState([]); // prochains rendez-vous (petite liste)
  const [editingAppointment, setEditingAppointment] = useState(null);
  const [selectedDay, setSelectedDay] = useState(() => ({ date: formatDate(new Date()) }));
  const [loadingWeek, setLoadingWeek] = useState(true);

  const [savingOpening, setSavingOpening] = useState(false);
  const [openingTime, setOpeningTime] = useState("");
  const [openingRevision, setOpeningRevision] = useState(0);
  const [clientSlots, setClientSlots] = useState(null);
  const selectedDate = selectedDay?.date;
  const weekRequestId = useRef(0);

  // JOURS DE LA SEMAINE + PLAGE À CHARGER
  // La plage déborde d'un jour de chaque côté : si la colonne "date" est un timestamp,
  // aucun rendez-vous ne peut être perdu à cause d'un décalage de fuseau horaire.
  const { weekDays, rangeFrom, rangeTo } = useMemo(() => {
    const monday = getMonday(currentDate);
    return {
      weekDays: DAYS_ORDER.map((name, index) => ({
        name,
        date: formatDate(addDays(monday, index)),
      })),
      rangeFrom: formatDate(addDays(monday, -1)),
      rangeTo: formatDate(addDays(monday, 8)),
    };
  }, [currentDate]);

  // CHARGEMENT DE LA SEMAINE AFFICHÉE (et plus de toute la base à chaque fois)
  const loadWeek = useCallback(
    async (silent = false) => {
      const requestId = ++weekRequestId.current;
      if (!silent) setLoadingWeek(true);

      const { data, error } = await supabase.from("appointments").select(APPOINTMENT_COLUMNS)
        .gte("date", rangeFrom).lt("date", rangeTo);

      if (requestId !== weekRequestId.current) return;
      if (error) console.error("Erreur appointments:", error);
      setAppointments(data || []);
      setLoadingWeek(false);
    },
    [rangeFrom, rangeTo]
  );

  // CHARGEMENT DES PROCHAINS RDV (hier et plus tard, quelques dizaines de lignes au maximum)
  const loadUpcoming = useCallback(async () => {
    const { data, error } = await supabase
      .from("appointments")
      .select(APPOINTMENT_COLUMNS)
      .gte("date", formatDate(addDays(new Date(), -1)))
      .order("date", { ascending: true })
      .order("time", { ascending: true })
      .limit(30);

    if (error) console.error("Erreur prochains rendez-vous:", error);
    setUpcomingRaw(data || []);
  }, []);

  useEffect(() => {
    const timer = setTimeout(loadWeek, 0);
    return () => clearTimeout(timer);
  }, [loadWeek]);

  useEffect(() => {
    const timer = setTimeout(loadUpcoming, 0);
    return () => clearTimeout(timer);
  }, [loadUpcoming]);

  const refresh = useCallback(
    () => Promise.all([loadWeek(true), loadUpcoming()]),
    [loadWeek, loadUpcoming]
  );


  // INDEXATION DES DONNÉES EN MÉMOIRE
  useEffect(() => {
    if (!selectedDate) return;
    let current = true;

    async function loadClientSlots() {
      const { data, error } = await supabase.rpc("booking_slots", { p_day: selectedDate });
      if (current) {
        setClientSlots({ date: selectedDate, revision: openingRevision, data: data ?? [], error });
      }
    }

    loadClientSlots();
    return () => { current = false; };
  }, [selectedDate, openingRevision, appointments]);

  const slotsForDay = clientSlots?.date === selectedDate && clientSlots?.revision === openingRevision
    ? clientSlots
    : null;
  const visibleStarts = new Set((slotsForDay?.data ?? []).map((slot) => slot.time));

  // CHANGER DE SEMAINE : immédiat (plus d'attente artificielle de 200 ms)
  function changeWeek(value) {
    setCurrentDate((prev) => addDays(prev, value * 7));
    setSelectedDay({ date: formatDate(addDays(currentDate, value * 7)) });
    setOpeningTime("");
  }


  async function setOpening(date, time, open) {
    if (savingOpening) return;
    setSavingOpening(true);
    try {
      const { error } = await supabase.rpc("set_booking_opening", {
        p_day: date,
        p_time: time,
        p_open: open,
      });
      if (error) throw error;
      setOpeningRevision((revision) => revision + 1);
    } catch (error) {
      console.error("Erreur disponibilité :", error);
      alert("Impossible de modifier l’ouverture du créneau.");
    } finally {
      setSavingOpening(false);
    }
  }

  // MODIFIER RENDEZ-VOUS
  async function saveAppointment(draft) {
    const updatedAppointment = { ...draft, date: draft.date?.split("T")[0] };

    const apply = (list) => list.map((item) => (item.id === updatedAppointment.id ? updatedAppointment : item));
    setAppointments(apply);
    setUpcomingRaw(apply);
    setEditingAppointment(null);

    const { error } = await supabase
      .from("appointments")
      .update({
        name: updatedAppointment.name,
        phone: updatedAppointment.phone,
        email: updatedAppointment.email,
        service: updatedAppointment.service,
        date: updatedAppointment.date,
        time: updatedAppointment.time,
        status: updatedAppointment.status || "Confirmé",
      })
      .eq("id", updatedAppointment.id)
      .select("id")
      .single();

    if (error) {
      console.error(error);
      alert(["23P01", "23514"].includes(error.code)
        ? "Ce créneau est indisponible. Choisissez-en un autre."
        : "Erreur lors de la modification du rendez-vous.");
    }

    // Resynchronise la semaine et les prochains RDV (utile si la date a changé de semaine)
    await refresh();
  }

  // SUPPRIMER RENDEZ-VOUS
  async function deleteAppointment() {
    if (!editingAppointment) return;

    const confirmation = window.confirm("Voulez-vous vraiment supprimer ce rendez-vous ?");
    if (!confirmation) return;

    const idToDelete = editingAppointment.id;
    const remove = (list) => list.filter((item) => item.id !== idToDelete);
    setAppointments(remove);
    setUpcomingRaw(remove);
    setEditingAppointment(null);

    const { error } = await supabase.from("appointments").delete().eq("id", idToDelete);

    if (error) {
      console.error(error);
      alert("Erreur lors de la suppression.");
      await refresh();
    }
  }

  const dayAppointments = appointments.filter(item => item.date?.split("T")[0] === selectedDate)
    .sort((a, b) => a.time.localeCompare(b.time));
  const weekStart = weekDays[0].date;
  const weekEnd = weekDays[6].date;
  const bookedThisWeek = appointments.filter(item => {
    const date = item.date?.split("T")[0];
    return date >= weekStart && date <= weekEnd && occupiesTime(item);
  });
  const bookedMinutes = bookedThisWeek.reduce((sum, item) => sum + appointmentDuration(item), 0);
  const completedThisWeek = bookedThisWeek.filter(item => item.status === "Effectué");
  const completedMinutes = completedThisWeek.reduce((sum, item) => sum + appointmentDuration(item), 0);
  const availableTimes = [...visibleStarts].sort();
  const upcoming = upcomingRaw.filter(item => (!item.status || item.status === "Confirmé") && toDateTime(item) >= new Date())
    .sort((a, b) => toDateTime(a) - toDateTime(b)).slice(0, 3);
  const today = formatDate(new Date());
  const selectDay = day => { setSelectedDay(day); setOpeningTime(""); };
  const dateLabel = date => new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" })
    .format(new Date(date + "T12:00:00"));

  return (
    <main className="pro-view">
      <header className="pro-heading">
        <div><p>Votre espace de travail</p><h1>Planning</h1></div>
        <button className="pro-button" type="button" onClick={() => {
          setCurrentDate(new Date());
          selectDay({ date: today, name: "Aujourd’hui" });
        }}>Aujourd’hui</button>
      </header>
      <section className="pro-week-hours" aria-label="Heures de la semaine" aria-live="polite">
        <div><h2>Heures réservées</h2><p>{dateLabel(weekStart)} – {dateLabel(weekEnd)}</p></div>
        <div>
          <strong>{loadingWeek ? "…" : formatDuration(bookedMinutes)}</strong>
          <p>{!loadingWeek && bookedThisWeek.length + " rendez-vous"}</p>
        </div>
        <div className="pro-worked"><h2>Heures travaillées</h2>
          <strong>{loadingWeek ? "…" : formatDuration(completedMinutes)}</strong>
          <p>{!loadingWeek && completedThisWeek.length + " rendez-vous effectués"}</p>
        </div>
      </section>
      <div className="pro-dashboard">
        <section className="pro-panel">
          <div className="pro-week-head">
            <h2>{dateLabel(weekDays[0].date)} – {dateLabel(weekDays[6].date)}</h2>
            <div className="pro-inline">
              <button type="button" className="pro-button" aria-label="Semaine précédente" onClick={() => changeWeek(-1)}>←</button>
              <button type="button" className="pro-button" aria-label="Semaine suivante" onClick={() => changeWeek(1)}>→</button>
            </div>
          </div>
          <div className="pro-days" aria-label="Jours de la semaine" aria-busy={loadingWeek}>
            {weekDays.map(day => {
              const count = appointments.filter(item => item.date?.split("T")[0] === day.date && occupiesTime(item)).length;
              return <button key={day.date} type="button" aria-pressed={selectedDate === day.date} onClick={() => selectDay(day)}>
                <span>{day.name.slice(0, 3)}.</span><strong>{Number(day.date.slice(-2))}</strong><small>{count} RDV</small>
              </button>;
            })}
          </div>
          <div className="pro-day-detail">
            <div className="pro-week-head">
              <h2>Rendez-vous · {dateLabel(selectedDate)}</h2>
              <button type="button" className="pro-button pro-primary" disabled={availableTimes.length === 0}
                onClick={() => setManualBooking({ date: selectedDate, times: availableTimes, initialTime: "" })}>+ Ajouter un rendez-vous</button>
            </div>
            {loadingWeek ? <p role="status">Chargement…</p> : dayAppointments.length === 0 && <p>Aucun rendez-vous ce jour.</p>}
            {dayAppointments.map(item => (
              <div className="pro-entry" key={item.id}>
                <strong>{item.time}</strong><div><b>{item.name}</b><small>{item.service} · {item.status || "Confirmé"}</small></div>
                <button className="pro-button" type="button" onClick={() => setEditingAppointment({ ...item })}>Modifier</button>
              </div>
            ))}
            <details className="pro-slots">
              <summary>Gérer les créneaux en ligne {slotsForDay && !slotsForDay.error && "· " + visibleStarts.size + " ouverts"}</summary>
              <div className="pro-inline pro-opening">
                <label>Plage de 45 min
                  <select value={openingTime} onChange={event => setOpeningTime(event.target.value)}>
                    <option value="">Choisir une heure</option>
                    {[...OPENING_STARTS].map(([time, start]) => <option key={time} value={time}>{time} – {formatOpeningTime(start + OPENING_MINUTES)}</option>)}
                  </select>
                </label>
                <button type="button" className="pro-button pro-primary" disabled={!openingTime || savingOpening} onClick={() => setOpening(selectedDate, openingTime, true)}>Ouvrir</button>
                <button type="button" className="pro-button" disabled={!openingTime || savingOpening} onClick={() => setOpening(selectedDate, openingTime, false)}>Fermer</button>
              </div>
              <div className="pro-inline" aria-live="polite">
                {!slotsForDay && <p>Chargement…</p>}
                {slotsForDay?.error && <p>Impossible de charger les créneaux.</p>}
                {slotsForDay && !slotsForDay.error && visibleStarts.size === 0 && <p>Aucun créneau ouvert.</p>}
                {availableTimes.map(time => (
                  <div className="pro-slot-pair" key={time}>
                    <button className="pro-button" type="button" aria-label={"Réserver à " + time}
                      onClick={() => setManualBooking({ date: selectedDate, times: availableTimes, initialTime: time })}>{time}</button>
                    <button className="pro-button" type="button" disabled={savingOpening}
                      aria-label={"Fermer le créneau de " + time} onClick={() => setOpening(selectedDate, time, false)}>×</button>
                  </div>
                ))}
              </div>
              <BlockRange key={selectedDate} date={selectedDate} appointments={dayAppointments}
                onBlocked={() => setOpeningRevision(revision => revision + 1)} />
            </details>
          </div>
        </section>
        <aside className="pro-panel pro-next">
          <h2>À venir</h2>
          {upcoming.length === 0 && <p>Aucun rendez-vous à venir.</p>}
          {upcoming.map(item => <button key={item.id} type="button" onClick={() => setEditingAppointment({ ...item })}>
            <span>{dateLabel(item.date.split("T")[0])} · {item.time}</span><strong>{item.name}</strong><small>{item.service}</small>
          </button>)}
          <Link className="studio-text-link" to="/admin/rendez-vous">Tous les rendez-vous ↗</Link>
        </aside>
      </div>
      {editingAppointment && <EditModal key={editingAppointment.id} appointment={editingAppointment}
        onSave={saveAppointment} onDelete={deleteAppointment} onClose={() => setEditingAppointment(null)} />}
      {manualBooking && <ManualAppointment {...manualBooking} onClose={() => setManualBooking(null)}
        onCreated={async () => { await refresh(); setManualBooking(null); }} />}
    </main>
  );
}

export default Admin;
