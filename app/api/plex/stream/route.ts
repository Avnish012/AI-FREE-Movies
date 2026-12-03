import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PROJECT_ID = "ai-free-movies";
const FIREBASE_API_KEY = "AIzaSyAmGWWYvP4-uq5Ia5llJ-j2q0vqQB-Ieqw";

async function getAdminToken(request: NextRequest) {
  const authorization = request.headers.get("authorization") || "";
  const cookieToken = request.cookies.get("plex_playback")?.value || "";
  const idToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : cookieToken;
  if (!idToken) throw new Error("Connecte-toi avec le compte administrateur.");
  const identityResponse = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FIREBASE_API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
      cache: "no-store",
    }
  );
  if (!identityResponse.ok) throw new Error("Session expirée. Reconnecte-toi.");
  const identity = await identityResponse.json();
  const uid = identity.users?.[0]?.localId;
  if (!uid) throw new Error("Utilisateur introuvable.");

  const adminResponse = await fetch(
    `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/admins/${uid}`,
    { headers: { Authorization: `Bearer ${idToken}` }, cache: "no-store" }
  );
  if (!adminResponse.ok) throw new Error("La lecture Plex est réservée au compte administrateur pour le moment.");
  const admin = await adminResponse.json();
  if (admin.fields?.active?.booleanValue !== true) {
    throw new Error("La lecture Plex est réservée au compte administrateur pour le moment.");
  }
  return idToken;
}

async function getPlexConnection(idToken: string) {
  const response = await fetch(
    `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/integrations/plex`,
    { headers: { Authorization: `Bearer ${idToken}` }, cache: "no-store" }
  );
  if (!response.ok) throw new Error("Connexion Plex introuvable. Reconnecte ton serveur depuis l'administration.");
  const fields = (await response.json()).fields || {};
  const serverUrl = String(fields.serverUrl?.stringValue || "").replace(/\/$/, "");
  const token = String(fields.plexToken?.stringValue || "");
  if (!serverUrl || !token) throw new Error("Connexion Plex incomplète. Reconnecte ton serveur depuis l'administration.");
  return { serverUrl, token };
}

function safePlexUrl(serverUrl: string, path: string) {
  if (!path.startsWith("/")) throw new Error("Chemin vidéo Plex invalide.");
  const url = new URL(path, serverUrl);
  if (url.origin !== new URL(serverUrl).origin) throw new Error("Adresse vidéo Plex invalide.");
  return url;
}

export async function POST(request: NextRequest) {
  try {
    const idToken = await getAdminToken(request);
    const response = NextResponse.json({ ready: true });
    response.cookies.set("plex_playback", idToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/api/plex/stream",
      maxAge: 300,
    });
    return response;
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Autorisation Plex impossible." },
      { status: 401 }
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const idToken = await getAdminToken(request);
    const ratingKey = request.nextUrl.searchParams.get("ratingKey") || "";
    if (!/^\d+$/.test(ratingKey)) {
      return NextResponse.json({ error: "Identifiant vidéo invalide." }, { status: 400 });
    }

    const { serverUrl, token } = await getPlexConnection(idToken);
    const metadataUrl = safePlexUrl(serverUrl, `/library/metadata/${ratingKey}`);
    const metadataResponse = await fetch(metadataUrl, {
      headers: { "X-Plex-Token": token, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    });
    if (!metadataResponse.ok) throw new Error(`Plex ne peut pas ouvrir ce titre (code ${metadataResponse.status}).`);

    const metadata = await metadataResponse.json();
    const rawItem = metadata.MediaContainer?.Metadata;
    const item = Array.isArray(rawItem) ? rawItem[0] : rawItem;
    const rawMedia = item?.Media;
    const media = Array.isArray(rawMedia) ? rawMedia[0] : rawMedia;
    const rawPart = media?.Part;
    const part = Array.isArray(rawPart) ? rawPart[0] : rawPart;
    const partKey = String(part?.key || "");
    if (!partKey.startsWith("/library/parts/")) {
      throw new Error("Plex n'a pas fourni de fichier vidéo pour ce titre.");
    }

    const videoUrl = safePlexUrl(serverUrl, partKey);
    videoUrl.searchParams.set("download", "0");
    const range = request.headers.get("range");
    const upstream = await fetch(videoUrl, {
      headers: {
        "X-Plex-Token": token,
        Accept: request.headers.get("accept") || "*/*",
        ...(range ? { Range: range } : {}),
      },
      cache: "no-store",
      signal: AbortSignal.timeout(120000),
    });
    if (!upstream.ok && upstream.status !== 206) {
      throw new Error(`Plex n'a pas pu transmettre la vidéo (code ${upstream.status}).`);
    }
    if (!upstream.body) throw new Error("Le flux vidéo Plex est vide.");

    const headers = new Headers();
    for (const name of ["content-type", "content-length", "content-range", "accept-ranges"]) {
      const value = upstream.headers.get(name);
      if (value) headers.set(name, value);
    }
    headers.set("Cache-Control", "private, no-store, no-cache, must-revalidate");
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("Content-Disposition", "inline");
    headers.set("Accept-Ranges", upstream.headers.get("accept-ranges") || "bytes");

    return new NextResponse(upstream.body, {
      status: upstream.status,
      headers,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Lecture vidéo Plex impossible." },
      { status: 400 }
    );
  }
}
