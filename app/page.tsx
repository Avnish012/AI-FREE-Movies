"use client";

import { useState } from "react";
import { Play, Search, Bell, ChevronDown, Info, Plus, Check, Menu } from "lucide-react";

const films = [
  { title: "The Last Horizon", category: "Science-fiction", year: "2026", image: "https://images.unsplash.com/photo-1446776811953-b23d57bd21aa?w=900&q=85", description: "Aux confins de l'espace, une mission inattendue va changer le destin de l'humanité." },
  { title: "Into the Wild", category: "Aventure", year: "2025", image: "https://images.unsplash.com/photo-1470770841072-f978cf4d019e?w=900&q=85", description: "Un voyage au cœur de paysages immenses et de découvertes inattendues." },
  { title: "Dark City", category: "Thriller", year: "2025", image: "https://images.unsplash.com/photo-1519608487953-e999c86e7455?w=900&q=85", description: "Une ville pleine de secrets. Une vérité que personne ne veut révéler." },
  { title: "Blue Planet", category: "Documentaire", year: "2024", image: "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?w=900&q=85", description: "Explorez les merveilles cachées de notre planète." }
];

const rows = [
  { name: "Reprendre la lecture", items: films.slice(0, 3) },
  { name: "Tendances du moment", items: [...films].reverse() },
  { name: "À découvrir", items: films }
];

export default function Home() {
  const [active, setActive] = useState("Accueil");
  const [saved, setSaved] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const featured = films[0];

  return (
    <main>
      <header className="navbar">
        <a className="brand" href="#"><span>AI FREE</span><b>MOVIES</b></a>
        <button className="mobile-menu" onClick={() => setMenuOpen(!menuOpen)} aria-label="Ouvrir le menu"><Menu /></button>
        <nav className={menuOpen ? "nav-links open" : "nav-links"}>
          {["Accueil", "Films", "Séries", "Ma liste"].map(item => (
            <button key={item} className={active === item ? "nav-item active" : "nav-item"} onClick={() => { setActive(item); setMenuOpen(false); }}>{item}</button>
          ))}
        </nav>
        <div className="nav-actions">
          <label className="search-box"><Search size={18} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Rechercher un titre..." /></label>
          <button className="icon-button" aria-label="Notifications"><Bell size={19} /></button>
          <button className="profile">A</button>
          <ChevronDown size={15} />
        </div>
      </header>

      <section className="hero" style={{ backgroundImage: "linear-gradient(90deg, #080a10 0%, rgba(8,10,16,.88) 34%, rgba(8,10,16,.18) 100%), linear-gradient(0deg, #080a10 0%, transparent 45%), url(" + featured.image + ")" }}>
        <div className="hero-content">
          <div className="eyebrow"><span className="eyebrow-line" /> VOTRE CINÉMA, À VOTRE FAÇON</div>
          <p className="featured-label">À LA UNE</p>
          <h1>{featured.title}</h1>
          <div className="meta"><span>{featured.year}</span><i /> <span>{featured.category}</span><i /> <span className="quality">HD</span></div>
          <p className="description">{featured.description}</p>
          <div className="hero-actions">
            <button className="primary-button"><Play size={18} fill="currentColor" /> Lire maintenant</button>
            <button className="secondary-button" onClick={() => setSaved(v => v.includes(featured.title) ? v.filter(x => x !== featured.title) : [...v, featured.title])}>{saved.includes(featured.title) ? <Check size={18} /> : <Plus size={18} />} Ma liste</button>
            <button className="info-button"><Info size={18} /> Détails</button>
          </div>
        </div>
        <div className="hero-pagination"><span className="selected" /><span /><span /><span /></div>
      </section>

      <section className="library-status">
        <div><span className="status-dot" /><div><strong>Votre espace cinéma</strong><small>Interface de démonstration · Connexion Plex à configurer</small></div></div>
        <span className="status-pill">PLEX NON CONNECTÉ</span>
      </section>

      <div className="content">
        {rows.map(row => {
          const items = row.items.filter(f => f.title.toLowerCase().includes(search.toLowerCase()));
          if (active === "Ma liste" && row.name !== "À découvrir") return null;
          return <section className="movie-row" key={row.name}>
            <div className="section-heading"><h2>{active === "Ma liste" ? "Ma liste" : row.name}</h2><button>Tout explorer <span>›</span></button></div>
            <div className="poster-grid">
              {(active === "Ma liste" ? films.filter(f => saved.includes(f.title)) : items).map(film => (
                <article className="poster-card" key={film.title}>
                  <div className="poster" style={{ backgroundImage: "url(" + film.image + ")" }}>
                    <button className="quick-add" aria-label="Ajouter à ma liste" onClick={() => setSaved(v => v.includes(film.title) ? v.filter(x => x !== film.title) : [...v, film.title])}>{saved.includes(film.title) ? <Check size={17} /> : <Plus size={17} />}</button>
                    <div className="poster-hover"><button><Play size={17} fill="currentColor" /></button></div>
                  </div>
                  <div className="poster-info"><strong>{film.title}</strong><span>{film.year} · {film.category}</span></div>
                </article>
              ))}
            </div>
          </section>;
        })}
        <footer><span className="brand footer-brand"><span>AI FREE</span><b>MOVIES</b></span><p>Votre bibliothèque. Votre expérience. Votre cinéma.</p><small>Projet indépendant · Connexion Plex à venir</small></footer>
      </div>
    </main>
  );
}
