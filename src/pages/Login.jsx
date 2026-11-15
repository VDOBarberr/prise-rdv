import React, { useState } from "react";
import { supabase } from "../services/supabase";
import { useNavigate } from "react-router-dom";

// Styles hors du composant : chaîne constante.
// - halo en dégradé radial (au lieu d'un flou de 140px animé en continu)
// - plus de backdrop-filter sur la carte (le fond est quasi uni, aucun effet visible)
// - plus de "transition: all"
// - animations coupées si l'utilisateur demande moins de mouvement
const STYLES = `
  @keyframes subtlePulse {
    0%, 100% { transform: scale(1); }
    50% { transform: scale(1.1); }
  }

  @keyframes lightSweep {
    0% { transform: translateX(-150%) skewX(-25deg); }
    100% { transform: translateX(250%) skewX(-25deg); }
  }

  .anim-pulse { animation: subtlePulse 25s ease-in-out infinite; }

  .halo {
    background: radial-gradient(circle, rgba(0,0,0,0.05) 0%, rgba(0,0,0,0.02) 35%, transparent 70%);
  }

  .card-login {
    background: rgba(255, 255, 255, 0.85);
    border: 1px solid rgba(0, 0, 0, 0.08);
    box-shadow: 0 30px 60px -12px rgba(0, 0, 0, 0.08);
    transition: border-color 0.4s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.4s cubic-bezier(0.16, 1, 0.3, 1);
  }

  .card-login:hover {
    border-color: rgba(0, 0, 0, 0.15);
    box-shadow: 0 35px 70px -10px rgba(0, 0, 0, 0.12);
  }

  .btn-badass {
    position: relative;
    overflow: hidden;
    transition: transform 0.35s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.35s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.35s ease;
    user-select: none;
  }

  .btn-badass::before {
    content: '';
    position: absolute;
    top: -50%;
    left: -50%;
    width: 50%;
    height: 200%;
    background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.45), transparent);
    transform: translateX(-150%) skewX(-25deg);
  }

  .btn-badass:hover::before {
    animation: lightSweep 0.85s ease-in-out infinite;
  }

  .btn-badass:hover {
    transform: translateY(-3px) scale(1.02);
    box-shadow: 0 20px 40px -10px rgba(7, 7, 9, 0.35);
  }

  .btn-badass:active {
    transform: translateY(2px) scale(0.95) !important;
    box-shadow: 0 4px 10px rgba(0, 0, 0, 0.2) !important;
  }

  @media (prefers-reduced-motion: reduce) {
    .anim-pulse, .btn-badass:hover::before { animation: none; }
  }
`;

// Arrière-plan statique : créé une seule fois, React ne le recompare jamais
const BACKGROUND = (
  <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
    <div className="halo absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[700px] rounded-full anim-pulse" />
    <div
      className="absolute inset-0 opacity-[0.04]"
      style={{ backgroundImage: "radial-gradient(#000000 1px, transparent 1px)", backgroundSize: "32px 32px" }}
    />
  </div>
);

const INPUT_CLASS =
  "w-full bg-[#FAFAF8] border border-black/10 p-4 rounded-2xl text-black placeholder-gray-400 text-sm outline-none transition-[border-color,box-shadow,background-color,transform] duration-300 focus:border-black focus:ring-1 focus:ring-black focus:bg-white focus:scale-[1.01] shadow-sm";

function Login() {
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleLogin(e) {
    e.preventDefault();
    setError("");

    // Validation préalable côté client pour éviter des appels réseau inutiles
    if (!email.trim() || !password.trim()) {
      setError("Veuillez remplir tous les champs");
      return;
    }

    setLoading(true);

    try {
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (authError) {
        setError("Email ou mot de passe incorrect");
        setLoading(false);
        return;
      }

      navigate("/admin");
    } catch (err) {
      setError("Une erreur inattendue est survenue");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-[#070709] flex items-center justify-center px-6 relative overflow-hidden font-sans selection:bg-black selection:text-white">

      <style>{STYLES}</style>

      {BACKGROUND}

      {/* CONTENEUR FORMULAIRE */}
      <div className="relative z-10 w-full max-w-md card-login rounded-[2.5rem] p-8 md:p-12">

        {/* HEADER */}
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-black/10 bg-black/5 text-[9px] tracking-[0.35em] uppercase text-gray-600 font-extrabold mb-6">
            <span className="w-1.5 h-1.5 rounded-full bg-black animate-pulse" />
            Espace Privé
          </div>

          <h1 className="font-serif text-4xl md:text-5xl font-black uppercase tracking-tighter text-[#070709]">
            VDO <span className="italic font-light text-gray-500">Barber</span>
          </h1>

          <p className="text-gray-500 text-xs uppercase tracking-[0.25em] font-bold mt-2">
            Administration
          </p>
        </div>

        {/* FORMULAIRE */}
        <form onSubmit={handleLogin} className="space-y-5">

          {/* EMAIL */}
          <div>
            <label className="block text-[10px] uppercase tracking-[0.25em] text-gray-600 font-bold mb-2">
              Adresse email
            </label>
            <input
              type="email"
              required
              placeholder="admin@vdobarber.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          {/* MOT DE PASSE */}
          <div>
            <label className="block text-[10px] uppercase tracking-[0.25em] text-gray-600 font-bold mb-2">
              Mot de passe
            </label>
            <input
              type="password"
              required
              placeholder="••••••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          {/* ERREUR */}
          {error && (
            <div className="rounded-xl p-3 bg-red-500/10 border border-red-500/20 text-red-600 text-xs font-semibold text-center">
              {error}
            </div>
          )}

          {/* BOUTON SE CONNECTER */}
          <button
            type="submit"
            disabled={loading}
            className="btn-badass w-full bg-[#070709] text-white py-4 rounded-2xl uppercase tracking-[0.25em] text-xs font-black shadow-xl disabled:opacity-50 disabled:cursor-not-allowed mt-2"
          >
            {loading ? (
              <span className="inline-flex items-center gap-2">
                <span className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Connexion...
              </span>
            ) : (
              "Se connecter"
            )}
          </button>

        </form>

        {/* FOOTER DISCRET */}
        <div className="mt-10 pt-6 border-t border-black/5 text-center">
          <p className="text-[9px] uppercase tracking-[0.3em] text-gray-400 font-bold">
            Accès sécurisé • VDO Studio
          </p>
        </div>

      </div>
    </div>
  );
}

export default Login;
