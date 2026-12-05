import { photos } from "../services/cutPhotos";
import { SERVICES } from "../services/menu";
import { useState } from "react";
import { Link } from "react-router-dom";

export function CutGallery() {
  const [selected, setSelected] = useState(0);
  const photo = photos[selected];

  return (
    <div className="vdo-cuts">
      <figure className="vdo-cut-photo">
        <img key={photo.image} src={photo.image} alt={photo.name} loading="lazy" decoding="async" />
      </figure>
      <div className="vdo-cut-side">
        <div className="vdo-cut-select" aria-label="Choisir une coupe">
          {photos.map(({ name }, index) => (
            <button key={name} type="button" aria-pressed={selected === index} onClick={() => setSelected(index)}>
              {name}<span aria-hidden="true">{selected === index ? "↗" : "→"}</span>
            </button>
          ))}
        </div>
        <div className="vdo-cut-detail" aria-live="polite">
          <p>{photo.description}</p>
          <strong>15 €</strong>
        </div>
        <Link className="studio-button studio-button-dark" to="/reservation">Prendre rendez-vous <span aria-hidden="true">↗</span></Link>
      </div>
    </div>
  );
}

export default function Prestations() {
  return (
    <main>
      <section className="service-hero">
        <div className="studio-wrap">
          <h1>Prestations<span>.</span></h1>
          <p>Coupe, barbe ou transformation. Choisis la prestation qui te correspond.</p>
        </div>
      </section>
      <div className="studio-wrap service-grid">
        <section>
          <h2>Coupes et tarifs</h2>
          {SERVICES.map(service => (
            <article key={service.name}>
              <div><h3>{service.name}</h3><p>{service.description}</p></div>
              <Link className="studio-button studio-button-dark" to={"/reservation?prestation=" + encodeURIComponent(service.name)}
                aria-label={"Réserver " + service.name + " pour " + service.price}>{service.price.replace("€"," €")} <span aria-hidden="true">↗</span></Link>
            </article>
          ))}
        </section>
        <section className="service-styles">
          <h2>Choisir son dégradé</h2>
          <CutGallery />
        </section>
      </div>
    </main>
  );
}
