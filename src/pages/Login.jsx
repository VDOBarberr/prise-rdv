import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../services/supabase";

export default function Login() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setLoading(true);
    setMessage("");
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: form.get("email").trim(),
        password: form.get("password"),
      });
      if (error) {
        setMessage("E-mail ou mot de passe incorrect.");
        return;
      }
      const { data: staff, error: authorizationError } = await supabase.rpc("is_booking_staff");
      if (authorizationError || staff !== true) {
        await supabase.auth.signOut();
        setMessage("Ce compte n’a pas accès à l’espace pro.");
        return;
      }
      navigate("/admin", { replace: true });
    } catch {
      setMessage("La connexion est momentanément indisponible.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="client-area studio-wrap">
      <div className="client-lead"><h1>Espace pro<span>.</span></h1><p>Connecte-toi pour gérer tes rendez-vous et tes disponibilités.</p></div>
      <form className="client-search" onSubmit={submit}>
        <label>E-mail<input type="email" name="email" autoComplete="username" required /></label>
        <label>Mot de passe<input type="password" name="password" autoComplete="current-password" required /></label>
        {message && <p role="alert">{message}</p>}
        <button type="submit" className="studio-button" disabled={loading}>{loading ? "Connexion…" : "Se connecter ↗"}</button>
      </form>
    </main>
  );
}
