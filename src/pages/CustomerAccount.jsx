import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { createCustomerClient } from "../services/supabase";
import { appointmentClock, bookingDateLabel, bookingMonthLabel, parisClock } from "../services/parisBooking";
import AdminPush from "../components/AdminPush";
import { Icon } from "../components/ScreenUI";
import "./customerAccount.css";

const client = createCustomerClient();

function Tickets({ title, appointments }) {
  return <section className="lookup-result">
    <h2>{title}</h2>
    {appointments.length ? <div className="lookup-tickets">{appointments.map(a => <article className="lookup-ticket" key={a.id}>
      <time className="lookup-ticket-date" dateTime={a.date} aria-label={bookingDateLabel(a.date)}>
        <b>{Number(a.date.slice(8, 10))}</b><small>{bookingMonthLabel(a.date)}</small>
      </time>
      <div className="lookup-ticket-detail"><div><h3>{a.service}</h3><p>{bookingDateLabel(a.date)} · {a.time}</p></div>
        <span className={"lookup-status" + (a.status && a.status !== "Confirmé" ? " inactive" : "")}>{a.status || "Confirmé"}</span></div>
    </article>)}</div> : <p>Aucun rendez-vous dans cette liste.</p>}
  </section>;
}

export default function CustomerAccount() {
  const [session, setSession] = useState(undefined);
  const [account, setAccount] = useState(null);
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [sent, setSent] = useState(false);
  const [cooldown, setCooldown] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [params, setParams] = useSearchParams();
  const loyalty = params.get("onglet") === "fidelite";
  const codeInput = useRef(null);
  const userId = session?.user?.id;

  useEffect(() => {
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, current) => setSession(current));
    return () => subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!cooldown) return;
    const timer = setTimeout(() => setCooldown(false), 90000);
    return () => clearTimeout(timer);
  }, [cooldown]);
  useEffect(() => { if (sent) codeInput.current?.focus(); }, [sent]);
  useEffect(() => {
    if (!userId) return;
    let active = true;
    async function read() {
      try {
        const { data, error } = await client.rpc("loyalty_account");
        if (error || !data) throw error;
        if (active) setAccount({ userId, revision, data });
      } catch {
        if (active) setAccount({ userId, revision, error: true });
      }
    }
    read();
    return () => { active = false; };
  }, [userId, revision]);
  useEffect(() => {
    if (!userId) return;
    const refresh = () => { if (document.visibilityState === "visible") setRevision(value => value + 1); };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [userId]);

  async function sendCode(event) {
    event?.preventDefault();
    if (busy || cooldown) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(client.supabaseUrl + "/functions/v1/loyalty-otp", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: email.trim() }),
        signal: AbortSignal.timeout(22000),
      });
      if (!response.ok) throw new Error("Envoi indisponible");
      setSent(true);
      setCooldown(true);
      setMessage("Si cette adresse a été utilisée pour réserver, tu recevras un code. Pense à vérifier les indésirables.");
    } catch {
      setMessage("Impossible de demander un code pour le moment. Réessaie.");
    } finally { setBusy(false); }
  }

  async function verify(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const { error } = await client.auth.verifyOtp({ email: email.trim().toLowerCase(), token: token.trim(), type: "email" });
      if (error) throw error;
      setSent(false);
      setToken("");
    } catch {
      setMessage("Le code est incorrect ou expiré. Vérifie-le ou demande un nouveau code.");
    } finally { setBusy(false); }
  }

  async function logout() {
    setBusy(true);
    setMessage("");
    try {
      const registration = await navigator.serviceWorker?.getRegistration("/");
      const subscription = await registration?.pushManager?.getSubscription();
      if (subscription) {
        const { error } = await client.rpc("loyalty_push_device", { p_action: "disable", p_endpoint: subscription.endpoint });
        if (error) throw error;
      }
    } catch {
      // La session doit pouvoir être fermée même si le navigateur bloque l'accès au service worker.
    }
    try {
      const { error } = await client.auth.signOut({ scope: "local" });
      if (error) throw error;
      setAccount(null);
      setEmail("");
      setSent(false);
      setToken("");
    } catch {
      setMessage("Impossible de se déconnecter. Réessaie.");
    } finally { setBusy(false); }
  }

  const result = account?.userId === userId && account?.revision === revision ? account : null;
  const data = result?.data;
  const today = parisClock();
  const upcoming = (data?.appointments || []).filter(a => (!a.status || a.status === "Confirmé") && appointmentClock(a.date, a.time) >= today).reverse();
  const history = (data?.appointments || []).filter(a => !upcoming.includes(a));

  return <main className="inner screen lookup-screen customer-account">
    <div className="lookup-layout">
      <header className="lookup-intro">
        <div className="lookup-art" aria-hidden="true"><Icon name="users" /></div>
        <h1>Mon espace</h1>
        <p>{session ? session.user.email : "Retrouve tes rendez-vous et ta carte de fidélité avec un code reçu par e-mail."}</p>
        <Link to="/reservation">Réserver sans compte <Icon name="arrow" /></Link>
      </header>
      <div>
        {session === undefined ? <p role="status">Vérification de la connexion…</p> : !session ? <>
          {sent ? <form className="lookup-form" onSubmit={verify}>
            <p>Adresse utilisée · <strong>{email}</strong></p>
            <label>Code reçu par e-mail<input ref={codeInput} value={token} onChange={event => setToken(event.target.value)} inputMode="numeric"
              autoComplete="one-time-code" pattern="[0-9]{6,10}" maxLength={10} required /></label>
            <button type="submit" className="btn lookup-search" disabled={busy}>Valider le code <Icon name="arrow" /></button>
            <div className="account-actions">
              <button type="button" className="btn" onClick={sendCode} disabled={busy || cooldown}>Renvoyer le code</button>
              <button type="button" className="btn" onClick={() => { setSent(false); setToken(""); setMessage(""); }}>Changer d’adresse</button>
            </div>
          </form> : <form className="lookup-form" onSubmit={sendCode}>
            <label>Adresse e-mail utilisée pour réserver<input value={email} onChange={event => setEmail(event.target.value)} type="email" autoComplete="email" maxLength={254} required /></label>
            <button type="submit" className="btn lookup-search" disabled={busy || !email}>{busy ? "Demande du code…" : "Recevoir un code"} <Icon name="arrow" /></button>
            <small>La connexion est mémorisée dans ce navigateur jusqu’à la déconnexion ou à l’effacement des données du site.</small>
          </form>}
          <Link className="btn account-guest-link" to="/mes-rendez-vous">Rechercher par nom et téléphone</Link>
        </> : <>
          <div className="account-tabs" aria-label="Contenu de mon espace">
            <button type="button" aria-pressed={!loyalty} onClick={() => setParams({})}>Mes rendez-vous</button>
            <button type="button" aria-pressed={loyalty} onClick={() => setParams({ onglet: "fidelite" })}>Ma fidélité</button>
          </div>
          {!result ? <p className="account-state" role="status">Chargement…</p> : result.error ? <div className="account-state">
            <p role="alert">Impossible de charger ton espace.</p>
            <button type="button" className="btn" onClick={() => setRevision(value => value + 1)}>Réessayer</button>
          </div> : loyalty ? <section className="account-loyalty">
            <h2>Carte de fidélité</h2><p>{data.balance} tampon(s) · Objectif de {data.goal}</p>
            <div className="account-stamps" aria-hidden="true">{Array.from({ length: data.goal }, (_, i) =>
              <span key={i} className={i < data.balance ? "filled" : ""}>{i < data.balance ? "✓" : i + 1}</span>)}</div>
            <strong>{data.reward}</strong><p>{data.balance >= data.goal ? "Récompense disponible. Présente ta carte au salon." : "Un tampon par rendez-vous terminé."}</p>
            {data.redeemed > 0 && <p>{data.redeemed} récompense(s) utilisée(s).</p>}
          </section> : <>
            <Tickets title="À venir" appointments={upcoming} />
            <Tickets title="Historique" appointments={history} />
          </>}
          <AdminPush key={userId} customerClient={client} />
          <button type="button" className="btn account-guest-link" disabled={busy} onClick={logout}>Se déconnecter</button>
        </>}
        {message && <p className="account-state" role="status">{message}</p>}
      </div>
    </div>
  </main>;
}
