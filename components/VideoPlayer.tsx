"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Maximize, Minimize, Pause, Play, Volume2, VolumeX, SkipBack, SkipForward, Captions, Languages } from "lucide-react";

type SubtitleTrack = { src: string; label: string; lang: string; isDefault?: boolean };
type VideoPlayerProps = {
  title: string;
  src: string | null;
  subtitles?: SubtitleTrack[];
  onClose?: () => void;
};

type AudioTrackLike = { id: string; label?: string; language?: string; enabled: boolean };
type AudioTrackListLike = {
  length: number;
  [index: number]: AudioTrackLike;
  addEventListener?: (name: string, callback: () => void) => void;
  removeEventListener?: (name: string, callback: () => void) => void;
};

export default function VideoPlayer({ title, src, subtitles = [], onClose }: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.8);
  const [muted, setMuted] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [subtitleIndex, setSubtitleIndex] = useState("-1");
  const [audioTracks, setAudioTracks] = useState<{ index: number; label: string }[]>([]);
  const [audioIndex, setAudioIndex] = useState("0");

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const previousOverscroll = document.body.style.overscrollBehavior;
    document.body.style.overflow = "hidden";
    document.body.style.overscrollBehavior = "none";
    const handleFullscreen = () => setFullscreen(document.fullscreenElement === frameRef.current);
    document.addEventListener("fullscreenchange", handleFullscreen);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreen);
      document.body.style.overflow = previousOverflow;
      document.body.style.overscrollBehavior = previousOverscroll;
    };
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = volume;
    video.muted = muted;
  }, [volume, muted]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const syncTracks = () => {
      const list = (video as HTMLVideoElement & { audioTracks?: AudioTrackListLike }).audioTracks;
      if (!list) { setAudioTracks([]); return; }
      const found = Array.from({ length: list.length }, (_, index) => {
        const track = list[index];
        const label = track.label || track.language || "Piste audio " + (index + 1);
        return { index, label };
      });
      setAudioTracks(found);
      const selected = Array.from({ length: list.length }, (_, index) => index).find(index => list[index].enabled);
      if (selected !== undefined) setAudioIndex(String(selected));
    };
    syncTracks();
    const list = (video as HTMLVideoElement & { audioTracks?: AudioTrackListLike }).audioTracks;
    list?.addEventListener?.("addtrack", syncTracks);
    return () => list?.removeEventListener?.("addtrack", syncTracks);
  }, [src]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    Array.from(video.textTracks).forEach((track, index) => {
      track.mode = String(index) === subtitleIndex ? "showing" : "disabled";
    });
  }, [subtitleIndex, subtitles.length]);

  const changeAudio = (value: string) => {
    setAudioIndex(value);
    const video = videoRef.current;
    const list = video && (video as HTMLVideoElement & { audioTracks?: AudioTrackListLike }).audioTracks;
    if (!list) return;
    Array.from({ length: list.length }, (_, index) => { list[index].enabled = String(index) === value; });
  };

  const togglePlay = async () => {
    const video = videoRef.current;
    if (!video || !src) return;
    if (video.paused) {
      try { await video.play(); } catch { setPlaying(false); }
    } else video.pause();
  };

  const seek = (seconds: number) => {
    const video = videoRef.current;
    if (video && Number.isFinite(video.duration)) video.currentTime = Math.min(video.duration, Math.max(0, video.currentTime + seconds));
  };

  const formatTime = (value: number) => {
    if (!Number.isFinite(value)) return "00:00";
    const hours = Math.floor(value / 3600);
    const minutes = Math.floor((value % 3600) / 60);
    const seconds = Math.floor(value % 60);
    return hours > 0 ? [hours, minutes, seconds].map(n => String(n).padStart(2, "0")).join(":") : [minutes, seconds].map(n => String(n).padStart(2, "0")).join(":");
  };

  const toggleFullscreen = async () => {
    if (!frameRef.current) return;
    if (document.fullscreenElement) await document.exitFullscreen();
    else await frameRef.current.requestFullscreen();
  };

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 10000, width: "100%", height: "100dvh", maxHeight: "100dvh", boxSizing: "border-box", background: "#05070b", display: "flex", flexDirection: "column", overflow: "hidden", overscrollBehavior: "none", touchAction: "pan-x" }}>
      <header style={{ flex: "0 0 auto", minHeight: 58, display: "flex", alignItems: "center", gap: 14, padding: "10px 18px", color: "#fff", background: "#0b0e15", borderBottom: "1px solid #ffffff1c" }}>
        <button type="button" onClick={async () => { if (document.fullscreenElement) await document.exitFullscreen().catch(() => {}); onClose?.(); }} aria-label="Retour aux détails" style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "9px 13px", border: "1px solid #ffffff35", borderRadius: 8, background: "#ffffff12", color: "#fff", fontWeight: 700, cursor: "pointer" }}>
          <ArrowLeft size={19} /> Retour
        </button>
        <strong style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{title}</strong>
      </header>
      <section className="af-player" ref={frameRef} aria-label={"Lecteur vidéo : " + title} style={{ flex: "1 1 0", minHeight: 0, minWidth: 0, width: "100%", height: "auto", maxHeight: "100%", display: "flex", flexDirection: "column", justifyContent: "center", background: "#05070b", borderRadius: 0, overflow: "hidden", overscrollBehavior: "none" }}>
      {src ? (
        <video
          ref={videoRef}
          className="af-player-video"
          src={src}
          playsInline
          style={{ width: "100%", height: "100%", minHeight: 0, objectFit: "contain", flex: "1 1 auto" }}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onTimeUpdate={event => setCurrentTime(event.currentTarget.currentTime)}
          onLoadedMetadata={event => { setDuration(event.currentTarget.duration); }}
          onEnded={() => setPlaying(false)}
        >
          {subtitles.map((track, index) => (
            <track key={track.src + track.lang} kind="subtitles" src={track.src} srcLang={track.lang} label={track.label} default={track.isDefault || false} onLoad={() => {
              if (track.isDefault) setSubtitleIndex(String(index));
            }} />
          ))}
        </video>
      ) : (
        <div className="af-player-empty">
          <div className="af-player-empty-mark"><Play size={30} fill="currentColor" /></div>
          <strong>Votre lecteur AI FREE</strong>
          <span>Le lien vidéo de « {title} » sera ajouté depuis le panneau administrateur.</span>
          <small>LECTEUR PRÊT · SOURCE VIDÉO EN ATTENTE</small>
        </div>
      )}
      <div className="af-player-controls">
        <div className="af-player-progress">
          <span>{formatTime(currentTime)}</span>
          <input aria-label="Position de lecture" type="range" min={0} max={duration || 0} step="0.1" value={Math.min(currentTime, duration || 0)} disabled={!src || !duration} onChange={event => {
            const next = Number(event.target.value);
            if (videoRef.current) videoRef.current.currentTime = next;
            setCurrentTime(next);
          }} />
          <span>{formatTime(duration)}</span>
        </div>
        <div className="af-player-toolbar">
          <div className="af-player-left">
            <button type="button" aria-label={playing ? "Pause" : "Lecture"} disabled={!src} onClick={togglePlay}>{playing ? <Pause size={19} /> : <Play size={19} fill="currentColor" />}</button>
            <button type="button" aria-label="Reculer de 10 secondes" disabled={!src} onClick={() => seek(-10)}><SkipBack size={18} /><small>10</small></button>
            <button type="button" aria-label="Avancer de 10 secondes" disabled={!src} onClick={() => seek(10)}><SkipForward size={18} /><small>10</small></button>
            <div className="af-player-volume">
              <button type="button" aria-label={muted ? "Activer le son" : "Couper le son"} onClick={() => setMuted(value => !value)}>{muted || volume === 0 ? <VolumeX size={19} /> : <Volume2 size={19} />}</button>
              <input aria-label="Volume" type="range" min="0" max="1" step="0.01" value={muted ? 0 : volume} onChange={event => { setVolume(Number(event.target.value)); setMuted(false); }} />
            </div>
          </div>
          <div className="af-player-right">
            <label className="af-player-track-select"><Languages size={15} /><span>Audio</span>
              <select aria-label="Langue audio" value={audioIndex} disabled={audioTracks.length === 0} onChange={event => changeAudio(event.target.value)}>
                {audioTracks.length === 0 ? <option value="0">Automatique</option> : audioTracks.map(track => <option key={track.index} value={track.index}>{track.label}</option>)}
              </select>
            </label>
            <label className="af-player-track-select"><Captions size={15} /><span>Sous-titres</span>
              <select aria-label="Sous-titres" value={subtitleIndex} disabled={!src || subtitles.length === 0} onChange={event => setSubtitleIndex(event.target.value)}>
                <option value="-1">Désactivés</option>
                {subtitles.map((track, index) => <option key={track.src + track.lang} value={index}>{track.label}</option>)}
              </select>
            </label>
            <button type="button" aria-label={fullscreen ? "Quitter le plein écran" : "Plein écran"} onClick={toggleFullscreen}>{fullscreen ? <Minimize size={19} /> : <Maximize size={19} />}</button>
          </div>
        </div>
      </div>
      </section>
    </div>
  );
}
