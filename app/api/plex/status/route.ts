import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const plexUrl = process.env.PLEX_URL?.trim();
  const plexToken = process.env.PLEX_TOKEN?.trim();

  if (!plexUrl) {
    return NextResponse.json(
      { connected: false, message: "PLEX_URL n'est pas configurée." },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const url = new URL("/identity", plexUrl);
    if (plexToken) url.searchParams.set("X-Plex-Token", plexToken);

    const response = await fetch(url, {
      cache: "no-store",
      headers: plexToken ? { "X-Plex-Token": plexToken } : undefined,
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      return NextResponse.json(
        { connected: false, message: `Plex a répondu avec le statut ${response.status}.` },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      );
    }

    const xml = await response.text();
    const serverName = xml.match(/\bname="([^"]+)"/)?.[1] ?? "Serveur Plex";
    const version = xml.match(/\bversion="([^"]+)"/)?.[1] ?? null;

    return NextResponse.json(
      { connected: true, serverName, version },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { connected: false, message: "Impossible de joindre Plex. Vérifie PLEX_URL et que Plex est démarré." },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }
}
