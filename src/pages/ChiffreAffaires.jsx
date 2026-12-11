import { useEffect, useState } from "react";
import { occupiesTime } from "../services/schedule";
import { supabase } from "../services/supabase";
import { todayInParis } from "../services/parisBooking";
import { euro } from "../services/bookingPrice";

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

const periods = ["Aujourd’hui", "Cette semaine", "Ce mois", "Cette année", "Personnalisée"];
const dayMs = 86400000;
const shift = (date, days) => new Date(Date.parse(date) + days * dayMs).toISOString().slice(0, 10);

function boundaries(period, today, custom, year) {
  if (period === "Personnalisée") return custom;
  if (period === "Aujourd’hui") return [today, today];
  if (period === "Cette semaine") {
    const monday = shift(today, -((new Date(today).getUTCDay() + 6) % 7));
    return [monday, shift(monday, 6)];
  }
  if (period === "Ce mois") {
    const date = new Date(today);
    const end = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
    return [today.slice(0, 8) + "01", end];
  }
  return [year + "-01-01", year + "-12-31"];
}

async function collect(createQuery) {
  const size = 500;
  const rows = [];
  for (let offset = 0; ; offset += size) {
    const { data, error } = await createQuery().range(offset, offset + size - 1);
    if (error) throw error;
    rows.push(...(data || []));
    if ((data || []).length < size) return rows;
  }
}

export default function ChiffreAffaires() {
  const today = todayInParis();
  const [period, setPeriod] = useState(periods[0]);
  const [year, setYear] = useState(() => Number(today.slice(0, 4)));
  const [custom, setCustom] = useState([today, today]);
  const [result, setResult] = useState(null);
  const [chart, setChart] = useState("");
  const [first, last] = boundaries(period, today, custom, year);
  const key = first + ":" + last;
  useEffect(() => {
    let current = true;
    async function read() {
      try {
        const [appointments, payments] = await Promise.all([
          collect(() => supabase.from("appointments").select("id,date,service,status").gte("date", first).lte("date", last).order("id")),
          collect(() => supabase.from("booking_staff_details").select("appointment_id,paid_amount,paid_at")
            .gte("paid_at", shift(first, -1) + "T00:00:00Z").lt("paid_at", shift(last, 2) + "T00:00:00Z").order("appointment_id")),
        ]);
        if (current) setResult({ key, appointments, payments: payments.filter(payment => {
          const day = todayInParis(new Date(payment.paid_at));
          return day >= first && day <= last;
        }) });
      } catch {
        if (current) setResult({ key, error: true });
      }
    }
    read();
    return () => { current = false; };
  }, [first, last, key]);
  const data = result?.key === key ? result : null;
  const all = data?.appointments || [];
  const active = all.filter(occupiesTime);
  const paid = data?.payments || [];
  const cash = paid.reduce((sum, item) => sum + Number(item.paid_amount), 0);
  const forecast = active.reduce((sum, item) => sum + getPrice(item), 0);
  const services = new Map();
  for (const item of active) {
    const label = String(item.service || "Prestation").replace(PRICE_IN_SERVICE, "").trim();
    const existing = services.get(label) || { count: 0, amount: 0 };
    services.set(label, { count: existing.count + 1, amount: existing.amount + getPrice(item) });
  }
  const ranked = [...services].sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]));
  const monthly = period === "Cette année" ? computeStats(all).months : [];
  const metrics = [
    ["Encaissé", euro.format(cash)],
    ["Prévisionnel", euro.format(forecast)],
    ["Prestations terminées", all.filter(a => a.status === "Effectué").length],
    ["Panier moyen encaissé", paid.length ? euro.format(cash / paid.length) : "—"],
    ["Annulations", all.filter(a => a.status === "Annulé").length],
    ["Absences", all.filter(a => a.status === "Absent").length],
  ];
  return <main className="pro-app-width pro-app-view">
    <header className="pro-app-title"><h1>Statistiques</h1></header>
    <p className="pro-now-date">Suivi des réservations et des encaissements.</p>
    <label className="pro-client-search">Période<select value={period} onChange={event => { setPeriod(event.target.value); setChart(""); }}>
      {periods.map(value => <option key={value}>{value}</option>)}
    </select></label>
    {period === "Cette année" && <div className="pro-inline">
      <button type="button" className="pro-button" aria-label="Année précédente" onClick={() => setYear(value => value - 1)}>‹</button><strong>{year}</strong>
      <button type="button" className="pro-button" aria-label="Année suivante" onClick={() => setYear(value => value + 1)}>›</button>
    </div>}
    {period === "Personnalisée" && <div className="pro-inline pro-stats-range">
      <label>Du<input type="date" value={custom[0]} max={custom[1]} onChange={event => {
        const value = event.target.value; if (value) setCustom(previous => [value, previous[1] < value ? value : previous[1]]);
      }} /></label>
      <label>Au<input type="date" value={custom[1]} min={custom[0]} onChange={event => {
        const value = event.target.value; if (value) setCustom(previous => [previous[0] > value ? value : previous[0], value]);
      }} /></label>
    </div>}
    {!data ? <p role="status">Chargement…</p> : data.error ? <p role="alert">Impossible de charger les chiffres.</p> : <>
      <dl className="pro-home-metrics">{metrics.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <section className="pro-stats-section pro-months">
        <h2>Prestations les plus réservées</h2>
        {ranked.length === 0 && <p>Aucune prestation sur cette période.</p>}
        {ranked.map(([label, value]) => <section key={label}>
          <button type="button" className="pro-app-row" aria-expanded={chart === label} onClick={() => setChart(chart === label ? "" : label)}>
            <strong>{label}</strong><b>{value.count}</b>
          </button>
          <meter aria-label={label} min={0} max={ranked[0][1].count} value={value.count} />
          {chart === label && <p>{euro.format(value.amount)} prévus</p>}
        </section>)}
      </section>
      {monthly.length > 0 && <section className="pro-panel pro-months pro-stats-section">
        <h2>Par mois</h2>{monthly.map(item => <div key={item.month}><span>{item.month}</span><meter aria-label={item.month} min={0}
          max={Math.max(1, ...monthly.map(m => m.total))} value={item.total} /><span>{euro.format(item.total)} prévus</span></div>)}
      </section>}
    </>}
  </main>;
}
