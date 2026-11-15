import React, { useEffect, useState, useRef } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../services/supabase";

// 🏷️ TARIFAIRE DE TES PRESTATIONS
const TARIFS_SERVICES = {
  // Prestations ajoutées / mises à jour
  "Coupe + Barbe": 20,
  "Coupe": 15,
  "Coupe Transformation": 20,

  // Esthétique / Onglerie / Ongles
  "Pose Américaine": 45,
  "Gainage VSP": 35,
  "Remplissage VSP": 30,
  "Pose Vernis Semi-Permanent": 25,
  "Dépose": 10,
  "Nail Art": 5,
};

// Noms en minuscules calculés une seule fois (avant : recalculés pour chaque rendez-vous)
const TARIFS_ENTRIES = Object.entries(TARIFS_SERVICES).map(([name, price]) => [name.toLowerCase(), price]);

const MONTHS = [
  "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
  "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre",
];

// Prix écrit dans le nom du service par la page de réservation, ex. "Coupe + Taille Barbe (20€)"
const PRICE_IN_SERVICE = /\((\d+(?:[.,]\d+)?)\s*€\s*\)/;

const numberFormat = new Intl.NumberFormat("fr-FR");
const formatEuros = (value) => `${numberFormat.format(value)} €`;

function getPrice(item) {
  // 1. Colonne de prix explicite, si elle existe
  const rawPrice = item.price ?? item.prix ?? item.amount ?? item.total;
  let price = 0;

  if (typeof rawPrice === "number" && rawPrice > 0) {
    price = rawPrice;
  } else if (typeof rawPrice === "string") {
    price = parseFloat(rawPrice.replace(/[^0-9,-]/g, "").replace(",", ".")) || 0;
  }
  if (price > 0 || !item.service) return price;

  const serviceName = item.service.trim();

  // 2. Prix indiqué entre parenthèses dans le service (format de la page de réservation)
  const inName = serviceName.match(PRICE_IN_SERVICE);
  if (inName) {
    const parsed = parseFloat(inName[1].replace(",", "."));
    if (parsed > 0) return parsed;
  }

  // 3. Tarifaire : nom exact, sinon premier tarif dont le nom est contenu dans le service
  if (TARIFS_SERVICES[serviceName] !== undefined) return TARIFS_SERVICES[serviceName];

  const lowerName = serviceName.toLowerCase();
  const found = TARIFS_ENTRIES.find(([key]) => lowerName.includes(key));
  return found ? found[1] : 0;
}

function computeStats(appointments) {
  const monthlyTotals = Array(12).fill(0);
  const monthlyCounts = Array(12).fill(0);
  let yearSum = 0;

  for (const item of appointments) {
    if (item.status === "Annulé" || !item.date) continue;

    const monthIndex = new Date(item.date).getMonth();
    const price = getPrice(item);

    monthlyTotals[monthIndex] += price;
    monthlyCounts[monthIndex] += 1;
    yearSum += price;
  }

  return {
    months: MONTHS.map((month, index) => ({
      month,
      total: monthlyTotals[index],
      count: monthlyCounts[index],
    })),
    total: yearSum,
  };
}

function ChiffreAffaires() {
  const [selectedYear, setSelectedYear] = useState(() => new Date().getFullYear());
  const [stats, setStats] = useState({ months: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  // Années déjà chargées : revenir sur une année est instantané (le cache disparaît en quittant la page)
  const cacheRef = useRef(new Map());

  useEffect(() => {
    const cached = cacheRef.current.get(selectedYear);
    if (cached) {
      setStats(cached);
      setError(false);
      setLoading(false);
      return;
    }

    // Évite qu'une réponse lente d'une année précédente écrase l'année affichée
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(false);

      try {
        const { data, error: queryError } = await supabase
          .from("appointments")
          .select("*")
          .gte("date", `${selectedYear}-01-01`)
          // "< 1er janvier suivant" plutôt que "<= 31 décembre" : un rendez-vous du 31 décembre
          // ne peut plus être oublié si la colonne est un timestamp
          .lt("date", `${selectedYear + 1}-01-01`);

        if (queryError) throw queryError;
        if (cancelled) return;

        const computed = computeStats(data || []);
        cacheRef.current.set(selectedYear, computed);
        setStats(computed);
      } catch (err) {
        console.error("Erreur lors du calcul du CA :", err);
        if (!cancelled) setError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [selectedYear]);

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-[#070709] p-6 md:p-12 font-sans select-none">
      <div className="max-w-6xl mx-auto space-y-8">

        {/* HEADER */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <Link
              to="/admin"
              className="text-xs font-black uppercase tracking-widest text-gray-500 hover:text-black transition-colors mb-2 inline-block"
            >
              ← Retour au planning
            </Link>
            <h1 className="text-4xl md:text-5xl font-black uppercase tracking-tight">
              Chiffre d'Affaires
            </h1>
          </div>

          <div className="flex items-center gap-3 bg-white p-2 rounded-full border border-black/10 shadow-sm">
            <button
              onClick={() => setSelectedYear((y) => y - 1)}
              className="w-10 h-10 rounded-full bg-black text-white font-bold hover:bg-gray-800 transition-colors"
            >
              ←
            </button>
            <span className="font-bold text-sm px-4">{selectedYear}</span>
            <button
              onClick={() => setSelectedYear((y) => y + 1)}
              className="w-10 h-10 rounded-full bg-black text-white font-bold hover:bg-gray-800 transition-colors"
            >
              →
            </button>
          </div>
        </div>

        {/* TOTAL ANNUEL */}
        <div className="bg-[#070709] text-white p-8 md:p-10 rounded-[2.5rem] shadow-xl">
          <span className="text-[10px] uppercase tracking-[0.35em] text-gray-400 font-extrabold block mb-2">
            Total annuel ({selectedYear})
          </span>
          <div className="text-5xl md:text-6xl font-black">
            {loading || error ? "..." : formatEuros(stats.total)}
          </div>
        </div>

        {/* DETAILS MENSUELS */}
        <div className="bg-white/80 rounded-[2.5rem] p-8 border border-black/10 shadow-sm">
          <h2 className="text-2xl font-bold mb-6">Détail par mois</h2>

          {loading ? (
            <p className="text-gray-500 text-sm italic">Chargement des données...</p>
          ) : error ? (
            <p className="text-red-600 text-sm font-bold">
              Impossible de charger les données de {selectedYear}. Réessayez.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {stats.months.map((stat) => (
                <div
                  key={stat.month}
                  className="p-5 rounded-2xl bg-[#FAFAF8] border border-black/5 flex items-center justify-between"
                >
                  <div>
                    <h3 className="font-bold text-base">{stat.month}</h3>
                    <p className="text-xs text-gray-500">{stat.count} prestations enregistrées</p>
                  </div>
                  <div className="text-right">
                    <span className="font-black text-lg text-[#070709]">{formatEuros(stat.total)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

      </div>
    </div>
  );
}

export default ChiffreAffaires;
