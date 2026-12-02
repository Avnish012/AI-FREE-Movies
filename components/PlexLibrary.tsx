"use client";

import { useEffect, useState } from "react";

const artworkCache = new Map<string, string>();
const artworkRequests = new Map<string, Promise<string | null>>();
const tmdbArtworkCache = new Map<string, { posterUrl: string | null; backdropUrl: string | null }>();
const tmdbArtworkRequests = new Map<string, Promise<{ posterUrl: string | null; backdropUrl: string | null } | null>>();
let libraryCache: { uid: string; expires: number; data: any } | null = null;
let libraryRequest: { uid: string; promise: Promise<any> } | null = null;

async function getPlexLibraryData(user: NonNullable<typeof auth.currentUser>, force = false) {
  const uid = user.uid;
  if (!force && libraryCache && libraryCache.uid === uid && libraryCache.expires > Date.now()) return libraryCache.data;
  if (!force && libraryRequest?.uid === uid) return libraryRequest.promise;
  const promise = (async () => {
    const token = await user.getIdToken();
    const response = await fetch("/api/plex/library", {
      headers: { Authorization: "Bearer " + token },
      cache: "no-store",
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Impossible de charger la bibliothèque Plex.");
    libraryCache = { uid, expires: Date.now() + 60_000, data };
    return data;
  })();
  libraryRequest = { uid, promise };
  try { return await promise; }
  finally { if (libraryRequest?.promise === promise) libraryRequest = null; }
}

async function getArtwork(path: string, token: string): Promise<string | null> {
  const cached = artworkCache.get(path);
  if (cached) return cached;
  const existing = artworkRequests.get(path);
  if (existing) return existing;
  const request = (async () => {
    const response = await fetch("/api/plex/image?path=" + encodeURIComponent(path), {
      headers: { Authorization: "Bearer " + token },
      cache: "force-cache",
    });
    if (!response.ok) return null;
    const url = URL.createObjectURL(await response.blob());
    artworkCache.set(path, url);
    if (artworkCache.size > 120) {
      const oldest = artworkCache.entries().next().value;
      if (oldest) {
        URL.revokeObjectURL(oldest[1]);
        artworkCache.delete(oldest[0]);
      }
    }
    return url;
  })();
  artworkRequests.set(path, request);
  try { return await request; }
  finally { artworkRequests.delete(path); }
}

import { auth } from "@/lib/firebase";
import { Film, Tv, RefreshCw, X, Play } from "lucide-react";

type PlexItem = {
  ratingKey: string;
  title: string;
  year: string;
  addedAt: number;
  summary: string;
  genres: string[];
  thumb: string;
  duration: number | null;
  rating: number | null;
  childCount: number;
  leafCount: number;
  type: "movie" | "show";
  library: string;
};

function PlexArtwork({ path, title, year, mediaType, priority = false, artwork = "poster" }: { path: string; title: string; year?: string; mediaType: "movie" | "tv"; priority?: boolean; artwork?: "poster" | "backdrop" }) {
  const tmdbKey = mediaType + ":" + title.toLowerCase() + ":" + (year || "");
  const [src, setSrc] = useState(() => {
    const cached = tmdbArtworkCache.get(tmdbKey);
    return (cached && (artwork === "backdrop" ? cached.backdropUrl : cached.posterUrl)) || (path ? artworkCache.get(path) : "") || "";
  });
  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!title) return;
      const cachedTmdb = tmdbArtworkCache.get(tmdbKey);
      if (cachedTmdb) {
        const cachedUrl = artwork === "backdrop" ? cachedTmdb.backdropUrl : cachedTmdb.posterUrl;
        if (cachedUrl) { setSrc(cachedUrl); return; }
      }
      try {
        let request = tmdbArtworkRequests.get(tmdbKey);
        if (!request) {
          request = fetch("/api/tmdb/artwork?title=" + encodeURIComponent(title) + "&year=" + encodeURIComponent(year || "") + "&type=" + mediaType, { cache: "force-cache" })
            .then(async response => {
              if (!response.ok) return null;
              const data = await response.json();
              if (!data.found) return null;
              return {
                posterUrl: typeof data.posterUrl === "string" ? data.posterUrl : null,
                backdropUrl: typeof data.backdropUrl === "string" ? data.backdropUrl : null,
              };
            }).catch(() => null);
          tmdbArtworkRequests.set(tmdbKey, request);
        }
        const tmdbImages = await request;
        if (tmdbImages) {
          tmdbArtworkCache.set(tmdbKey, tmdbImages);
          const tmdbUrl = artwork === "backdrop" ? tmdbImages.backdropUrl : tmdbImages.posterUrl;
          if (tmdbUrl) {
            if (!cancelled) setSrc(tmdbUrl);
            return;
          }
        }
      } catch { /* use Plex artwork as fallback */ }
      finally { tmdbArtworkRequests.delete(tmdbKey); }
      if (!path) return;
      const cached = artworkCache.get(path);
      if (cached) { if (!cancelled) setSrc(cached); return; }
      try {
        const user = auth.currentUser;
        if (!user) return;
        const token = await user.getIdToken();
        const objectUrl = await getArtwork(path, token);
        if (!cancelled && objectUrl) setSrc(objectUrl);
      } catch { /* show the placeholder if both sources fail */ }
    }
    void load();
    return () => { cancelled = true; };
  }, [path, title, year, mediaType, tmdbKey, artwork]);
  return src ? <img src={src} alt={title} loading={priority ? "eager" : "lazy"} decoding="async" fetchPriority={priority ? "high" : "auto"} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} /> : (
    <div style={{ width: "100%", height: "100%", display: "grid", placeItems: "center", color: "#7e899b", background: "linear-gradient(145deg,#202838,#0c111b)" }}>
      {title ? <Film size={30} /> : <Tv size={30} />}
    </div>
  );
}

export default function PlexLibrary({ kind, layout = "grid" }: { kind: "movies" | "series" | "sports"; layout?: "grid" | "home" | "row" | "genres" }) {
  const [items, setItems] = useState<PlexItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<PlexItem | null>(null);
  const isMovies = kind === "movies";
  const isSports = kind === "sports";

  async function loadLibrary(force = false) {
    setLoading(true);
    setError("");
    try {
      const user = auth.currentUser;
      if (!user) throw new Error("Connecte-toi pour voir ta bibliothèque Plex.");
      const data = await getPlexLibraryData(user, force);
      setItems(isSports ? data.sports || [] : isMovies ? data.movies || [] : data.series || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Une erreur est survenue.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadLibrary(); }, [kind]);

  const formatDuration = (milliseconds: number | null) => {
    if (!milliseconds) return "";
    const total = Math.round(milliseconds / 60000);
    return total >= 60 ? Math.floor(total / 60) + " h " + String(total % 60).padStart(2, "0") : total + " min";
  };

  const genreRows = [
    { title: "Films d'horreur", terms: ["horror", "horreur"] },
    { title: "Films de super-héros", terms: ["superhero", "super-héros", "super hero", "marvel", "dc comics"] },
    { title: "Films d'action", terms: ["action"] },
    { title: "Science-fiction", terms: ["science fiction", "sci-fi", "science-fiction"] },
    { title: "Comédies", terms: ["comedy", "comédie"] },
    { title: "Films romantiques", terms: ["romance", "romantique"] },
    { title: "Films d'aventure", terms: ["adventure", "aventure"] },
  ];
  const matchesGenre = (item: PlexItem, terms: string[]) => (item.genres || []).some(g => terms.some(term => g.toLowerCase().includes(term)));
  const popularItems = [...items].sort((a, b) => (b.rating || 0) - (a.rating || 0));
  const recentItems = [...items].sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
  const renderRow = (title: string, rowItems: PlexItem[]) => rowItems.length ? (
    <section key={title} style={{ margin: "0 0 30px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 13 }}><h2 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>{title}</h2><span style={{ color: "#8993a5", fontSize: 10 }}>{rowItems.length} titres</span></div>
      <div className="plex-horizontal-row" style={{ display: "flex", gap: 13, overflowX: "auto", overflowY: "hidden", paddingBottom: 9, scrollSnapType: "x mandatory" }}>
        {rowItems.map((item, index) => <button key={item.ratingKey} type="button" onClick={() => setSelected(item)} style={{ flex: "0 0 148px", width: 148, minWidth: 0, padding: 0, textAlign: "left", border: "1px solid #ffffff15", borderRadius: 8, overflow: "hidden", background: "#111722", color: "#fff", cursor: "pointer" }}>
          <div style={{ aspectRatio: "2/3", background: "#0b1018", overflow: "hidden" }}><PlexArtwork path={item.thumb} title={item.title} year={item.year} mediaType={item.type === "show" ? "tv" : "movie"} priority={index < 5} /></div>
          <div style={{ padding: "9px 9px 11px" }}><strong style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 11 }}>{item.title}</strong><span style={{ display: "block", marginTop: 5, color: "#9da6b5", fontSize: 9 }}>{item.year || item.library}</span></div>
        </button>)}
      </div>
    </section>
  ) : null;

  return (
    <section style={{ padding: "24px 0 45px", color: "#fff" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 22 }}>
        <div>
          <p style={{ color: "#e45b70", fontSize: 10, fontWeight: 800, letterSpacing: 2, margin: "0 0 7px" }}>BIBLIOTHÈQUE PLEX</p>
          <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>{isSports ? "Rediffusions sportives Plex" : isMovies ? "Mes films" : "Mes séries"}</h2>
        </div>
        <button type="button" onClick={() => void loadLibrary(true)} disabled={loading} aria-label="Actualiser la bibliothèque Plex" style={{ display: "inline-flex", alignItems: "center", gap: 7, padding: "10px 13px", border: "1px solid #ffffff24", borderRadius: 7, background: "#ffffff0b", color: "#fff", fontSize: 11, fontWeight: 700 }}>
          <RefreshCw size={15} /> Actualiser
        </button>
      </div>

      {loading ? (
        <div style={{ minHeight: 190, display: "grid", placeItems: "center", color: "#aeb5c2", background: "#ffffff05", border: "1px solid #ffffff12", borderRadius: 10 }}>
          <div style={{ textAlign: "center" }}><RefreshCw size={22} className="auth-spinner" /><p>Chargement de ta bibliothèque Plex...</p></div>
        </div>
      ) : error ? (
        <div style={{ padding: 22, border: "1px solid #e45b7055", borderRadius: 10, background: "#e5092510" }}>
          <strong style={{ color: "#ff9aa8" }}>La bibliothèque Plex n'a pas pu être chargée.</strong>
          <p style={{ color: "#c2c8d2", fontSize: 12, lineHeight: 1.7 }}>{error}</p>
          <button type="button" onClick={() => void loadLibrary(true)} style={{ padding: "10px 14px", border: 0, borderRadius: 6, background: "#e50925", color: "#fff", fontWeight: 700 }}>Réessayer</button>
        </div>
      ) : items.length === 0 ? (
        <div style={{ minHeight: 190, display: "grid", placeItems: "center", padding: 24, textAlign: "center", border: "1px dashed #ffffff25", borderRadius: 10, color: "#aeb5c2" }}>
          <div><div style={{ color: "#e45b70", marginBottom: 10 }}>{isMovies ? <Film size={28} /> : <Tv size={28} />}</div><strong style={{ color: "#fff" }}>Aucun {isSports ? "replay sportif" : isMovies ? "film" : "série"} trouvé dans Plex</strong><p style={{ fontSize: 12 }}>Ajoute des contenus dans la bibliothèque {isMovies ? "Films" : "Séries"} de ton serveur Plex, puis actualise cette page.</p></div>
        </div>
      ) : (
        <>
          {layout === "home" ? <>
            {renderRow("Films à la une", items.slice(0, 12))}
            {renderRow("Films populaires", popularItems.slice(0, 12))}
            {renderRow("Films récemment ajoutés", recentItems.slice(0, 12))}
            {renderRow("Animés", items.filter(item => matchesGenre(item, ["anime", "animation japonaise", "japanese animation"])))}
          </> : layout === "genres" ? <>
            {genreRows.map(group => renderRow(group.title, items.filter(item => matchesGenre(item, group.terms)).slice(0, 18)))}
          </> : layout === "row" ? renderRow(isSports ? "Rediffusions sportives (Plex)" : isMovies ? "Films" : "Séries", items) : <>
            <p style={{ color: "#8f99aa", fontSize: 11, margin: "0 0 15px" }}>{items.length} {isMovies ? "film(s)" : "série(s)"} synchronisé(s) depuis ton serveur Plex.</p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(135px,1fr))", gap: 17 }}>{items.map((item, index) => (
              <button key={item.ratingKey} type="button" onClick={() => setSelected(item)} style={{ minWidth: 0, padding: 0, textAlign: "left", border: "1px solid #ffffff15", borderRadius: 8, overflow: "hidden", background: "#111722", color: "#fff", cursor: "pointer" }}>
                <div style={{ aspectRatio: "2/3", background: "#0b1018", overflow: "hidden" }}><PlexArtwork path={item.thumb} title={item.title} year={item.year} mediaType={item.type === "show" ? "tv" : "movie"} priority={index < 8} /></div>
                <div style={{ padding: "10px 10px 12px" }}><strong style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 12 }}>{item.title}</strong><span style={{ display: "block", marginTop: 5, color: "#9da6b5", fontSize: 10 }}>{[item.year, isMovies ? formatDuration(item.duration) : (item.childCount ? item.childCount + " saison(s)" : "")].filter(Boolean).join(" · ")}</span></div>
              </button>
            ))}</div>
          </>}
        </>
      )}

      {selected && (
        <div onClick={() => setSelected(null)} style={{ position: "fixed", inset: 0, zIndex: 9000, display: "grid", placeItems: "center", padding: 18, background: "#000c", backdropFilter: "blur(8px)" }}>
          <section onClick={event => event.stopPropagation()} role="dialog" aria-modal="true" style={{ position: "relative", width: "min(620px,100%)", maxHeight: "88dvh", overflow: "auto", border: "1px solid #ffffff20", borderRadius: 12, background: "#111722", color: "#fff" }}>
            <button type="button" onClick={() => setSelected(null)} aria-label="Fermer" style={{ position: "absolute", top: 12, right: 12, zIndex: 2, display: "grid", placeItems: "center", width: 36, height: 36, border: "1px solid #ffffff35", borderRadius: "50%", background: "#090c13cc", color: "#fff" }}><X size={19} /></button>
            <div style={{ position: "relative", height: 240, overflow: "hidden", background: "#080b12" }}>{selected.thumb ? <PlexArtwork path={selected.thumb} title={selected.title} year={selected.year} mediaType={selected.type === "show" ? "tv" : "movie"} priority artwork="backdrop" /> : null}<div style={{ position: "absolute", inset: 0, background: "linear-gradient(0deg,#111722 0%,rgba(17,23,34,.08) 75%)", pointerEvents: "none" }} /></div>
            <div style={{ padding: 22 }}>
              <p style={{ margin: "0 0 8px", color: "#e45b70", fontSize: 10, fontWeight: 800, letterSpacing: 2 }}>{isSports ? "REDIFFUSION SPORTIVE PLEX" : isMovies ? "FILM PLEX" : "SÉRIE PLEX"}</p>
              <h2 style={{ margin: "0 0 10px", fontSize: 25 }}>{selected.title}</h2>
              <p style={{ color: "#9da6b5", fontSize: 11 }}>{[selected.year, isMovies ? formatDuration(selected.duration) : (selected.childCount ? selected.childCount + " saison(s)" : ""), selected.library].filter(Boolean).join(" · ")}</p>
              <p style={{ color: "#d0d5de", fontSize: 13, lineHeight: 1.8 }}>{selected.summary || "Aucune description n'a été ajoutée dans Plex."}</p>
              <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "10px 13px", border: "1px solid #e45b7055", borderRadius: 7, color: "#ff9aa8", fontSize: 11 }}>
                <Play size={15} /> Lecture Plex : prochaine étape
              </div>
            </div>
          </section>
        </div>
      )}
      <p style={{ margin: "22px 0 0", color: "#7f8999", fontSize: 10, lineHeight: 1.6 }}>This product uses the TMDB API but is not endorsed or certified by TMDB. <a href="https://www.themoviedb.org" target="_blank" rel="noreferrer" style={{ color: "#aeb8c8", textDecoration: "underline" }}>TMDB</a></p>
    </section>
  );
}
