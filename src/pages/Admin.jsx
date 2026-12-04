import BookingTimeSelect from "../components/BookingTimeSelect";
import React, { useEffect, useState, useMemo, useCallback, useRef } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../services/supabase";

// ---------------------------------------------------------------------------
// Constantes et fonctions pures hors du composant (jamais recréées au rendu)
// ---------------------------------------------------------------------------
const DAYS_ORDER = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];

const TIMES = [
  "09h00", "10h00", "11h00", "12h00", "13h00",
  "14h00", "15h00", "16h00", "17h00", "18h00",
];

// Seulement les colonnes réellement utilisées par la page
const APPOINTMENT_COLUMNS = "id,name,phone,email,service,date,time";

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
const STYLES = `
  @keyframes subtlePulse {
    0%, 100% { transform: scale(1); }
    50% { transform: scale(1.1); }
  }

  @keyframes lightSweep {
    0% { transform: translateX(-150%) skewX(-25deg); }
    100% { transform: translateX(250%) skewX(-25deg); }
  }

  @keyframes weekIn {
    from { opacity: 0; transform: translateY(12px) scale(0.98); }
    to { opacity: 1; transform: none; }
  }

  .anim-pulse { animation: subtlePulse 25s ease-in-out infinite; }

  .halo {
    background: radial-gradient(circle, rgba(0,0,0,0.045) 0%, rgba(0,0,0,0.018) 35%, transparent 70%);
  }

  .week-grid { animation: weekIn 0.25s cubic-bezier(0.16, 1, 0.3, 1) both; }

  .card-dash {
    background: rgba(255, 255, 255, 0.85);
    border: 1px solid rgba(0, 0, 0, 0.08);
    transition: background-color 0.35s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.35s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.35s cubic-bezier(0.16, 1, 0.3, 1);
  }

  .card-dash:hover {
    border-color: rgba(0, 0, 0, 0.18);
    box-shadow: 0 20px 40px -10px rgba(0, 0, 0, 0.08);
  }

  .btn-badass {
    position: relative;
    overflow: hidden;
    transition: transform 0.35s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.35s cubic-bezier(0.34, 1.56, 0.64, 1), background-color 0.35s ease, border-color 0.35s ease, color 0.35s ease;
    user-select: none;
  }

  .btn-badass::before {
    content: '';
    position: absolute;
    top: -50%;
    left: -50%;
    width: 50%;
    height: 200%;
    background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.45), transparent);
    transform: translateX(-150%) skewX(-25deg);
  }

  .btn-badass:hover::before {
    animation: lightSweep 0.85s ease-in-out infinite;
  }

  .btn-badass:hover {
    transform: translateY(-2px);
    box-shadow: 0 15px 30px -10px rgba(7, 7, 9, 0.3);
  }

  .btn-badass:active {
    transform: translateY(1px) scale(0.96) !important;
  }

  @media (prefers-reduced-motion: reduce) {
    .anim-pulse, .week-grid, .btn-badass:hover::before { animation: none; }
  }
`;

// Arrière-plan statique : élément créé une seule fois, React ne le recompare jamais
const BACKGROUND = (
  <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
    <div className="halo absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[700px] rounded-full anim-pulse" />
    <div
      className="absolute inset-0 opacity-[0.04]"
      style={{ backgroundImage: "radial-gradient(#000000 1px, transparent 1px)", backgroundSize: "32px 32px" }}
    />
  </div>
);

// ---------------------------------------------------------------------------
// Prochains rendez-vous : l'horloge (30 s) vit ici, pas dans la page entière
// ---------------------------------------------------------------------------
const UpcomingAppointments = React.memo(function UpcomingAppointments({ items, onSelect }) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  const upcoming = useMemo(() => {
    return items
      .filter((item) => item.date && item.time)
      .map((item) => ({ item, at: toDateTime(item) })) // date analysée une seule fois
      .filter(({ at }) => at > now)
      .sort((a, b) => a.at - b.at)
      .slice(0, 3)
      .map(({ item }) => item);
  }, [items, now]);

  return (
    <div className="card-dash rounded-3xl p-6 mb-8 shadow-sm border border-black/10 bg-white/60">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
          <h3 className="text-[10px] uppercase tracking-[0.3em] font-extrabold text-gray-600">
            Prochains rendez-vous
          </h3>
        </div>
        <Link
          to="/admin/rendez-vous"
          className="text-[10px] font-extrabold text-black hover:underline uppercase tracking-wider flex items-center gap-1"
        >
          Voir tout l'historique →
        </Link>
      </div>

      {upcoming.length === 0 ? (
        <p className="text-xs text-gray-400 font-medium italic">Aucun rendez-vous à venir pour le moment.</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {upcoming.map((item) => (
            <div
              key={item.id}
              onClick={() => onSelect({ ...item })}
              className="group relative bg-white/80 hover:bg-[#070709] hover:text-white p-4 rounded-2xl border border-black/5 hover:border-black transition-[background-color,border-color,box-shadow,color] duration-300 cursor-pointer flex items-center justify-between shadow-xs hover:shadow-lg"
            >
              <div className="overflow-hidden">
                <p className="font-serif font-bold text-sm truncate group-hover:text-white transition-colors">
                  {item.name}
                </p>
                <p className="text-[10px] text-gray-500 group-hover:text-gray-400 font-medium truncate">
                  {item.service || "Service non spécifié"}
                </p>
              </div>
              <div className="text-right shrink-0 ml-3">
                <span className="inline-block px-2.5 py-1 rounded-lg bg-black/5 group-hover:bg-white/10 text-[9px] font-bold group-hover:text-gray-200 transition-colors">
                  {item.date?.split("T")[0]} • {item.time}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
});

// ---------------------------------------------------------------------------
// Modale : le brouillon est local, donc chaque frappe ne re-rend plus toute la page
// ---------------------------------------------------------------------------
function EditModal({ appointment, onSave, onDelete, onClose }) {
  const [draft, setDraft] = useState(appointment);

  const setField = (key, value) => setDraft((prev) => ({
    ...prev,
    [key]: value,
    ...(key === "date" && value !== prev.date ? { time: "" } : {}),
  }));

  return (
    <div className="fixed inset-0 z-[999] bg-black/60 backdrop-blur-sm flex items-center justify-center p-6 animate-fade-in">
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
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
function Admin() {
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [availability, setAvailability] = useState([]); // semaine affichée
  const [appointments, setAppointments] = useState([]); // semaine affichée
  const [upcomingRaw, setUpcomingRaw] = useState([]); // prochains rendez-vous (petite liste)
  const [editingAppointment, setEditingAppointment] = useState(null);
  const [selectedDay, setSelectedDay] = useState(null);
  const [weekShift, setWeekShift] = useState(0); // déclenche l'animation à chaque changement de semaine
  const [loadingWeek, setLoadingWeek] = useState(true);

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

      const [availabilityRes, appointmentsRes] = await Promise.all([
        supabase.from("availability").select("date,time,active").gte("date", rangeFrom).lt("date", rangeTo),
        supabase.from("appointments").select(APPOINTMENT_COLUMNS).gte("date", rangeFrom).lt("date", rangeTo),
      ]);

      // Réponse obsolète (l'utilisateur a changé de semaine entre-temps) : on l'ignore
      if (requestId !== weekRequestId.current) return;

      if (availabilityRes.error) console.error("Erreur availability:", availabilityRes.error);
      if (appointmentsRes.error) console.error("Erreur appointments:", appointmentsRes.error);

      setAvailability(availabilityRes.data || []);
      setAppointments(appointmentsRes.data || []);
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
    loadWeek();
  }, [loadWeek]);

  useEffect(() => {
    loadUpcoming();
  }, [loadUpcoming]);

  const refresh = useCallback(
    () => Promise.all([loadWeek(true), loadUpcoming()]),
    [loadWeek, loadUpcoming]
  );

  // DÉCONNEXION
  async function handleLogout() {
    const { error } = await supabase.auth.signOut();
    if (error) {
      console.error("Erreur lors de la déconnexion :", error);
      alert("Erreur lors de la déconnexion.");
    } else {
      window.location.reload();
    }
  }

  // INDEXATION DES DONNÉES EN MÉMOIRE
  const availabilityMap = useMemo(() => {
    const map = new Map();
    availability.forEach((item) => {
      if (item.active && item.time) {
        map.set(`${item.date}_${item.time.replace(":", "h")}`, item);
      }
    });
    return map;
  }, [availability]);

  const appointmentsMap = useMemo(() => {
    const map = new Map();
    appointments.forEach((item) => {
      const dateStr = item.date?.split("T")[0];
      if (dateStr && item.time) {
        map.set(`${dateStr}_${item.time.replace(":", "h")}`, item);
      }
    });
    return map;
  }, [appointments]);

  // CHANGER DE SEMAINE : immédiat (plus d'attente artificielle de 200 ms)
  function changeWeek(value) {
    setCurrentDate((prev) => addDays(prev, value * 7));
    setSelectedDay(null); // le jour sélectionné appartient à l'ancienne semaine
    setWeekShift((prev) => prev + 1);
  }

  const isAvailable = (date, time) => availabilityMap.has(`${date}_${time}`);
  const getAppointment = (date, time) => appointmentsMap.get(`${date}_${time}`);

  // AJOUT DISPONIBILITÉ
  async function addAvailability(date, time) {
    if (isAvailable(date, time)) return;

    const [year, month, dayNum] = date.split("-").map(Number);
    const localDate = new Date(year, month - 1, dayNum);
    const day = localDate.toLocaleDateString("fr-FR", { weekday: "long" }).toLowerCase();

    const newAvailability = { date, day, time, active: true };

    setAvailability((prev) => [...prev, newAvailability]);

    const { error, data } = await supabase.from("availability").insert(newAvailability).select();

    if (error) {
      console.error(error);
      setAvailability((prev) => prev.filter((item) => !(item.date === date && item.time === time)));
    } else if (data && data.length > 0) {
      setAvailability((prev) => prev.map((item) => (item.date === date && item.time === time ? data[0] : item)));
    }
  }

  // SUPPRIMER DISPONIBILITÉ
  async function removeAvailability(date, time) {
    setAvailability((prev) => prev.filter((item) => !(item.date === date && item.time === time)));

    const { error } = await supabase
      .from("availability").delete().eq("date", date).in("time", [time, time.replace("h", ":")]);

    if (error) {
      console.error(error);
      await loadWeek(true);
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

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-[#070709] overflow-hidden relative selection:bg-black selection:text-white font-sans pb-28">

      <style>{STYLES}</style>

      {BACKGROUND}

      <div className="relative z-10 max-w-7xl mx-auto px-6 md:px-12 pt-10">

        {/* HEADER SECTION */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
          <div>
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-black/10 bg-black/5 text-[9px] tracking-[0.35em] uppercase text-gray-600 font-extrabold mb-4">
              <span className="w-1.5 h-1.5 rounded-full bg-black animate-pulse" />
              Panneau de Gestion
            </div>

            <h1 className="font-serif text-5xl sm:text-6xl md:text-7xl font-black uppercase tracking-tighter text-[#070709]">
              Mon <span className="italic font-light text-gray-500">Planning</span>
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-3 bg-white/80 p-2 rounded-full border border-black/10 shadow-sm">
              <button
                onClick={() => changeWeek(-1)}
                className="w-12 h-12 rounded-full bg-[#070709] text-white hover:bg-gray-800 transition-[background-color,transform] duration-300 flex items-center justify-center font-bold text-lg active:scale-90 shadow-md"
                title="Semaine précédente"
              >
                ←
              </button>
              <span className="text-xs font-black uppercase tracking-widest px-4 text-gray-600">
                Changer Semaine
              </span>
              <button
                onClick={() => changeWeek(1)}
                className="w-12 h-12 rounded-full bg-[#070709] text-white hover:bg-gray-800 transition-[background-color,transform] duration-300 flex items-center justify-center font-bold text-lg active:scale-90 shadow-md"
                title="Semaine suivante"
              >
                →
              </button>
            </div>

            {/* BOUTON TOUS LES RDV */}
            <Link
              to="/admin/rendez-vous"
              className="btn-badass bg-[#070709] text-white border border-black px-6 py-4 rounded-full text-xs font-black uppercase tracking-widest flex items-center gap-2.5 shadow-md active:scale-95"
              title="Consulter l'historique complet des rendez-vous"
            >
              <span className="text-sm">📋</span>
              <span>Tous les RDV</span>
            </Link>

            {/* BOUTON CHIFFRE D'AFFAIRES */}
            <Link
              to="/admin/chiffre-affaires"
              className="btn-badass bg-[#070709] text-white border border-black px-6 py-4 rounded-full text-xs font-black uppercase tracking-widest flex items-center gap-2.5 shadow-md active:scale-95"
              title="Consulter les statistiques financières"
            >
              <span className="text-sm">📊</span>
              <span>Chiffre d'Affaires</span>
            </Link>

            <button
              onClick={handleLogout}
              className="btn-badass bg-white/80 hover:bg-red-500 hover:text-white text-[#070709] border border-black/10 hover:border-red-500 px-6 py-4 rounded-full text-xs font-black uppercase tracking-widest flex items-center gap-2.5 shadow-sm active:scale-95"
              title="Se déconnecter de la session admin"
            >
              <span className="text-sm">⎋</span>
              <span>Déconnexion</span>
            </button>
          </div>
        </div>

        {/* ENCADRÉ PROCHAINS RENDEZ-VOUS */}
        <UpcomingAppointments items={upcomingRaw} onSelect={setEditingAppointment} />

        {/* LISTE DES JOURS (SEMAINE) */}
        <div
          key={weekShift}
          className={`${weekShift ? "week-grid " : ""}grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-4 mb-10`}
        >
          {weekDays.map((day) => {
            const isSelected = selectedDay?.date === day.date;

            return (
              <button
                key={day.date}
                onClick={() => setSelectedDay(day)}
                className={`
                  relative text-left p-5 rounded-3xl transition-[transform,box-shadow,background-color,border-color,color] duration-300 cursor-pointer overflow-hidden
                  ${
                    isSelected
                      ? "bg-[#070709] text-white shadow-xl scale-[1.03] ring-2 ring-black"
                      : "card-dash hover:bg-white"
                  }
                `}
              >
                <div
                  className={`text-[9px] uppercase tracking-[0.25em] font-extrabold mb-3 ${
                    isSelected ? "text-gray-400" : "text-gray-500"
                  }`}
                >
                  Jour
                </div>

                <div className="font-serif text-xl font-bold capitalize mb-1">{day.name}</div>

                <div className={`text-xs font-semibold ${isSelected ? "text-gray-300" : "text-gray-600"}`}>
                  {day.date}
                </div>

                {isSelected && (
                  <span className="absolute top-4 right-4 w-2.5 h-2.5 rounded-full bg-white shadow-glow" />
                )}
              </button>
            );
          })}
        </div>

        {/* AUCUN JOUR SÉLECTIONNÉ */}
        {!selectedDay && (
          <div className="card-dash rounded-[2.5rem] p-12 text-center shadow-lg my-12">
            <div className="w-16 h-16 rounded-full bg-[#070709] text-white flex items-center justify-center mx-auto mb-6 text-2xl font-black shadow-md">
              📅
            </div>
            <h2 className="font-serif text-2xl md:text-3xl font-bold text-[#070709] mb-2">
              Sélectionnez une journée
            </h2>
            <p className="text-gray-600 text-sm max-w-sm mx-auto font-light">
              Cliquez sur l'un des jours ci-dessus pour ouvrir les créneaux ou consulter les rendez-vous pris.
            </p>
          </div>
        )}

        {/* DETAIL DU JOUR SÉLECTIONNÉ */}
        {selectedDay && (
          <div className="card-dash rounded-[2.5rem] overflow-hidden shadow-2xl border border-black/10">
            <div className="p-8 md:p-10 border-b border-black/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white/50">
              <div>
                <span className="text-[10px] uppercase tracking-[0.35em] text-gray-600 font-extrabold block mb-1">
                  Planning du jour
                </span>
                <h2 className="font-serif text-3xl md:text-4xl font-black uppercase tracking-tight capitalize text-[#070709]">
                  {selectedDay.name}
                </h2>
              </div>
              <div className="inline-block px-5 py-2 rounded-full bg-black/5 text-xs font-black tracking-widest text-gray-700 border border-black/10">
                {selectedDay.date}
              </div>
            </div>

            {/* GRILLE DES CRÉNEAUX
                Pendant le chargement de la semaine, les clics sont bloqués : sans cela on pourrait
                "ouvrir" un créneau qui existe déjà et créer un doublon. */}
            <div
              aria-busy={loadingWeek}
              className={`p-6 md:p-8 space-y-4 transition-opacity duration-200 ${
                loadingWeek ? "opacity-60 pointer-events-none" : ""
              }`}
            >
              {[...new Set([
                ...TIMES,
                ...appointments
                  .filter((item) => item.date === selectedDay.date && item.time)
                  .map((item) => item.time.replace(":", "h")),
              ])].sort().map((time) => {
                const active = isAvailable(selectedDay.date, time);
                const appointment = getAppointment(selectedDay.date, time);
                const openingHour = TIMES.includes(time);

                return (
                  <div key={time} className="space-y-4">
                    {appointment && (
                      <div className="bg-[#070709] text-white rounded-2xl p-6 md:p-7 shadow-xl border border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-6 transition-transform hover:scale-[1.005]">
                        <div className="flex flex-col sm:flex-row sm:items-center gap-6 flex-1">
                          <div className="bg-white/10 px-5 py-3 rounded-xl border border-white/10 text-center sm:text-left shrink-0">
                            <span className="text-[8px] uppercase tracking-[0.3em] text-gray-400 font-extrabold block mb-0.5">
                              Heure
                            </span>
                            <span className="font-serif text-2xl font-bold">{appointment.time}</span>
                          </div>

                          <div>
                            <span className="text-[9px] uppercase tracking-[0.3em] text-gray-400 font-extrabold block mb-1">
                              Rendez-vous
                            </span>
                            <h3 className="font-serif text-2xl font-bold text-white mb-1">{appointment.name}</h3>
                            <span className="inline-block px-3 py-1 rounded-full bg-white/10 text-[10px] font-bold text-gray-300 uppercase tracking-widest">
                              {appointment.service}
                            </span>
                          </div>

                          <div className="sm:border-l border-white/10 sm:pl-6 text-xs text-gray-400 space-y-1">
                            <p className="font-semibold text-gray-300">📞 {appointment.phone}</p>
                            <p className="break-all font-light">✉️ {appointment.email}</p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setEditingAppointment({ ...appointment })}
                          className="px-6 py-3 rounded-xl border border-white/20 text-white text-[10px] font-black uppercase tracking-[0.25em] transition-[background-color,color,transform] hover:bg-white hover:text-black active:scale-95 shrink-0"
                        >
                          Modifier
                        </button>
                      </div>
                    )}
                    {openingHour && (
                      <button
                        onClick={() => {
                          if (active) {
                            removeAvailability(selectedDay.date, time);
                          } else {
                            addAvailability(selectedDay.date, time);
                          }
                        }}
                        className={`w-full flex items-center justify-between p-5 rounded-2xl border transition-[background-color,border-color,box-shadow] duration-300 cursor-pointer text-left ${
                          active
                            ? "bg-white border-black/20 shadow-sm hover:border-black hover:shadow-md"
                            : "bg-black/[0.02] border-dashed border-black/10 hover:border-black/30 hover:bg-white/60"
                        }`}
                      >
                        <div className="flex items-center gap-6">
                          <span className="font-serif text-xl font-bold w-16 text-[#070709]">{time}</span>
                          <span className="w-px h-8 bg-black/10" />
                          <div>
                            <span className="text-[9px] uppercase tracking-[0.25em] text-gray-500 font-extrabold block">
                              Statut du créneau
                            </span>
                            <span className={`text-sm font-bold ${active ? "text-black" : "text-gray-500"}`}>
                              {active ? "Créneau ouvert au public" : "Créneau fermé"}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <span className="hidden sm:block text-[10px] uppercase tracking-[0.2em] font-extrabold text-gray-500">
                            {active ? "Ouvert" : "Fermé"}
                          </span>
                          <div
                            className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-sm transition-[background-color,color,box-shadow,transform] duration-300 ${
                              active
                                ? "bg-[#070709] text-white shadow-md scale-105"
                                : "bg-gray-200 text-gray-500"
                            }`}
                          >
                            {active ? "✓" : "+"}
                          </div>
                        </div>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* MODALE DE MODIFICATION */}
        {editingAppointment && (
          <EditModal
            key={editingAppointment.id}
            appointment={editingAppointment}
            onSave={saveAppointment}
            onDelete={deleteAppointment}
            onClose={() => setEditingAppointment(null)}
          />
        )}

      </div>
    </div>
  );
}

export default Admin;
