import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import PreviewDialog from "../components/PreviewDialog";
import { Icon } from "../components/ScreenUI";
import { ProTitle } from "../components/ProUI";
import { supabase } from "../services/supabase";
import { bookingDateLabel } from "../services/parisBooking";

const pageSize = 100;
const clientKey = row => [row.name?.trim().toLocaleLowerCase("fr"), row.phone?.replace(/\D/g, "") || row.email?.toLowerCase()].join("|");

export default function ProClients() {
  const [search, setSearch] = useState("");
  const [visible, setVisible] = useState(pageSize);
  const [result, setResult] = useState(null);
  const [selected, setSelected] = useState(null);
  const query = search.trim().replace(/[%_*]/g, "");
  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      try {
        let request = supabase.from("appointments").select("id,name,phone,email,date,time,service,status").order("date", { ascending: false }).order("id", { ascending: false });
        if (query) request = request.ilike("name", "%" + query + "%");
        const { data, error } = await request.limit(visible + 1);
        if (error) throw error;
        if (active) setResult({ query, visible, rows: (data || []).slice(0, visible), more: data.length > visible });
      } catch {
        if (active) setResult({ query, visible, error: true });
      }
    }, 170);
    return () => { active = false; clearTimeout(timer); };
  }, [query, visible]);
  const current = result?.query === query && result?.visible === visible ? result : null;
  const clients = new Map();
  for (const row of current?.rows || []) {
    const key = clientKey(row);
    if (!clients.has(key)) clients.set(key, []);
    clients.get(key).push(row);
  }
  return <main className="pro-app-width pro-app-view">
    <ProTitle title="Clients" />
    <label className="pro-client-search">Rechercher un client
      <input type="search" value={search} onChange={event => { setSearch(event.target.value); setVisible(pageSize); }} placeholder="Nom ou prénom" />
    </label>
    {!current ? <p role="status">Chargement…</p> : current.error ? <p role="alert">Impossible de charger le répertoire.</p> : <>
      <div className="pro-app-lines">{[...clients].map(([key, history]) => (
        <button type="button" className="pro-app-row" key={key} onClick={() => setSelected(history)}>
          <span><strong>{history[0].name || "Client"}</strong><small>{history[0].phone || history[0].email || "Coordonnées indisponibles"}</small></span><Icon name="arrow" />
        </button>
      ))}</div>
      {clients.size === 0 && <p>Aucun client trouvé.</p>}
      {current.more && <button className="pro-button pro-settings-action" type="button" onClick={() => setVisible(count => count + pageSize)}>Charger plus de rendez-vous</button>}
    </>}
    {selected && <PreviewDialog label="Fiche client" onClose={() => setSelected(null)}>
      <section className="pro-panel pro-app-sheet">
        <header className="spread"><h2>{selected[0].name}</h2><button className="pro-button" type="button" onClick={() => setSelected(null)}>Fermer</button></header>
        {selected[0].phone && <a className="pro-button" href={"tel:" + selected[0].phone.replace(/[^+\d]/g, "")}>Appeler</a>}
        {selected[0].email && <p>{selected[0].email}</p>}
        <h3>Historique chargé</h3>
        <div className="pro-app-lines">{selected.map(a => <Link className="pro-app-row" key={a.id} to={"/admin/agenda?date=" + a.date.slice(0, 10) + "&rdv=" + a.id}>
          <span><strong>{a.service}</strong><small>{bookingDateLabel(a.date)} · {a.time}</small></span><small>{a.status || "Confirmé"}</small>
        </Link>)}</div>
      </section>
    </PreviewDialog>}
  </main>;
}
