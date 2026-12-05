import { useEffect, useState, useRef } from "react";
import { occupiesTime } from "../services/schedule";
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
  const monthlyRealized = Array(12).fill(0);
  let yearSum = 0;
  let yearRealized = 0;

  for (const item of appointments) {
    if (!occupiesTime(item) || !item.date) continue;

    const monthIndex = Number(item.date.slice(5, 7)) - 1;
    const price = getPrice(item);

    monthlyTotals[monthIndex] += price;
    monthlyCounts[monthIndex] += 1;
    yearSum += price;
    if (item.status === "Effectué") {
      monthlyRealized[monthIndex] += price;
      yearRealized += price;
    }
  }

  return {
    months: MONTHS.map((month, index) => ({
      month,
      total: monthlyTotals[index],
      count: monthlyCounts[index],
      realized: monthlyRealized[index],
    })),
    total: yearSum,
    realized: yearRealized,
  };
}

function ChiffreAffaires() {
  const [selectedYear, setSelectedYear] = useState(() => new Date().getFullYear());
  const [stats, setStats] = useState({ months: [], total: 0, realized: 0 });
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

  const currency = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 2 });
  const maximum = Math.max(1, ...stats.months.map(item => item.total));
  const totalCount = stats.months.reduce((sum, item) => sum + item.count, 0);
  return (
    <main className="pro-view">
      <header className="pro-heading"><div><p>Suivi d’activité</p><h1>Chiffre d’affaires</h1></div>
        <div className="pro-inline">
          <button type="button" className="pro-button" aria-label="Année précédente" onClick={() => setSelectedYear(year => year - 1)}>Préc.</button>
          <strong>{selectedYear}</strong>
          <button type="button" className="pro-button" aria-label="Année suivante" onClick={() => setSelectedYear(year => year + 1)}>Suiv.</button>
        </div>
      </header>
      {loading ? <p role="status">Chargement…</p> : error ? <p role="alert">Impossible de charger les chiffres.</p> : (
        <>
          <div className="pro-metrics">
            <div><span>Chiffre réalisé</span><strong>{currency.format(stats.realized)}</strong></div>
            <div><span>Chiffre prévu (réalisé inclus)</span><strong>{currency.format(stats.total)}</strong></div>
            <div><span>Rendez-vous comptabilisés</span><strong>{totalCount}</strong></div>
          </div>
          <section className="pro-panel pro-months">
            <h2>Par mois</h2>
            {stats.months.map(item => <div key={item.month}>
              <span>{item.month}</span><meter aria-label={item.month} min="0" max={maximum} value={item.total} />
              <span className="pro-month-values"><strong>{currency.format(item.realized)}</strong> réalisés<br />{currency.format(item.total)} prévus</span>
            </div>)}
          </section>
        </>
      )}
    </main>
  );
}

export default ChiffreAffaires;
