import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

const PROJECT_ID = "ai-free-movies";
const FIREBASE_API_KEY = "AIzaSyAmGWWYvP4-uq5Ia5llJ-j2q0vqQB-Ieqw";

function encryptionKey() {
  const secret = process.env.PLEX_CONFIG_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("PLEX_CONFIG_SECRET manquant. Ajoute une clé secrète d’au moins 32 caractères dans les variables d’environnement Vercel.");
  }
  return createHash("sha256").update(secret).digest();
}

async function getAdminUid(request: NextRequest) {
  const authorization = request.headers.get("authorization") || "";
  const idToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!idToken) throw new Error("Session Firebase manquante. Reconnecte-toi.");

  const identityResponse = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FIREBASE_API_KEY}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken }),
    cache: "no-store",
  });
  if (!identityResponse.ok) throw new Error("Session Firebase invalide. Reconnecte-toi.");
  const identity = await identityResponse.json();
  const uid = identity.users?.[0]?.localId as string | undefined;
  if (!uid) throw new Error("Utilisateur Firebase introuvable.");

  const adminResponse = await fetch(
    `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/admins/${uid}`,
    { headers: { Authorization: `Bearer ${idToken}` }, cache: "no-store" }
  );
  if (!adminResponse.ok) throw new Error("Accès administrateur refusé. Vérifie le document admins dans Firestore et les règles publiées.");
  const adminDocument = await adminResponse.json();
  if (adminDocument.fields?.active?.booleanValue !== true) throw new Error("Ce compte n’est pas autorisé comme administrateur.");
  return { uid, idToken };
}

function encryptToken(token: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return {
    encryptedToken: encrypted.toString("base64"),
    iv: iv.toString("base64"),
    authTag: cipher.getAuthTag().toString("base64"),
  };
}

function decryptToken(fields: Record<string, { stringValue?: string }>) {
  const decipher = createDecipheriv(
    "aes-256-gcm",
    encryptionKey(),
    Buffer.from(fields.iv?.stringValue || "", "base64")
  );
  decipher.setAuthTag(Buffer.from(fields.authTag?.stringValue || "", "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(fields.encryptedToken?.stringValue || "", "base64")),
    decipher.final(),
  ]).toString("utf8");
}

function cleanServerUrl(value: string) {
  const parsed = new URL(value.trim());
  if (parsed.protocol !== "https:") throw new Error("Utilise une adresse Plex HTTPS accessible depuis Internet, pas http://127.0.0.1.");
  if (parsed.username || parsed.password || parsed.search || parsed.hash) throw new Error("L’adresse du serveur ne doit pas contenir de mot de passe, de token, de paramètres ou de fragment.");
  return parsed.toString().replace(/\/$/, "");
}

export async function POST(request: NextRequest) {
  try {
    const { uid, idToken } = await getAdminUid(request);
    const body = await request.json();
    const serverUrl = cleanServerUrl(String(body.serverUrl || ""));
    const plexToken = String(body.plexToken || "").trim();
    if (!plexToken) return NextResponse.json({ error: "Entre ton Plex Token." }, { status: 400 });

    const plexResponse = await fetch(`${serverUrl}/identity`, {
      headers: { "X-Plex-Token": plexToken, Accept: "application/xml" },
      signal: AbortSignal.timeout(12000),
      cache: "no-store",
    });
    if (!plexResponse.ok) {
      return NextResponse.json({ error: `Plex a répondu avec le code HTTP ${plexResponse.status}. Vérifie l’adresse HTTPS et le token.` }, { status: 400 });
    }
    const identityXml = await plexResponse.text();
    const machineIdentifier = identityXml.match(/machineIdentifier="([^"]+)"/)?.[1];
    if (!machineIdentifier) return NextResponse.json({ error: "La réponse reçue ne ressemble pas à un serveur Plex valide." }, { status: 400 });

    const encrypted = encryptToken(plexToken);
    const documentUrl = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/integrations/plex`;
    const saveResponse = await fetch(documentUrl, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${idToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        fields: {
          serverUrl: { stringValue: serverUrl },
          encryptedToken: { stringValue: encrypted.encryptedToken },
          iv: { stringValue: encrypted.iv },
          authTag: { stringValue: encrypted.authTag },
          machineIdentifier: { stringValue: machineIdentifier },
          connectedBy: { stringValue: uid },
          updatedAt: { timestampValue: new Date().toISOString() },
        },
      }),
      cache: "no-store",
    });
    if (!saveResponse.ok) {
      const details = await saveResponse.text();
      return NextResponse.json({ error: "Plex répond, mais Firestore n’a pas pu enregistrer la connexion. Vérifie les règles Firestore. " + details.slice(0, 220) }, { status: 400 });
    }
    return NextResponse.json({ connected: true, machineIdentifier, message: "Serveur Plex vérifié et configuration enregistrée de façon chiffrée." });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Connexion Plex impossible.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const { idToken } = await getAdminUid(request);
    const response = await fetch(
      `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/integrations/plex`,
      { headers: { Authorization: `Bearer ${idToken}` }, cache: "no-store" }
    );
    if (response.status === 404) return NextResponse.json({ connected: false });
    if (!response.ok) return NextResponse.json({ error: "Impossible de lire la configuration Plex." }, { status: 400 });
    const document = await response.json();
    const fields = document.fields || {};
    const serverUrl = fields.serverUrl?.stringValue;
    const token = decryptToken(fields);
    const plexResponse = await fetch(`${serverUrl}/identity`, {
      headers: { "X-Plex-Token": token, Accept: "application/xml" },
      signal: AbortSignal.timeout(12000),
      cache: "no-store",
    });
    if (!plexResponse.ok) return NextResponse.json({ connected: false, error: "Le serveur Plex enregistré ne répond pas actuellement." });
    return NextResponse.json({
      connected: true,
      serverUrl,
      machineIdentifier: fields.machineIdentifier?.stringValue || "",
      updatedAt: fields.updatedAt?.timestampValue || "",
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Vérification impossible." }, { status: 400 });
  }
}
