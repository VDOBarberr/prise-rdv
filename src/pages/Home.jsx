import { Link } from "react-router-dom";
import { Icon, ScreenLink } from "../components/ScreenUI";
import { SERVICES } from "../services/menu";

export default function Home() {
  return (
    <main className="inner screen front">
      <section className="front-stage">
        <div className="front-art" aria-hidden="true"><div className="front-orbit">
          {Array.from({ length: 9 }, (_, i) => <i key={i} />)}
        </div></div>
        <div className="front-meta"><span className="front-place"><i aria-hidden="true" />Bouchoir</span><span>Uniquement sur rendez-vous</span></div>
        <div>
          <h1 className="front-title">VDO <span>Barber</span></h1>
          <p>Coupes sur mesure, dégradés et taille de barbe.</p>
          <Link className="btn front-cta" to="/reservation">Prendre rendez-vous <Icon name="arrow" /></Link>
        </div>
      </section>
      <div className="front-body">
        <section className="front-services">
          <h2>À la carte</h2>
          <div className="line">
            {SERVICES.slice(0, 3).map(({ name, price }) => (
              <Link className="row" key={name} to={"/reservation?prestation=" + encodeURIComponent(name)}>
                <span><strong>{name}</strong><small>45 min</small></span><b>{price.replace("€", " €")}</b>
              </Link>
            ))}
          </div>
          <ScreenLink to="/prestations" icon="list">Toutes les prestations</ScreenLink>
        </section>
        <section>
          <h2>Le salon</h2>
          <div className="line">
            <ScreenLink to="/galerie" icon="photo">Galerie des coupes</ScreenLink>
            <ScreenLink to="/infos" icon="info">Infos pratiques</ScreenLink>
          </div>
        </section>
      </div>
    </main>
  );
}
