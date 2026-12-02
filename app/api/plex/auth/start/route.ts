import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

const CLIENT_ID = "ai-free-movies-plex";
const FIREBASE_API_KEY = "AIzaSyAmGWWYvP4-uq5Ia5llJ-j2q0vqQB-Ieqw";

async function verifyAdmin(request: NextRequest) {
  const auth = request.headers.get("authorization") || "";
  const idToken = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!idToken) throw new Error("Reconnecte-toi.");
  const lookup = await fetch("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + FIREBASE_API_KEY, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken }),
    cache: "no-store"
  });
  if (!lookup.ok) throw new Error("Session Firebase invalide.");
  const data = await lookup.json();
  const uid = data.users?.[0]?.localId;
  if (!uid) throw new Error("Utilisateur introuvable.");
  const admin = await fetch("https://firestore.googleapis.com/v1/projects/ai-free-movies/databases/(default)/documents/admins/" + uid, {
    headers: { Authorization: "Bearer " + idToken },
    cache: "no-store"
  });
  if (!admin.ok) throw new Error("Accès administrateur refusé.");
  const doc = await admin.json();
  if (doc.fields?.active?.booleanValue !== true) throw new Error("Compte non administrateur.");
}

export async function POST(request: NextRequest) {
  try {
    await verifyAdmin(request);
    const pinResponse = await fetch("https://plex.tv/api/v2/pins?strong=true", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "X-Plex-Product": "AI FREE MOVIES",
        "X-Plex-Client-Identifier": CLIENT_ID
      },
      cache: "no-store"
    });
    if (!pinResponse.ok) throw new Error("Plex n'a pas créé le code d'autorisation.");
    const pin = await pinResponse.json();
    if (!pin.id || !pin.code) throw new Error("Réponse Plex invalide.");
    const query = new URLSearchParams({
      clientID: CLIENT_ID,
      code: String(pin.code),
      "context[device][product]": "AI FREE MOVIES"
    });
    return NextResponse.json({
      pinId: pin.id,
      code: pin.code,
      authUrl: "https://app.plex.tv/auth#?" + query.toString()
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur Plex." }, { status: 400 });
  }
}
