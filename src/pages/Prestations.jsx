import { Link } from "react-router-dom";
import { Icon } from "../components/ScreenUI";
import { SERVICES } from "../services/menu";

const categories = [
  ["Coupe et barbe", SERVICES.filter(service => !service.name.includes("Refresh"))],
  ["Refresh", SERVICES.filter(service => service.name.includes("Refresh"))],
];

export default function Prestations() {
  return (
    <main className="inner screen menu-screen">
      <div className="menu-layout">
        <header className="menu-intro">
          <div className="menu-mark" aria-hidden="true">{Array.from({ length: 7 }, (_, i) => <i key={i} style={{ "--n": i }} />)}</div>
          <h1>Prestations</h1><p>45 min par rendez-vous</p>
        </header>
        <div>
          {categories.map(([label, entries], groupIndex) => (
            <section className="menu-group" key={label}>
              <h2>{label}</h2>
              {entries.map(({ name, price, description }, index) => (
                <details className="menu-item" key={name} name="service-menu" open={groupIndex === 0 && index === 0 ? true : undefined}>
                  <summary><strong className="menu-name">{name}</strong><span className="menu-price">{price.replace("€", " €")}</span><span className="menu-plus" aria-hidden="true" /></summary>
                  <div className="menu-detail">
                    <p>{description}</p>
                    <div className="spread"><small>45 min</small><Link className="btn menu-book" aria-label={"Réserver " + name}
                      to={"/reservation?prestation=" + encodeURIComponent(name)}>Choisir <Icon name="arrow" /></Link></div>
                  </div>
                </details>
              ))}
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}
