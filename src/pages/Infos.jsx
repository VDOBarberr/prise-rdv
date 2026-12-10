import { Link } from "react-router-dom";
import { Icon } from "../components/ScreenUI";

const directions = "https://www.google.com/maps/dir/?api=1&destination=20%20rue%20du%20Marteloir%2C%2080910%20Bouchoir";

export default function Infos() {
  return (
    <main className="inner screen visit-screen">
      <header className="visit-hero">
        <div className="visit-map" aria-hidden="true">
          {Array.from({ length: 7 }, (_, i) => <i key={i} style={{ "--n": i }} />)}
          <span className="visit-map-pin"><Icon name="pin" /></span>
        </div>
        <h1>Infos pratiques</h1><p>VDO Barber · Bouchoir</p>
        <a className="btn visit-directions" href={directions} target="_blank" rel="noopener noreferrer">Voir l’itinéraire <Icon name="arrow" /></a>
      </header>
      <div className="visit-layout">
        <section className="visit-section">
          <h2>Venir au salon</h2>
          <div className="visit-item"><Icon name="pin" /><div><h3>20 rue du Marteloir</h3><p>80910 Bouchoir</p></div></div>
          <div className="visit-item"><Icon name="calendar" /><div><h3>Uniquement sur rendez-vous</h3><p>Les horaires disponibles sont affichés dans Réserver.</p></div></div>
          <Link className="btn visit-route" to="/reservation">Voir les créneaux <Icon name="arrow" /></Link>
        </section>
        <section className="visit-section">
          <h2>Avant votre visite</h2>
          <details className="visit-faq" name="visit-faq"><summary>Combien de temps prévoir ?</summary><p className="visit-answer">Chaque nouveau rendez-vous dure 45 minutes.</p></details>
          <details className="visit-faq" name="visit-faq"><summary>Comment retrouver ma réservation ?</summary><div className="visit-answer">Saisissez les coordonnées utilisées lors de la réservation dans <Link className="studio-text-link" to="/mes-rendez-vous">Mes RDV</Link>.</div></details>
          <details className="visit-faq" name="visit-faq"><summary>Que faire si je ne peux pas venir ?</summary><p className="visit-answer">Appelez le salon au <a className="studio-text-link" href="tel:+33623834144">06 23 83 41 44</a>.</p></details>
        </section>
      </div>
    </main>
  );
}
