import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PROJECT_ID = "ai-free-movies";
const FIREBASE_API_KEY = "AIzaSyAmGWWYvP4-uq5Ia5llJ-j2q0vqQB-Ieqw";
const PLEX_CLIENT_ID = "ai-free-movies-web";

async function getAdminToken(request: NextRequest) {
  const authorization = request.headers.get("authorization") || "";
  const cookieToken = request.cookies.get("plex_playback")?.value || "";
  const idToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : cookieToken;
  if (!idToken) throw new Error("Connecte-toi avec le compte administrateur.");
  const identityResponse = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FIREBASE_API_KEY}`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken }), cache: "no-store",
  });
  if (!identityResponse.ok) throw new Error("Session expirée. Reconnecte-toi.");
  const identity = await identityResponse.json();
  const uid = identity.users?.[0]?.localId;
  if (!uid) throw new Error("Utilisateur introuvable.");
  const adminResponse = await fetch(`https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/admins/${uid}`, {
    headers: { Authorization: `Bearer ${idToken}` }, cache: "no-store",
  });
  if (!adminResponse.ok) throw new Error("La lecture Plex est réservée au compte administrateur.");
  const admin = await adminResponse.json();
  if (admin.fields?.active?.booleanValue !== true) throw new Error("La lecture Plex est réservée au compte administrateur.");
  return idToken;
}

async function getPlexConnection(idToken: string) {
  const response = await fetch(`https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/integrations/plex`, {
    headers: { Authorization: `Bearer ${idToken}` }, cache: "no-store",
  });
  if (!response.ok) throw new Error("Connexion Plex introuvable. Reconnecte le serveur depuis l'administration.");
  const fields = (await response.json()).fields || {};
  const serverUrl = String(fields.serverUrl?.stringValue || "").replace(/\/$/, "");
  const token = String(fields.plexToken?.stringValue || "");
  if (!serverUrl || !token) throw new Error("Connexion Plex incomplète.");
  return { serverUrl, token };
}

function checkedUrl(serverUrl: string, value: string) {
  const url = new URL(value, serverUrl);
  if (url.origin !== new URL(serverUrl).origin) throw new Error("Plex a fourni une adresse de flux externe non autorisée.");
  return url;
}

function proxyUrl(url: URL) {
  return "/api/plex/stream?resource=" + encodeURIComponent(url.toString());
}

async function proxyResource(url: URL, serverUrl: string, token: string, request: NextRequest) {
  checkedUrl(serverUrl, url.toString());
  const range = request.headers.get("range");
  const upstream = await fetch(url, {
    headers: {
      "X-Plex-Token": token,
      "X-Plex-Client-Identifier": PLEX_CLIENT_ID,
      Accept: "*/*",
      ...(range ? { Range: range } : {}),
    },
    cache: "no-store",
    signal: AbortSignal.timeout(120000),
  });
  if (!upstream.ok && upstream.status !== 206) {
    const detail = await upstream.text().catch(() => "");
    throw new Error(`Plex n'a pas pu transmettre le flux (code ${upstream.status}). ${detail.slice(0, 180)}`);
  }
  if (!upstream.body) throw new Error("Plex a renvoyé un flux vide.");
  const contentType = upstream.headers.get("content-type") || "";
  if (contentType.includes("mpegurl") || url.pathname.endsWith(".m3u8")) {
    const playlist = await upstream.text();
    const rewritten = playlist.split(/\r?\n/).map(line => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith("#")) {
        return line.replace(/URI="([^"]+)"/g, (_match, uri) => {
          try { return 'URI="' + proxyUrl(checkedUrl(serverUrl, new URL(uri, url).toString())) + '"'; }
          catch { return 'URI=""'; }
        });
      }
      try { return proxyUrl(checkedUrl(serverUrl, new URL(trimmed, url).toString())); }
      catch { return ""; }
    }).join("\n");
    return new NextResponse(rewritten, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.apple.mpegurl; charset=utf-8",
        "Cache-Control": "no-store",
        "Access-Control-Allow-Origin": "*",
      },
    });
  }
  const headers = new Headers();
  for (const name of ["content-type", "content-length", "content-range", "accept-ranges"]) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }
  headers.set("Cache-Control", "private, no-store");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Access-Control-Allow-Origin", "*");
  return new NextResponse(upstream.body, { status: upstream.status, headers });
}

export async function POST(request: NextRequest) {
  try {
    const idToken = await getAdminToken(request);
    const response = NextResponse.json({ ready: true });
    response.cookies.set("plex_playback", idToken, {
      httpOnly: true, secure: process.env.NODE_ENV === "production",
      sameSite: "strict", path: "/api/plex/stream", maxAge: 300,
    });
    return response;
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Autorisation Plex impossible." }, { status: 401 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const idToken = await getAdminToken(request);
    const { serverUrl, token } = await getPlexConnection(idToken);
    const tracksKey = request.nextUrl.searchParams.get("tracks");
    if (tracksKey) {
      if (!/^\d+$/.test(tracksKey)) return NextResponse.json({ error: "Identifiant vidéo invalide." }, { status: 400 });
      const metadataUrl = new URL("/library/metadata/" + encodeURIComponent(tracksKey), serverUrl);
      const metadataResponse = await fetch(metadataUrl, {
        headers: { "X-Plex-Token": token, Accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(20000),
      });
      if (!metadataResponse.ok) throw new Error("Impossible de lire les pistes audio et sous-titres depuis Plex.");
      const metadata = await metadataResponse.json();
      const rawItems = metadata.MediaContainer?.Metadata || [];
      const items = Array.isArray(rawItems) ? rawItems : [rawItems];
      const mediaList = items[0]?.Media || [];
      const media = Array.isArray(mediaList) ? mediaList[0] : mediaList;
      const rawParts = media?.Part || [];
      const parts = Array.isArray(rawParts) ? rawParts : [rawParts];
      const rawStreams = parts[0]?.Stream || [];
      const streams = Array.isArray(rawStreams) ? rawStreams : [rawStreams];
      const normalize = (stream: any) => ({
        id: String(stream.id || ""),
        label: [stream.language || stream.languageCode || (stream.streamType === 2 ? "Audio" : "Sous-titres"), stream.title, stream.codec ? String(stream.codec).toUpperCase() : ""].filter(Boolean).join(" · "),
      });
      const audio = streams.filter((stream: any) => Number(stream.streamType) === 2 && stream.id).map(normalize);
      const subtitles = streams.filter((stream: any) => Number(stream.streamType) === 3 && stream.id).map(normalize);
      return NextResponse.json({ audio, subtitles });
    }
    const resource = request.nextUrl.searchParams.get("resource");
    if (resource) {
      const url = checkedUrl(serverUrl, resource);
      return await proxyResource(url, serverUrl, token, request);
    }

    const ratingKey = request.nextUrl.searchParams.get("ratingKey") || "";
    if (!/^\d+$/.test(ratingKey)) return NextResponse.json({ error: "Identifiant vidéo invalide." }, { status: 400 });

    const transcodeUrl = new URL("/video/:/transcode/universal/start.m3u8", serverUrl);
    transcodeUrl.searchParams.set("path", `/library/metadata/${ratingKey}`);
    transcodeUrl.searchParams.set("mediaIndex", "0");
    transcodeUrl.searchParams.set("partIndex", "0");
    transcodeUrl.searchParams.set("protocol", "hls");
    transcodeUrl.searchParams.set("fastSeek", "1");
    transcodeUrl.searchParams.set("directPlay", "0");
    transcodeUrl.searchParams.set("directStream", "1");
    transcodeUrl.searchParams.set("subtitleSize", "100");
    const audioStreamID = request.nextUrl.searchParams.get("audioStreamID") || "";
    const subtitleStreamID = request.nextUrl.searchParams.get("subtitleStreamID") || "";
    const quality = request.nextUrl.searchParams.get("quality") || "auto";
    const qualityProfiles: Record<string, { resolution: string; bitrate: string }> = {
      "2160p": { resolution: "3840x2160", bitrate: "40000" },
      "1080p": { resolution: "1920x1080", bitrate: "12000" },
      "720p": { resolution: "1280x720", bitrate: "6000" },
      "480p": { resolution: "854x480", bitrate: "3000" },
    };
    if (quality !== "auto" && !qualityProfiles[quality]) {
      return NextResponse.json({ error: "Qualité vidéo invalide." }, { status: 400 });
    }
    const qualityProfile = qualityProfiles[quality];
    if (qualityProfile) {
      transcodeUrl.searchParams.set("videoResolution", qualityProfile.resolution);
      transcodeUrl.searchParams.set("maxVideoBitrate", qualityProfile.bitrate);
      transcodeUrl.searchParams.set("videoQuality", "100");
    }
    if (audioStreamID) {
      if (!/^\d+$/.test(audioStreamID)) throw new Error("Piste audio invalide.");
      transcodeUrl.searchParams.set("audioStreamID", audioStreamID);
    }
    if (subtitleStreamID) {
      if (!/^\d+$/.test(subtitleStreamID)) throw new Error("Piste de sous-titres invalide.");
      transcodeUrl.searchParams.set("subtitleStreamID", subtitleStreamID);
    }
    transcodeUrl.searchParams.set("X-Plex-Product", "AI FREE MOVIES");
    transcodeUrl.searchParams.set("X-Plex-Client-Identifier", PLEX_CLIENT_ID);
    transcodeUrl.searchParams.set("X-Plex-Platform", "Web");
    transcodeUrl.searchParams.set("X-Plex-Device", "Chrome Android");
    const upstream = await fetch(transcodeUrl, {
      headers: { "X-Plex-Token": token, "X-Plex-Client-Identifier": PLEX_CLIENT_ID, Accept: "application/vnd.apple.mpegurl, application/x-mpegURL, */*" },
      cache: "no-store", signal: AbortSignal.timeout(30000),
    });
    if (!upstream.ok) {
      const detail = await upstream.text().catch(() => "");
      throw new Error(`Plex n'a pas pu démarrer le transcodage (code ${upstream.status}). ${detail.slice(0, 220)}`);
    }
    const playlist = await upstream.text();
    if (!playlist.includes("#EXTM3U")) throw new Error("Plex n'a pas renvoyé de playlist HLS. Vérifie les réglages du transcodeur et l'accès distant.");
    const rewritten = playlist.split(/\r?\n/).map(line => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith("#")) {
        return line.replace(/URI="([^"]+)"/g, (_match, uri) => {
          try { return 'URI="' + proxyUrl(checkedUrl(serverUrl, new URL(uri, transcodeUrl).toString())) + '"'; }
          catch { return 'URI=""'; }
        });
      }
      try { return proxyUrl(checkedUrl(serverUrl, new URL(trimmed, transcodeUrl).toString())); }
      catch { return ""; }
    }).join("\n");
    return new NextResponse(rewritten, {
      headers: { "Content-Type": "application/vnd.apple.mpegurl; charset=utf-8", "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" },
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Lecture vidéo Plex impossible." }, { status: 400 });
  }
}
