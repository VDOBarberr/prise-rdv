import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { supabase } from "../services/supabase";

export default function ProtectedRoute({ children }) {
  const [session, setSession] = useState(undefined);
  const [authorization, setAuthorization] = useState(null);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, current) => {
      setSession(current);
    });
    return () => subscription.unsubscribe();
  }, []);

  const identity = session?.user?.id;
  useEffect(() => {
    if (!identity) return;
    let active = true;
    supabase.rpc("is_booking_staff").then(({ data, error }) => {
      if (active) setAuthorization({ identity, allowed: !error && data === true });
    });
    return () => { active = false; };
  }, [identity]);

  if (session === undefined || (identity && authorization?.identity !== identity)) {
    return <p className="studio-wrap vdo-booking" role="status">Vérification de la connexion…</p>;
  }
  if (!identity || !authorization?.allowed) return <Navigate to="/login" replace />;
  return children;
}
