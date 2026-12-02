import { createCipheriv, createHash, randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

const PROJECT_ID = "ai-free-movies";
const FIREBASE_API_KEY = "AIzaSyAmGWWYvP4-uq5Ia5llJ-j2q0vqQB-Ieqw";
const CLIENT_ID = "ai-free-movies-plex";

function encryptionKey() {
  const secret = process.env.PLEX_CONFIG_SECRET;
  if (!secret || secret.length < 32) throw new Error("PLEX_CONFIG_SECRET est manquant ou trop court.");
  return createHash("sha256").update(secret).digest();
}

async function requireAdmin(request: NextRequest) {
  const authorization = request.headers.get("authorization") || "";
  const idToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!idToken) throw new Error("Reconnecte-toi à ton compte.");
  const lookup = await fetch("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + FIREBASE_API_KEY, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken }), cache: "no-store"
  });
  if (!lookup.ok) throw new Error("Session Firebase invalide.");
  const identity = await lookup.json();
  const uid = identity.users?.[0]?.localId;
  if (!uid) throw new Error("Utilisateur introuvable.");
  const adminResponse = await fetch("https://firestore.googleapis.com/v1/projects/" + PROJECT_ID + "/databases/(default)/documents/admins/" + uid, {
    headers: { Authorization: "Bearer " + idToken }, cache: "no-store"
  });
  if (!adminResponse.ok) throw new Error("Accès administrateur refusé.");
  const admin = await adminResponse.json();
  if (admin.fields?.active?.booleanValue !== true) throw new Error("Ce compte n'est pas administrateur.");
  return { uid, idToken };
}

function encryptToken(token: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return { encryptedToken: encrypted.toString("base64"), iv: iv.toString("base64"), authTag: cipher.getAuthTag().toString("base64") };
}

export async function POST(request: NextRequest) {
  try {
    const { uid, idToken } = await requireAdmin(request);
    const body = await request.json();
    const pinId = String(body.pinId || "");
    const code = String(body.code || "");
    if (!/^\d+$/.test(pinId) || !code) throw new Error("Demande d'autorisation Plex invalide.");

    const pinResponse = await fetch("https://plex.tv/api/v2/pins/" + encodeURIComponent(pinId) + "?code=" + encodeURIComponent(code), {
      headers: { Accept: "application/json", "X-Plex-Client-Identifier": CLIENT_ID },
      cache: "no-store"
    });
    if (!pinResponse.ok) throw new Error("Impossible de vérifier l'autorisation Plex.");
    const pin = await pinResponse.json();
    if (!pin.authToken) return NextResponse.json({ authorized: false, message: "Autorisation en attente. Termine la validation sur Plex puis réessaie." });

    const resourcesResponse = await fetch("https://plex.tv/api/v2/resources?includeHttps=1&includeRelay=1", {
      headers: { Accept: "application/json", "X-Plex-Token": pin.authToken, "X-Plex-Client-Identifier": CLIENT_ID },
      cache: "no-store"
    });
    if (!resourcesResponse.ok) throw new Error("Plex a autorisé le compte, mais la liste des serveurs est inaccessible.");
    const resources = await resourcesResponse.json();
    const servers = Array.isArray(resources) ? resources : [];
    const candidates = servers
      .filter((server: any) => server.product === "Plex Media Server" && server.owned !== false)
      .flatMap((server: any) => (server.connections || [])
        .filter((connection: any) => connection.uri && connection.uri.startsWith("https://"))
        .map((connection: any) => ({ server, connection })));
    let connected: { serverUrl: string; machineIdentifier: string; serverName: string } | null = null;
    for (const candidate of candidates) {
      try {
        const probe = await fetch(candidate.connection.uri.replace(/\/$/, "") + "/identity", {
          headers: { "X-Plex-Token": pin.authToken, Accept: "application/xml" },
          signal: AbortSignal.timeout(8000), cache: "no-store"
        });
        if (!probe.ok) continue;
        const xml = await probe.text();
        const machineIdentifier = xml.match(/machineIdentifier="([^"]+)"/)?.[1];
        if (machineIdentifier) {
          connected = {
            serverUrl: candidate.connection.uri.replace(/\/$/, ""),
            machineIdentifier,
            serverName: candidate.server.name || "Plex"
          };
          break;
        }
      } catch { /* try next advertised secure connection */ }
    }
    if (!connected) throw new Error("Compte Plex autorisé, mais aucune connexion HTTPS directe au serveur n'a répondu. Vérifie l'accès à distance et réessaie.");

    const encrypted = encryptToken(pin.authToken);
    const documentUrl = "https://firestore.googleapis.com/v1/projects/" + PROJECT_ID + "/databases/(default)/documents/integrations/plex";
    const save = await fetch(documentUrl, {
      method: "PATCH",
      headers: { Authorization: "Bearer " + idToken, "Content-Type": "application/json" },
      body: JSON.stringify({ fields: {
        serverUrl: { stringValue: connected.serverUrl },
        encryptedToken: { stringValue: encrypted.encryptedToken },
        iv: { stringValue: encrypted.iv },
        authTag: { stringValue: encrypted.authTag },
        machineIdentifier: { stringValue: connected.machineIdentifier },
        serverName: { stringValue: connected.serverName },
        connectedBy: { stringValue: uid },
        updatedAt: { timestampValue: new Date().toISOString() }
      }}),
      cache: "no-store"
    });
    if (!save.ok) throw new Error("Plex est autorisé, mais Firestore n'a pas pu enregistrer la connexion.");
    return NextResponse.json({ authorized: true, connected: true, serverName: connected.serverName, message: "Compte Plex autorisé et serveur sécurisé enregistré." });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Connexion Plex impossible." }, { status: 400 });
  }
}
