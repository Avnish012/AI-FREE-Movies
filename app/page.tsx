"use client";

import { useState } from "react";
import { Play, Search, Bell, ChevronDown, Info, Plus, Check, Menu, SlidersHorizontal, ArrowLeft, X, Heart, Star, Clock } from "lucide-react";

const films = [
  { title: "The Last Horizon", category: "Science-fiction", year: "2026", rating: 4.8, duration: "2 h 08", image: "https://images.unsplash.com/photo-1446776811953-b23d57bd21aa?w=900&q=85", description: "Aux confins de l'espace, une mission inattendue va changer le destin de l'humanité." },
  { title: "Into the Wild", category: "Aventure", year: "2025", rating: 4.5, duration: "1 h 52", image: "https://images.unsplash.com/photo-1470770841072-f978cf4d019e?w=900&q=85", description: "Un voyage au cœur de paysages immenses et de découvertes inattendues." },
  { title: "Dark City", category: "Thriller", year: "2025", rating: 4.2, duration: "1 h 46", image: "https://images.unsplash.com/photo-1519608487953-e999c86e7455?w=900&q=85", description: "Une ville pleine de secrets. Une vérité que personne ne veut révéler." },
  { title: "Blue Planet", category: "Documentaire", year: "2024", rating: 4.7, duration: "1 h 30", image: "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?w=900&q=85", description: "Explorez les merveilles cachées de notre planète." }
];

const series = [
  { title: "Beyond the Stars", category: "Science-fiction", year: "2026", rating: 4.8, duration: "2 saisons", image: "https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=900&q=85", description: "Une équipe d'explorateurs découvre des mondes inconnus et des secrets qui pourraient changer l'avenir." },
  { title: "The Hidden Valley", category: "Aventure", year: "2025", rating: 4.6, duration: "3 saisons", image: "https://images.unsplash.com/photo-1448375240586-882707db888b?w=900&q=85", description: "Dans une vallée isolée, une petite communauté doit faire face à des mystères anciens." },
  { title: "Midnight Files", category: "Thriller", year: "2025", rating: 4.4, duration: "1 saison", image: "https://images.unsplash.com/photo-1519608487953-e999c86e7455?w=900&q=85", description: "Une enquêtrice suit des affaires étranges qui semblent toutes liées." },
  { title: "Ocean Worlds", category: "Documentaire", year: "2024", rating: 4.9, duration: "2 saisons", image: "https://images.unsplash.com/photo-1518837695005-2083093ee35b?w=900&q=85", description: "Une exploration spectaculaire des océans et de leurs créatures." }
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
  const [genre, setGenre] = useState("Tous");
  const [menuOpen, setMenuOpen] = useState(false);\n  const [selectedFilm, setSelectedFilm] = useState<(typeof films[number] | typeof series[number]) | null>(null);\n  const [playNotice, setPlayNotice] = useState(false);
  const featured = films[0];
  const genres = ["Tous", ...Array.from(new Set(films.map(f => f.category)))];
  const visibleFilms = films.filter(f =>
    (genre === "Tous" || f.category === genre) &&
    f.title.toLowerCase().includes(search.toLowerCase())
  );

  const toggleSaved = (title: string) => {
    setSaved(current => current.includes(title) ? current.filter(item => item !== title) : [...current, title]);
  };

  const posterCard = (film: typeof films[number] | typeof series[number]) => (
    <article className="poster-card" key={film.title} onClick={() => { setSelectedFilm(film); setPlayNotice(false); }}>
      <div className="poster" style={{ backgroundImage: "url(" + film.image + ")" }}>
        <button className="quick-add" aria-label="Ajouter à ma liste" onClick={(event) => { event.stopPropagation(); toggleSaved(film.title); }}>{saved.includes(film.title) ? <Check size={17} /> : <Plus size={17} />}</button>
        <div className="poster-hover"><button aria-label={"Voir " + film.title} onClick={() => setSelectedFilm(film)}><Play size={17} fill="currentColor" /></button></div>
      </div>
      <div className="poster-info"><strong>{film.title}</strong><span>{film.year} · {film.category}</span></div>
    </article>
  );

  return (
    <main>
      <header className="navbar">
        <button className="brand brand-button" onClick={() => setActive("Accueil")}><span>AI FREE</span><b>MOVIES</b></button>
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

      {active === "Films" ? (
        <section className="films-page">
          <div className="films-page-top">
            <button className="back-home" onClick={() => setActive("Accueil")}><ArrowLeft size={16} /> Retour à l'accueil</button>
            <p className="eyebrow"><span className="eyebrow-line" /> AI FREE MOVIES</p>
            <h1>Tous les films</h1>
            <p className="films-intro">Explorez notre sélection et trouvez votre prochain film préféré.</p>
            <div className="films-toolbar">
              <div className="genre-label"><SlidersHorizontal size={16} /> Filtrer par genre</div>
              <div className="genre-filters">
                {genres.map(item => <button key={item} className={genre === item ? "genre-chip selected" : "genre-chip"} onClick={() => setGenre(item)}>{item}</button>)}
              </div>
              <span className="films-count">{visibleFilms.length} film{visibleFilms.length > 1 ? "s" : ""}</span>
            </div>
          </div>
          <div className="films-catalog">
            {visibleFilms.length > 0 ? <div className="poster-grid">{visibleFilms.map(posterCard)}</div> : <div className="empty-catalog">Aucun film ne correspond à votre recherche.</div>}
          </div>
          <footer><span className="brand footer-brand"><span>AI FREE</span><b>MOVIES</b></span><p>Votre bibliothèque. Votre expérience. Votre cinéma.</p><small>Projet indépendant · Connexion Plex à venir</small></footer>
        </section>
      ) : (
        <>
          {active === "Accueil" && (
            <section className="hero" style={{ backgroundImage: "linear-gradient(90deg, #080a10 0%, rgba(8,10,16,.88) 34%, rgba(8,10,16,.18) 100%), linear-gradient(0deg, #080a10 0%, transparent 45%), url(" + featured.image + ")" }}>
              <div className="hero-content">
                <div className="eyebrow"><span className="eyebrow-line" /> VOTRE CINÉMA, À VOTRE FAÇON</div>
                <p className="featured-label">À LA UNE</p>
                <h1>{featured.title}</h1>
                <div className="meta"><span>{featured.year}</span><i /> <span>{featured.category}</span><i /> <span className="quality">HD</span></div>
                <p className="description">{featured.description}</p>
                <div className="hero-actions">
                  <button className="primary-button"><Play size={18} fill="currentColor" /> Lire maintenant</button>
                  <button className="secondary-button" onClick={() => toggleSaved(featured.title)}>{saved.includes(featured.title) ? <Check size={18} /> : <Plus size={18} />} Ma liste</button>
                  <button className="info-button"><Info size={18} /> Détails</button>
                </div>
              </div>
              <div className="hero-pagination"><span className="selected" /><span /><span /><span /></div>
            </section>
          )}

          {active === "Accueil" && <section className="library-status"><div><span className="status-dot" /><div><strong>Votre espace cinéma</strong><small>Interface de démonstration · Connexion Plex à configurer</small></div></div><span className="status-pill">PLEX NON CONNECTÉ</span></section>}

          <div className="content">
            {active === "Ma liste" ? (
              <section className="movie-row">
                <div className="section-heading"><h2>Ma liste</h2><span className="films-count">{saved.length} titre{saved.length > 1 ? "s" : ""}</span></div>
                {films.filter(f => saved.includes(f.title) && f.title.toLowerCase().includes(search.toLowerCase())).length > 0
                  ? <div className="poster-grid">{films.filter(f => saved.includes(f.title) && f.title.toLowerCase().includes(search.toLowerCase())).map(posterCard)}</div>
                  : <div className="empty-catalog">Votre liste est vide pour le moment. Ajoutez des films avec le bouton +.</div>}
              </section>
            ) : active === "Séries" ? (
              <section className="films-page"><div className="films-page-top"><button className="back-home" onClick={() => setActive("Accueil")}><ArrowLeft size={16} /> Retour à l'accueil</button><p className="eyebrow"><span className="eyebrow-line" /> AI FREE MOVIES</p><h1>Toutes les séries</h1><p className="films-intro">Découvrez vos prochaines séries préférées.</p></div><div className="films-catalog"><div className="poster-grid">{series.filter(item => item.title.toLowerCase().includes(search.toLowerCase())).map(posterCard)}</div></div><footer><span className="brand footer-brand"><span>AI FREE</span><b>MOVIES</b></span><p>Votre bibliothèque. Votre expérience. Votre cinéma.</p><small>Projet indépendant · Connexion Plex à venir</small></footer></section>
            ) : rows.map(row => {
              const items = row.items.filter(f => f.title.toLowerCase().includes(search.toLowerCase()));
              return <section className="movie-row" key={row.name}><div className="section-heading"><h2>{row.name}</h2><button onClick={() => setActive("Films")}>Tout explorer <span>›</span></button></div><div className="poster-grid">{items.map(posterCard)}</div></section>;
            })}
            <footer><span className="brand footer-brand"><span>AI FREE</span><b>MOVIES</b></span><p>Votre bibliothèque. Votre expérience. Votre cinéma.</p><small>Projet indépendant · Connexion Plex à venir</small></footer>
          </div>
        </>
      )}
      {selectedFilm && (
        <div className="movie-modal-backdrop" onClick={() => setSelectedFilm(null)}>
          <section className="movie-modal" role="dialog" aria-modal="true" aria-label={"Détails de " + selectedFilm.title} onClick={event => event.stopPropagation()}>
            <div className="movie-modal-hero" style={{ backgroundImage: "linear-gradient(0deg,#10131c 0%,rgba(16,19,28,.12) 85%),url(" + selectedFilm.image + ")" }}>
              <button className="movie-modal-close" onClick={() => setSelectedFilm(null)} aria-label="Fermer"><X size={20} /></button>
              <div className="movie-modal-brand">AI FREE <b>MOVIES</b></div>
              <h2>{selectedFilm.title}</h2>
              <div className="movie-modal-meta"><span>{selectedFilm.year}</span><span>{selectedFilm.category}</span><span><Clock size={14} /> {selectedFilm.duration}</span></div>
            </div>
            <div className="movie-modal-content">
              <div className="movie-modal-actions">
                <button className="primary-button" onClick={() => setPlayNotice(true)}><Play size={17} fill="currentColor" /> Lecture</button>
                <button className={saved.includes(selectedFilm.title) ? "like-button liked" : "like-button"} onClick={() => toggleSaved(selectedFilm.title)}><Heart size={18} fill={saved.includes(selectedFilm.title) ? "currentColor" : "none"} /> {saved.includes(selectedFilm.title) ? "Aimé" : "J'aime"}</button>
              </div>
              {playNotice && <p className="play-notice">La lecture sera disponible lorsque Plex sera connecté.</p>}
              <div className="movie-rating"><span className="stars">{Array.from({length:5},(_,i)=><Star key={i} size={17} fill={i < Math.round(selectedFilm.rating) ? "currentColor" : "none"} />)}</span><strong>{selectedFilm.rating.toFixed(1)}/5</strong><small>Note de démonstration</small></div>
              <p className="movie-modal-description">{selectedFilm.description}</p>
              <div className="movie-modal-details"><span>Genre</span><strong>{selectedFilm.category}</strong><span>Année</span><strong>{selectedFilm.year}</strong><span>Durée</span><strong>{selectedFilm.duration}</strong></div>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
