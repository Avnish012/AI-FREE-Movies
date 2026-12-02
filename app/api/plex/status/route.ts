import { createDecipheriv, createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PROJECT_ID = "ai-free-movies";
const FIREBASE_API_KEY = "AIzaSyAmGWWYvP4-uq5Ia5llJ-j2q0vqQB-Ieqw";

async function getSignedInUser(request: NextRequest) {
  const authorization = request.headers.get("authorization") || "";
  const idToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!idToken) throw new Error("Connecte-toi pour vérifier la connexion Plex.");
  const response = await fetch("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + FIREBASE_API_KEY, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken }),
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Session expirée. Reconnecte-toi.");
  const identity = await response.json();
  if (!identity.users?.[0]?.localId) throw new Error("Utilisateur introuvable.");
  return idToken;
}

function decryptToken(fields: Record<string, { stringValue?: string }>) {
  const secret = process.env.PLEX_CONFIG_SECRET;
  if (!secret || secret.length < 32) throw new Error("Configuration secrète Plex manquante sur le serveur.");
  const key = createHash("sha256").update(secret).digest();
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(fields.iv?.stringValue || "", "base64"));
  decipher.setAuthTag(Buffer.from(fields.authTag?.stringValue || "", "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(fields.encryptedToken?.stringValue || "", "base64")),
    decipher.final(),
  ]).toString("utf8");
}

export async function GET(request: NextRequest) {
  try {
    const idToken = await getSignedInUser(request);
    const configResponse = await fetch(
      "https://firestore.googleapis.com/v1/projects/" + PROJECT_ID + "/databases/(default)/documents/integrations/plex",
      { headers: { Authorization: "Bearer " + idToken }, cache: "no-store" }
    );
    if (configResponse.status === 404) {
      return NextResponse.json({ connected: false, message: "Aucun serveur Plex n'est enregistré." }, { headers: { "Cache-Control": "no-store" } });
    }
    if (!configResponse.ok) throw new Error("Impossible de lire la connexion Plex dans Firebase.");
    const fields = (await configResponse.json()).fields || {};
    const serverUrl = String(fields.serverUrl?.stringValue || "").replace(/\/$/, "");
    if (!serverUrl) throw new Error("Adresse du serveur Plex introuvable dans Firebase.");
    const token = decryptToken(fields);
    const identityUrl = new URL("/identity", serverUrl);
    const response = await fetch(identityUrl, {
      headers: { "X-Plex-Token": token, Accept: "application/xml" },
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error("Plex a répondu avec le statut " + response.status + ".");
    const xml = await response.text();
    const machineIdentifier = xml.match(/machineIdentifier="([^"]+)"/)?.[1] || "";
    if (!machineIdentifier) throw new Error("Le serveur a répondu, mais son identifiant Plex est absent.");
    return NextResponse.json({
      connected: true,
      serverName: fields.serverName?.stringValue || xml.match(/\bname="([^"]+)"/)?.[1] || "Plex",
      version: xml.match(/\bversion="([^"]+)"/)?.[1] || null,
      serverUrl,
      machineIdentifier,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({
      connected: false,
      message: error instanceof Error ? error.message : "Impossible de vérifier la connexion Plex.",
    }, { headers: { "Cache-Control": "no-store" } });
  }
}
