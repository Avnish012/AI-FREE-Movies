import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

const PROJECT_ID = "ai-free-movies";
const FIREBASE_API_KEY = "AIzaSyAmGWWYvP4-uq5Ia5llJ-j2q0vqQB-Ieqw";

async function getToken(request: NextRequest) {
  const authorization = request.headers.get("authorization") || "";
  const idToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!idToken) throw new Error("Session manquante.");
  const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FIREBASE_API_KEY}`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken }), cache: "no-store",
  });
  if (!response.ok) throw new Error("Session expirée.");
  const uid = (await response.json()).users?.[0]?.localId;
  if (!uid) throw new Error("Utilisateur introuvable.");
  const adminResponse = await fetch(`https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/admins/${uid}`, { headers: { Authorization: `Bearer ${idToken}` }, cache: "no-store" });
  if (!adminResponse.ok || (await adminResponse.json()).fields?.active?.booleanValue !== true) throw new Error("Accès temporairement réservé à l’administrateur pendant les tests Plex.");
  return idToken;
}

export async function GET(request: NextRequest) {
  try {
    const idToken = await getToken(request);
    const path = request.nextUrl.searchParams.get("path") || "";
    if (!path.startsWith("/library/metadata/") || path.includes("..")) {
      return NextResponse.json({ error: "Image Plex invalide." }, { status: 400 });
    }
    const configResponse = await fetch(`https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/integrations/plex`, {
      headers: { Authorization: `Bearer ${idToken}` }, cache: "no-store",
    });
    if (!configResponse.ok) return NextResponse.json({ error: "Connexion Plex introuvable." }, { status: 400 });
    const fields = (await configResponse.json()).fields || {};
    const serverUrl = String(fields.serverUrl?.stringValue || "").replace(/\/$/, "");
    const token = String(fields.plexToken?.stringValue || "");
    if (!token) throw new Error("Connexion Plex à renouveler.");
    const imageUrl = new URL(path, serverUrl);
    if (imageUrl.origin !== new URL(serverUrl).origin) {
      return NextResponse.json({ error: "Adresse d'image Plex invalide." }, { status: 400 });
    }
    // Plex génère une affiche adaptée aux cartes au lieu de transférer l'image originale complète.
    imageUrl.searchParams.set("width", "420");
    imageUrl.searchParams.set("height", "630");
    imageUrl.searchParams.set("minSize", "1");
    imageUrl.searchParams.set("upscale", "0");
    const upstream = await fetch(imageUrl, {
      headers: { "X-Plex-Token": token },
      signal: AbortSignal.timeout(15000), cache: "no-store",
    });
    if (!upstream.ok || !upstream.body) return NextResponse.json({ error: "Image indisponible." }, { status: 404 });
    return new NextResponse(upstream.body, {
      headers: {
        "Content-Type": upstream.headers.get("content-type") || "image/jpeg",
        "Cache-Control": "private, max-age=86400, stale-while-revalidate=604800",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Image Plex indisponible." }, { status: 400 });
  }
}
