import { useEffect, useRef, useState } from "react";
import { supabase } from "../services/supabase";

const vapidKey = import.meta.env.VITE_PUSH_VAPID_PUBLIC_KEY?.trim();
const supported = window.isSecureContext && "serviceWorker" in navigator &&
  "PushManager" in window && "Notification" in window;
const standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;
const needsInstall = !standalone && (/iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

async function deviceAction(client, rpc, action, subscription, keys = {}) {
  const { data, error } = await client.rpc(rpc, {
    p_action: action,
    p_endpoint: subscription.endpoint,
    ...keys,
  });
  if (error) throw error;
  return data;
}

function subscriptionKey(key) {
  const raw = atob(key.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (char) => char.charCodeAt(0));
}

function needsNewKey(subscription, key) {
  const saved = subscription?.options.applicationServerKey;
  return saved && (saved.byteLength !== key.length ||
    new Uint8Array(saved).some((byte, index) => byte !== key[index]));
}

export default function AdminPush({ customerClient } = {}) {
  const client = customerClient || supabase;
  const rpc = customerClient ? "loyalty_push_device" : "booking_push_device";
  const worker = useRef(null);
  const currentSubscription = useRef(null);
  const [state, setState] = useState("loading");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!vapidKey || !supported || needsInstall) return;
    let mounted = true;
    async function initialize() {
      try {
        await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });
        worker.current = await navigator.serviceWorker.ready;
        const subscription = await worker.current.pushManager.getSubscription();
        currentSubscription.current = subscription;
        const active = subscription && !needsNewKey(subscription, subscriptionKey(vapidKey)) &&
          Notification.permission === "granted" &&
          await deviceAction(client, rpc, "status", subscription);
        if (mounted) setState(active ? "enabled" : "ready");
      } catch {
        if (mounted) setState("error");
      }
    }
    initialize();
    return () => { mounted = false; };
  }, [client, rpc]);

  async function enable() {
    setBusy(true);
    setMessage("");
    try {
      if (Notification.permission === "denied") {
        setMessage("Autorisez les notifications dans les réglages de votre appareil, puis réessayez.");
        return;
      }
      const manager = worker.current.pushManager;
      const key = subscriptionKey(vapidKey);
      let subscription = currentSubscription.current;
      if (needsNewKey(subscription, key)) {
        await deviceAction(client, rpc, "disable", subscription);
        await subscription.unsubscribe();
        currentSubscription.current = null;
        subscription = null;
      }
      // On a fresh install this starts the iOS permission prompt directly from the tap.
      subscription ??= await manager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      currentSubscription.current = subscription;
      const { keys } = subscription.toJSON();
      if (!await deviceAction(client, rpc, "enable", subscription, { p_p256dh: keys.p256dh, p_auth: keys.auth })) {
        setMessage("Cet appareil est déjà associé à un autre compte.");
        return;
      }
      setState("enabled");
      setMessage("Notifications activées sur cet appareil.");
    } catch {
      setMessage(Notification.permission === "denied" ?
        "Autorisez les notifications dans les réglages de votre appareil, puis réessayez." :
        "Impossible d’activer les notifications. Réessayez.");
    } finally {
      setBusy(false);
    }
  }

  async function manage(action) {
    setBusy(true);
    try {
      const subscription = await worker.current.pushManager.getSubscription();
      if (!subscription) {
        currentSubscription.current = null;
        setState("ready");
        setMessage("Réactivez les notifications sur cet appareil.");
        return;
      }
      const success = await deviceAction(client, rpc, action, subscription);
      if (action === "disable") {
        setState("ready");
        setMessage("Notifications désactivées sur cet appareil.");
      } else {
        if (success) {
          setMessage("Test mis en file. Attendez environ une minute.");
        } else if (await deviceAction(client, rpc, "status", subscription)) {
          setMessage("Patientez une minute entre deux tests.");
        } else {
          setState("ready");
          setMessage("Réactivez les notifications sur cet appareil.");
        }
      }
    } catch {
      setMessage("L’action a échoué. Réessayez.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="pro-panel pro-push">
      <summary>{customerClient ? "Notifications téléphone" : "Notifications"}</summary>
      {!vapidKey ? <p>Les notifications seront disponibles après leur configuration.</p> :
        needsInstall ? <p>Sur iPhone ou iPad, ouvrez le site dans Safari, touchez Partager, puis « Sur l’écran d’accueil ». Ouvrez ensuite VDO Barber depuis son icône.</p> :
        !supported ? <p>Les notifications sont indisponibles dans ce navigateur.</p> :
        state === "loading" ? <p>Préparation des notifications…</p> :
        state === "error" ? <p>Impossible de préparer les notifications. Rechargez la page pour réessayer.</p> :
        <div className="pro-push-actions">
          {state === "enabled" ? <>
            <button type="button" className="pro-button pro-primary" disabled={busy} onClick={() => manage("test")}>Tester les notifications</button>
            <button type="button" className="pro-button" disabled={busy} onClick={() => manage("disable")}>Désactiver sur cet appareil</button>
          </> : <button type="button" className="pro-button pro-primary" disabled={busy} onClick={enable}>Activer les notifications</button>}
        </div>}
      <p role="status" hidden={!message}>{message}</p>
    </details>
  );
}
