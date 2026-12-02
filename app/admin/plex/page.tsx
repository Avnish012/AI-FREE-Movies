"use client";

import { useEffect, useState } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, LoaderCircle, LockKeyhole, PlugZap, RefreshCw, Save, ShieldCheck } from "lucide-react";

type PlexStatus = { connected: boolean; serverUrl?: string; machineIdentifier?: string; error?: string };

export default function PlexAdminPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [serverUrl, setServerUrl] = useState("");
  const [plexToken, setPlexToken] = useState("");
  const [status, setStatus] = useState<PlexStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pinId, setPinId] = useState("");
  const [pinCode, setPinCode] = useState("");
  const [authStarted, setAuthStarted] = useState(false);

  useEffect(() => onAuthStateChanged(auth, current => {
    setUser(current);
    setAuthReady(true);
  }), []);

  async function requestApi(method: "GET" | "POST") {
    if (!user) throw new Error("Connecte-toi à ton compte administrateur.");
    const idToken = await user.getIdToken();
    const response = await fetch("/api/plex/connect", {
      method,
      headers: {
        Authorization: `Bearer ${idToken}`,
        ...(method === "POST" ? { "Content-Type": "application/json" } : {}),
      },
      ...(method === "POST" ? { body: JSON.stringify({ serverUrl, plexToken }) } : {}),
      cache: "no-store",
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Une erreur est survenue.");
    return data;
  }

  async function startPlexAuthorization() {
    const authWindow = window.open("about:blank", "_blank");
    setBusy(true); setError(""); setMessage("");
    try {
      if (!user) throw new Error("Connecte-toi à ton compte administrateur.");
      const idToken = await user.getIdToken();
      const response = await fetch("/api/plex/auth/start", {
        method: "POST",
        headers: { Authorization: `Bearer ${idToken}` },
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Impossible de démarrer la connexion Plex.");
      setPinId(String(data.pinId));
      setPinCode(String(data.code));
      setAuthStarted(true);
      if (authWindow) authWindow.location.href = data.authUrl;
      setMessage("Une page Plex s'est ouverte. Connecte-toi et autorise AI FREE MOVIES.");
    } catch (err) {
      if (authWindow) authWindow.close();
      setError(err instanceof Error ? err.message : "Connexion Plex impossible.");
    } finally { setBusy(false); }
  }

  async function finishPlexAuthorization() {
    setBusy(true); setError(""); setMessage("");
    try {
      if (!user) throw new Error("Connecte-toi à ton compte administrateur.");
      const idToken = await user.getIdToken();
      const response = await fetch("/api/plex/auth/finish", {
        method: "POST",
        headers: { Authorization: `Bearer ${idToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ pinId, code: pinCode }),
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Autorisation Plex impossible.");
      if (!data.authorized) { setMessage(data.message); return; }
      setAuthStarted(false);
      setStatus({ connected: true });
      setMessage(data.message || "Plex est connecté.");
    } catch (err) { setError(err instanceof Error ? err.message : "Connexion Plex impossible."); }
    finally { setBusy(false); }
  }

  async function checkConnection() {
    setBusy(true); setError(""); setMessage("");
    try {
      const data = await requestApi("GET") as PlexStatus;
      setStatus(data);
      if (data.connected) setMessage("La connexion Plex enregistrée fonctionne.");
    } catch (err) { setError(err instanceof Error ? err.message : "Vérification impossible."); }
    finally { setBusy(false); }
  }

  async function saveConnection(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setMessage(""); setStatus(null);
    try {
      const data = await requestApi("POST");
      setPlexToken("");
      setStatus({ connected: true, serverUrl, machineIdentifier: data.machineIdentifier });
      setMessage(data.message || "Plex est connecté.");
    } catch (err) { setError(err instanceof Error ? err.message : "Connexion impossible."); }
    finally { setBusy(false); }
  }

  useEffect(() => { if (user) void checkConnection(); }, [user]);

  if (!authReady) return <main style={s.center}><LoaderCircle className="auth-spinner"/> Vérification...</main>;
  if (!user) return <main style={s.center}><ShieldCheck size={38}/><h1>Connexion administrateur requise</h1><button style={s.primary} onClick={() => router.push("/login")}>Se connecter</button></main>;

  return <main style={s.page}>
    <header style={s.header}>
      <button style={s.back} onClick={() => router.push("/admin")}><ArrowLeft size={17}/> Administration</button>
      <div style={s.brand}>AI FREE <b>MOVIES</b></div>
      <span style={s.secure}><LockKeyhole size={15}/> Connexion sécurisée</span>
    </header>
    <section style={s.wrap}>
      <div style={s.eyebrow}>INTÉGRATIONS · MÉDIATHÈQUE</div>
      <h1>Connecter mon serveur Plex</h1>
      <p style={s.intro}>Relie ton serveur Plex à AI FREE Movies pour préparer l’affichage de tes bibliothèques et rediffusions.</p>

      {status?.connected && <div style={s.connected}><CheckCircle2 size={21}/><div><strong>Serveur Plex connecté</strong><span>{status.serverUrl}</span>{status.machineIdentifier && <small>Identifiant : {status.machineIdentifier}</small>}</div><button style={s.refresh} type="button" onClick={() => void checkConnection()} disabled={busy}><RefreshCw size={15}/></button></div>}

      {error && <div style={s.error}>{error}</div>}
      {message && <div style={s.success}>{message}</div>}

      <section style={s.card}>
        <div style={s.cardTitle}><PlugZap size={20}/><h2>Connexion officielle avec Plex</h2></div>
        <p style={s.help}>Autorise AI FREE MOVIES depuis ton compte Plex. Ton token n'est pas demandé ni affiché dans cette page.</p>
        {!authStarted ? (
          <button style={s.primary} type="button" onClick={() => void startPlexAuthorization()} disabled={busy}>
            {busy ? "Préparation..." : "Se connecter avec Plex"}
          </button>
        ) : (
          <>
            <p style={s.help}>Une page Plex s'est ouverte. Connecte-toi à ton compte et approuve AI FREE MOVIES. Reviens ensuite ici.</p>
            <button style={s.primary} type="button" onClick={() => void finishPlexAuthorization()} disabled={busy}>
              {busy ? "Vérification..." : "J'ai autorisé Plex"}
            </button>
          </>
        )}
      </section>

      <form onSubmit={saveConnection} style={s.card}>
        <div style={s.cardTitle}><PlugZap size={20}/><h2>Informations du serveur</h2></div>
        <label style={s.label}>Adresse HTTPS du serveur Plex
          <input style={s.input} type="url" required value={serverUrl} onChange={e => setServerUrl(e.target.value)} placeholder="https://ton-serveur.plex.direct:32400"/>
          <small style={s.help}>L’adresse doit être accessible depuis Internet. N’utilise pas http://127.0.0.1:32400 : Vercel ne peut pas accéder à ton ordinateur avec cette adresse locale.</small>
        </label>
        <label style={s.label}>Plex Token
          <input style={s.input} type="password" required value={plexToken} onChange={e => setPlexToken(e.target.value)} placeholder="Colle ton token Plex ici"/>
          <small style={s.help}>Le token est envoyé directement à notre serveur, puis enregistré chiffré. Il n’est jamais affiché dans la page après l’enregistrement. Ne le partage pas dans une conversation.</small>
        </label>
        <button style={s.primary} type="submit" disabled={busy}><Save size={16}/>{busy ? "Vérification et enregistrement..." : "Tester et enregistrer Plex"}</button>
      </form>

      <aside style={s.note}><strong>Connexion sécurisée</strong><p>Après ton autorisation, le serveur récupère automatiquement les connexions annoncées par Plex et enregistre le token chiffré. La connexion nécessite que ton serveur Plex soit allumé et accessible depuis Internet.</p></aside>
    </section>
  </main>;
}

const s: Record<string, React.CSSProperties> = {
  page:{minHeight:"100vh",background:"#090c13",color:"#f5f6fa",padding:"0 5% 60px",fontFamily:"Arial,sans-serif"},
  center:{minHeight:"100vh",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:15,background:"#090c13",color:"#f5f6fa"},
  header:{height:76,display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,borderBottom:"1px solid #ffffff18"},
  back:{display:"inline-flex",alignItems:"center",gap:7,padding:"9px 12px",border:"1px solid #ffffff22",borderRadius:7,background:"#ffffff08",color:"#d7dbe4"},
  brand:{fontSize:17,fontWeight:900,letterSpacing:-1},
  secure:{display:"flex",alignItems:"center",gap:7,color:"#9bd9b5",fontSize:11},
  wrap:{maxWidth:760,margin:"55px auto 0"},
  eyebrow:{color:"#e45b70",fontSize:10,letterSpacing:2,fontWeight:800},
  intro:{color:"#9da6b5",fontSize:13,lineHeight:1.7,maxWidth:620},
  card:{display:"flex",flexDirection:"column",gap:20,marginTop:28,padding:24,border:"1px solid #ffffff1c",borderRadius:12,background:"#111722"},
  cardTitle:{display:"flex",alignItems:"center",gap:10,color:"#f5f6fa"},
  label:{display:"flex",flexDirection:"column",gap:9,color:"#d8dce5",fontSize:12,fontWeight:700},
  input:{width:"100%",boxSizing:"border-box",padding:"13px 14px",border:"1px solid #ffffff25",borderRadius:7,background:"#0b1019",color:"#fff",fontSize:13,outline:"none"},
  help:{color:"#929cac",fontSize:11,lineHeight:1.6,fontWeight:400},
  primary:{display:"inline-flex",alignItems:"center",justifyContent:"center",gap:8,width:"fit-content",padding:"12px 16px",border:0,borderRadius:7,background:"#e50925",color:"#fff",fontWeight:700},
  connected:{display:"flex",alignItems:"center",gap:12,marginTop:22,padding:15,border:"1px solid #2f875b",borderRadius:9,background:"#10251b",color:"#a4e5bb"},
  refresh:{marginLeft:"auto",border:0,background:"transparent",color:"#a4e5bb"},
  success:{marginTop:14,padding:12,borderRadius:7,background:"#123524",color:"#9ce6ba",fontSize:12},
  error:{marginTop:14,padding:12,borderRadius:7,background:"#421b25",color:"#ffabb6",fontSize:12,overflowWrap:"anywhere"},
  note:{marginTop:20,padding:18,border:"1px solid #d79a4050",borderRadius:9,background:"#241d12",color:"#e9c88e",fontSize:12,lineHeight:1.7},
};
