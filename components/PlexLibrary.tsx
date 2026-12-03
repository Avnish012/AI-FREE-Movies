"use client";

import { useEffect, useRef, useState } from "react";

const artworkCache = new Map<string, string>();
const artworkRequests = new Map<string, Promise<string | null>>();
const tmdbArtworkCache = new Map<string, { posterUrl: string | null; backdropUrl: string | null; logoUrl: string | null; rating: number | null }>();
const tmdbArtworkRequests = new Map<string, Promise<{ posterUrl: string | null; backdropUrl: string | null; logoUrl: string | null; rating: number | null } | null>>();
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

import { auth, db } from "@/lib/firebase";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { Film, Tv, RefreshCw, X, Play, Pause, Info, ChevronLeft, ChevronRight, Heart, Volume2, VolumeX, Maximize, Minimize, SkipBack, SkipForward, Captions, Languages } from "lucide-react";

type PlexItem = {
  ratingKey: string;
  title: string;
  year: string;
  addedAt: number;
  summary: string;
  tagline?: string;
  genres: string[];
  directors?: string[];
  writers?: string[];
  producers?: string[];
  cast?: string[];
  countries?: string[];
  originalTitle?: string;
  studio?: string;
  contentRating?: string;
  releaseDate?: string;
  thumb: string;
  art: string;
  duration: number | null;
  rating: number | null;
  childCount: number;
  leafCount: number;
  type: "movie" | "show";
  library: string;
};

function PlexArtwork({ path, title, year, mediaType, priority = false, artwork = "poster", onLoad }: { path: string; title: string; year?: string; mediaType: "movie" | "tv"; priority?: boolean; artwork?: "poster" | "backdrop" | "logo"; onLoad?: () => void }) {
  const tmdbKey = mediaType + ":" + title.toLowerCase() + ":" + (year || "");
  const [src, setSrc] = useState(() => {
    const cached = tmdbArtworkCache.get(tmdbKey);
    return (cached && (artwork === "backdrop" ? cached.backdropUrl : artwork === "logo" ? cached.logoUrl : cached.posterUrl)) || (path ? artworkCache.get(path) : "") || "";
  });
  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!title) return;
      const cachedTmdb = tmdbArtworkCache.get(tmdbKey);
      if (cachedTmdb) {
        const cachedUrl = artwork === "backdrop" ? cachedTmdb.backdropUrl : artwork === "logo" ? cachedTmdb.logoUrl : cachedTmdb.posterUrl;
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
                logoUrl: typeof data.logoUrl === "string" ? data.logoUrl : null,
                rating: typeof data.rating === "number" ? data.rating : null,
              };
            }).catch(() => null);
          tmdbArtworkRequests.set(tmdbKey, request);
        }
        const tmdbImages = await request;
        if (tmdbImages) {
          tmdbArtworkCache.set(tmdbKey, tmdbImages);
          const tmdbUrl = artwork === "backdrop" ? tmdbImages.backdropUrl : artwork === "logo" ? tmdbImages.logoUrl : tmdbImages.posterUrl;
          if (tmdbUrl) {
            if (!cancelled) setSrc(tmdbUrl);
            return;
          }
        }
      } catch { /* use Plex artwork as fallback */ }
      finally { tmdbArtworkRequests.delete(tmdbKey); }
      if (artwork === "logo" || !path) return;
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
  if (artwork === "logo" && !src) return null;
  return src ? <img src={src} alt={title} loading={priority ? "eager" : "lazy"} decoding="async" fetchPriority={priority ? "high" : "auto"} onLoad={onLoad} style={{ width: "100%", height: "100%", objectFit: artwork === "logo" ? "contain" : "cover", display: "block" }} /> : (
    <div style={{ width: "100%", height: "100%", display: "grid", placeItems: "center", color: "#7e899b", background: "linear-gradient(145deg,#202838,#0c111b)" }}>
      {title ? <Film size={30} /> : <Tv size={30} />}
    </div>
  );
}

export default function PlexLibrary({ kind, layout = "grid", search = "", sport = "" }: { kind: "movies" | "series" | "sports" | "all" | "favorites"; layout?: "grid" | "home" | "row" | "genres" | "hero"; search?: string; sport?: string }) {
  const [items, setItems] = useState<PlexItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<PlexItem | null>(null);
  const [logoLoaded, setLogoLoaded] = useState(false);
  const [playNotice, setPlayNotice] = useState(false);
  const [playingKey, setPlayingKey] = useState<string | null>(null);
  const [playbackToken, setPlaybackToken] = useState("");
  const [audioTracks, setAudioTracks] = useState<Array<{ id: string; label: string }>>([]);
  const [subtitleTracks, setSubtitleTracks] = useState<Array<{ id: string; label: string }>>([]);
  const [selectedAudioTrack, setSelectedAudioTrack] = useState("auto");
  const [selectedSubtitleTrack, setSelectedSubtitleTrack] = useState("auto");
  const [selectedVideoQuality, setSelectedVideoQuality] = useState("auto");
  const [tracksLoading, setTracksLoading] = useState(false);
  const [playingTitle, setPlayingTitle] = useState("");
  const [playerError, setPlayerError] = useState("");
  const [playerLoading, setPlayerLoading] = useState(false);
  const [pendingResume, setPendingResume] = useState<{ ratingKey: string; title: string; position: number; duration: number } | null>(null);
  const [progressError, setProgressError] = useState("");
  const pendingSeekRef = useRef(0);
  const lastProgressSaveRef = useRef(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const playerContainerRef = useRef<HTMLElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [videoDuration, setVideoDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  useEffect(() => {
    const syncFullscreen = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", syncFullscreen);
    return () => document.removeEventListener("fullscreenchange", syncFullscreen);
  }, []);
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  useEffect(() => {
    try { const saved = JSON.parse(localStorage.getItem("ai-free-movies-favorites") || "[]"); if (Array.isArray(saved)) setFavoriteIds(saved.filter((id): id is string => typeof id === "string")); } catch { setFavoriteIds([]); }
  }, []);
  function toggleFavorite(item: PlexItem) {
    setFavoriteIds(current => {
      const next = current.includes(item.ratingKey) ? current.filter(id => id !== item.ratingKey) : [...current, item.ratingKey];
      try { localStorage.setItem("ai-free-movies-favorites", JSON.stringify(next)); } catch { /* local storage may be unavailable */ }
      return next;
    });
  }
  const [heroIndex, setHeroIndex] = useState(0);
  const [seriesSeasons, setSeriesSeasons] = useState<Array<{ ratingKey: string; index: number; title: string; summary: string; thumb: string; episodes: Array<{ ratingKey: string; index: number; title: string; summary: string; duration: number | null; thumb: string; year: string; rating: number | null }> }>>([]);
  const [seasonsLoading, setSeasonsLoading] = useState(false);
  const [seasonsError, setSeasonsError] = useState("");
  const [activeSeason, setActiveSeason] = useState(0);
  const [castPeople, setCastPeople] = useState<Array<{ id: number; name: string; character: string; profileUrl: string | null }>>([]);
  const [castLoading, setCastLoading] = useState(false);
  const [selectedActorId, setSelectedActorId] = useState<number | null>(null);
  const [actorData, setActorData] = useState<any>(null);
  const [actorLoading, setActorLoading] = useState(false);
  const [actorError, setActorError] = useState("");

  useEffect(() => { setLogoLoaded(false); }, [selected?.ratingKey]);
  useEffect(() => {
    let cancelled = false;
    setCastPeople([]);
    setSelectedActorId(null);
    if (!selected || selected.type !== "movie") return;
    setCastLoading(true);
    const query = new URLSearchParams({ title: selected.title, year: selected.year || "" });
    fetch("/api/tmdb/cast?" + query.toString(), { cache: "force-cache" })
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Distribution indisponible.");
        if (!cancelled) setCastPeople(Array.isArray(data.cast) ? data.cast : []);
      })
      .catch(() => { if (!cancelled) setCastPeople([]); })
      .finally(() => { if (!cancelled) setCastLoading(false); });
    return () => { cancelled = true; };
  }, [selected?.ratingKey, selected?.type]);

  useEffect(() => {
    let cancelled = false;
    setActorData(null);
    setActorError("");
    if (!selectedActorId) return;
    setActorLoading(true);
    fetch("/api/tmdb/cast?personId=" + selectedActorId, { cache: "force-cache" })
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Profil indisponible.");
        if (!cancelled) setActorData(data.person || null);
      })
      .catch(error => { if (!cancelled) setActorError(error instanceof Error ? error.message : "Impossible de charger ce profil."); })
      .finally(() => { if (!cancelled) setActorLoading(false); });
    return () => { cancelled = true; };
  }, [selectedActorId]);

  useEffect(() => {
    let cancelled = false;
    async function loadSeasons() {
      setSeriesSeasons([]);
      setActiveSeason(0);
      setSeasonsError("");
      if (!selected || selected.type !== "show") return;
      setSeasonsLoading(true);
      try {
        const user = auth.currentUser;
        if (!user) throw new Error("Connecte-toi pour afficher les épisodes.");
        const token = await user.getIdToken();
        const response = await fetch("/api/plex/library?show=" + encodeURIComponent(selected.ratingKey), {
          headers: { Authorization: "Bearer " + token },
          cache: "no-store",
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Impossible de charger les saisons.");
        if (!cancelled) setSeriesSeasons(Array.isArray(data.seasons) ? data.seasons : []);
      } catch (err) {
        if (!cancelled) setSeasonsError(err instanceof Error ? err.message : "Impossible de charger les saisons.");
      } finally {
        if (!cancelled) setSeasonsLoading(false);
      }
    }
    void loadSeasons();
    return () => { cancelled = true; };
  }, [selected?.ratingKey, selected?.type]);
  useEffect(() => {
    let cancelled = false;
    async function loadTracks() {
      if (!playingKey || !playbackToken) return;
      setTracksLoading(true);
      setAudioTracks([]);
      setSubtitleTracks([]);
      setSelectedAudioTrack("auto");
      setSelectedSubtitleTrack("auto");
      try {
        const response = await fetch("/api/plex/stream?tracks=" + encodeURIComponent(playingKey), {
          headers: { Authorization: "Bearer " + playbackToken },
          credentials: "include",
          cache: "no-store",
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Pistes audio et sous-titres indisponibles.");
        if (!cancelled) {
          setAudioTracks(Array.isArray(data.audio) ? data.audio : []);
          setSubtitleTracks(Array.isArray(data.subtitles) ? data.subtitles : []);
        }
      } catch {
        if (!cancelled) {
          setAudioTracks([]);
          setSubtitleTracks([]);
        }
      } finally {
        if (!cancelled) setTracksLoading(false);
      }
    }
    void loadTracks();
    return () => { cancelled = true; };
  }, [playingKey, playbackToken]);

  useEffect(() => {
    if (!playingKey || !videoRef.current) return;
    const video = videoRef.current;
    let disposed = false;
    let hls: import("hls.js").default | null = null;
    setPlayerError("");
    setPlayerLoading(true);
    const sourceParams = new URLSearchParams({ ratingKey: playingKey });
    if (selectedAudioTrack !== "auto") sourceParams.set("audioStreamID", selectedAudioTrack);
    if (selectedSubtitleTrack !== "auto") sourceParams.set("subtitleStreamID", selectedSubtitleTrack);
    if (selectedVideoQuality !== "auto") sourceParams.set("quality", selectedVideoQuality);
    const source = "/api/plex/stream?" + sourceParams.toString();
    void (async () => {
      try {
        const HlsModule = await import("hls.js");
        if (disposed) return;
        const Hls = HlsModule.default;
        if (Hls.isSupported()) {
          hls = new Hls({
            enableWorker: true,
            lowLatencyMode: false,
            backBufferLength: 30,
            // HLS.js doit transmettre la session Firebase sur le manifeste
            // et sur chaque segment/playlist demandé à notre API.
            xhrSetup: (xhr) => {
              // Force l'envoi du cookie de session sur les requêtes HLS same-origin.
              xhr.withCredentials = true;
              if (playbackToken) xhr.setRequestHeader("Authorization", "Bearer " + playbackToken);
            },
          });
          hls.attachMedia(video);
          hls.on(Hls.Events.MEDIA_ATTACHED, () => {
            if (!disposed) hls?.loadSource(source);
          });
          hls.on(Hls.Events.MANIFEST_PARSED, () => {
            if (!disposed) {
              setPlayerLoading(false);
              void video.play().catch(() => setPlayerError("Appuie sur Lecture pour démarrer la vidéo."));
            }
          });
          hls.on(Hls.Events.ERROR, async (_event, data) => {
            if (!data.fatal || disposed) return;
            setPlayerLoading(false);
            if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
              const status = Number(data.response?.code || 0);
              const body: unknown = data.response?.data;
              let serverMessage = "";
              if (typeof body === "string") serverMessage = body;
              else if (body instanceof ArrayBuffer) serverMessage = new TextDecoder().decode(body);
              else if (ArrayBuffer.isView(body)) serverMessage = new TextDecoder().decode(body as ArrayBufferView);
              else if (body && typeof body === "object") {
                const candidate = body as { error?: unknown; message?: unknown };
                serverMessage = String(candidate.error || candidate.message || "");
              }
              if (!serverMessage && typeof data.response?.text === "string") serverMessage = data.response.text;
              try {
                const parsed = JSON.parse(serverMessage);
                if (typeof parsed.error === "string") serverMessage = parsed.error;
              } catch {}
              // HLS.js ne transmet pas toujours le corps de la réponse HTTP.
              // Relire notre endpoint pour afficher le vrai message JSON renvoyé par l'API.
              if (!serverMessage.trim() && status >= 400) {
                try {
                  const diagnostic = await fetch(source, { headers: playbackToken ? { Authorization: "Bearer " + playbackToken } : {}, cache: "no-store", credentials: "include" });
                  const raw = await diagnostic.text();
                  try {
                    const parsed = JSON.parse(raw);
                    serverMessage = String(parsed.error || parsed.message || raw);
                  } catch {
                    serverMessage = raw;
                  }
                } catch {
                  serverMessage = "";
                }
              }
              if (disposed) return;
              const requestUrl = String(data.response?.url || "");
              const endpoint = requestUrl.includes("/api/plex/stream") ? "route de lecture du site" : "serveur Plex";
              const detail = serverMessage.trim() || String(data.reason || data.details || data.type || "erreur réseau");
              setPlayerError(status > 0
                ? `Erreur du flux Plex (HTTP ${status}, ${endpoint}). ${detail}`
                : `Le flux Plex est inaccessible (${endpoint}). ${detail} Vérifie que le serveur Plex est joignable depuis Render.`);
            } else {
              const detail = String(data.details || data.type || "format inconnu");
              setPlayerError(`Le lecteur ne peut pas décoder le flux Plex. Détail : ${detail}. Vérifie le transcodage sur le serveur.`);
            }
            hls?.destroy();
            hls = null;
          });
        } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
          video.src = source;
          video.onloadedmetadata = () => setPlayerLoading(false);
          video.onerror = () => {
            setPlayerLoading(false);
            setPlayerError("Le flux HLS Plex n'a pas pu être lu. Vérifie l'accès distant et le transcodage.");
          };
        } else {
          setPlayerLoading(false);
          setPlayerError("Ce navigateur ne prend pas en charge la lecture HLS.");
        }
      } catch {
        if (!disposed) {
          setPlayerLoading(false);
          setPlayerError("Impossible de charger le lecteur HLS. Recharge la page et réessaie.");
        }
      }
    })();
    return () => {
      disposed = true;
      if (hls) hls.destroy();
      video.pause();
      video.removeAttribute("src");
      video.load();
    };
  }, [playingKey, playbackToken, selectedAudioTrack, selectedSubtitleTrack, selectedVideoQuality]);

  function toggleVideoPlayback() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) void video.play().catch(() => setPlayerError("Appuie à nouveau sur Lecture pour démarrer."));
    else video.pause();
  }
  function seekVideo(value: number) {
    const video = videoRef.current;
    if (!video || !Number.isFinite(video.duration)) return;
    video.currentTime = Math.max(0, Math.min(video.duration, value));
    setCurrentTime(video.currentTime);
  }
  function changeVolume(value: number) {
    const video = videoRef.current;
    const next = Math.max(0, Math.min(1, value));
    setVolume(next);
    setIsMuted(next === 0);
    if (video) { video.volume = next; video.muted = next === 0; }
  }
  async function togglePlayerFullscreen() {
    const target = playerContainerRef.current;
    if (!target) return;
    try {
      if (!document.fullscreenElement) await target.requestFullscreen();
      else await document.exitFullscreen();
    } catch { setPlayerError("Le plein écran n'est pas disponible dans ce navigateur."); }
  }
  function formatPlayerTime(value: number) {
    if (!Number.isFinite(value) || value < 0) return "0:00";
    const total = Math.floor(value);
    return Math.floor(total / 3600) > 0
      ? Math.floor(total / 3600) + ":" + String(Math.floor((total % 3600) / 60)).padStart(2, "0") + ":" + String(total % 60).padStart(2, "0")
      : Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0");
  }

  async function startPlayback(ratingKey: string, title: string, resumeAt = 0) {
    pendingSeekRef.current = Math.max(0, resumeAt);
    lastProgressSaveRef.current = Math.max(0, resumeAt);
    setCurrentTime(Math.max(0, resumeAt));
    setVideoDuration(0);
    setPlayerError("");
    setPlayerLoading(true);
    try {
      const user = auth.currentUser;
      if (!user) throw new Error("Connecte-toi pour lire cette vidéo.");
      const idToken = await user.getIdToken();
      const response = await fetch("/api/plex/stream", {
        method: "POST",
        headers: { Authorization: "Bearer " + idToken },
        credentials: "include",
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Autorisation de lecture refusée.");
      setPlaybackToken(idToken);
      setPlayingTitle(title);
      setPlayingKey(ratingKey);
    } catch (error) {
      setPlayerError(error instanceof Error ? error.message : "Impossible de démarrer la lecture.");
    } finally {
      setPlayerLoading(false);
    }
  }

  async function requestPlayback(ratingKey: string, title: string) {
    const user = auth.currentUser;
    if (!user) { setPlayerError("Connecte-toi pour lire cette vidéo."); return; }
    setPlayerLoading(true);
    try {
      const progressRef = doc(db, "users", user.uid, "playbackProgress", ratingKey);
      const snapshot = await getDoc(progressRef);
      const data = snapshot.exists() ? snapshot.data() : null;
      const position = Number(data?.position || 0);
      const duration = Number(data?.duration || 0);
      const completed = data?.completed === true;
      setProgressError("");
      // La durée peut être momentanément inconnue avec un flux HLS : la position suffit pour proposer la reprise.
      if (!completed && position >= 15 && (duration <= 0 || position < duration - 15)) {
        setPendingResume({ ratingKey, title, position, duration });
      } else {
        await startPlayback(ratingKey, title, 0);
      }
    } catch {
      setProgressError("Impossible de lire ta progression. Vérifie que les dernières règles Firestore ont été publiées. La vidéo peut quand même être lancée depuis le début.");
      await startPlayback(ratingKey, title, 0);
    } finally { setPlayerLoading(false); }
  }

  async function savePlaybackProgress(ratingKey: string, title: string, position: number, duration: number, completed = false) {
    const user = auth.currentUser;
    if (!user || !ratingKey || !Number.isFinite(position) || position < 0) return false;
    try {
      const progressRef = doc(db, "users", user.uid, "playbackProgress", ratingKey);
      let safeDuration = Number.isFinite(duration) && duration > 0 ? Math.floor(duration) : 0;
      if (safeDuration <= 0) {
        const previous = await getDoc(progressRef);
        const previousDuration = Number(previous.data()?.duration || 0);
        if (Number.isFinite(previousDuration) && previousDuration > 0) safeDuration = Math.floor(previousDuration);
      }
      await setDoc(progressRef, {
        ratingKey, title, position: completed ? 0 : Math.floor(position), duration: safeDuration,
        completed, updatedAt: serverTimestamp(),
      }, { merge: true });
      setProgressError("");
      return true;
    } catch {
      setProgressError("La progression n'a pas pu être enregistrée dans Firestore. Vérifie les règles Firestore publiées.");
      return false;
    }
  }

  async function closePlayback() {
    const video = videoRef.current;
    if (video && playingKey) {
      const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : videoDuration;
      await savePlaybackProgress(playingKey, playingTitle, video.currentTime, duration);
    }
    setPlayingKey(null); setPlayerError("");
  }

  const isMovies = kind === "movies";
  const isSports = kind === "sports";
  const isFavorites = kind === "favorites";
  const normalizedSearch = search.trim().toLocaleLowerCase("fr");
  const favoriteItems = isFavorites ? items.filter(item => favoriteIds.includes(item.ratingKey)) : items;
  // Chaque onglet utilise uniquement les informations propres au contenu.
  // Le nom générique de la bibliothèque Plex ("Sports", par exemple) est volontairement
  // exclu : il ne doit jamais faire apparaître un replay dans les trois catégories.
  const sportTerms: Record<string, RegExp> = {
    "Football": /\\bfootball\\b|\\bsoccer\\b|\\bfifa\\b|\\buefa\\b|\\bpremier league\\b|\\bchampions league\\b|\\beuropa league\\b|\\bworld cup\\b|\\bworld cup qualifiers\\b|\\bligue 1\\b|\\bla liga\\b|\\bserie a\\b|\\bbundesliga\\b|\\bmatch de football\\b|\\bmatch foot\\b/i,
    "Formule 1": /\\bformula\\s*1\\b|\\bformula one\\b|\\bf1\\b|\\bgrand prix\\b|\\bgrandprix\\b|\\bqualifying\\b|\\bpractice session\\b|\\bessais libres\\b|\\bcourse automobile\\b|\\bformule 1\\b/i,
    "MMA": /\\bmma\\b|\\bufc\\b|\\bbellator\\b|\\bpfl\\b|\\bone championship\\b|\\bmixed martial arts\\b|\\barts martiaux mixtes\\b|\\bcombat mma\\b/i,
  };
  const sportItems = isSports && sport ? favoriteItems.filter(item => {
    const haystack = [item.title, item.originalTitle, item.summary, ...(item.genres || [])]
      .filter(Boolean).join(" ").normalize("NFD").replace(/[\\u0300-\\u036f]/g, "");
    const rule = sportTerms[sport];
    return rule ? rule.test(haystack) : false;
  }) : favoriteItems;
  const visibleItems = sportItems.filter(item => !normalizedSearch || [item.title, item.originalTitle, item.year, item.summary, ...(item.genres || [])].filter(Boolean).join(" ").toLocaleLowerCase("fr").includes(normalizedSearch));

  async function loadLibrary(force = false) {
    setLoading(true);
    setError("");
    try {
      const user = auth.currentUser;
      if (!user) throw new Error("Connecte-toi pour voir ta bibliothèque Plex.");
      const data = await getPlexLibraryData(user, force);
      setItems(layout === "hero" || kind === "all" || isFavorites ? [...(data.movies || []), ...(data.series || [])] : isSports ? data.sports || [] : isMovies ? data.movies || [] : data.series || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Une erreur est survenue.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadLibrary(); }, [kind, layout]);

  const heroItems = [...items].sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
  useEffect(() => {
    if (layout !== "hero" || heroItems.length < 2) return;
    const timer = window.setInterval(() => setHeroIndex(current => (current + 1) % heroItems.length), 7000);
    return () => window.clearInterval(timer);
  }, [layout, heroItems.length]);
  useEffect(() => { setHeroIndex(0); }, [items.length]);
  const heroItem = heroItems.length ? heroItems[heroIndex % heroItems.length] : null;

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
    <section key={title} style={{ margin: "0 0 34px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 13 }}>
        <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>{title}</h2>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ color: "#8993a5", fontSize: 10 }}>{rowItems.length} titres</span>
          <button type="button" aria-label={"Défiler " + title + " vers la gauche"} onClick={() => document.getElementById("plex-row-" + title.replace(/[^a-z0-9]/gi, "-"))?.scrollBy({ left: -520, behavior: "smooth" })} style={{ width: 34, height: 34, display: "grid", placeItems: "center", border: "1px solid #ffffff24", borderRadius: "50%", background: "#ffffff12", color: "#fff" }}><ChevronLeft size={18} /></button>
          <button type="button" aria-label={"Défiler " + title + " vers la droite"} onClick={() => document.getElementById("plex-row-" + title.replace(/[^a-z0-9]/gi, "-"))?.scrollBy({ left: 520, behavior: "smooth" })} style={{ width: 34, height: 34, display: "grid", placeItems: "center", border: "1px solid #ffffff24", borderRadius: "50%", background: "#ffffff12", color: "#fff" }}><ChevronRight size={18} /></button>
        </div>
      </div>
      <div id={"plex-row-" + title.replace(/[^a-z0-9]/gi, "-")} className="plex-horizontal-row" style={{ display: "flex", gap: 16, overflowX: "auto", overflowY: "hidden", paddingBottom: 9, scrollSnapType: "x mandatory" }}>
        {rowItems.map((item, index) => <button key={item.ratingKey} type="button" onClick={() => { setPlayNotice(false); setSelected(item); }} style={{ position: "relative", flex: "0 0 195px", width: 195, minWidth: 0, padding: 0, textAlign: "left", border: "1px solid #ffffff15", borderRadius: 9, overflow: "hidden", background: "#111722", color: "#fff", cursor: "pointer" }}>
          <div className="plex-card-art" style={{ position: "relative", aspectRatio: "2/3", background: "#0b1018", overflow: "hidden" }}><PlexArtwork path={item.thumb} title={item.title} year={item.year} mediaType={item.type === "show" ? "tv" : "movie"} priority={index < 5} /><span className="plex-card-play" aria-hidden="true"><Play size={22} fill="currentColor" /></span></div>
          <button type="button" aria-label={favoriteIds.includes(item.ratingKey) ? "Retirer des favoris" : "Ajouter aux favoris"} onClick={event => { event.stopPropagation(); toggleFavorite(item); }} style={{ position: "absolute", top: 9, right: 9, zIndex: 4, width: 36, height: 36, display: "grid", placeItems: "center", border: "1px solid #ffffff55", borderRadius: "50%", background: "#090d16d9", color: favoriteIds.includes(item.ratingKey) ? "#ff526d" : "#fff", cursor: "pointer", boxShadow: "0 3px 12px #0008" }}><Heart size={18} fill={favoriteIds.includes(item.ratingKey) ? "currentColor" : "none"} /></button><div style={{ padding: "10px 10px 12px" }}><strong style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 12 }}>{item.title}</strong><span style={{ display: "block", marginTop: 5, color: "#9da6b5", fontSize: 10 }}>{item.year || item.library}</span></div>
        </button>)}
      </div>
    </section>
  ) : null;

  return (
    <section style={{ padding: layout === "hero" ? 0 : "24px 0 45px", color: "#fff" }}>
      {layout === "hero" ? (
        <section className="plex-hero-banner">
          {heroItem ? <>
            <div className="plex-hero-art"><PlexArtwork path={heroItem.art || heroItem.thumb} title={heroItem.title} year={heroItem.year} mediaType={heroItem.type === "show" ? "tv" : "movie"} priority artwork="backdrop" /></div>
            <div className="plex-hero-shade" />
            <div className="plex-hero-content">
              <p className="plex-hero-kicker">À LA UNE · BIBLIOTHÈQUE PLEX</p>
              <h1>{heroItem.title}</h1>
              <div className="plex-hero-meta"><span>{heroItem.year || "Catalogue Plex"}</span><i /> <span>{heroItem.type === "show" ? "Série" : "Film"}</span><i /> <span>{heroItem.library}</span></div>
              <p>{heroItem.summary || "Retrouve ce titre dans ta bibliothèque personnelle Plex."}</p>
              <div className="plex-hero-actions">
                <button type="button" onClick={() => { setPlayNotice(false); setSelected(heroItem); }}><Play size={18} fill="currentColor" /> Lire</button>
                <button type="button" className="plex-hero-more" onClick={() => { setPlayNotice(false); setSelected(heroItem); }}><Info size={17} /> Détails</button>
              </div>
            </div>
            {heroItems.length > 1 && <div className="plex-hero-arrows"><button type="button" aria-label="Titre précédent" onClick={() => setHeroIndex(i => (i - 1 + heroItems.length) % heroItems.length)}><ChevronLeft size={20}/></button><button type="button" aria-label="Titre suivant" onClick={() => setHeroIndex(i => (i + 1) % heroItems.length)}><ChevronRight size={20}/></button></div>}
          </> : <div className="plex-hero-empty"><span>BIBLIOTHÈQUE PLEX</span><h1>Votre cinéma commence ici</h1><p>{error || "Les films et séries de Plex apparaîtront ici dès que le serveur sera connecté."}</p></div>}
        </section>
      ) : null}
      {layout !== "hero" && <>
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
      ) : visibleItems.length === 0 ? (
        <div style={{ minHeight: 190, display: "grid", placeItems: "center", padding: 24, textAlign: "center", border: "1px dashed #ffffff25", borderRadius: 10, color: "#aeb5c2" }}>
          <div><div style={{ color: "#e45b70", marginBottom: 10 }}>{isMovies ? <Film size={28} /> : <Tv size={28} />}</div><strong style={{ color: "#fff" }}>{normalizedSearch ? "Aucun résultat" : isFavorites ? "Tu n'as pas encore de favoris" : "Aucun " + (isSports ? "replay sportif" : isMovies ? "film" : "série") + " trouvé dans Plex"}</strong><p style={{ fontSize: 12 }}>{normalizedSearch ? "Essaie un autre titre, un autre nom ou un genre." : isFavorites ? "Appuie sur le cœur d'un film ou d'une série pour le retrouver ici." : "Ajoute des contenus dans la bibliothèque " + (isMovies ? "Films" : "Séries") + " de ton serveur Plex, puis actualise cette page."}</p></div>
        </div>
      ) : (
        <>
          {layout === "home" ? <>
            {renderRow("Films à la une", items.slice(0, 8))}
            {renderRow("Films populaires", popularItems.slice(0, 8))}
            {renderRow("Films récemment ajoutés", recentItems.slice(0, 8))}
            {renderRow("Animés", items.filter(item => matchesGenre(item, ["anime", "animation japonaise", "japanese animation"])).slice(0, 8))}
          </> : layout === "genres" ? <>
            {genreRows.map(group => renderRow(group.title, items.filter(item => matchesGenre(item, group.terms)).slice(0, 10)))}
          </> : layout === "row" ? renderRow(isSports ? "Rediffusions sportives (Plex)" : isMovies ? "Films" : "Séries", items) : <>
            <p style={{ color: "#8f99aa", fontSize: 11, margin: "0 0 15px" }}>{normalizedSearch ? visibleItems.length + " résultat(s) pour « " + search.trim() + " »" : isFavorites ? visibleItems.length + " favori(s)" : items.length + " " + (isMovies ? "film(s)" : "série(s)") + " synchronisé(s) depuis ton serveur Plex."}</p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(165px,1fr))", gap: 17 }}>{visibleItems.map((item, index) => (
              <button key={item.ratingKey} type="button" onClick={() => setSelected(item)} style={{ position: "relative", minWidth: 0, padding: 0, textAlign: "left", border: "1px solid #ffffff15", borderRadius: 8, overflow: "hidden", background: "#111722", color: "#fff", cursor: "pointer" }}>
                <div className="plex-card-art" style={{ position: "relative", aspectRatio: "2/3", background: "#0b1018", overflow: "hidden" }}><PlexArtwork path={item.thumb} title={item.title} year={item.year} mediaType={item.type === "show" ? "tv" : "movie"} priority={index < 8} /><span className="plex-card-play" aria-hidden="true"><Play size={22} fill="currentColor" /></span></div><button type="button" aria-label={favoriteIds.includes(item.ratingKey) ? "Retirer des favoris" : "Ajouter aux favoris"} onClick={event => { event.stopPropagation(); toggleFavorite(item); }} style={{ position: "absolute", top: 9, right: 9, zIndex: 4, width: 36, height: 36, display: "grid", placeItems: "center", border: "1px solid #ffffff55", borderRadius: "50%", background: "#090d16d9", color: favoriteIds.includes(item.ratingKey) ? "#ff526d" : "#fff", cursor: "pointer", boxShadow: "0 3px 12px #0008" }}><Heart size={18} fill={favoriteIds.includes(item.ratingKey) ? "currentColor" : "none"} /></button>
                <div style={{ padding: "10px 10px 12px" }}><strong style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 12 }}>{item.title}</strong><span style={{ display: "block", marginTop: 5, color: "#9da6b5", fontSize: 10 }}>{[item.year, isMovies ? formatDuration(item.duration) : (item.childCount ? item.childCount + " saison(s)" : "")].filter(Boolean).join(" · ")}</span></div>
              </button>
            ))}</div>
          </>}
        </>
      )}

      </>}

      {selected && (
        <div onClick={() => setSelected(null)} style={{ position: "fixed", inset: 0, zIndex: 9000, display: "grid", placeItems: "center", padding: "clamp(8px,2.5vw,28px)", background: "rgba(0,0,0,.88)", backdropFilter: "blur(10px)" }}>
          <section className="plex-detail-modal" onClick={event => event.stopPropagation()} role="dialog" aria-modal="true" aria-label={selected.title} style={{ position: "relative", width: "min(1160px,100%)", maxHeight: "94dvh", overflow: "auto", border: "1px solid #ffffff20", borderRadius: 18, background: "#10141e", color: "#fff", boxShadow: "0 28px 100px #000b" }}>
            <button type="button" onClick={() => setSelected(null)} aria-label="Fermer" style={{ position: "absolute", top: 16, right: 16, zIndex: 5, display: "grid", placeItems: "center", width: 42, height: 42, border: "1px solid #ffffff45", borderRadius: "50%", background: "#080b12dd", color: "#fff", cursor: "pointer" }}><X size={21} /></button>
            <div style={{ position: "relative", minHeight: "clamp(390px,52vw,560px)", background: "#080b12", overflow: "hidden" }}>
              {selected.thumb ? <PlexArtwork path={selected.art || selected.thumb} title={selected.title} year={selected.year} mediaType={selected.type === "show" ? "tv" : "movie"} priority artwork="backdrop" /> : null}
              <div style={{ position: "absolute", inset: 0, background: "linear-gradient(90deg,rgba(9,12,19,.98) 0%,rgba(9,12,19,.82) 43%,rgba(9,12,19,.15) 100%),linear-gradient(0deg,#10141e 0%,transparent 48%)", pointerEvents: "none" }} />
              <div style={{ position: "absolute", left: "clamp(20px,5vw,58px)", right: "clamp(20px,5vw,58px)", bottom: 34, maxWidth: 760 }}>
                <div style={{ width: "min(520px,92%)", height: 145, display: "flex", alignItems: "flex-end", marginBottom: 16, filter: "drop-shadow(0 4px 12px #000)" }}>
                  <PlexArtwork path={selected.thumb} title={selected.title} year={selected.year} mediaType={selected.type === "show" ? "tv" : "movie"} priority artwork="logo" onLoad={() => setLogoLoaded(true)} />
                </div>
                <p style={{ margin: "0 0 9px", color: "#ff647a", fontSize: 10, fontWeight: 800, letterSpacing: 2.2 }}>{isSports ? "REDIFFUSION SPORTIVE" : selected.type === "show" ? "SÉRIE" : "FILM"} · PLEX</p>
                {!logoLoaded && <h2 style={{ margin: "0 0 13px", fontSize: "clamp(27px,4vw,42px)", lineHeight: 1.08, letterSpacing: "-1px", textShadow: "0 2px 18px #000" }}>{selected.title}</h2>}
                <div style={{ display: "flex", alignItems: "center", gap: 11, flexWrap: "wrap", color: "#d6d9e1", fontSize: 12 }}>
                  {selected.year && <span>{selected.year}</span>}
                  {selected.year && <span style={{ color: "#687184" }}>•</span>}
                  <span>{selected.type === "show" ? (selected.childCount ? selected.childCount + " saison(s)" : "Série") : formatDuration(selected.duration) || "Film"}</span>
                  {selected.library && <><span style={{ color: "#687184" }}>•</span><span>{selected.library}</span></>}
                  <span style={{ border: "1px solid #ffffff60", borderRadius: 4, padding: "3px 6px", fontSize: 9 }}>PLEX</span>
                </div>
                <div style={{ marginTop: 14, maxWidth: 330 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }} aria-label={selected.rating !== null ? "Note " + Math.round(selected.rating * 10) + " pour cent" : "Note indisponible"}>
                    <div style={{ display: "flex", gap: 3, color: "#ffc857", filter: "drop-shadow(0 1px 5px #ffc85755)" }}>
                      {Array.from({ length: 5 }, (_, i) => <span key={i} style={{ fontSize: 21, color: selected.rating !== null && i < Math.round(selected.rating / 2) ? "#ffc857" : "#566071" }}>★</span>)}
                    </div>
                    <strong style={{ color: "#fff", fontSize: 14 }}>{selected.rating !== null ? Math.round(selected.rating * 10) + "%" : "Note non disponible"}</strong>
                    {selected.rating !== null && <span style={{ color: "#aeb7c7", fontSize: 11 }}>({(selected.rating / 2).toFixed(1)}/5)</span>}
                  </div>
                  {selected.rating !== null && <div style={{ height: 5, marginTop: 8, borderRadius: 99, overflow: "hidden", background: "#ffffff20" }}><div style={{ width: Math.max(0, Math.min(100, selected.rating * 10)) + "%", height: "100%", borderRadius: 99, background: "linear-gradient(90deg,#f0a23c,#ffd76a)" }} /></div>}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 11, flexWrap: "wrap", marginTop: 22 }}>
                  <button type="button" onClick={() => { if (selected.type === "show") { setPlayNotice(true); } else { void requestPlayback(selected.ratingKey, selected.title); } }} style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 10, minWidth: 155, height: 48, padding: "0 23px", border: 0, borderRadius: 7, background: "linear-gradient(135deg,#f2a0a8,#df6675)", color: "#241116", fontSize: 14, fontWeight: 800, boxShadow: "0 6px 22px #0006" }}><Play size={19} fill="currentColor" /> {selected.type === "show" ? "Choisir un épisode" : "Lire"}</button>
                  <button type="button" onClick={() => setSelected(null)} style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 9, height: 48, padding: "0 20px", border: "1px solid #ffffff55", borderRadius: 7, background: "#ffffff17", color: "#fff", fontSize: 13, fontWeight: 700, backdropFilter: "blur(8px)" }}><Info size={17} /> Fermer les détails</button>
                </div>
              </div>
            </div>
            {selected.type === "show" && (
              <details open className="plex-series-fold" style={{ margin: "0 clamp(20px,5vw,58px) 18px", border: "1px solid #ffffff18", borderRadius: 12, background: "#ffffff05", overflow: "hidden" }}>
                <summary style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "13px 16px", cursor: "pointer", color: "#fff", fontSize: 13, fontWeight: 800, listStyle: "none" }}>
                  <span>TV Shows · Saisons et épisodes</span>
                  <span aria-hidden="true" style={{ color: "#f2a0a8", fontSize: 17 }}>⌄</span>
                </summary>
                <section style={{ padding: "4px clamp(14px,2vw,24px) 18px" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>Saisons et épisodes</h3>
                    <p style={{ margin: "5px 0 0", color: "#9da8ba", fontSize: 11 }}>{seriesSeasons.length} saison(s) · {selected.leafCount || seriesSeasons.reduce((sum, season) => sum + season.episodes.length, 0)} épisode(s) au total</p>
                  </div>
                  {seriesSeasons.length > 0 && <span style={{ color: "#f2a0a8", fontSize: 12, fontWeight: 800 }}>{seriesSeasons[activeSeason]?.episodes.length || 0} épisode(s) dans cette saison</span>}
                </div>
                {seasonsLoading ? <p style={{ color: "#aeb7c7", fontSize: 12 }}>Chargement des saisons et des épisodes…</p> :
                  seasonsError ? <p style={{ color: "#ff9aa8", fontSize: 12 }}>{seasonsError}</p> :
                  seriesSeasons.length === 0 ? <p style={{ color: "#aeb7c7", fontSize: 12 }}>Aucune saison trouvée dans Plex pour cette série.</p> : <>
                    <p style={{ margin: "0 0 10px", color: "#c4cad5", fontSize: 12, fontWeight: 700 }}>Choisir une saison :</p>
                    <div style={{ display: "flex", gap: 10, overflowX: "auto", padding: "3px 2px 14px", marginBottom: 12, scrollbarWidth: "none" }}>
                      {seriesSeasons.map((season, index) => <button key={season.ratingKey} type="button" aria-pressed={activeSeason === index} onClick={() => setActiveSeason(index)} style={{ flex: "0 0 auto", minWidth: 112, padding: "12px 15px", border: activeSeason === index ? "2px solid #f2a0a8" : "1px solid #ffffff30", borderRadius: 10, background: activeSeason === index ? "linear-gradient(135deg,#f2a0a8,#df6675)" : "linear-gradient(145deg,#202838,#111722)", color: activeSeason === index ? "#241116" : "#f2f4f8", fontSize: 13, fontWeight: 900, cursor: "pointer", boxShadow: activeSeason === index ? "0 5px 18px #df667544" : "none" }}>
                        <span style={{ display: "block" }}>{season.index === 0 ? "Spéciaux" : "Saison " + season.index}</span>
                        <span style={{ display: "block", marginTop: 4, fontSize: 10, fontWeight: 600, opacity: .82 }}>{season.episodes.length} épisode(s)</span>
                      </button>)}
                    </div>
                    <div style={{ display: "grid", gap: 10 }}>
                      {(seriesSeasons[activeSeason]?.episodes || []).map(episode => <article key={episode.ratingKey} style={{ display: "grid", gridTemplateColumns: "minmax(72px,128px) minmax(0,1fr)", gap: 14, alignItems: "center", padding: 10, border: "1px solid #ffffff14", borderRadius: 9, background: "#ffffff06" }}>
                        <div style={{ aspectRatio: "16/9", overflow: "hidden", borderRadius: 6, background: "#202838" }}>
                          {episode.thumb ? <PlexArtwork path={episode.thumb} title={episode.title} year={episode.year} mediaType="tv" /> : <div style={{ height: "100%", display: "grid", placeItems: "center", color: "#8792a5", fontSize: 22, fontWeight: 800 }}>{episode.index}</div>}
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 9, minWidth: 0 }}><button type="button" title={"Lire " + episode.title} onClick={() => { void requestPlayback(episode.ratingKey, selected.title + " · " + episode.title); }} style={{ width: 34, height: 34, flex: "0 0 34px", display: "grid", placeItems: "center", border: 0, borderRadius: "50%", background: "#e50925", color: "#fff", cursor: "pointer" }}><Play size={15} fill="currentColor" /></button><strong style={{ fontSize: 13, color: "#fff" }}>{episode.index}. {episode.title}</strong></div>
                            <span style={{ color: "#9da8ba", fontSize: 10 }}>{formatDuration(episode.duration) || "Durée inconnue"}</span>
                          </div>
                          <p style={{ margin: "7px 0 0", color: "#b8c0ce", fontSize: 11, lineHeight: 1.6 }}>{episode.summary || "Aucun résumé disponible pour cet épisode."}</p>
                        </div>
                      </article>)}
                    </div>
                  </>}
              </section>
              </details>
            )}
            {selected.type === "movie" && (
              <section style={{ padding: "0 clamp(20px,5vw,58px) 26px" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 13 }}>
                  <h3 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>Distribution</h3>
                  <span style={{ color: "#9da8ba", fontSize: 11 }}>{castPeople.length ? castPeople.length + " acteurs" : castLoading ? "Chargement…" : ""}</span>
                </div>
                {castPeople.length > 0 ? (
                  <div style={{ display: "flex", gap: 14, overflowX: "auto", padding: "2px 2px 12px", scrollbarWidth: "none" }}>
                    {castPeople.map(person => (
                      <button key={person.id} type="button" onClick={() => setSelectedActorId(person.id)} style={{ flex: "0 0 104px", width: 104, padding: 0, border: 0, background: "transparent", color: "#fff", textAlign: "center", cursor: "pointer" }}>
                        <span style={{ display: "block", width: 88, height: 88, margin: "0 auto 8px", overflow: "hidden", borderRadius: "50%", border: "2px solid #ffffff28", background: "linear-gradient(135deg,#333d50,#171d29)" }}>
                          {person.profileUrl ? <img src={person.profileUrl} alt={person.name} loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <span style={{ display: "grid", placeItems: "center", width: "100%", height: "100%", color: "#cbd2df", fontSize: 26, fontWeight: 800 }}>{person.name.slice(0,1)}</span>}
                        </span>
                        <strong style={{ display: "block", fontSize: 11, lineHeight: 1.35 }}>{person.name}</strong>
                        <span style={{ display: "block", marginTop: 3, color: "#9da8ba", fontSize: 9, lineHeight: 1.3 }}>{person.character || "Acteur / actrice"}</span>
                      </button>
                    ))}
                  </div>
                ) : !castLoading && selected.cast?.length ? <p style={{ margin: 0, color: "#aeb7c7", fontSize: 12 }}>{selected.cast.join(" · ")}</p> : castLoading ? <p style={{ margin: 0, color: "#9da8ba", fontSize: 12 }}>Chargement des photos des acteurs…</p> : <p style={{ margin: 0, color: "#9da8ba", fontSize: 12 }}>Aucune photo de distribution disponible pour ce film.</p>}
              </section>
            )}
            <div className="plex-detail-grid" style={{ display: "grid", gridTemplateColumns: "minmax(0,1.65fr) minmax(250px,1fr)", gap: 38, padding: "32px clamp(22px,5vw,64px) 42px" }}>
              <div>
                <h3 style={{ margin: "0 0 10px", fontSize: 18 }}>Synopsis</h3>
                {selected.tagline && <p style={{ margin: "0 0 9px", color: "#e6a0aa", fontSize: 12, fontStyle: "italic" }}>{selected.tagline}</p>}
                <p style={{ margin: 0, color: "#c4cad5", fontSize: 14, lineHeight: 1.95 }}>{selected.summary || "Aucune description n'a été ajoutée dans Plex."}</p>
              </div>
              <div style={{ display: "grid", alignContent: "start", gap: 13, color: "#aeb7c7", fontSize: 12 }}>
                <div><strong style={{ color: "#fff", display: "block", marginBottom: 5 }}>Genres</strong>{selected.genres?.length ? selected.genres.join(" · ") : "Non renseignés"}</div>
                <div><strong style={{ color: "#fff", display: "block", marginBottom: 5 }}>Durée</strong>{selected.type === "show" ? (selected.leafCount ? selected.leafCount + " épisode(s)" : "Non renseignée") : formatDuration(selected.duration) || "Non renseignée"}</div>
                {selected.contentRating && <div><strong style={{ color: "#fff", display: "block", marginBottom: 5 }}>Classification</strong>{selected.contentRating}</div>}
                {selected.releaseDate && <div><strong style={{ color: "#fff", display: "block", marginBottom: 5 }}>Date de sortie</strong>{selected.releaseDate}</div>}
                {selected.studio && <div><strong style={{ color: "#fff", display: "block", marginBottom: 5 }}>Studio / Production</strong>{selected.studio}</div>}
                {selected.directors?.length ? <div><strong style={{ color: "#fff", display: "block", marginBottom: 5 }}>{selected.type === "show" ? "Créateurs / Réalisation" : "Réalisateur"}</strong>{selected.directors.join(" · ")}</div> : null}
                {selected.originalTitle && selected.originalTitle !== selected.title ? <div><strong style={{ color: "#fff", display: "block", marginBottom: 5 }}>Titre original</strong>{selected.originalTitle}</div> : null}
                {selected.countries?.length ? <div><strong style={{ color: "#fff", display: "block", marginBottom: 5 }}>Pays d'origine</strong>{selected.countries.join(" · ")}</div> : null}
                {selected.writers?.length ? <div><strong style={{ color: "#fff", display: "block", marginBottom: 5 }}>Scénaristes</strong>{selected.writers.join(" · ")}</div> : null}
                {selected.producers?.length ? <div><strong style={{ color: "#fff", display: "block", marginBottom: 5 }}>Producteurs</strong>{selected.producers.join(" · ")}</div> : null}
                {selected.cast?.length ? <div><strong style={{ color: "#fff", display: "block", marginBottom: 5 }}>Distribution</strong>{selected.cast.join(" · ")}</div> : null}
                <div><strong style={{ color: "#fff", display: "block", marginBottom: 5 }}>Bibliothèque</strong>{selected.library || "Plex"}</div>
              </div>
            </div>
            {selectedActorId !== null && (
              <div className="plex-actor-profile" style={{ position: "absolute", inset: 0, zIndex: 20, overflowY: "auto", overflowX: "hidden", scrollbarWidth: "none", msOverflowStyle: "none" as any, padding: "clamp(18px,4vw,42px)", background: "rgba(8,11,18,.98)", backdropFilter: "blur(14px)" }}>
                <button type="button" onClick={() => setSelectedActorId(null)} style={{ position: "sticky", top: 0, float: "right", zIndex: 2, width: 40, height: 40, border: "1px solid #ffffff45", borderRadius: "50%", background: "#202838", color: "#fff", cursor: "pointer" }} aria-label="Fermer le profil"><X size={19} /></button>
                {actorLoading ? <p style={{ paddingTop: 70, textAlign: "center", color: "#c4cad5" }}>Chargement du profil…</p> :
                  actorError ? <p style={{ paddingTop: 70, textAlign: "center", color: "#ff9aa8" }}>{actorError}</p> :
                  actorData ? <>
                    <div style={{ display: "flex", alignItems: "center", gap: 22, flexWrap: "wrap", margin: "30px 0 26px" }}>
                      <div style={{ width: 142, height: 176, flex: "0 0 142px", overflow: "hidden", borderRadius: 12, background: "#202838" }}>
                        {actorData.profileUrl ? <img src={actorData.profileUrl} alt={actorData.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <div style={{ display: "grid", placeItems: "center", height: "100%", color: "#cbd2df", fontSize: 42 }}>{actorData.name?.slice(0,1)}</div>}
                      </div>
                      <div style={{ flex: "1 1 220px", minWidth: 0 }}>
                        <p style={{ margin: "0 0 7px", color: "#f2a0a8", fontSize: 10, fontWeight: 800, letterSpacing: 2 }}>ACTEUR / ACTRICE</p>
                        <h2 style={{ margin: "0 0 10px", fontSize: "clamp(24px,4vw,36px)" }}>{actorData.name}</h2>
                        {actorData.knownFor && <p style={{ margin: "0 0 7px", color: "#c4cad5", fontSize: 12 }}>Connu(e) pour : {actorData.knownFor}</p>}
                        {actorData.birthday && <p style={{ margin: "0 0 7px", color: "#9da8ba", fontSize: 11 }}>Naissance : {actorData.birthday}</p>}
                        {actorData.placeOfBirth && <p style={{ margin: 0, color: "#9da8ba", fontSize: 11 }}>Lieu : {actorData.placeOfBirth}</p>}
                      </div>
                    </div>
                    <h3 style={{ margin: "0 0 10px", fontSize: 17 }}>Biographie</h3>
                    <p style={{ margin: "0 0 26px", color: "#c4cad5", fontSize: 13, lineHeight: 1.8, whiteSpace: "pre-line" }}>{actorData.biography || "Aucune biographie disponible."}</p>
                    <h3 style={{ margin: "0 0 14px", fontSize: 18 }}>Films et séries</h3>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(112px,1fr))", gap: 13 }}>
                      {(actorData.filmography || []).map((credit: any) => {
                      const matchingItem = [...(libraryCache?.data?.movies || []), ...(libraryCache?.data?.series || []), ...items].find(item => item.type === (credit.type === "tv" ? "show" : "movie") && item.title.trim().toLocaleLowerCase("fr") === String(credit.title || "").trim().toLocaleLowerCase("fr"));
                      return <button key={credit.type + credit.id} type="button" onClick={() => {
                        if (matchingItem) {
                          setSelectedActorId(null);
                          setPlayNotice(false);
                          setSelected(matchingItem);
                        } else {
                          setActorError("Ce titre n'est pas présent dans ta bibliothèque Plex.");
                        }
                      }} aria-label={"Ouvrir " + credit.title} style={{ minWidth: 0, padding: 0, border: "1px solid #ffffff18", borderRadius: 9, overflow: "hidden", background: "#111722", color: "#fff", textAlign: "left", cursor: "pointer" }}>
                        <div style={{ aspectRatio: "2/3", overflow: "hidden", background: "#202838" }}>
                          {credit.posterUrl ? <img src={credit.posterUrl} alt={credit.title} loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <div style={{ display: "grid", placeItems: "center", height: "100%", color: "#9da8ba", padding: 8, textAlign: "center", fontSize: 11 }}>{credit.title}</div>}
                        </div>
                        <span style={{ display: "block", padding: "7px 8px 9px" }}>
                          <strong style={{ display: "block", color: "#fff", fontSize: 11, lineHeight: 1.35 }}>{credit.title}</strong>
                          <span style={{ display: "block", marginTop: 3, color: "#9da8ba", fontSize: 9 }}>{[credit.year, credit.type === "tv" ? "Série" : "Film"].filter(Boolean).join(" · ")}</span>
                          {credit.role && <span style={{ display: "block", marginTop: 3, color: "#b8c0ce", fontSize: 9 }}>Rôle : {credit.role}</span>}
                          <span style={{ display: "block", marginTop: 5, color: matchingItem ? "#f2a0a8" : "#8e98a9", fontSize: 9 }}>{matchingItem ? "Voir les détails →" : "Hors bibliothèque Plex"}</span>
                        </span>
                      </button>;
                    })}
                    </div>
                  </> : null}
              </div>
            )}
            {playNotice && <div style={{ margin: "0 clamp(20px,5vw,58px) 24px", padding: "12px 15px", border: "1px solid #e5ad4b55", borderRadius: 8, background: "#e5ad4b12", color: "#f4d49b", fontSize: 12 }}>Cette fiche correspond à une série. Choisis un épisode dans la liste ci-dessus pour lancer la vidéo.</div>}
      {progressError && <div role="status" style={{ margin: "0 clamp(20px,5vw,58px) 16px", padding: "12px 15px", border: "1px solid #e5ad4b55", borderRadius: 8, background: "#e5ad4b12", color: "#f4d49b", fontSize: 12 }}>{progressError}</div>}
      {playerError && !playingKey && <div style={{ margin: "0 clamp(20px,5vw,58px) 24px", padding: "12px 15px", border: "1px solid #e45b7055", borderRadius: 8, background: "#e5092510", color: "#ffb2bd", fontSize: 12 }}>{playerError}</div>}
      {pendingResume && !playingKey && (
        <div role="dialog" aria-modal="true" aria-labelledby="resume-playback-title" onClick={() => setPendingResume(null)} style={{ position: "fixed", inset: 0, zIndex: 12500, display: "grid", placeItems: "center", padding: 20, background: "rgba(0,0,0,.82)", backdropFilter: "blur(8px)" }}>
          <section onClick={event => event.stopPropagation()} style={{ width: "min(440px,100%)", padding: "28px 24px", border: "1px solid #ffffff20", borderRadius: 18, background: "linear-gradient(145deg,#171e2b,#090d15)", color: "#fff", boxShadow: "0 25px 90px #000b" }}>
            <div style={{ width: 48, height: 48, display: "grid", placeItems: "center", marginBottom: 17, borderRadius: 14, background: "#e5092524", color: "#ff647b" }}><Play size={24} fill="currentColor"/></div>
            <h2 id="resume-playback-title" style={{ margin: "0 0 8px", fontSize: 21, fontWeight: 800 }}>Reprendre la lecture ?</h2>
            <p style={{ margin: "0 0 7px", color: "#fff", fontSize: 14, fontWeight: 700 }}>{pendingResume.title}</p>
            <p style={{ margin: "0 0 22px", color: "#aeb8c8", fontSize: 13 }}>Tu t’étais arrêté à {formatPlayerTime(pendingResume.position)} sur {formatPlayerTime(pendingResume.duration)}.</p>
            <button type="button" onClick={() => { const item = pendingResume; setPendingResume(null); void startPlayback(item.ratingKey, item.title, item.position); }} style={{ width: "100%", minHeight: 48, display: "flex", alignItems: "center", justifyContent: "center", gap: 9, border: 0, borderRadius: 9, background: "linear-gradient(135deg,#f0445d,#c90025)", color: "#fff", fontSize: 14, fontWeight: 800, cursor: "pointer" }}><Play size={17} fill="currentColor"/> Continuer la lecture</button>
            <button type="button" onClick={() => { const item = pendingResume; setPendingResume(null); void startPlayback(item.ratingKey, item.title, 0); }} style={{ width: "100%", minHeight: 46, marginTop: 10, display: "flex", alignItems: "center", justifyContent: "center", gap: 9, border: "1px solid #ffffff30", borderRadius: 9, background: "#ffffff0d", color: "#fff", fontSize: 13, fontWeight: 700, cursor: "pointer" }}><RefreshCw size={16}/> Recommencer depuis le début</button>
            <button type="button" onClick={() => setPendingResume(null)} style={{ width: "100%", marginTop: 12, padding: 8, border: 0, background: "transparent", color: "#9ca7b8", fontSize: 12, cursor: "pointer" }}>Annuler</button>
          </section>
        </div>
      )}
      {playingKey && (
        <div onClick={closePlayback} style={{ position: "fixed", inset: 0, zIndex: 12000, display: "grid", placeItems: "center", padding: 12, background: "rgba(0,0,0,.97)" }}>
          <section ref={playerContainerRef} onClick={event => event.stopPropagation()} style={{ position: "relative", width: isFullscreen ? "100vw" : "min(1280px,100%)", maxWidth: isFullscreen ? "100vw" : "100%", height: isFullscreen ? "100dvh" : "auto", maxHeight: isFullscreen ? "100dvh" : "none", background: "#05070b", border: isFullscreen ? 0 : "1px solid #ffffff20", borderRadius: isFullscreen ? 0 : 12, overflow: "hidden", boxShadow: isFullscreen ? "none" : "0 24px 90px #000", display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "10px 14px", color: "#fff", background: "linear-gradient(180deg,#10151f,#080b12)" }}>
              <strong style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 13 }}>{playingTitle}</strong>
              <button type="button" onClick={closePlayback} aria-label="Retourner au catalogue" title="Retour au catalogue" style={{ flex: "0 0 38px", width: 38, height: 38, display: "grid", placeItems: "center", border: "1px solid #ffffff35", borderRadius: "50%", background: "#ffffff12", color: "#fff", cursor: "pointer" }}><X size={19}/></button>
            </div>
            <div style={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "center", width: "100%", background: "#000", flex: "1 1 0%", minHeight: 0, minWidth: 0, overflow: "hidden" }}>
              <video ref={videoRef} key={playingKey} autoPlay playsInline preload="metadata"
                onPlay={() => { setIsPlaying(true); setPlayerLoading(false); }} onPlaying={() => setPlayerLoading(false)} onWaiting={event => { if (!event.currentTarget.paused) setPlayerLoading(true); }} onSeeking={event => { if (!event.currentTarget.paused) setPlayerLoading(true); }} onSeeked={() => setPlayerLoading(false)} onCanPlay={() => setPlayerLoading(false)} onPause={event => {
                  setIsPlaying(false);
                  setPlayerLoading(false);
                  const video = event.currentTarget;
                  if (playingKey && video.currentTime > 0) {
                    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : videoDuration;
                    void savePlaybackProgress(playingKey, playingTitle, video.currentTime, duration);
                  }
                }}
                onTimeUpdate={event => { const video = event.currentTarget; const position = video.currentTime; setCurrentTime(position); if (playingKey && position > 5 && position - lastProgressSaveRef.current >= 5) { lastProgressSaveRef.current = position; const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : videoDuration; void savePlaybackProgress(playingKey, playingTitle, position, duration); } }}
                onDurationChange={event => {
                  const video = event.currentTarget;
                  const duration = Number.isFinite(video.duration) ? video.duration : 0;
                  setVideoDuration(duration);
                  if (pendingSeekRef.current > 0 && duration > 0) {
                    const target = Math.min(pendingSeekRef.current, Math.max(0, duration - 2));
                    video.currentTime = target;
                    setCurrentTime(target);
                    pendingSeekRef.current = 0;
                  }
                }}
                onVolumeChange={event => { setVolume(event.currentTarget.volume); setIsMuted(event.currentTarget.muted); }}
                onLoadedMetadata={event => {
                  const video = event.currentTarget;
                  const duration = Number.isFinite(video.duration) ? video.duration : 0;
                  setVideoDuration(duration);
                  if (pendingSeekRef.current > 0 && duration > 0) {
                    const target = Math.min(pendingSeekRef.current, Math.max(0, duration - 2));
                    video.currentTime = target;
                    setCurrentTime(target);
                    pendingSeekRef.current = 0;
                  }
                }}
                onEnded={event => { void savePlaybackProgress(playingKey || "", playingTitle, 0, event.currentTarget.duration || videoDuration, true); setCurrentTime(0); }}
                onError={() => { setPlayerLoading(false); setPlayerError("La vidéo ne peut pas être lue. Vérifie la connexion au serveur Plex et le transcodage."); }}
                style={{ display: "block", width: "100%", height: isFullscreen ? "100%" : "auto", maxWidth: "100%", maxHeight: isFullscreen ? "100%" : "78dvh", aspectRatio: isFullscreen ? "auto" : "16 / 9", objectFit: "contain", objectPosition: "center center", background: "#000", flex: isFullscreen ? "1 1 auto" : "0 1 auto", minWidth: 0, minHeight: 0 }} />
              {playerLoading && !playerError && <div role="status" aria-live="polite" style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, color: "#fff", background: "#0009", fontSize: 13, pointerEvents: "none" }}>
                <span aria-hidden="true" style={{ width: 48, height: 48, border: "4px solid #ffffff35", borderTopColor: "#e50925", borderRadius: "50%", animation: "plex-buffer-spin .8s linear infinite" }}/>
                <span>{isPlaying ? "Connexion lente… Reprise de la vidéo" : "Chargement de la vidéo…"}</span>
                <style>{'@keyframes plex-buffer-spin { to { transform: rotate(360deg); } }'}</style>
              </div>}
              {playerError && <div style={{ position: "absolute", left: 12, right: 12, top: 12, padding: 12, borderRadius: 8, color: "#ffb2bd", background: "#300b13ed", fontSize: 12 }}>{playerError}</div>}
            </div>
            <div style={{ padding: "9px 14px 12px", background: "linear-gradient(180deg,#111722,#080b12)", color: "#fff" }}>
              <input aria-label="Position dans la vidéo" type="range" min={0} max={videoDuration || 0} step={1} value={Math.min(currentTime, videoDuration || 0)} onChange={event => seekVideo(Number(event.target.value))} disabled={!videoDuration} style={{ display: "block", width: "100%", accentColor: "#e50925", cursor: videoDuration ? "pointer" : "default", margin: "0 0 8px" }} />
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
                  <button type="button" onClick={toggleVideoPlayback} aria-label={isPlaying ? "Mettre en pause" : "Lire"} title={isPlaying ? "Pause" : "Lecture"} style={{ width: 40, height: 40, display: "grid", placeItems: "center", border: 0, borderRadius: "50%", background: "#e50925", color: "#fff", cursor: "pointer" }}>{isPlaying ? <Pause size={19} fill="currentColor"/> : <Play size={19} fill="currentColor"/>}</button>
                  <button type="button" onClick={() => seekVideo(currentTime - 10)} aria-label="Reculer de 10 secondes" title="−10 secondes" style={{ width: 34, height: 34, display: "grid", placeItems: "center", border: 0, background: "transparent", color: "#fff", cursor: "pointer" }}><SkipBack size={19}/></button>
                  <button type="button" onClick={() => seekVideo(currentTime + 10)} aria-label="Avancer de 10 secondes" title="+10 secondes" style={{ width: 34, height: 34, display: "grid", placeItems: "center", border: 0, background: "transparent", color: "#fff", cursor: "pointer" }}><SkipForward size={19}/></button>
                  <span style={{ color: "#c4cad5", fontSize: 11, fontVariantNumeric: "tabular-nums" }}>{formatPlayerTime(currentTime)} / {formatPlayerTime(videoDuration)}</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 9, flexWrap: "wrap" }}>
                  <label title="Qualité vidéo" style={{ display: "inline-flex", alignItems: "center", gap: 5, color: "#c4cad5", fontSize: 11 }}>
                    <span aria-hidden="true" style={{ fontSize: 10, fontWeight: 800, letterSpacing: ".3px" }}>HD</span>
                    <select aria-label="Qualité vidéo" title="Qualité vidéo" value={selectedVideoQuality} onChange={event => setSelectedVideoQuality(event.target.value)} style={{ maxWidth: 112, padding: "6px 5px", border: "1px solid #ffffff30", borderRadius: 6, background: "#151c28", color: "#fff", fontSize: 11 }}>
                      <option value="auto">Auto</option>
                      <option value="2160p">4K · 2160p</option>
                      <option value="1080p">1080p · Full HD</option>
                      <option value="720p">720p · HD</option>
                      <option value="480p">480p · Économie</option>
                    </select>
                  </label>
                  <label title="Langue audio" style={{ display: "inline-flex", alignItems: "center", gap: 5, color: "#c4cad5", fontSize: 11 }}>
                    <Languages size={17}/>
                    <select aria-label="Langue audio" value={selectedAudioTrack} onChange={event => setSelectedAudioTrack(event.target.value)} disabled={tracksLoading || audioTracks.length === 0} style={{ maxWidth: 118, padding: "6px 5px", border: "1px solid #ffffff30", borderRadius: 6, background: "#151c28", color: "#fff", fontSize: 11 }}>
                      <option value="auto">Audio auto</option>
                      {audioTracks.map(track => <option key={track.id} value={track.id}>{track.label}</option>)}
                    </select>
                  </label>
                  <label title="Sous-titres" style={{ display: "inline-flex", alignItems: "center", gap: 5, color: "#c4cad5", fontSize: 11 }}>
                    <Captions size={17}/>
                    <select aria-label="Sous-titres" value={selectedSubtitleTrack} onChange={event => setSelectedSubtitleTrack(event.target.value)} disabled={tracksLoading} style={{ maxWidth: 128, padding: "6px 5px", border: "1px solid #ffffff30", borderRadius: 6, background: "#151c28", color: "#fff", fontSize: 11 }}>
                      <option value="auto">Sous-titres auto</option>
                      <option value="0">Désactivés</option>
                      {subtitleTracks.map(track => <option key={track.id} value={track.id}>{track.label}</option>)}
                    </select>
                  </label>
                  <button type="button" onClick={() => { const next = !isMuted; setIsMuted(next); if (videoRef.current) videoRef.current.muted = next; }} aria-label={isMuted ? "Activer le son" : "Couper le son"} title={isMuted ? "Activer le son" : "Couper le son"} style={{ width: 34, height: 34, display: "grid", placeItems: "center", border: 0, background: "transparent", color: "#fff", cursor: "pointer" }}>{isMuted || volume === 0 ? <VolumeX size={19}/> : <Volume2 size={19}/>}</button>
                  <input aria-label="Volume" type="range" min={0} max={1} step={0.05} value={isMuted ? 0 : volume} onChange={event => changeVolume(Number(event.target.value))} style={{ width: 86, accentColor: "#e50925", cursor: "pointer" }}/>
                  <button type="button" onClick={() => { void togglePlayerFullscreen(); }} aria-label={isFullscreen ? "Quitter le plein écran" : "Plein écran"} title={isFullscreen ? "Quitter le plein écran" : "Plein écran"} style={{ width: 36, height: 36, display: "grid", placeItems: "center", border: 0, background: "transparent", color: "#fff", cursor: "pointer" }}>{isFullscreen ? <Minimize size={19}/> : <Maximize size={19}/>}</button>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}
            <style>{`.plex-detail-modal,.plex-actor-profile{scrollbar-width:none!important;-ms-overflow-style:none!important}.plex-detail-modal::-webkit-scrollbar,.plex-actor-profile::-webkit-scrollbar{display:none!important;width:0!important;height:0!important}@media(max-width:640px){.plex-detail-grid{grid-template-columns:1fr!important}}`}</style>
          </section>
        </div>
      )}
      <style>{`.plex-card-play{position:absolute;left:50%;top:50%;width:52px;height:52px;display:grid;place-items:center;transform:translate(-50%,-42%) scale(.82);border:2px solid rgba(255,255,255,.9);border-radius:50%;background:rgba(229,9,37,.92);color:#fff;opacity:0;box-shadow:0 5px 24px #0009;transition:opacity .18s ease,transform .18s ease;pointer-events:none}.plex-card-art:has(+ div){}.plex-card-art:hover .plex-card-play,.plex-card-art:focus-within .plex-card-play{opacity:1;transform:translate(-50%,-50%) scale(1)}button:hover .plex-card-play,button:focus-visible .plex-card-play{opacity:1;transform:translate(-50%,-50%) scale(1)}button:hover .plex-card-art img{transform:scale(1.045);transition:transform .25s ease}@media(hover:none){.plex-card-play{opacity:.95;transform:translate(-50%,-50%) scale(.9);width:44px;height:44px}}`}</style>
      <details style={{ margin: "22px 0 0", color: "#7f8999", fontSize: 10, lineHeight: 1.6 }}><summary style={{ cursor: "pointer", width: "fit-content", color: "#8e98a9" }}>Crédits</summary><p style={{ margin: "7px 0 0" }}>This product uses the TMDB API but is not endorsed or certified by TMDB. <a href="https://www.themoviedb.org" target="_blank" rel="noreferrer" style={{ color: "#aeb8c8", textDecoration: "underline" }}>TMDB</a></p></details>
    </section>
  );
}
