import { createDecipheriv, createHash } from "node:crypto";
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
  return idToken;
}

function decrypt(fields: Record<string, { stringValue?: string }>) {
  const secret = process.env.PLEX_CONFIG_SECRET;
  if (!secret || secret.length < 32) throw new Error("Configuration Plex indisponible.");
  const key = createHash("sha256").update(secret).digest();
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(fields.iv?.stringValue || "", "base64"));
  decipher.setAuthTag(Buffer.from(fields.authTag?.stringValue || "", "base64"));
  return Buffer.concat([decipher.update(Buffer.from(fields.encryptedToken?.stringValue || "", "base64")), decipher.final()]).toString("utf8");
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
    const secret = process.env.PLEX_CONFIG_SECRET;
    if (!secret || secret.length < 32) throw new Error("Configuration Plex indisponible.");
    const key = createHash("sha256").update(secret).digest();
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(fields.iv?.stringValue || "", "base64"));
    decipher.setAuthTag(Buffer.from(fields.authTag?.stringValue || "", "base64"));
    const token = Buffer.concat([decipher.update(Buffer.from(fields.encryptedToken?.stringValue || "", "base64")), decipher.final()]).toString("utf8");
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
