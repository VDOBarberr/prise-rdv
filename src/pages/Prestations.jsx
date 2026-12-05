import { Link } from "react-router-dom";
import CutGallery from "../components/CutGallery";
import { SERVICES } from "../services/menu";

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
                aria-label={"Réserver " + service.name + " pour " + service.price}>{service.price.replace("€"," €")}</Link>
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
