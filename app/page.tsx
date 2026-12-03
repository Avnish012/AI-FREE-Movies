"use client";

import { useEffect, useState } from "react";
import { onAuthStateChanged, sendPasswordResetEmail, signOut, updateProfile } from "firebase/auth";
import { collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, where } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import Link from "next/link";
import VideoPlayer from "@/components/VideoPlayer";
import PlexLibrary from "@/components/PlexLibrary";
import { Play, Search, Bell, ChevronDown, Info, Plus, Check, Menu, SlidersHorizontal, ArrowLeft, X, Heart, Star, Clock, UserRound, Settings, History, MonitorPlay, Languages, ShieldCheck, CircleHelp, LogOut, Camera, Palette, Captions, Volume2, Database, PlayCircle } from "lucide-react";

function LiveCountdown({ startAt }: { startAt: string }) {
  const [remaining, setRemaining] = useState<number | null>(null);
  useEffect(() => {
    const target = new Date(startAt).getTime();
    if (!startAt || !Number.isFinite(target)) { setRemaining(null); return; }
    const update = () => setRemaining(Math.max(0, Math.floor((target - Date.now()) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [startAt]);
  if (remaining === null) return <span className="expo-status">DATE À CONFIGURER</span>;
  if (remaining === 0) return <span className="expo-status"><i className="expo-live-dot"/> EN DIRECT</span>;
  const days = Math.floor(remaining / 86400);
  const hours = Math.floor((remaining % 86400) / 3600);
  const minutes = Math.floor((remaining % 3600) / 60);
  const seconds = remaining % 60;
  const pad = (value: number) => String(value).padStart(2, "0");
  return <div className="expo-countdown" aria-live="off" style={{display:"inline-flex",flexDirection:"column",gap:3,margin:"9px 0",padding:"9px 12px",border:"1px solid #e94b623d",borderRadius:8,background:"#e5092512",width:"fit-content"}}><small style={{fontSize:9,letterSpacing:1.5,color:"#ff8a9b",fontWeight:800}}>DÉBUT DANS</small><strong style={{fontSize:22,fontVariantNumeric:"tabular-nums",letterSpacing:1,color:"#fff"}}>{days > 0 ? `${days}j ` : ""}{pad(hours)}:{pad(minutes)}:{pad(seconds)}</strong></div>;
}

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

const episodesBySeries: Record<string, Record<number, { title: string; description: string; image: string; duration: string }[]>> = {
  "Beyond the Stars": {
    1: [
      { title: "Le commencement", description: "L’équipage découvre un signal mystérieux aux confins de l’espace.", image: "https://images.unsplash.com/photo-1446776811953-b23d57bd21aa?w=700&q=85", duration: "48 min" },
      { title: "Un monde inconnu", description: "Une planète inconnue réserve une surprise à l’équipe.", image: "https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=700&q=85", duration: "46 min" },
      { title: "Le signal", description: "Les explorateurs tentent de comprendre l’origine du message.", image: "https://images.unsplash.com/photo-1462331940025-496dfbfc7564?w=700&q=85", duration: "51 min" },
      { title: "Zone de danger", description: "Une mission de reconnaissance tourne mal.", image: "https://images.unsplash.com/photo-1464802686167-b939a6910659?w=700&q=85", duration: "44 min" },
      { title: "Les révélations", description: "Un secret change leur mission.", image: "https://images.unsplash.com/photo-1519608487953-e999c86e7455?w=700&q=85", duration: "49 min" },
      { title: "Nouveau départ", description: "L’équipage doit prendre une décision décisive.", image: "https://images.unsplash.com/photo-1502134249126-9f3755a50d78?w=700&q=85", duration: "52 min" }
    ],
    2: [
      { title: "Après le silence", description: "L’équipe reprend contact après une longue absence.", image: "https://images.unsplash.com/photo-1446776811953-b23d57bd21aa?w=700&q=85", duration: "47 min" },
      { title: "La frontière", description: "Un nouveau territoire apparaît sur les cartes.", image: "https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=700&q=85", duration: "50 min" },
      { title: "Les survivants", description: "Une rencontre inattendue bouleverse le voyage.", image: "https://images.unsplash.com/photo-1462331940025-496dfbfc7564?w=700&q=85", duration: "45 min" },
      { title: "Le choix", description: "L’équipage doit choisir sa prochaine destination.", image: "https://images.unsplash.com/photo-1464802686167-b939a6910659?w=700&q=85", duration: "53 min" },
      { title: "L'inconnu", description: "Un phénomène étrange menace la mission.", image: "https://images.unsplash.com/photo-1519608487953-e999c86e7455?w=700&q=85", duration: "48 min" },
      { title: "Vers l’infini", description: "Une nouvelle aventure commence.", image: "https://images.unsplash.com/photo-1502134249126-9f3755a50d78?w=700&q=85", duration: "55 min" }
    ]
  },
  "The Hidden Valley": { 1: [], 2: [], 3: [] },
  "Midnight Files": { 1: [] },
  "Ocean Worlds": { 1: [], 2: [] }
};

// Give every demo series sample episodes for each listed season.
const sampleEpisodes = episodesBySeries["Beyond the Stars"][1];
Object.keys(episodesBySeries).forEach(seriesTitle => {
  Object.keys(episodesBySeries[seriesTitle]).forEach(season => {
    if (episodesBySeries[seriesTitle][Number(season)].length === 0) {
      episodesBySeries[seriesTitle][Number(season)] = sampleEpisodes.map((episode, index) => ({
        ...episode,
        title: ["Le premier mystère", "Une nouvelle piste", "La découverte", "Le danger approche", "La vérité cachée", "Un nouvel horizon"][index]
      }));
    }
  });
});

const rows = [
  { name: "Reprendre la lecture", items: films.slice(0, 3) },
  { name: "Tendances du moment", items: [...films].reverse() },
  { name: "À découvrir", items: films }
];

export default function Home() {
  const [authReady, setAuthReady] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [active, setActive] = useState("Accueil");
  const [saved, setSaved] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [genre, setGenre] = useState("Tous");
  const [menuOpen, setMenuOpen] = useState(false);
  const [selectedFilm, setSelectedFilm] = useState<(typeof films[number] | typeof series[number]) | null>(null);
  const [playNotice, setPlayNotice] = useState(false);
  const [selectedSeason, setSelectedSeason] = useState(1);
  const [showAllEpisodes, setShowAllEpisodes] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileNotice, setProfileNotice] = useState("");
  const [profileName, setProfileName] = useState("Utilisateur");
  const [profileEmail, setProfileEmail] = useState("");
  const [profilePhoto, setProfilePhoto] = useState("");
  const [profileError, setProfileError] = useState("");
  useEffect(() => onAuthStateChanged(auth, async user => {
    setAuthenticated(!!user);
    setProfileName(user?.displayName || user?.email?.split("@")[0] || "Utilisateur");
    setProfileEmail(user?.email || "");
    if (user) {
      try {
        const profileSnapshot = await getDoc(doc(db, "users", user.uid));
        if (profileSnapshot.exists()) {
          const data = profileSnapshot.data();
          setProfileName(String(data.displayName || user.displayName || user.email?.split("@")[0] || "Utilisateur"));
          setProfileBio(String(data.bio || ""));
          setProfilePhoto(typeof data.photoData === "string" ? data.photoData : "");
        } else { setProfileBio(""); setProfilePhoto(""); }
      } catch { setProfileError("Impossible de charger toutes les informations du profil."); }
    } else { setProfileBio(""); setProfilePhoto(""); }
    setAuthReady(true);
  }), []);
  const [profileBio, setProfileBio] = useState("");
  const [profileSaved, setProfileSaved] = useState(false);
  const [securityNotice, setSecurityNotice] = useState("");
  const [securityBusy, setSecurityBusy] = useState(false);
  const [currentDevice, setCurrentDevice] = useState("Appareil actuel");
  const [expoSport, setExpoSport] = useState("Football");
  const [expoView, setExpoView] = useState("direct");
  const [liveSports, setLiveSports] = useState<Array<{id:string;title:string;sport:string;description:string;videoUrl:string;posterUrl:string;bannerUrl:string;status:string;startAt:string}>>([]);
  const [liveSportsLoading, setLiveSportsLoading] = useState(false);
  const [liveSportsError, setLiveSportsError] = useState("");
  useEffect(() => {
    if ((active !== "Expo" && active !== "Accueil") || (active === "Expo" && expoView !== "direct") || !auth.currentUser) return;
    let cancelled = false;
    async function loadLiveSports() {
      setLiveSportsLoading(true); setLiveSportsError("");
      try {
        const snapshot = await getDocs(query(collection(db, "live"), where("status", "==", "published")));
        if (!cancelled) setLiveSports(snapshot.docs.map(item => {
          const data = item.data();
          return { id:item.id, title:String(data.title || "Événement sportif"), sport:String(data.sport || "Football"), description:String(data.description || ""), videoUrl:String(data.videoUrl || ""), posterUrl:String(data.posterUrl || ""), bannerUrl:String(data.bannerUrl || ""), status:String(data.status || "published"), startAt:String(data.startAt || "") };
        }));
      } catch (error) {
        if (!cancelled) setLiveSportsError(error instanceof Error ? error.message : "Impossible de charger les directs.");
      } finally { if (!cancelled) setLiveSportsLoading(false); }
    }
    void loadLiveSports();
    return () => { cancelled = true; };
  }, [active, expoView, expoSport]);
  useEffect(() => {
    const ua = navigator.userAgent;
    const device = /Android/i.test(ua) ? "Téléphone ou tablette Android" : /iPhone|iPad/i.test(ua) ? "Appareil Apple" : /Windows/i.test(ua) ? "Ordinateur Windows" : /Macintosh/i.test(ua) ? "Ordinateur Mac" : "Navigateur web";
    setCurrentDevice(device);
  }, []);
  const profileInitial = profileName.trim().charAt(0).toUpperCase() || "A";
  const [settingsCategory, setSettingsCategory] = useState("Lecture");
  const [videoQuality, setVideoQuality] = useState("Automatique");
  const [audioLanguage, setAudioLanguage] = useState("Français");
  const [interfaceLanguage, setInterfaceLanguage] = useState<"Français" | "English">("Français");
  const isEnglish = interfaceLanguage === "English";
  const ui = (fr: string, en: string) => isEnglish ? en : fr;

  // Active la décoration de Noël uniquement pendant la période des fêtes
  // selon le calendrier local de Maurice.
  useEffect(() => {
    const parts = new Intl.DateTimeFormat("en", {
      timeZone: "Indian/Mauritius",
      month: "numeric",
      day: "numeric",
    }).formatToParts(new Date());
    const month = Number(parts.find(part => part.type === "month")?.value || 0);
    const day = Number(parts.find(part => part.type === "day")?.value || 0);
    const christmasSeason = month === 12 || (month === 1 && day <= 2);
    document.documentElement.classList.toggle("holiday-season", christmasSeason);
    return () => document.documentElement.classList.remove("holiday-season");
  }, []);
  const [subtitlesEnabled, setSubtitlesEnabled] = useState(true);
  const [autoplayEnabled, setAutoplayEnabled] = useState(true);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [compactMode, setCompactMode] = useState(false);
  const genres = ["Tous", ...Array.from(new Set(films.map(f => f.category)))];
  const visibleFilms = films.filter(f =>
    (genre === "Tous" || f.category === genre) &&
    f.title.toLowerCase().includes(search.toLowerCase())
  );

  const handleProfilePhotoChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) { setProfileError("Choisis un fichier image."); return; }
    if (file.size > 5 * 1024 * 1024) { setProfileError("La photo doit faire moins de 5 Mo."); return; }
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      const size = 256;
      const scale = Math.min(size / image.width, size / image.height);
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext("2d");
      if (!context) { URL.revokeObjectURL(objectUrl); setProfileError("Impossible de traiter cette image."); return; }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const compressed = canvas.toDataURL("image/jpeg", 0.72);
      URL.revokeObjectURL(objectUrl);
      if (compressed.length > 450000) { setProfileError("Cette photo est trop volumineuse. Choisis une autre image."); return; }
      setProfilePhoto(compressed); setProfileSaved(false); setProfileError("");
    };
    image.onerror = () => { URL.revokeObjectURL(objectUrl); setProfileError("Cette image ne peut pas être ouverte."); };
    image.src = objectUrl;
  };

  const saveProfile = async () => {
    const user = auth.currentUser;
    if (!user) { setProfileError("Connecte-toi pour modifier ton profil."); return; }
    if (!profileName.trim()) { setProfileError("Le nom affiché ne peut pas être vide."); return; }
    setProfileError(""); setProfileSaved(false);
    try {
      await updateProfile(user, { displayName: profileName.trim() });
      await setDoc(doc(db, "users", user.uid), {
        displayName: profileName.trim(), bio: profileBio.slice(0, 180), photoData: profilePhoto, updatedAt: serverTimestamp()
      }, { merge: true });
      setProfileName(profileName.trim()); setProfileSaved(true);
    } catch (error) {
      setProfileError(error instanceof Error ? "Enregistrement impossible : " + error.message : "Enregistrement impossible. Vérifie les règles Firestore.");
    }
  };

  const handlePasswordReset = async () => {
    const email = auth.currentUser?.email;
    if (!email) {
      setSecurityNotice("Aucune adresse e-mail n’est associée à ce compte.");
      return;
    }
    setSecurityBusy(true);
    setSecurityNotice("");
    try {
      await sendPasswordResetEmail(auth, email);
      setSecurityNotice("Un e-mail de réinitialisation a été envoyé à " + email + ". Vérifiez aussi vos courriers indésirables.");
    } catch (error) {
      setSecurityNotice(error instanceof Error ? "Impossible d’envoyer l’e-mail : " + error.message : "L’envoi a échoué. Réessayez.");
    } finally {
      setSecurityBusy(false);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      setProfileOpen(false);
      setProfileNotice("");
    } catch {
      setProfileNotice("La déconnexion a échoué. Vérifiez votre connexion Internet et réessayez.");
    }
  };

  const toggleSaved = (title: string) => {
    setSaved(current => current.includes(title) ? current.filter(item => item !== title) : [...current, title]);
  };

  const posterCard = (film: typeof films[number] | typeof series[number]) => (
    <article className="poster-card" key={film.title} onClick={() => { setSelectedFilm(film); setPlayNotice(false); setSelectedSeason(1); setShowAllEpisodes(false); }}>
      <div className="poster" style={{ backgroundImage: "url(" + film.image + ")" }}>
        <button className="quick-add" aria-label="Ajouter à ma liste" onClick={(event) => { event.stopPropagation(); toggleSaved(film.title); }}>{saved.includes(film.title) ? <Check size={17} /> : <Plus size={17} />}</button>
        <div className="poster-hover"><button aria-label={"Voir " + film.title} onClick={() => { setSelectedFilm(film); setPlayNotice(false); setSelectedSeason(1); setShowAllEpisodes(false); }}><Play size={17} fill="currentColor" /></button></div>
      </div>
      <div className="poster-info"><strong>{film.title}</strong><span>{film.year} · {film.category}</span></div>
    </article>
  );

  if (!authReady) return <main className="auth-loading"><div className="auth-loading-mark">AI FREE <b>MOVIES</b></div><div className="auth-loading-spinner" /><p>Vérification de votre compte...</p></main>;
  if (!authenticated) return <main className="auth-loading"><div className="auth-loading-mark">AI FREE <b>MOVIES</b></div><p>Connectez-vous pour accéder au catalogue.</p><Link href="/login" className="auth-submit auth-loading-link">Connexion / Créer un compte</Link></main>;

  return (
    <main>
      <header className="navbar">
        <button className="brand brand-button" onClick={() => setActive("Accueil")}><span>AI FREE</span><b>MOVIES</b></button>
        <button className="mobile-menu" onClick={() => setMenuOpen(!menuOpen)} aria-label="Ouvrir le menu"><Menu /></button>
        <nav className={menuOpen ? "nav-links open" : "nav-links"}>
          {[ui("Accueil", "Home"), ui("Films", "Movies"), ui("Séries", "Series"), "Expo", ui("Ma liste", "My List")].map((item, index) => (
            <button key={item} className={active === ["Accueil", "Films", "Séries", "Expo", "Ma liste"][index] ? "nav-item active" : "nav-item"} onClick={() => { setActive(["Accueil", "Films", "Séries", "Expo", "Ma liste"][index]); setMenuOpen(false); }}>{item}</button>
          ))}
        </nav>
        <div className="nav-actions">
          <span className="auth-nav-link auth-nav-status"><span className="auth-status-dot" />Connecté</span>
          <label className={search ? "search-box search-box-active" : "search-box"}><Search size={18} /><input aria-label={ui("Rechercher des films et séries", "Search movies and series")} value={search} onChange={e => setSearch(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { setActive("Accueil"); setMenuOpen(false); } if (e.key === "Escape") setSearch(""); }} placeholder={ui("Titres, genres...", "Titles, genres...")} />{search && <button type="button" className="search-clear" aria-label="Effacer la recherche" onClick={() => setSearch("")}><X size={15}/></button>}</label>
          <button className="icon-button" aria-label="Notifications"><Bell size={19} /></button>
          <div className="profile-menu-wrap">
            <button className={profileOpen ? "profile profile-active" : "profile"} aria-label="Ouvrir le profil" aria-expanded={profileOpen} onClick={() => { setProfileOpen(!profileOpen); setProfileNotice(""); }}><span className="profile-trigger-avatar">{profilePhoto ? <img src={profilePhoto} alt="" /> : profileInitial}</span><ChevronDown size={13} /></button>
            {profileOpen && <div className="profile-dropdown">
              <div className="profile-dropdown-head"><div className="profile-avatar">{profilePhoto ? <img src={profilePhoto} alt="Photo de profil" /> : profileInitial}</div><div><strong>{profileName}</strong><span>{ui("Compte Firebase", "Local profile · Demo")}</span></div></div>
              <div className="profile-menu-list">
                <button onClick={() => { setActive("Mon profil"); setProfileOpen(false); setProfileNotice(""); }}><UserRound size={17}/><span>{ui("Gérer le profil", "Manage Profile")}</span><ChevronDown size={14}/></button>
                <button onClick={() => { setActive("Mon profil"); setProfileOpen(false); setProfileNotice(""); }}><Camera size={17}/><span>{ui("Photo et informations", "Photo and information")}</span><ChevronDown size={14}/></button>
                <button onClick={() => { setActive("Paramètres"); setProfileOpen(false); setProfileNotice(""); }}><Settings size={17}/><span>{ui("Paramètres du compte", "Account settings")}</span><ChevronDown size={14}/></button>
                <button onClick={() => { setActive("Ma liste"); setProfileOpen(false); }}><Heart size={17}/><span>{ui("Mes favoris", "My Favorites")}</span><ChevronDown size={14}/></button>
                <button onClick={() => { setActive("Historique de visionnage"); setProfileOpen(false); setProfileNotice(""); }}><History size={17}/><span>{ui("Historique de visionnage", "Watch History")}</span><ChevronDown size={14}/></button>
                <button onClick={() => setProfileNotice("Les profils adulte et enfant seront ajoutés avec le système multi-profils.")}><MonitorPlay size={17}/><span>{ui("Gérer les profils", "Manage Profiles")}</span><ChevronDown size={14}/></button>
                <button onClick={() => setProfileNotice("La qualité vidéo et les sous-titres seront configurables lorsque la lecture Plex sera active.")}><Languages size={17}/><span>{ui("Langue et qualité vidéo", "Language and video quality")}</span><ChevronDown size={14}/></button>
                <button onClick={() => { setActive("Paramètres"); setSettingsCategory("Compte et sécurité"); setProfileOpen(false); setProfileNotice(""); setSecurityNotice(""); }}><ShieldCheck size={17}/><span>{ui("Sécurité et appareils", "Security and devices")}</span><ChevronDown size={14}/></button>
                <button onClick={() => { setActive("Aide et support"); setProfileOpen(false); setProfileNotice(""); }}><CircleHelp size={17}/><span>{ui("Aide et support", "Help and Support")}</span><ChevronDown size={14}/></button>
              </div>
              {profileNotice && <p className="profile-menu-notice">{profileNotice}</p>}
              <button className="profile-logout" onClick={handleLogout}><LogOut size={17}/><span>{ui("Se déconnecter", "Sign out")}</span></button>
              <div className="profile-menu-foot">AI FREE MOVIES · Version de démonstration</div>
            </div>}
          </div>
        </div>
      </header>

      {search.trim() && ["Accueil", "Films", "Séries"].includes(active) ? (
        <section className="search-results-page">
          <div className="search-results-heading"><p className="eyebrow"><span className="eyebrow-line" /> AI FREE MOVIES</p><h1>Résultats pour « {search.trim()} »</h1><p>Films et séries de ta bibliothèque Plex</p></div>
          <PlexLibrary kind="all" layout="grid" search={search} />
        </section>
      ) : active === "Historique de visionnage" ? (
        <section className="profile-page">
          <div className="profile-page-heading">
            <p className="eyebrow"><span className="eyebrow-line" /> AI FREE MOVIES</p>
            <h1>Historique de visionnage</h1>
            <p>Retrouvez ici les films et les épisodes que vous avez regardés.</p>
            <button className="back-home" onClick={() => setActive("Accueil")}><ArrowLeft size={16} /> Retour à l'accueil</button>
          </div>
          <div className="profile-editor" style={{display:"block"}}>
            <div className="settings-panel-title"><div><h2>Votre activité</h2><p>Films et séries récemment regardés.</p></div><History size={23} /></div>
            <div className="history-empty">
              <div className="history-empty-icon"><History size={30} /></div>
              <h3>Votre historique est vide</h3>
              <p>Les titres apparaîtront ici automatiquement lorsque la lecture réelle sera activée et que le lecteur pourra enregistrer votre progression.</p>
              <span className="status-pill">BIBLIOTHÈQUE PLEX</span>
            </div>
            <div className="settings-info-card"><strong>Comment ça fonctionnera ?</strong><span>Lorsqu’un film ou un épisode sera lancé depuis le lecteur connecté, AI FREE Movies pourra enregistrer le titre, la date de lecture et votre progression pour vous permettre de reprendre plus tard.</span></div>
          </div>
        </section>
      ) : active === "Aide et support" ? (
        <section className="profile-page">
          <div className="profile-page-heading">
            <p className="eyebrow"><span className="eyebrow-line" /> AI FREE MOVIES</p>
            <h1>Aide et support</h1>
            <p>Retrouvez des réponses aux questions fréquentes sur votre espace cinéma.</p>
            <button className="back-home" onClick={() => setActive("Accueil")}><ArrowLeft size={16} /> Retour à l'accueil</button>
          </div>
          <div className="profile-editor" style={{display:"block"}}>
            <div className="settings-panel-title"><div><h2>Questions fréquentes</h2><p>Informations utiles pour utiliser AI FREE Movies.</p></div><CircleHelp size={23} /></div>
            <div className="help-faq-list">
              <details className="help-faq" open><summary>Comment me connecter à mon compte ?</summary><p>Ouvrez le menu de connexion, saisissez l’adresse e-mail et le mot de passe utilisés lors de l’inscription. Si vous avez oublié votre mot de passe, utilisez la fonction de réinitialisation sur la page de connexion.</p></details>
              <details className="help-faq"><summary>Comment modifier mon profil ?</summary><p>Ouvrez le menu de votre avatar, choisissez « Mon profil », puis modifiez les informations disponibles. Certaines modifications sont encore locales et ne sont pas sauvegardées définitivement.</p></details>
              <details className="help-faq"><summary>Comment protéger mon compte ?</summary><p>Dans « Sécurité et appareils », vous pouvez demander un lien de réinitialisation du mot de passe et fermer la session de l’appareil actuel. La liste des autres appareils n’est pas encore disponible.</p></details>
              <details className="help-faq"><summary>Pourquoi les films ne se lancent-ils pas ?</summary><p>Le catalogue actuel utilise des contenus de démonstration. La lecture réelle sera activée après la connexion et la configuration du serveur Plex.</p></details>
              <details className="help-faq"><summary>Comment signaler un problème ?</summary><p>Le formulaire de contact et l’adresse officielle du support ne sont pas encore configurés. Pour le moment, indiquez le problème rencontré dans cette conversation afin que nous puissions le corriger dans le projet.</p></details>
            </div>
            <div className="settings-info-card"><strong>Besoin d’aide supplémentaire ?</strong><span>Le centre d’aide est maintenant disponible. Le contact direct par e-mail sera ajouté lorsque l’adresse officielle de support sera définie.</span></div>
          </div>
        </section>
      ) : active === "Mon profil" ? (
        <section className="profile-page">
          <div className="profile-page-heading">
            <p className="eyebrow"><span className="eyebrow-line" /> AI FREE MOVIES</p>
            <h1>Mon profil</h1>
            <p>Personnalisez les informations affichées sur votre espace cinéma.</p>
            <button className="back-home" onClick={() => setActive("Accueil")}><ArrowLeft size={16} /> Retour à l'accueil</button>
          </div>
          <div className="profile-editor">
            <div className="profile-editor-summary">
              <div className="profile-editor-avatar">{profilePhoto ? <img src={profilePhoto} alt="Photo de profil" /> : profileInitial}</div>
              <div><strong>{profileName}</strong><span>Compte Firebase</span><label className="profile-photo-upload"><Camera size={15}/> Changer la photo <input type="file" accept="image/*" onChange={handleProfilePhotoChange} /></label></div>
            </div>
            <div className="profile-form">
              <label><span>Nom affiché</span><input value={profileName} onChange={event => { setProfileName(event.target.value); setProfileSaved(false); }} maxLength={40} placeholder="Votre nom" /></label>
              <label><span>Adresse e-mail</span><input type="email" value={profileEmail} readOnly /><small className="profile-field-help">L’adresse e-mail est liée à ton compte de connexion.</small></label>
              <label><span>À propos de moi</span><textarea value={profileBio} onChange={event => { setProfileBio(event.target.value); setProfileSaved(false); }} maxLength={180} rows={4} placeholder="Quelques mots sur vous (facultatif)..." /></label>
              <div className="profile-form-actions"><span>{profileSaved ? "Profil enregistré sur ton compte." : "Tes modifications seront synchronisées avec ton compte."}</span><button className="primary-button" onClick={saveProfile} disabled={!profileName.trim()}>Enregistrer</button></div>
              {profileError && <p className="profile-save-error" role="alert">{profileError}</p>}
            </div>
          </div>
          <p className="profile-page-note">Ta photo, ton nom et ta présentation sont enregistrés dans ton profil Firebase. La photo est compressée avant l’enregistrement.</p>
        </section>
      ) : active === "Paramètres" ? (
        <section className="settings-page">
          <div className="settings-heading">
            <p className="eyebrow"><span className="eyebrow-line" /> AI FREE MOVIES</p>
            <h1>{ui("Paramètres", "Settings")}</h1>
            <p>{ui("Personnalisez votre expérience de visionnage.", "Customize your viewing experience.")}</p>
          </div>
          <div className="settings-layout">
            <aside className="settings-sidebar">
              {[
                { id: "Lecture", name: ui("Lecture", "Playback"), icon: <PlayCircle size={18} /> },
                { id: "Langue et sous-titres", name: ui("Langue et sous-titres", "Language & Subtitles"), icon: <Languages size={18} /> },
                { id: "Apparence", name: ui("Apparence", "Appearance"), icon: <Palette size={18} /> },
                { id: "Notifications", name: ui("Notifications", "Notifications"), icon: <Bell size={18} /> },
                { id: "Compte et sécurité", name: ui("Compte et sécurité", "Account & Security"), icon: <ShieldCheck size={18} /> },
                { id: "Plex et bibliothèque", name: ui("Plex et bibliothèque", "Plex & Library"), icon: <Database size={18} /> }
              ].map(item => (
                <button key={item.name} className={settingsCategory === item.id ? "settings-nav active" : "settings-nav"} onClick={() => setSettingsCategory(item.id)}>
                  {item.icon}<span>{item.name}</span><ChevronDown size={14} />
                </button>
              ))}
            </aside>
            <div className="settings-panel">
              {settingsCategory === "Lecture" && <>
                <div className="settings-panel-title"><div><h2>Lecture vidéo</h2><p>Choisissez la qualité et le comportement du lecteur.</p></div><PlayCircle size={23} /></div>
                <label className="setting-row"><span><strong>Qualité vidéo</strong><small>Qualité préférée pour les prochaines lectures.</small></span><select value={videoQuality} onChange={event => setVideoQuality(event.target.value)}><option>Automatique</option><option>Économie de données</option><option>SD</option><option>HD 720p</option><option>Full HD 1080p</option><option>4K</option></select></label>
                <div className="setting-row"><span><strong>Lecture automatique</strong><small>Lancer automatiquement l’épisode suivant.</small></span><button className={autoplayEnabled ? "setting-switch on" : "setting-switch"} role="switch" aria-checked={autoplayEnabled} onClick={() => setAutoplayEnabled(!autoplayEnabled)}><span /></button></div>
              </>}
              {settingsCategory === "Langue et sous-titres" && <>
                <div className="settings-panel-title"><div><h2>{ui("Langue et sous-titres", "Language & Subtitles")}</h2><p>{ui("Définissez vos préférences audio et de sous-titrage.", "Set your preferred audio and subtitle options.")}</p></div><Languages size={23} /></div>
                <label className="setting-row"><span><strong>{ui("Langue de l’interface", "Interface language")}</strong><small>{ui("Choisissez la langue de tous les menus et textes de l’application.", "Choose the language used throughout the app.")}</small></span><select value={interfaceLanguage} onChange={event => setInterfaceLanguage(event.target.value as "Français" | "English")}><option value="Français">Français</option><option value="English">English</option></select></label>
                <label className="setting-row"><span><strong>{ui("Langue audio préférée", "Preferred audio language")}</strong><small>{ui("Langue à privilégier lorsque disponible.", "Preferred audio track when available.")}</small></span><select value={audioLanguage} onChange={event => setAudioLanguage(event.target.value)}><option>Français</option><option>English</option><option>Créole mauricien</option><option>Automatique</option></select></label>
                <div className="setting-row"><span><strong>{ui("Sous-titres activés", "Subtitles enabled")}</strong><small>{ui("Afficher les sous-titres par défaut.", "Show subtitles by default.")}</small></span><button className={subtitlesEnabled ? "setting-switch on" : "setting-switch"} role="switch" aria-checked={subtitlesEnabled} onClick={() => setSubtitlesEnabled(!subtitlesEnabled)}><span /></button></div>
              </>}
              {settingsCategory === "Apparence" && <>
                <div className="settings-panel-title"><div><h2>Apparence</h2><p>Adaptez l’affichage de votre espace cinéma.</p></div><Palette size={23} /></div>
                <div className="setting-row"><span><strong>Mode d’affichage</strong><small>Le thème sombre est actuellement utilisé.</small></span><span className="setting-value">Sombre</span></div>
                <div className="setting-row"><span><strong>Affichage compact</strong><small>Réduire l’espace entre les éléments du catalogue.</small></span><button className={compactMode ? "setting-switch on" : "setting-switch"} role="switch" aria-checked={compactMode} onClick={() => setCompactMode(!compactMode)}><span /></button></div>
              </>}
              {settingsCategory === "Notifications" && <>
                <div className="settings-panel-title"><div><h2>Notifications</h2><p>Gérez les alertes de votre application.</p></div><Bell size={23} /></div>
                <div className="setting-row"><span><strong>Notifications de l’application</strong><small>Autoriser les alertes et les nouveautés.</small></span><button className={notificationsEnabled ? "setting-switch on" : "setting-switch"} role="switch" aria-checked={notificationsEnabled} onClick={() => setNotificationsEnabled(!notificationsEnabled)}><span /></button></div>
                <p className="settings-note">Les notifications push nécessiteront une configuration supplémentaire.</p>
              </>}
              {settingsCategory === "Compte et sécurité" && <>
                <div className="settings-panel-title"><div><h2>Sécurité et appareils</h2><p>Consultez votre session et protégez l’accès à votre compte.</p></div><ShieldCheck size={23} /></div>
                <div className="settings-info-card"><strong><span className="settings-status-dot" /> Compte connecté</strong><span>Adresse e-mail : {auth.currentUser?.email || profileEmail || "Non disponible"}</span><span>Nom du compte : {auth.currentUser?.displayName || profileName}</span></div>
                <div className="setting-row"><span><strong>Appareil utilisé maintenant</strong><small>{currentDevice} · Session actuellement ouverte dans ce navigateur.</small></span><span className="setting-value">Actif</span></div>
                <div className="setting-row"><span><strong>Dernière connexion connue</strong><small>{auth.currentUser?.metadata.lastSignInTime ? new Date(auth.currentUser.metadata.lastSignInTime).toLocaleString("fr-FR") : "Information indisponible"}</small></span></div>
                <div className="settings-info-card"><strong>Mot de passe</strong><span>Recevez un lien sécurisé pour choisir un nouveau mot de passe. Le lien sera envoyé à l’adresse e-mail de votre compte.</span><button className="primary-button" onClick={handlePasswordReset} disabled={securityBusy}>{securityBusy ? "Envoi en cours..." : "Envoyer un lien de réinitialisation"}</button></div>
                <div className="settings-info-card"><strong>Autres appareils</strong><span>Firebase ne fournit pas à cette interface la liste des autres appareils connectés ni leur déconnexion individuelle. Pour le moment, vous pouvez fermer la session de cet appareil avec le bouton ci-dessous.</span><button className="profile-logout" onClick={handleLogout}><LogOut size={16}/><span>Déconnecter cet appareil</span></button></div>
                {securityNotice && <p className="settings-note" role="status">{securityNotice}</p>}
              </>}
              {settingsCategory === "Plex et bibliothèque" && <>
                <div className="settings-panel-title"><div><h2>Plex et bibliothèque</h2><p>État actuel de la connexion à votre serveur multimédia.</p></div><Database size={23} /></div>
                <div className="settings-info-card"><strong><span className="settings-status-dot" /> Plex non connecté</strong><span>Le serveur Plex n’est pas encore configuré. Le catalogue réel et les réglages de synchronisation seront disponibles après la connexion sécurisée.</span></div>
              </>}
              <div className="settings-footer"><span>{ui("Les réglages interactifs sont appliqués à cette session.", "Interactive settings apply to this session.")}</span><span>AI FREE MOVIES</span></div>
            </div>
          </div>
        </section>
      ) : active === "Expo" ? (
        <section className="expo-page">
          <div className="expo-page-top">
            <button className="back-home" onClick={() => setActive("Accueil")}><ArrowLeft size={16} /> Retour à l'accueil</button>
            <p className="eyebrow"><span className="eyebrow-line" /> AI FREE MOVIES · SPORT</p>
            <h1>EXPO</h1>
            <p className="films-intro">Le sport en direct et les grandes rencontres à revoir.</p>
          </div>
          <div className="expo-tabs" role="tablist" aria-label="Type de contenu sportif">
            <button className={expoView === "direct" ? "expo-tab active" : "expo-tab"} onClick={() => setExpoView("direct")}><span className="expo-live-dot" /> En direct</button>
            <button className={expoView === "replays" ? "expo-tab active" : "expo-tab"} onClick={() => setExpoView("replays")}>Rediffusions Plex</button>
          </div>
          <div className="expo-sports" aria-label="Sports">
            {["Football", "Formule 1", "MMA"].map(sport => <button key={sport} className={expoSport === sport ? "expo-sport active" : "expo-sport"} onClick={() => setExpoSport(sport)}>{sport}</button>)}
          </div>
          <div className="expo-content">
            {expoView === "direct" ? (
              <div className="expo-live-list">
                <div className="expo-page-top"><p className="expo-kicker">SPORT · {expoSport.toUpperCase()}</p><p className="films-intro">Événements et chaînes ajoutés depuis le panneau administrateur.</p></div>
                {liveSportsLoading ? <div className="expo-empty"><div className="expo-empty-icon">…</div><h2>Chargement des directs</h2></div> : liveSportsError ? <div className="expo-empty"><h2>Impossible de charger les directs</h2><p>{liveSportsError}</p></div> : liveSports.filter(item => item.sport.toLowerCase() === expoSport.toLowerCase()).length === 0 ? (
                  <div className="expo-empty"><div className="expo-empty-icon">▶</div><h2>Aucun direct configuré</h2><p>Ajoute un événement {expoSport} dans Administration → Directs sportifs. Utilise uniquement une source de diffusion que tu es autorisé à partager.</p><span className="expo-status">EN ATTENTE D’UNE SOURCE AUTORISÉE</span></div>
                ) : <div className="expo-live-grid">{liveSports.filter(item => item.sport.toLowerCase() === expoSport.toLowerCase()).map(item => <article key={item.id} className="expo-live-card">
                  {item.bannerUrl || item.posterUrl ? <img src={item.bannerUrl || item.posterUrl} alt="" className="expo-live-art"/> : <div className="expo-live-art expo-live-art-empty">AI FREE MOVIES</div>}
                  <div className="expo-live-card-body"><span className="expo-status">{item.sport.toUpperCase()}</span><LiveCountdown startAt={item.startAt}/><h2>{item.title}</h2>{item.description && <p>{item.description}</p>}
                  {item.videoUrl ? <a href={item.videoUrl} target="_blank" rel="noopener noreferrer" className="expo-watch-link">Ouvrir la diffusion <span>↗</span></a> : <span className="expo-status">LIEN DE DIFFUSION À AJOUTER</span>}</div>
                </article>)}</div>}
              </div>
            ) : (
              <div>
                <div className="expo-page-top"><p className="expo-kicker">BIBLIOTHÈQUE PLEX · REDIFFUSIONS SPORTIVES</p><p className="films-intro">Retrouve ici les matchs, courses et combats enregistrés dans ta bibliothèque Plex.</p></div>
                <PlexLibrary kind="sports" layout="row" sport={expoSport} />
              </div>
            )}
          </div>
          <footer><span className="brand footer-brand"><span>AI FREE</span><b>MOVIES</b></span><p>Le sport en direct. Les moments à revoir.</p><small>Les contenus seront affichés selon les sources autorisées configurées.</small></footer>
        </section>
      ) : active === "Films" ? (
        <section className="films-page">
          <div className="films-page-top">
            <button className="back-home" onClick={() => setActive("Accueil")}><ArrowLeft size={16} /> Retour à l'accueil</button>
            <p className="eyebrow"><span className="eyebrow-line" /> AI FREE MOVIES</p>
            <h1>Tous les films</h1>
            <p className="films-intro">Explorez notre sélection et trouvez votre prochain film préféré.</p>
          </div>
          <PlexLibrary kind="movies" />
          <footer><span className="brand footer-brand"><span>AI FREE</span><b>MOVIES</b></span><p>Votre bibliothèque. Votre expérience. Votre cinéma.</p><small>Catalogue connecté à Plex</small></footer>
        </section>
      ) : (
        <>
          {active === "Accueil" && <PlexLibrary kind="movies" layout="hero" />}


          <div className={active === "Accueil" ? "content home-content" : "content"}>
            {active === "Ma liste" ? (
              <section className="films-page">
                <div className="films-page-top">
                  <button className="back-home" onClick={() => setActive("Accueil")}><ArrowLeft size={16} /> Retour à l'accueil</button>
                  <p className="eyebrow"><span className="eyebrow-line" /> AI FREE MOVIES</p>
                  <h1><Heart size={28} fill="currentColor" style={{ color: "#ff526d", verticalAlign: "middle", marginRight: 10 }} />Mes favoris</h1>
                  <p className="films-intro">Tous les films et toutes les séries que tu as aimés.</p>
                </div>
                <PlexLibrary kind="favorites" search={search} />
                <footer><span className="brand footer-brand"><span>AI FREE</span><b>MOVIES</b></span><p>Votre bibliothèque. Votre expérience. Votre cinéma.</p><small>Favoris enregistrés sur cet appareil</small></footer>
              </section>
            ) : active === "Séries" ? (
              <section className="films-page"><div className="films-page-top"><button className="back-home" onClick={() => setActive("Accueil")}><ArrowLeft size={16} /> Retour à l'accueil</button><p className="eyebrow"><span className="eyebrow-line" /> AI FREE MOVIES</p><h1>Toutes les séries</h1><p className="films-intro">Découvrez vos prochaines séries préférées.</p></div><PlexLibrary kind="series" /><footer><span className="brand footer-brand"><span>AI FREE</span><b>MOVIES</b></span><p>Votre bibliothèque. Votre expérience. Votre cinéma.</p><small>Catalogue connecté à Plex</small></footer></section>
            ) : <>
              <PlexLibrary kind="movies" layout="home" />
              {active === "Accueil" && <section className="expo-home-row">
                <div className="section-heading"><h2>Sports en direct</h2><button onClick={() => setActive("Expo")}>Voir les sports <span>›</span></button></div>
                <div className="expo-home-categories">
                  {["Football", "Formule 1", "MMA"].map(sport => <button key={sport} onClick={() => { setExpoSport(sport); setExpoView("direct"); setActive("Expo"); }}><span>{sport === "Football" ? "⚽" : sport === "Formule 1" ? "🏎️" : "🥊"}</span><strong>{sport}</strong><small>Accéder aux directs</small></button>)}
                </div>
                {liveSports.length > 0 && <div className="expo-home-categories" style={{marginTop:14}}>{liveSports.slice(0,3).map(item => <article key={item.id} style={{minWidth:0,padding:14,border:"1px solid #ffffff1a",borderRadius:12,background:"#111722",display:"flex",flexDirection:"column",gap:5}}>{item.bannerUrl || item.posterUrl ? <img src={item.bannerUrl || item.posterUrl} alt="" style={{width:"100%",height:100,objectFit:"cover",borderRadius:8}}/> : null}<small style={{color:"#ff8293",fontWeight:800}}>{item.sport.toUpperCase()}</small><strong>{item.title}</strong><LiveCountdown startAt={item.startAt}/><button className="expo-watch-link" onClick={() => {setExpoSport(item.sport);setExpoView("direct");setActive("Expo");}}>Voir l’événement</button></article>)}</div>}
                <p className="expo-home-note">Les rediffusions sportives seront chargées depuis Plex dans l'onglet Rediffusions.</p>
              </section>}
              <PlexLibrary kind="series" layout="row" />
              <PlexLibrary kind="movies" layout="genres" />
            </> /* Netflix-style homepage rows from Plex */}
            {false && rows.map(row => {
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
              {playNotice && <VideoPlayer title={selectedFilm.title} src={null} onClose={() => setPlayNotice(false)} />}
              <div className="movie-modal-actions">
                <button className="primary-button" onClick={() => setPlayNotice(true)}><Play size={17} fill="currentColor" /> Lecture</button>
                <button className={saved.includes(selectedFilm.title) ? "like-button liked" : "like-button"} onClick={() => toggleSaved(selectedFilm.title)}><Heart size={18} fill={saved.includes(selectedFilm.title) ? "currentColor" : "none"} /> {saved.includes(selectedFilm.title) ? "Aimé" : "J'aime"}</button>
              </div>
              
              <div className="movie-rating"><span className="stars">{Array.from({length:5},(_,i)=><Star key={i} size={17} fill={i < Math.round(selectedFilm.rating) ? "currentColor" : "none"} />)}</span><strong>{selectedFilm.rating.toFixed(1)}/5</strong><small>Note de démonstration</small></div>
              <p className="movie-modal-description">{selectedFilm.description}</p>
              {series.some(item => item.title === selectedFilm.title) && (() => {
                const seasons = episodesBySeries[selectedFilm.title] || {};
                const seasonNumbers = Object.keys(seasons).map(Number);
                const episodes = seasons[selectedSeason] || [];
                return (
                  <section className="series-episodes">
                    <div className="series-section-heading"><h3>Épisodes</h3><span>{seasonNumbers.length} saison{seasonNumbers.length > 1 ? "s" : ""}</span></div>
                    <div className="season-tabs">
                      {seasonNumbers.map(number => <button key={number} className={selectedSeason === number ? "season-tab active" : "season-tab"} onClick={() => { setSelectedSeason(number); setShowAllEpisodes(false); }}>Saison {number}</button>)}
                    </div>
                    {episodes.length > 0 ? <>
                      <div className="episode-list">
                        {episodes.slice(0, showAllEpisodes ? episodes.length : 4).map((episode, index) => (
                          <article className="episode-row" key={episode.title}>
                            <img src={episode.image} alt="" />
                            <div className="episode-copy"><span>Épisode {index + 1} · {episode.duration}</span><strong>{episode.title}</strong><p>{episode.description}</p></div>
                            <button className="episode-play" aria-label={"Lire " + episode.title} onClick={() => setPlayNotice(true)}><Play size={17} fill="currentColor" /></button>
                          </article>
                        ))}
                      </div>
                      {episodes.length > 4 && <button className="episodes-more" onClick={() => setShowAllEpisodes(!showAllEpisodes)}>{showAllEpisodes ? "Voir moins" : "Voir plus"}</button>}
                    </> : <p className="episodes-empty">Les épisodes de cette saison seront affichés lorsque le catalogue Plex sera connecté.</p>}
                  </section>
                );
              })()}
              <div className="movie-modal-details"><span>Genre</span><strong>{selectedFilm.category}</strong><span>Année</span><strong>{selectedFilm.year}</strong><span>Durée</span><strong>{selectedFilm.duration}</strong></div>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
