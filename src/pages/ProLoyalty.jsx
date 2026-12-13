import { useEffect, useRef, useState } from "react";
import { ProTitle } from "../components/ProUI";
import PreviewDialog from "../components/PreviewDialog";
import { supabase } from "../services/supabase";

export default function ProLoyalty() {
  const [data, setData] = useState(null);
  const [search, setSearch] = useState("");
  const [email, setEmail] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const pending = useRef(false);

  useEffect(() => {
    let active = true;
    async function read() {
      try {
        const { data: result, error } = await supabase.rpc("loyalty_admin", { p_action: "list" });
        if (error || !result) throw error;
        if (active) setData(result);
      } catch {
        if (active) setMessage("Impossible de charger le programme de fidélité.");
      }
    }
    read();
    return () => { active = false; };
  }, []);

  async function change(action, args, success) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setMessage("");
    try {
      const { data: result, error } = await supabase.rpc("loyalty_admin", { p_action: action, ...args });
      if (error || !result) throw error;
      setData(result);
      setMessage(success);
      setConfirm(false);
    } catch {
      setMessage("La modification n’a pas été enregistrée. Réessaie.");
    } finally { pending.current = false; setBusy(false); }
  }

  const card = data?.cards.find(item => item.email === email);
  const term = search.trim().toLocaleLowerCase("fr");
  const cards = data?.cards.filter(item => (item.name || "").toLocaleLowerCase("fr").includes(term) || item.email.includes(term)) || [];
  function close() { if (!busy) { setEmail(""); setConfirm(false); setMessage(""); } }
  return <main className="pro-app-width pro-app-view">
    <ProTitle title="Fidélité" />
    {!data ? <p role="status">{message || "Chargement…"}</p> : <div className="pro-home-layout">
      <section>
        <h2>Programme</h2>
        <form className="pro-sheet-fields" key={data.goal + ":" + data.reward} onSubmit={event => {
          event.preventDefault();
          const fields = new FormData(event.currentTarget);
          change("program", { p_goal: Number(fields.get("goal")), p_reward: String(fields.get("reward")).trim() }, "Programme enregistré.");
        }}>
          <label>Tampons nécessaires<input type="number" name="goal" min={2} max={20} required defaultValue={data.goal} /></label>
          <label>Récompense<input name="reward" required maxLength={80} defaultValue={data.reward} /></label>
          <button type="submit" className="pro-button pro-primary" disabled={busy}>Enregistrer le programme</button>
        </form>
        {!card && message && <p role="status">{message}</p>}
      </section>
      <section>
        <h2>Cartes clients</h2>
        <label className="pro-client-search">Rechercher un client<input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Nom ou e-mail" /></label>
        <div className="pro-app-lines">{cards.map(item => <button className="pro-app-row" type="button" key={item.email}
          onClick={() => { setMessage(""); setEmail(item.email); }}>
          <span><strong>{item.name || "Client"}</strong><small>{item.email}</small></span><b>{item.balance} / {data.goal}</b>
        </button>)}</div>
        {!cards.length && <p>Aucune carte trouvée.</p>}
      </section>
    </div>}
    {card && <PreviewDialog label="Carte de fidélité" onClose={close}>
      <section className="pro-panel pro-app-sheet">
        <header className="spread"><h2>{card.name || "Carte de fidélité"}</h2><button type="button" className="pro-button" disabled={busy} onClick={close}>Fermer</button></header>
        <p>{card.email}</p><p><strong>{card.balance} tampon(s)</strong> · {card.redeemed} récompense(s) utilisée(s)</p>
        {confirm ? <div className="pro-inline">
          <p>Confirmer « {data.reward} » et utiliser {data.goal} tampons ?</p>
          <button type="button" className="pro-button" disabled={busy} onClick={() => setConfirm(false)}>Retour</button>
          <button type="button" className="pro-button pro-primary" disabled={busy} onClick={() => change("redeem", { p_email: email }, "Récompense validée.")}>Confirmer</button>
        </div> : <div className="pro-inline">
          <button type="button" className="pro-button pro-primary" disabled={busy} onClick={() => change("add", { p_email: email }, "Tampon ajouté.")}>Ajouter un tampon</button>
          <button type="button" className="pro-button" disabled={busy || card.balance < 1} onClick={() => change("remove", { p_email: email }, "Tampon retiré.")}>Retirer un tampon</button>
          <button type="button" className="pro-button" disabled={busy || card.balance < data.goal} onClick={() => setConfirm(true)}>Valider la récompense</button>
        </div>}
        {message && <p role="status">{message}</p>}
      </section>
    </PreviewDialog>}
  </main>;
}
