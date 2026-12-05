import { useState } from "react";
import { Link } from "react-router-dom";
import { photos } from "../services/cutPhotos";

export default function CutGallery() {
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
              {name}
            </button>
          ))}
        </div>
        <div className="vdo-cut-detail" aria-live="polite">
          <p>{photo.description}</p>
          <strong>15 €</strong>
        </div>
        <Link className="studio-button studio-button-dark" to="/reservation">Prendre rendez-vous</Link>
      </div>
    </div>
  );
}
