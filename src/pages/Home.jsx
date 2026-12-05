import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { SERVICES } from "../services/menu";
import { CutGallery } from "./Prestations";
import { photos } from "../services/cutPhotos";

function Reveal({ children, className = "" }) {
  const panel = useRef(null);
  useEffect(() => {
    const element = panel.current;
    if (!window.IntersectionObserver || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      element.animate(
        [{ opacity: 0.3, transform: "translateY(22px)" }, { opacity: 1, transform: "translateY(0)" }],
        { duration: 540, easing: "cubic-bezier(.2,.65,.3,1)" },
      );
      observer.disconnect();
    }, { threshold: 0.14 });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return <div className={className} ref={panel}>{children}</div>;
}

export default function Home() {
  return (
    <main className="vdo-home">
      <section className="vdo-hero">
        <img className="vdo-hero-image" src={photos[0].image} alt="Mid Fade réalisé au studio VDO Barber" fetchPriority="high" />
        <div className="vdo-hero-content studio-wrap">
          <div className="vdo-intro"><span></span> Studio de coiffure masculine · Bouchoir</div>
          <h1 aria-label="VDO Barber">VDO<span>Barber</span></h1>
          <div className="vdo-hero-bottom">
            <p>Coupe sur mesure, dégradé et taille de barbe avec Victor.</p>
            <Link className="studio-button" to="/reservation">Prendre rendez-vous <span aria-hidden="true">↗</span></Link>
          </div>
        </div>
        <button type="button" className="vdo-down" onClick={() => document.getElementById("coupes").scrollIntoView()} aria-label="Découvrir les coupes">↓</button>
      </section>
      <section id="coupes" className="vdo-gallery-section">
        <Reveal className="studio-wrap">
          <div className="vdo-section-title">
            <h2>Les coupes<span>.</span></h2>
            <Link className="studio-text-link" to="/prestations">Toutes les prestations ↗</Link>
          </div>
          <CutGallery />
        </Reveal>
      </section>
      <section className="vdo-menu-section" id="tarifs">
        <Reveal className="studio-wrap vdo-menu-grid">
          <div>
            <h2>À la carte<span>.</span></h2>
            <Link className="studio-button studio-button-dark" to="/reservation">Réserver <span aria-hidden="true">↗</span></Link>
          </div>
          <dl className="studio-prices">
            {SERVICES.map(({ name, price, description }) => (
              <div key={name}>
                <dt>{name}<small>{description}</small></dt>
                <dd>{price.replace("€", " €")}</dd>
              </div>
            ))}
          </dl>
        </Reveal>
      </section>
      <footer className="vdo-footer">
        <div className="studio-wrap">
          <div><h2>VDO Barber</h2><p>Bouchoir · Sur rendez-vous</p></div>
          <nav aria-label="Accès rapides">
            <Link to="/reservation">Réserver ↗</Link>
            <Link to="/mes-rendez-vous">Mes rendez-vous ↗</Link>
            <Link to="/admin">Espace pro ↗</Link>
          </nav>
        </div>
      </footer>
    </main>
  );
}
