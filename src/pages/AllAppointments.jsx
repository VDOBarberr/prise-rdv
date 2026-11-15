import React, { useEffect, useState, useMemo, useCallback } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../services/supabase";

// ---------------------------------------------------------------------------
// Constantes et fonctions pures hors du composant
// ---------------------------------------------------------------------------
const TIMES = [
  "09h00", "10h00", "11h00", "12h00", "13h00",
  "14h00", "15h00", "16h00", "17h00", "18h00",
];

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
const BACKGROUND = (
  <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
    <div
      className="absolute top-0 right-1/4 w-[600px] h-[600px] rounded-full"
      style={{
        background:
          "radial-gradient(circle, rgba(233,213,255,0.32) 0%, rgba(191,219,254,0.16) 40%, transparent 70%)",
      }}
    />
    <div
      className="absolute bottom-1/3 left-10 w-[500px] h-[500px] rounded-full"
      style={{
        background:
          "radial-gradient(circle, rgba(254,243,199,0.42) 0%, rgba(255,228,230,0.22) 40%, transparent 70%)",
      }}
    />
    <div
      className="absolute inset-0 opacity-[0.02]"
      style={{ backgroundImage: "radial-gradient(#000000 1px, transparent 1px)", backgroundSize: "24px 24px" }}
    />
  </div>
);

// ---------------------------------------------------------------------------
// Ligne du tableau : mémorisée, elle ne se re-rend que si SON rendez-vous change
// ---------------------------------------------------------------------------
const AppointmentRow = React.memo(function AppointmentRow({ item, isPast, onEdit }) {
  return (
    <tr
      className={`group hover:bg-black/[0.02] transition-colors duration-200 ${
        isPast ? "opacity-75 bg-gray-50/50" : ""
      }`}
    >
      {/* NOM CLIENT */}
      <td className="py-5 px-6">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-black/5 group-hover:bg-black group-hover:text-white transition-colors duration-300 flex items-center justify-center font-bold text-xs shrink-0">
            {item.name ? item.name.charAt(0).toUpperCase() : "?"}
          </div>
          <div>
            <p className="font-serif font-bold text-base text-[#070709] group-hover:translate-x-0.5 transition-transform">
              {item.name}
            </p>
          </div>
        </div>
      </td>

      {/* CONTACT */}
      <td className="py-5 px-6 text-gray-600 space-y-1">
        <div className="flex items-center gap-1.5 font-semibold text-gray-800">
          <span className="text-[10px] text-gray-400">📞</span>
          <span>{item.phone}</span>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] text-gray-400 font-light">
          <span>✉️</span>
          <span>{item.email}</span>
        </div>
      </td>

      {/* PRESTATION */}
      <td className="py-5 px-6">
        <span className="inline-block px-3.5 py-1.5 rounded-xl bg-black/5 group-hover:bg-black/10 text-[10px] font-black text-gray-800 uppercase tracking-wider transition-colors">
          {item.service || "Non précisé"}
        </span>
      </td>

      {/* DATE DU RDV */}
      <td className="py-5 px-6">
        <div className="inline-flex flex-col">
          <span className="font-bold text-sm text-[#070709]">{item.date?.split("T")[0]}</span>
          <span className="text-[10px] font-extrabold uppercase tracking-widest text-gray-400">
            à {item.time}
          </span>
        </div>
      </td>

      {/* STATUT */}
      <td className="py-5 px-6">
        {isPast ? (
          <span className="inline-block px-3 py-1 rounded-full bg-gray-200 text-gray-600 text-[9px] font-black uppercase tracking-wider">
            Terminé
          </span>
        ) : (
          <span className="inline-block px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[9px] font-black uppercase tracking-wider">
            À venir
          </span>
        )}
      </td>

      {/* ACTION / MODIFIER */}
      <td className="py-5 px-6 text-right">
        <button
          type="button"
          onClick={() => onEdit(item)}
          className="px-4 py-2.5 rounded-xl bg-black/5 hover:bg-black hover:text-white border border-black/5 text-[10px] font-black uppercase tracking-wider transition-[background-color,color,transform] duration-300 shadow-xs active:scale-95 cursor-pointer"
        >
          Éditer
        </button>
      </td>
    </tr>
  );
});

// ---------------------------------------------------------------------------
// Modale : brouillon local, donc chaque frappe ne re-rend plus toute la page
// ---------------------------------------------------------------------------
function EditModal({ appointment, saving, onSave, onDelete, onClose }) {
  const [draft, setDraft] = useState(appointment);
  const setField = (key, value) => setDraft((prev) => ({ ...prev, [key]: value }));

  return (
    <div className="fixed inset-0 z-[999] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 animate-fade-in">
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
              <select
                value={draft.time || ""}
                onChange={(e) => setField("time", e.target.value)}
                className={`${INPUT_CLASS} cursor-pointer`}
              >
                {TIMES.map((timeOption) => (
                  <option key={timeOption} value={timeOption}>
                    {timeOption}
                  </option>
                ))}
              </select>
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

          {/* BOUTONS D'ACTION */}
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
    </div>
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
    fetchAppointments();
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

  // Retour à la première page quand le filtre, la recherche ou le tri change
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [activeTab, debouncedQuery, sortBy]);

  const visibleRows = useMemo(() => processedRows.slice(0, visibleCount), [processedRows, visibleCount]);

  const handleEdit = useCallback((item) => setEditingAppointment({ ...item }), []);

  // MODIFICATION AVEC SYNCHRONISATION DES CRÉNEAUX
  async function saveAppointment(draft) {
    if (!editingAppointment || saving) return;

    setSaving(true);

    const oldDate = editingAppointment.date?.split("T")[0];
    const oldTime = editingAppointment.time;
    const newDate = draft.date?.split("T")[0];
    const newTime = draft.time;

    const slotChanged = oldDate !== newDate || oldTime !== newTime;

    const updatedFields = {
      name: draft.name,
      phone: draft.phone,
      email: draft.email,
      service: draft.service,
      date: newDate,
      time: newTime,
    };

    let reservedNewSlotId = null;

    try {
      if (slotChanged) {
        if (!newDate || !newTime) {
          alert("Veuillez sélectionner une date et une heure valides.");
          return;
        }

        // Vérifier qu'aucun autre rendez-vous n'occupe déjà ce créneau.
        // La réservation conditionnelle dans availability ci-dessous reste
        // la protection principale contre deux modifications simultanées.
        const { data: conflictingAppointments, error: conflictError } = await supabase
          .from("appointments")
          .select("id")
          .eq("date", newDate)
          .eq("time", newTime)
          .neq("id", draft.id)
          .limit(1);

        if (conflictError) throw conflictError;

        if (conflictingAppointments?.length) {
          alert("Ce créneau est déjà réservé par un autre client.");
          return;
        }

        // Identifier l'ancien créneau pour pouvoir le libérer après
        // l'enregistrement réussi du nouveau rendez-vous.
        const { data: oldSlot, error: oldSlotError } = await supabase
          .from("availability")
          .select("id")
          .eq("date", oldDate)
          .eq("time", oldTime)
          .maybeSingle();

        if (oldSlotError) throw oldSlotError;

        // Bloquer le nouveau créneau uniquement s'il est encore actif.
        // Une seule modification peut ainsi obtenir cette ligne.
        const { data: newSlot, error: newSlotError } = await supabase
          .from("availability")
          .update({ active: false })
          .eq("date", newDate)
          .eq("time", newTime)
          .eq("active", true)
          .select("id")
          .maybeSingle();

        if (newSlotError) throw newSlotError;

        if (!newSlot) {
          alert("Ce nouveau créneau n'est plus disponible. Choisissez-en un autre.");
          return;
        }

        reservedNewSlotId = newSlot.id;

        // Mettre à jour le rendez-vous après avoir sécurisé le nouveau créneau.
        const { error: updateError } = await supabase
          .from("appointments")
          .update(updatedFields)
          .eq("id", draft.id);

        if (updateError) throw updateError;

        // Le nouveau rendez-vous est enregistré : on peut libérer l'ancien créneau.
        if (oldSlot) {
          const { error: releaseError } = await supabase
            .from("availability")
            .update({ active: true })
            .eq("id", oldSlot.id)
            .eq("active", false);

          if (releaseError) {
            console.error("Erreur lors de la libération de l'ancien créneau :", releaseError);
            alert(
              "Le rendez-vous a été déplacé, mais l'ancien créneau n'a pas pu être libéré. Vérifiez les disponibilités dans l'administration."
            );
          }
        } else {
          console.warn(
            "Ancien créneau introuvable dans availability :",
            oldDate,
            oldTime
          );
          alert(
            "Le rendez-vous a été déplacé, mais l'ancien créneau n'existe pas dans la table des disponibilités."
          );
        }
      } else {
        // Si seule une information client/prestation change, ne pas toucher
        // aux disponibilités.
        const { error: updateError } = await supabase
          .from("appointments")
          .update(updatedFields)
          .eq("id", draft.id);

        if (updateError) throw updateError;
      }

      setAppointments((prev) =>
        prev.map((item) =>
          item.id === draft.id ? { ...item, ...updatedFields } : item
        )
      );

      setEditingAppointment(null);
    } catch (error) {
      console.error("Erreur lors de la modification du rendez-vous :", error);

      // Si l'enregistrement du rendez-vous a échoué après réservation du
      // nouveau créneau, tenter de rendre ce dernier à nouveau disponible.
      if (reservedNewSlotId) {
        const { error: rollbackError } = await supabase
          .from("availability")
          .update({ active: true })
          .eq("id", reservedNewSlotId)
          .eq("active", false);

        if (rollbackError) {
          console.error("Erreur lors de la restauration du nouveau créneau :", rollbackError);
        }
      }

      alert("Erreur lors de la modification du rendez-vous. Vérifiez les données et réessayez.");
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
    <div className="min-h-screen bg-[#FAFAFC] text-[#070709] font-sans p-4 sm:p-8 md:p-12 pb-32 relative selection:bg-black selection:text-white">

      {BACKGROUND}

      <div className="relative z-10 max-w-6xl mx-auto space-y-8">

        {/* EN-TÊTE PRINCIPAL */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-black/5 pb-8">
          <div>
            <Link
              to="/admin"
              className="group inline-flex items-center gap-2 text-xs font-black uppercase tracking-widest text-gray-400 hover:text-black mb-4 transition-colors duration-300"
            >
              <span className="w-7 h-7 rounded-full bg-black/5 flex items-center justify-center group-hover:-translate-x-1 transition-transform">
                ←
              </span>
              <span>Retour au planning</span>
            </Link>

            <h1 className="font-serif text-4xl sm:text-6xl font-black uppercase tracking-tight text-[#070709]">
              Tous les <span className="italic font-light text-gray-400">Rendez-vous</span>
            </h1>
          </div>

          {/* BADGES STATISTIQUES EN EN-TÊTE */}
          <div className="flex items-center gap-3">
            <div className="bg-white/80 px-5 py-3 rounded-2xl border border-black/10 shadow-sm flex items-center gap-3">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
              <div>
                <span className="text-[9px] uppercase tracking-widest text-gray-400 font-extrabold block">
                  À venir
                </span>
                <span className="text-sm font-black tracking-tight">{upcomingCount} RDV</span>
              </div>
            </div>

            <div className="bg-black text-white px-5 py-3 rounded-2xl shadow-lg flex items-center gap-3">
              <div>
                <span className="text-[9px] uppercase tracking-widest text-gray-400 font-extrabold block">
                  Passés
                </span>
                <span className="text-sm font-black tracking-tight">{pastCount} RDV</span>
              </div>
            </div>
          </div>
        </div>

        {/* ONGLETS "À VENIR" ET "PASSÉS" */}
        <div className="flex items-center gap-3 border-b border-black/10 pb-4">
          <button
            onClick={() => setActiveTab("upcoming")}
            className={`px-6 py-3 rounded-2xl text-xs font-black uppercase tracking-wider transition-[transform,background-color,color,box-shadow,border-color] duration-300 cursor-pointer ${
              activeTab === "upcoming"
                ? "bg-black text-white shadow-lg scale-[1.02]"
                : "bg-white/80 text-gray-500 hover:text-black hover:bg-white border border-black/5"
            }`}
          >
            📅 Rendez-vous à venir ({upcomingCount})
          </button>

          <button
            onClick={() => setActiveTab("past")}
            className={`px-6 py-3 rounded-2xl text-xs font-black uppercase tracking-wider transition-[transform,background-color,color,box-shadow,border-color] duration-300 cursor-pointer ${
              activeTab === "past"
                ? "bg-black text-white shadow-lg scale-[1.02]"
                : "bg-white/80 text-gray-500 hover:text-black hover:bg-white border border-black/5"
            }`}
          >
            📜 Historique / Passés ({pastCount})
          </button>
        </div>

        {/* BARRE D'OUTILS ET DE RECHERCHE */}
        <div className="bg-white/80 border border-black/10 p-3 sm:p-4 rounded-3xl shadow-xl shadow-black/[0.02] space-y-3 md:space-y-0 md:flex md:items-center md:gap-4">

          {/* BARRE DE RECHERCHE */}
          <div className="relative flex-1">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 text-sm pointer-events-none">
              🔍
            </span>
            <input
              type="text"
              placeholder="Rechercher par client, téléphone, prestation, date..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-[#F4F4F6] focus:bg-white border border-transparent focus:border-black/20 pl-11 pr-10 py-3.5 rounded-2xl text-xs sm:text-sm font-semibold outline-none transition-colors duration-300 placeholder:text-gray-400"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-black/10 hover:bg-black hover:text-white text-xs font-bold transition-colors flex items-center justify-center cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>

          {/* MENU DÉROULANT DE TRI */}
          <div className="flex items-center gap-2 bg-[#F4F4F6] border border-transparent hover:border-black/10 px-4 py-2 rounded-2xl transition-colors shrink-0">
            <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">Trier :</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="bg-transparent text-xs font-black uppercase tracking-wider text-[#070709] outline-none cursor-pointer py-1.5"
            >
              <option value="date-asc">📅 Date RDV : Proche → Éloigné</option>
              <option value="date-desc">📅 Date RDV : Éloigné → Proche</option>
              <option value="created-desc">⚡ Prise de RDV : Récent → Ancien</option>
              <option value="created-asc">⚡ Prise de RDV : Ancien → Récent</option>
              <option value="name-asc">🔤 Nom : A → Z</option>
              <option value="name-desc">🔤 Nom : Z → A</option>
            </select>
          </div>
        </div>

        {/* LISTE DES RENDEZ-VOUS */}
        {loading ? (
          <div className="py-24 text-center space-y-4">
            <div className="w-8 h-8 border-2 border-black border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs font-extrabold uppercase tracking-widest text-gray-400">
              Chargement des données...
            </p>
          </div>
        ) : processedRows.length === 0 ? (
          <div className="bg-white/80 rounded-3xl p-16 text-center border border-black/10 shadow-sm space-y-4">
            <div className="w-16 h-16 rounded-full bg-black/5 flex items-center justify-center mx-auto text-2xl">
              📂
            </div>
            <p className="text-sm font-bold text-gray-600">
              {searchQuery
                ? "Aucun rendez-vous ne correspond à vos critères."
                : activeTab === "upcoming"
                ? "Aucun rendez-vous à venir pour le moment."
                : "Aucun rendez-vous passé enregistré dans l'historique."}
            </p>
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="text-xs font-black uppercase tracking-wider text-black underline hover:opacity-70 transition-opacity cursor-pointer"
              >
                Effacer la recherche
              </button>
            )}
          </div>
        ) : (
          <div className="bg-white/90 rounded-3xl border border-black/10 shadow-2xl shadow-black/[0.03] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-black/10 text-[9px] uppercase tracking-[0.25em] font-extrabold text-gray-400 bg-black/[0.01]">
                    <th className="py-5 px-6">Client</th>
                    <th className="py-5 px-6">Coordonnées</th>
                    <th className="py-5 px-6">Prestation</th>
                    <th className="py-5 px-6">RDV Prévu</th>
                    <th className="py-5 px-6">Statut</th>
                    <th className="py-5 px-6 text-right">Gestion</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5 text-xs font-medium">
                  {visibleRows.map((row) => (
                    <AppointmentRow
                      key={row.item.id}
                      item={row.item}
                      isPast={row.at < nowMs}
                      onEdit={handleEdit}
                    />
                  ))}
                </tbody>
              </table>
            </div>

            {processedRows.length > visibleCount && (
              <div className="border-t border-black/5 p-5 text-center space-y-3">
                <p className="text-[10px] font-extrabold uppercase tracking-widest text-gray-400">
                  {visibleRows.length} sur {processedRows.length} rendez-vous affichés
                </p>
                <button
                  type="button"
                  onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
                  className="px-6 py-3 rounded-2xl text-xs font-black uppercase tracking-wider bg-white/80 text-gray-500 hover:text-black hover:bg-white border border-black/5 transition-colors cursor-pointer"
                >
                  Afficher plus
                </button>
              </div>
            )}
          </div>
        )}

        {/* MODALE DE MODIFICATION */}
        {editingAppointment && (
          <EditModal
            key={editingAppointment.id}
            appointment={editingAppointment}
            saving={saving}
            onSave={saveAppointment}
            onDelete={deleteAppointment}
            onClose={() => setEditingAppointment(null)}
          />
        )}

      </div>
    </div>
  );
}

export default AllAppointments;
