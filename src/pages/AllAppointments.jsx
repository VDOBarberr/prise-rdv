import PreviewDialog from "../components/PreviewDialog";
import { APPOINTMENT_STATUSES } from "../services/schedule";
import BookingTimeSelect from "../components/BookingTimeSelect";
import { useEffect, useState, useMemo, useCallback } from "react";
import { supabase } from "../services/supabase";

// ---------------------------------------------------------------------------
// Constantes et fonctions pures hors du composant
// ---------------------------------------------------------------------------

const PAGE_SIZE = 50;

// Comparateur de texte créé une seule fois (bien plus rapide que localeCompare à chaque comparaison)
const collator = new Intl.Collator();

const SORTERS = {
  "date-asc": (a, b) => a.at - b.at,
  "date-desc": (a, b) => b.at - a.at,
  "created-desc": (a, b) => b.created - a.created,
  "created-asc": (a, b) => a.created - b.created,
  "name-asc": (a, b) => collator.compare(a.item.name || "", b.item.name || ""),
  "name-desc": (a, b) => collator.compare(b.item.name || "", a.item.name || ""),
};

// Convertit la date + heure en objet Date JS valide (supporte "09h00", "09:00", "9h", etc.)
function getAppointmentDateTime(item) {
  if (!item || !item.date) return new Date(0);

  try {
    const dateStr = String(item.date).split("T")[0].trim();
    const [year, month, day] = dateStr.split("-").map(Number);

    if (!year || !month || !day) return new Date(0);

    let hours = 0;
    let minutes = 0;

    if (item.time) {
      const cleanedTime = String(item.time).toLowerCase().replace("h", ":").trim();
      const parts = cleanedTime.split(":");
      hours = parseInt(parts[0], 10) || 0;
      minutes = parseInt(parts[1], 10) || 0;
    }

    return new Date(year, month - 1, day, hours, minutes, 0);
  } catch (err) {
    console.error("Erreur de format de date pour le rendez-vous :", item, err);
    return new Date(0);
  }
}

// Calculs lourds faits UNE fois par rendez-vous (et non à chaque frappe ou comparaison de tri)
function prepareRow(item) {
  const lower = (value) => (value ? String(value).toLowerCase() : "");
  return {
    item,
    at: getAppointmentDateTime(item).getTime(),
    created: new Date(item.created_at || item.created_time || item.id || 0).getTime() || 0,
    search: [lower(item.name), lower(item.email), lower(item.phone), lower(item.service), lower(item.date)],
  };
}

function useDebounced(value, delay = 200) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

const LABEL_CLASS = "block text-[9px] uppercase tracking-[0.25em] text-gray-400 font-black mb-1.5";
const INPUT_CLASS =
  "w-full bg-[#F8F8FA] border border-black/10 p-3.5 rounded-2xl text-xs font-semibold outline-none focus:border-black focus:bg-white transition-colors";

// Fond : dégradés radiaux au lieu de gros flous (même ambiance, bien moins coûteux à peindre)
function EditModal({ appointment, saving, onSave, onDelete, onClose }) {
  const [draft, setDraft] = useState(appointment);
  const setField = (key, value) => setDraft((prev) => ({
    ...prev,
    [key]: value,
    ...(key === "date" && value !== prev.date ? { time: "" } : {}),
  }));

  return (
    <PreviewDialog label="Modifier le rendez-vous" onClose={onClose}>
      <div className="w-full max-w-lg rounded-[2.5rem] p-6 sm:p-10 shadow-2xl max-h-[90vh] overflow-y-auto bg-white border border-black/10 relative">

        {/* HEADER MODALE */}
        <div className="flex items-center justify-between mb-8 border-b border-black/5 pb-5">
          <div>
            <span className="text-[9px] uppercase tracking-[0.35em] text-gray-400 font-black block mb-1">
              Édition Rapide
            </span>
            <h2 className="font-serif text-2xl sm:text-3xl font-black text-[#070709]">Modifier le RDV</h2>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="w-10 h-10 rounded-full bg-black/5 hover:bg-black hover:text-white flex items-center justify-center font-bold text-base transition-[background-color,color,transform] duration-300 active:scale-90 cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* FORMULAIRE */}
        <div className="space-y-4">
          <div>
            <label className={LABEL_CLASS}>Nom du client</label>
            <input
              type="text"
              value={draft.name || ""}
              onChange={(e) => setField("name", e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLASS}>Téléphone</label>
              <input
                type="tel"
                value={draft.phone || ""}
                onChange={(e) => setField("phone", e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className={LABEL_CLASS}>Email</label>
              <input
                type="email"
                value={draft.email || ""}
                onChange={(e) => setField("email", e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLASS}>Date</label>
              <input
                type="date"
                value={draft.date?.split("T")[0] || ""}
                onChange={(e) => setField("date", e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className={LABEL_CLASS}>Heure</label>
              <BookingTimeSelect
                appointment={appointment}
                date={draft.date?.split("T")[0] || ""}
                time={draft.time || ""}
                onChange={(value) => setField("time", value)}
                className={`${INPUT_CLASS} cursor-pointer`}
              />
            </div>
          </div>

          <div>
            <label className={LABEL_CLASS}>Prestation</label>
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
          <div className="flex gap-3 pt-6">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="flex-1 border border-black/10 py-4 rounded-2xl text-xs font-black uppercase tracking-wider hover:bg-gray-100 transition-colors cursor-pointer disabled:opacity-50"
            >
              Annuler
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() => onSave(draft)}
              className="flex-1 bg-[#070709] text-white py-4 rounded-2xl text-xs font-black uppercase tracking-wider shadow-lg hover:bg-gray-800 transition-[background-color,transform] active:scale-95 cursor-pointer disabled:opacity-50"
            >
              {saving ? "Sauvegarde..." : "Sauvegarder"}
            </button>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={onDelete}
            className="w-full border border-red-500/20 text-red-600 hover:bg-red-500 hover:text-white py-3.5 rounded-2xl text-xs font-black uppercase tracking-wider transition-colors duration-300 mt-2 cursor-pointer disabled:opacity-50"
          >
            Supprimer ce rendez-vous
          </button>
        </div>

      </div>
    </PreviewDialog>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
function AllAppointments() {
  const [appointments, setAppointments] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [editingAppointment, setEditingAppointment] = useState(null);
  const [saving, setSaving] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // Onglet actif : 'upcoming' (À venir) ou 'past' (Passés)
  const [activeTab, setActiveTab] = useState("upcoming");

  // Tri : 'date-asc', 'date-desc', 'created-desc', 'created-asc', 'name-asc', 'name-desc'
  const [sortBy, setSortBy] = useState("date-asc");

  // "Maintenant" stable, rafraîchi chaque minute (avant : nouvelle valeur à chaque rendu,
  // ce qui rendait tous les useMemo inutiles)
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);

  // La recherche s'applique 200 ms après la dernière frappe
  const debouncedQuery = useDebounced(searchQuery, 200);

  const fetchAppointments = useCallback(async () => {
    setLoading(true);
    // REMARQUE: pas de .order("created_at") (erreur SQL 42703 : la colonne n'existe pas)
    const { data, error } = await supabase.from("appointments").select("*");

    if (error) {
      console.error("Erreur chargement rendez-vous :", error);
    } else {
      setAppointments(data || []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    const timer = setTimeout(fetchAppointments, 0);
    return () => clearTimeout(timer);
  }, [fetchAppointments]);

  // Dates, timestamps et textes de recherche calculés une seule fois par rendez-vous
  const rows = useMemo(() => appointments.map(prepareRow), [appointments]);

  // Compteurs globaux en un seul passage
  const { upcomingCount, pastCount } = useMemo(() => {
    let upcoming = 0;
    for (const row of rows) if (row.at >= nowMs) upcoming++;
    return { upcomingCount: upcoming, pastCount: rows.length - upcoming };
  }, [rows, nowMs]);

  // FILTRAGE (onglet + recherche) puis TRI
  const processedRows = useMemo(() => {
    const query = debouncedQuery.trim().toLowerCase();

    const list = rows.filter((row) => {
      const matchesTab = activeTab === "upcoming" ? row.at >= nowMs : row.at < nowMs;
      if (!matchesTab) return false;
      return !query || row.search.some((field) => field.includes(query));
    });

    const compare = SORTERS[sortBy];
    return compare ? list.sort(compare) : list;
  }, [rows, activeTab, debouncedQuery, sortBy, nowMs]);


  const visibleRows = useMemo(() => processedRows.slice(0, visibleCount), [processedRows, visibleCount]);

  const handleEdit = useCallback((item) => setEditingAppointment({ ...item }), []);

  // MODIFICATION AVEC SYNCHRONISATION DES CRÉNEAUX
  async function saveAppointment(draft) {
    if (!editingAppointment || saving) return;

    setSaving(true);

    const newDate = draft.date?.split("T")[0];
    const newTime = draft.time;

    const updatedFields = {
      name: draft.name,
      phone: draft.phone,
      email: draft.email,
      service: draft.service,
      date: newDate,
      time: newTime,
      status: draft.status || "Confirmé",
    };

    try {
      const { error } = await supabase
        .from("appointments")
        .update(updatedFields)
        .eq("id", draft.id)
        .select("id")
        .single();
      if (error) throw error;

      setAppointments((prev) =>
        prev.map((item) =>
          item.id === draft.id ? { ...item, ...updatedFields } : item
        )
      );

      setEditingAppointment(null);
    } catch (error) {
      console.error("Erreur lors de la modification du rendez-vous :", error);

      alert(["23P01", "23514"].includes(error?.code)
        ? "Ce créneau est indisponible. Choisissez-en un autre."
        : "Erreur lors de la modification du rendez-vous.");
    } finally {
      setSaving(false);
    }
  }

  // SUPPRESSION SANS REREQUÊTAGE COMPLET
  async function deleteAppointment() {
    if (!editingAppointment) return;

    const confirmation = window.confirm("Voulez-vous vraiment supprimer ce rendez-vous ?");
    if (!confirmation) return;

    const idToDelete = editingAppointment.id;
    setSaving(true);

    const { error } = await supabase.from("appointments").delete().eq("id", idToDelete);

    setSaving(false);

    if (error) {
      console.error(error);
      alert("Erreur lors de la suppression.");
      return;
    }

    setAppointments((prev) => prev.filter((item) => item.id !== idToDelete));
    setEditingAppointment(null);
  }

  return (
    <main className="pro-view">
      <header className="pro-heading"><div><p>Gestion des clients</p><h1>Rendez-vous</h1></div></header>
      <section className="pro-panel">
        <div className="pro-toolbar">
          <div className="pro-inline" aria-label="Période">
            {[["upcoming", "À venir", upcomingCount], ["past", "Passés", pastCount]].map(([key, label, count]) => (
              <button className="pro-button" aria-pressed={activeTab === key} key={key} type="button"
                onClick={() => { setActiveTab(key); setVisibleCount(PAGE_SIZE); }}>{label} · {count}</button>
            ))}
          </div>
          <label>Rechercher
            <input type="search" placeholder="Nom, e-mail ou téléphone" value={searchQuery}
              onChange={event => { setSearchQuery(event.target.value); setVisibleCount(PAGE_SIZE); }} />
          </label>
          <label>Trier par
            <select value={sortBy} onChange={event => { setSortBy(event.target.value); setVisibleCount(PAGE_SIZE); }}>
              <option value="date-asc">Date croissante</option><option value="date-desc">Date décroissante</option>
              <option value="name-asc">Nom A–Z</option><option value="name-desc">Nom Z–A</option>
              <option value="created-desc">Saisie récente</option><option value="created-asc">Saisie ancienne</option>
            </select>
          </label>
        </div>
        {loading ? <p role="status">Chargement…</p> : visibleRows.length === 0 && <p>Aucun rendez-vous trouvé.</p>}
        <ul className="pro-records">
          {visibleRows.map(({ item }) => <li key={item.id}>
            <div><strong>{item.name}</strong><small>{item.service}</small></div>
            <div><strong>{item.date?.split("T")[0]?.split("-").reverse().join("/")} · {item.time}</strong><small>{item.status || "Confirmé"}</small></div>
            <div><small>{item.phone}</small><small>{item.email}</small></div>
            <button type="button" className="pro-button" onClick={() => handleEdit(item)}>Modifier</button>
          </li>)}
        </ul>
        {processedRows.length > visibleCount && <button className="pro-button" type="button" onClick={() => setVisibleCount(count => count + PAGE_SIZE)}>Afficher plus</button>}
      </section>
      {editingAppointment && <EditModal key={editingAppointment.id} appointment={editingAppointment} saving={saving}
        onSave={saveAppointment} onDelete={deleteAppointment} onClose={() => setEditingAppointment(null)} />}
    </main>
  );
}

export default AllAppointments;
