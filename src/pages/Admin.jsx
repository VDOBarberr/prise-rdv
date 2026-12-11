import PreviewDialog from "../components/PreviewDialog";
import { BlockRange, ManualAppointment, OpenRange } from "../components/AdminScheduling";
import { APPOINTMENT_STATUSES, appointmentDuration, occupiesTime, timeInMinutes } from "../services/schedule";
import BookingTimeSelect from "../components/BookingTimeSelect";
import { useEffect, useState, useMemo, useCallback, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { supabase } from "../services/supabase";
import { parisClock, todayInParis } from "../services/parisBooking";

// ---------------------------------------------------------------------------
// Constantes et fonctions pures hors du composant (jamais recréées au rendu)
// ---------------------------------------------------------------------------
const DAYS_ORDER = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];


function formatDuration(minutes) {
  const hours = Math.floor(minutes / 60) + " h";
  return minutes % 60 ? hours + " " + String(minutes % 60).padStart(2, "0") : hours;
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
function Agenda({ requestedDate, requestedId, requestedSlot, availabilityOnly }) {
  const initialDate = requestedDate || todayInParis();
  const [agendaMode, setAgendaMode] = useState("Journée");
  const [editingAvailability, setEditingAvailability] = useState(false);
  const [manualBooking, setManualBooking] = useState(null);
  const [currentDate, setCurrentDate] = useState(() => new Date(initialDate + "T12:00:00"));
  const [appointments, setAppointments] = useState([]); // semaine affichée
  const [upcomingRaw, setUpcomingRaw] = useState([]); // prochains rendez-vous (petite liste)
  const [editingAppointment, setEditingAppointment] = useState(null);
  const [selectedDay, setSelectedDay] = useState(() => ({ date: initialDate }));
  const [loadingWeek, setLoadingWeek] = useState(true);

  const [savingOpening, setSavingOpening] = useState(false);
  const [openingRevision, setOpeningRevision] = useState(0);
  const [clientSlots, setClientSlots] = useState(null);
  const selectedDate = selectedDay?.date;
  const weekRequestId = useRef(0);
  const handledLink = useRef(false);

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
      rangeFrom: agendaMode === "Mois" ? formatDate(new Date(currentDate.getFullYear(), currentDate.getMonth(), 1)) : formatDate(addDays(monday, -1)),
      rangeTo: agendaMode === "Mois" ? formatDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1)) : formatDate(addDays(monday, 8)),
    };
  }, [currentDate, agendaMode]);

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
  useEffect(() => {
    if (handledLink.current || availabilityOnly) return;
    const appointment = appointments.find(item => String(item.id) === requestedId);
    const times = (slotsForDay?.data ?? []).map(slot => slot.time);
    if (!appointment && !times.includes(requestedSlot)) return;
    const timer = setTimeout(() => {
      handledLink.current = true;
      if (appointment) setEditingAppointment({ ...appointment });
      else setManualBooking({ date: selectedDate, times, initialTime: requestedSlot });
    });
    return () => clearTimeout(timer);
  }, [appointments, requestedId, requestedSlot, slotsForDay, selectedDate, availabilityOnly]);

  // CHANGER DE SEMAINE : immédiat (plus d'attente artificielle de 200 ms)
  function changeWeek(value) {
    setCurrentDate((prev) => addDays(prev, value * 7));
    setSelectedDay({ date: formatDate(addDays(new Date(selectedDate + "T12:00:00"), value * 7)) });
  }
  function changeMonth(value) {
    const next = new Date(currentDate.getFullYear(), currentDate.getMonth() + value, 1, 12);
    setCurrentDate(next);
    setSelectedDay({ date: formatDate(next) });
  }


  async function closeOpening(date, time) {
    if (savingOpening) return;
    setSavingOpening(true);
    try {
      const { error } = await supabase.rpc("set_booking_opening", {
        p_day: date,
        p_time: time,
        p_open: false,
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
  const today = todayInParis();
  const selectDay = day => { setSelectedDay(day); };
  const dateLabel = date => new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" })
    .format(new Date(date + "T12:00:00"));
  const hours = <section className="pro-week-hours" aria-label="Heures de la semaine" aria-live="polite">
    <div><h2>Heures réservées</h2><p>{dateLabel(weekStart)} – {dateLabel(weekEnd)}</p></div>
    <div><strong>{loadingWeek ? "…" : formatDuration(bookedMinutes)}</strong><p>{!loadingWeek && bookedThisWeek.length + " rendez-vous"}</p></div>
    <div className="pro-worked"><h2>Heures travaillées</h2><strong>{loadingWeek ? "…" : formatDuration(completedMinutes)}</strong>
      <p>{!loadingWeek && completedThisWeek.length + " rendez-vous effectués"}</p></div>
  </section>;
  const weekArrows = <div className="pro-inline">
    <button type="button" className="pro-button pro-week-arrow" aria-label={agendaMode === "Mois" ? "Mois précédent" : "Semaine précédente"}
      onClick={() => agendaMode === "Mois" ? changeMonth(-1) : changeWeek(-1)}>‹</button>
    <button type="button" className="pro-button pro-week-arrow" aria-label={agendaMode === "Mois" ? "Mois suivant" : "Semaine suivante"}
      onClick={() => agendaMode === "Mois" ? changeMonth(1) : changeWeek(1)}>›</button>
  </div>;
  const openingControls = <>
    <section className="pro-availability">
      <h2>Ouvrir des créneaux · {dateLabel(selectedDate)}</h2>
      <p>Indique quand tu peux recevoir. Les rendez-vous restent sur des créneaux de 45 min.</p>
      <OpenRange key={selectedDate} date={selectedDate} onOpened={() => setOpeningRevision(revision => revision + 1)} />
    </section>
  </>;

  if (availabilityOnly) return <main className="pro-app-width pro-app-view">
    <header className="pro-app-title"><h1>Disponibilités</h1></header>
    <p className="pro-now-date">Les rendez-vous existants restent protégés.</p>
    <div className="pro-home-layout">
      <section>
        <div className="spread"><h2>Horaires de la semaine<br /><small>{dateLabel(weekStart)} – {dateLabel(weekEnd)}</small></h2>{weekArrows}</div>
        <div className="pro-app-lines">{weekDays.map(day => <button key={day.date} type="button" className="pro-app-row"
          aria-pressed={selectedDate === day.date} onClick={() => { selectDay(day); setEditingAvailability(true); }}>
          <span><strong className="pro-capitalize">{day.name}</strong><small>{dateLabel(day.date)}</small></span><span aria-hidden="true">›</span>
        </button>)}</div>
      </section>
      <section><h2>Exceptions et blocages</h2><p>Choisissez un jour pour ouvrir une plage, fermer un créneau ou bloquer plusieurs heures.</p></section>
    </div>
    {editingAvailability && <PreviewDialog label="Modifier les disponibilités" onClose={() => setEditingAvailability(false)}>
      <section className="pro-panel pro-app-sheet">
        <header className="spread"><h2>Disponibilités · {dateLabel(selectedDate)}</h2>
          <button type="button" className="pro-button" onClick={() => setEditingAvailability(false)}>Fermer</button></header>
        {openingControls}
        <details className="pro-slots">
          <summary>Gérer les créneaux en ligne · {visibleStarts.size} libres</summary>
          {slotsForDay?.error && <p role="alert">Impossible de charger les créneaux.</p>}
          <div className="pro-inline">{availableTimes.map(time => <button key={time} type="button" className="pro-button" disabled={savingOpening}
            aria-label={"Fermer le créneau de " + time} onClick={() => closeOpening(selectedDate, time)}>{time} ×</button>)}</div>
          <BlockRange key={selectedDate} date={selectedDate} appointments={dayAppointments} onBlocked={() => setOpeningRevision(revision => revision + 1)} />
        </details>
      </section>
    </PreviewDialog>}
  </main>;

  const monthLabel = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" }).format(currentDate);
  const daysInMonth = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0).getDate();
  const monthOffset = (new Date(currentDate.getFullYear(), currentDate.getMonth(), 1).getDay() + 6) % 7;
  const visibleAppointments = agendaMode === "Liste" ? appointments.filter(item => item.date >= weekStart && item.date <= weekEnd)
    .sort((a, b) => a.date.localeCompare(b.date) || timeInMinutes(a.time) - timeInMinutes(b.time)) : dayAppointments;
  const timeline = [
    ...dayAppointments.filter(occupiesTime).map(item => ({ item, time: item.time, duration: appointmentDuration(item) })),
    ...availableTimes.map(time => ({ time, duration: 45 })),
  ].filter(item => Number.isFinite(timeInMinutes(item.time)));
  const nowMinutes = timeInMinutes(parisClock().slice(-5));
  const start = Math.floor(Math.min(9 * 60, ...timeline.map(item => timeInMinutes(item.time))) / 60) * 60;
  const end = Math.ceil(Math.max(19 * 60, ...timeline.map(item => timeInMinutes(item.time) + item.duration)) / 60) * 60;
  const px = minutes => Math.round(minutes * 1.24);

  return (
    <main className="pro-view">
      <header className="pro-heading">
        <div><h1>Agenda</h1></div>
        <button className="pro-button" type="button" onClick={() => {
          setCurrentDate(new Date(today + "T12:00:00"));
          selectDay({ date: today, name: "Aujourd’hui" });
        }}>Aujourd’hui</button>
      </header>
      <div className="pro-agenda-modes" aria-label="Mode d’affichage">
        {["Journée", "Semaine", "Mois", "Liste"].map(mode => <button className="pro-button" type="button" key={mode}
          aria-pressed={agendaMode === mode} onClick={() => setAgendaMode(mode)}>{mode}</button>)}
      </div>
      <div className="pro-dashboard">
        <section className="pro-panel">
          <div className="pro-week-head">
            <h2 className="pro-capitalize">{agendaMode === "Mois" ? monthLabel : dateLabel(weekStart) + " – " + dateLabel(weekEnd)}</h2>
            {weekArrows}
          </div>
          <label className="pro-date-jump">Aller à une date
            <input type="date" value={selectedDate} onChange={event => {
              const date = event.target.value;
              if (!date) return;
              setCurrentDate(new Date(date + "T12:00:00"));
              selectDay({ date });
            }} />
          </label>
          {agendaMode === "Mois" ? <div className="pro-month-picker" aria-label="Jours du mois">
            {DAYS_ORDER.map(day => <small key={day}>{day.slice(0, 3)}</small>)}
            {Array.from({ length: monthOffset }, (_, i) => <span key={"empty" + i} />)}
            {Array.from({ length: daysInMonth }, (_, i) => {
              const date = formatDate(new Date(currentDate.getFullYear(), currentDate.getMonth(), i + 1, 12));
              const count = appointments.filter(item => item.date === date && occupiesTime(item)).length;
              return <button type="button" className="pro-button" key={date} aria-pressed={selectedDate === date}
                aria-label={dateLabel(date) + ", " + count + " rendez-vous"} onClick={() => selectDay({ date })}>
                {i + 1}{count > 0 && <span aria-hidden="true"> •</span>}
              </button>;
            })}
          </div> : <div className="pro-days" aria-label="Jours de la semaine" aria-busy={loadingWeek}>
            {weekDays.map(day => {
              const count = appointments.filter(item => item.date?.split("T")[0] === day.date && occupiesTime(item)).length;
              return <button key={day.date} type="button" aria-pressed={selectedDate === day.date} onClick={() => selectDay(day)}>
                <span>{day.name.slice(0, 3)}.</span><strong>{Number(day.date.slice(-2))}</strong><small>{count} RDV</small>
              </button>;
            })}
          </div>}
          <div className="pro-day-detail">
            {openingControls}
            <div className="pro-week-head">
              <h2>Rendez-vous · {dateLabel(selectedDate)}</h2>
              <button type="button" className="pro-button pro-primary" disabled={availableTimes.length === 0}
                onClick={() => setManualBooking({ date: selectedDate, times: availableTimes, initialTime: "" })}>+ Ajouter un rendez-vous</button>
            </div>
            {loadingWeek ? <p role="status">Chargement…</p> : visibleAppointments.length === 0 && <p>Aucun rendez-vous sur cette période.</p>}
            {agendaMode === "Journée" && timeline.length > 0 && <div className="pro-timeline" aria-label="Agenda horaire" style={{ "--hour": px(60) + "px", height: px(end - start) }}>
              {Array.from({ length: (end - start) / 60 }, (_, i) => <small key={i} style={{ top: px(i * 60) }}>{Math.floor(start / 60) + i}h</small>)}
              {timeline.map(({ item, time, duration }) => <button className={"pro-timeline-event" + (item ? "" : " free")} type="button"
                key={item?.id ?? time} style={{ top: px(timeInMinutes(time) - start), height: px(duration) - 3 }}
                onClick={() => item ? setEditingAppointment({ ...item }) : setManualBooking({ date: selectedDate, times: availableTimes, initialTime: time })}>
                <strong>{time} · {item ? item.name : "Libre"}</strong><span>{item ? item.service + " · " + (item.status || "Confirmé") : "Ajouter un rendez-vous"}</span>
              </button>)}
              {selectedDate === today && nowMinutes >= start && nowMinutes < end &&
                <span className="pro-timeline-now" style={{ top: px(nowMinutes - start) }} aria-label="Heure actuelle" />}
            </div>}
            {visibleAppointments.filter(item => agendaMode !== "Journée" || !occupiesTime(item)).map(item => (
              <div className="pro-entry" key={item.id}>
                <strong>{agendaMode === "Liste" ? dateLabel(item.date) + " · " : ""}{item.time}</strong><div><b>{item.name}</b><small>{item.service} · {item.status || "Confirmé"}</small></div>
                <button className="pro-button" type="button" onClick={() => setEditingAppointment({ ...item })}>Modifier</button>
              </div>
            ))}
            <details className="pro-slots">
              <summary>Gérer les créneaux en ligne {slotsForDay && !slotsForDay.error && "· " + visibleStarts.size + " ouverts"}</summary>
              <div className="pro-inline" aria-live="polite">
                {!slotsForDay && <p>Chargement…</p>}
                {slotsForDay?.error && <p>Impossible de charger les créneaux.</p>}
                {slotsForDay && !slotsForDay.error && visibleStarts.size === 0 && <p>Aucun créneau ouvert.</p>}
                {availableTimes.map(time => (
                  <div className="pro-slot-pair" key={time}>
                    <button className="pro-button" type="button" aria-label={"Réserver à " + time}
                      onClick={() => setManualBooking({ date: selectedDate, times: availableTimes, initialTime: time })}>{time}</button>
                    <button className="pro-button" type="button" disabled={savingOpening}
                      aria-label={"Fermer le créneau de " + time} onClick={() => closeOpening(selectedDate, time)}>×</button>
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
          <Link className="studio-text-link" to="/admin/rendez-vous">Tous les rendez-vous</Link>
        </aside>
      </div>
      {agendaMode !== "Mois" && hours}
      {editingAppointment && <EditModal key={editingAppointment.id} appointment={editingAppointment}
        onSave={saveAppointment} onDelete={deleteAppointment} onClose={() => setEditingAppointment(null)} />}
      {manualBooking && <ManualAppointment {...manualBooking} onClose={() => setManualBooking(null)}
        onCreated={async () => { await refresh(); setManualBooking(null); }} />}
    </main>
  );
}

export default function Admin({ availabilityOnly = false }) {
  const [params] = useSearchParams();
  const date = params.get("date");
  return <Agenda key={params.toString()} requestedDate={/^\d{4}-\d{2}-\d{2}$/.test(date || "") && !Number.isNaN(new Date(date).getTime()) ? date : null}
    requestedId={params.get("rdv")} requestedSlot={params.get("creneau")} availabilityOnly={availabilityOnly} />;
}
