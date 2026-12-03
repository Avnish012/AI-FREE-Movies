"use client";

import { useEffect, useMemo, useState } from "react";
import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, updateDoc } from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { auth, db, storage } from "@/lib/firebase";
import { useRouter } from "next/navigation";
import { ArrowLeft, Film, Tv, Radio, PlayCircle, Image as ImageIcon, Plus, Trash2, Pencil, ShieldCheck, LogOut, RefreshCw, Save, X, LoaderCircle, Search, LayoutDashboard, Database, Activity, CircleAlert } from "lucide-react";

type Section = "films" | "series" | "anime" | "live" | "plex" | "banners";
type ContentRecord = { id: string; title?: string; category?: string; description?: string; videoUrl?: string; posterUrl?: string; bannerUrl?: string; status?: string; sport?: string; seasonCount?: string; audioTracks?: string; subtitles?: string; startAt?: string; [key: string]: unknown };
const sections: { id: Section; label: string; collection: string; icon: typeof Film }[] = [
  { id: "films", label: "Films", collection: "movies", icon: Film },
  { id: "series", label: "Séries", collection: "series", icon: Tv },
  { id: "anime", label: "Animés", collection: "anime", icon: PlayCircle },
  { id: "live", label: "Directs sportifs", collection: "live", icon: Radio },
  { id: "plex", label: "Rediffusions Plex", collection: "plexReplays", icon: PlayCircle },
  { id: "banners", label: "Bannières", collection: "banners", icon: ImageIcon },
];
const emptyForm = { title: "", category: "", description: "", videoUrl: "", posterUrl: "", bannerUrl: "", status: "published", sport: "Football", seasonCount: "", audioTracks: "", subtitles: "", startAt: "" };

export default function AdminPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [checking, setChecking] = useState(true);
  const [section, setSection] = useState<Section>("films");
  const [records, setRecords] = useState<ContentRecord[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [adminSearch, setAdminSearch] = useState("");

  useEffect(() => onAuthStateChanged(auth, async current => {
    setUser(current);
    setAuthReady(true);
    if (!current) { setIsAdmin(false); setChecking(false); return; }
    setChecking(true);
    try {
      const adminDoc = await Promise.race([
        getDoc(doc(db, "admins", current.uid)),
        new Promise<never>((_, reject) => window.setTimeout(() => reject(new Error("La vérification Firebase prend trop de temps. Vérifie ta connexion et les règles Firestore.")), 10000)),
      ]);
      setIsAdmin(adminDoc.exists() && adminDoc.data().active === true);
    } catch (err) {
      setIsAdmin(false);
      setError(err instanceof Error ? err.message : "Impossible de vérifier les droits administrateur.");
    } finally { setChecking(false); }
  }), []);

  const activeSection = useMemo(() => sections.find(item => item.id === section)!, [section]);
  const filteredRecords = useMemo(() => records.filter(record => [record.title, record.category, record.sport, record.description].filter(Boolean).join(" ").toLocaleLowerCase("fr").includes(adminSearch.trim().toLocaleLowerCase("fr"))), [records, adminSearch]);

  async function loadRecords() {
    setBusy(true); setError("");
    try {
      const snapshot = await getDocs(collection(db, activeSection.collection));
      setRecords(snapshot.docs.map(item => ({ id: item.id, ...item.data() } as ContentRecord)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Chargement impossible. Vérifie les règles Firestore.");
      setRecords([]);
    } finally { setBusy(false); }
  }

  useEffect(() => { if (isAdmin) void loadRecords(); }, [isAdmin, section]);

  function startNew() { setEditingId(null); setForm(emptyForm); setShowForm(true); setNotice(""); setError(""); }
  function startEdit(record: ContentRecord) {
    setEditingId(record.id);
    setForm({ ...emptyForm, title: record.title || "", category: record.category || "", description: record.description || "", videoUrl: record.videoUrl || "", posterUrl: record.posterUrl || "", bannerUrl: record.bannerUrl || "", status: record.status || "published", sport: record.sport || "Football", seasonCount: record.seasonCount || "", audioTracks: record.audioTracks || "", subtitles: record.subtitles || "", startAt: record.startAt || "" });
    setShowForm(true); setNotice(""); setError("");
  }

  async function uploadImage(file: File, kind: "poster" | "banner") {
    if (!user) return;
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
    const path = "contentAssets/" + user.uid + "/" + Date.now() + "-" + kind + "-" + safeName;
    const fileRef = ref(storage, path);
    await uploadBytes(fileRef, file);
    const url = await getDownloadURL(fileRef);
    setForm(current => ({ ...current, [kind === "poster" ? "posterUrl" : "bannerUrl"]: url }));
  }

  async function saveRecord(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!user) return;
    setBusy(true); setError(""); setNotice("");
    const payload = { ...form, title: form.title.trim(), updatedAt: serverTimestamp(), updatedBy: user.uid, ...(editingId ? {} : { createdAt: serverTimestamp(), createdBy: user.uid }) };
    try {
      if (editingId) await updateDoc(doc(db, activeSection.collection, editingId), payload);
      else await addDoc(collection(db, activeSection.collection), payload);
      setNotice(editingId ? "Modifications enregistrées." : "Contenu ajouté avec succès.");
      setShowForm(false); setEditingId(null); setForm(emptyForm); await loadRecords();
    } catch (err) { setError(err instanceof Error ? err.message : "Enregistrement impossible. Vérifie les règles Firestore."); }
    finally { setBusy(false); }
  }

  async function removeRecord(record: ContentRecord) {
    if (!window.confirm("Supprimer « " + (record.title || "ce contenu") + " » ?")) return;
    setBusy(true); setError(""); setNotice("");
    try { await deleteDoc(doc(db, activeSection.collection, record.id)); setNotice("Contenu supprimé."); await loadRecords(); }
    catch (err) { setError(err instanceof Error ? err.message : "Suppression impossible."); }
    finally { setBusy(false); }
  }

  if (!authReady || checking) return <main style={styles.center}><LoaderCircle className="auth-spinner" /> Vérification des accès...</main>;
  if (!user) return <main style={styles.center}><ShieldCheck size={38} /><h1>Administration protégée</h1><p>Connecte-toi avec ton compte AI FREE Movies.</p><button style={styles.primary} onClick={() => router.push("/login")}>Se connecter</button></main>;
  if (!isAdmin) return <main style={styles.center}><ShieldCheck size={42} /><h1>Accès réservé à l’administrateur</h1><p>Ce compte n’a pas les autorisations nécessaires.</p>{error && <p style={styles.error}>{error}</p>}<p style={{ color: "#8791a3", fontSize: 12 }}>Compte connecté : {user.email}</p><button style={styles.secondary} onClick={() => router.push("/")}>Retour au catalogue</button></main>;

  return <main style={styles.page} className="admin-shell">
    <header style={styles.header} className="admin-topbar">
      <div style={styles.brandGroup}>
        <span style={styles.brandMark}>AF</span>
        <div><span style={styles.brand}>AI FREE <b>MOVIES</b></span><span style={styles.subBrand}>ADMIN CONTROL CENTER</span></div>
      </div>
      <div style={styles.headerActions}>
        <span style={styles.adminIdentity}><span style={styles.onlineDot}/> {user.email}</span>
        <button style={styles.back} onClick={() => router.push("/")}><ArrowLeft size={16}/> Voir le site</button>
        <button style={styles.logout} onClick={async () => { await signOut(auth); router.replace("/login"); }}><LogOut size={16}/> Déconnexion</button>
      </div>
    </header>

    <section style={styles.hero}>
      <div><span style={styles.kicker}>ESPACE PRIVÉ · CONTRÔLE DE LA PLATEFORME</span><h1>Administration</h1><p>Un espace centralisé pour piloter les contenus, les diffusions et l'identité de AI FREE MOVIES.</p></div>
      <div style={styles.secure}><ShieldCheck size={16}/> Session administrateur vérifiée</div>
    </section>

    <section style={styles.stats} className="admin-stats">
      <article style={styles.statCard}><span style={styles.statIcon}><Database size={18}/></span><div><small>CONTENUS DANS CETTE RUBRIQUE</small><strong>{records.length}</strong><span>{activeSection.label}</span></div></article>
      <article style={styles.statCard}><span style={styles.statIcon}><Activity size={18}/></span><div><small>ÉTAT DU PANNEAU</small><strong style={{fontSize:19}}>Opérationnel</strong><span>Connexion Firebase active</span></div></article>
      <article style={styles.statCard}><span style={styles.statIcon}><ShieldCheck size={18}/></span><div><small>ACCÈS</small><strong style={{fontSize:19}}>Privé</strong><span>Administrateur unique</span></div></article>
    </section>

    <div style={styles.workspace} className="admin-workspace">
      <aside style={styles.sidebar}>
        <div style={styles.sideLabel}>GESTION DU CONTENU</div>
        <button style={{...styles.navItem,...(section === "films" ? styles.navActive : {})}} onClick={() => {setSection("films");setShowForm(false);setNotice("");setError("");}}><Film size={17}/> Films <span>{section==="films" ? records.length : ""}</span></button>
        <button style={{...styles.navItem,...(section === "series" ? styles.navActive : {})}} onClick={() => {setSection("series");setShowForm(false);setNotice("");setError("");}}><Tv size={17}/> Séries <span>{section==="series" ? records.length : ""}</span></button>
        <button style={{...styles.navItem,...(section === "anime" ? styles.navActive : {})}} onClick={() => {setSection("anime");setShowForm(false);setNotice("");setError("");}}><PlayCircle size={17}/> Animés <span>{section==="anime" ? records.length : ""}</span></button>
        <div style={styles.sideDivider}/>
        <div style={styles.sideLabel}>DIFFUSION & MÉDIAS</div>
        <button style={{...styles.navItem,...(section === "live" ? styles.navActive : {})}} onClick={() => {setSection("live");setShowForm(false);setNotice("");setError("");}}><Radio size={17}/> Directs sportifs <span>{section==="live" ? records.length : ""}</span></button>
        <button style={{...styles.navItem,...(section === "plex" ? styles.navActive : {})}} onClick={() => {setSection("plex");setShowForm(false);setNotice("");setError("");}}><PlayCircle size={17}/> Rediffusions Plex <span>{section==="plex" ? records.length : ""}</span></button>
        <button style={{...styles.navItem,...(section === "banners" ? styles.navActive : {})}} onClick={() => {setSection("banners");setShowForm(false);setNotice("");setError("");}}><ImageIcon size={17}/> Bannières <span>{section==="banners" ? records.length : ""}</span></button>
        <div style={styles.sideDivider}/>
        <button style={styles.plexLink} onClick={() => router.push("/admin/plex")}><PlayCircle size={17}/> Connexion serveur Plex <span>↗</span></button>
        <div style={styles.sidebarNote}><ShieldCheck size={15}/><span>Les modifications sont réservées au compte administrateur autorisé.</span></div>
      </aside>

      <section style={styles.panel}>
        <div style={styles.panelHead}>
          <div><span style={styles.sectionEyebrow}>BIBLIOTHÈQUE · GESTION</span><h2>{activeSection.label}</h2><p>Ajoute, recherche, modifie et retire les éléments de cette rubrique.</p></div>
          <div style={styles.panelActions}><button style={styles.secondary} onClick={() => void loadRecords()} disabled={busy}><RefreshCw size={15}/> Actualiser</button><button style={styles.primary} onClick={startNew}><Plus size={16}/> Ajouter un contenu</button></div>
        </div>

        <div style={styles.toolbar}>
          <label style={styles.searchBox}><Search size={16}/><input aria-label="Rechercher un contenu" value={adminSearch} onChange={e=>setAdminSearch(e.target.value)} placeholder="Rechercher par titre, catégorie ou description…"/></label>
          <span style={styles.resultCount}>{filteredRecords.length} / {records.length} élément(s)</span>
        </div>

        {notice && <p style={styles.success}>{notice}</p>}{error && <p style={styles.error}><CircleAlert size={16}/>{error}</p>}
        {showForm && <form onSubmit={saveRecord} style={styles.form}>
          <div style={styles.formHead}><div><span style={styles.sectionEyebrow}>{editingId ? "MISE À JOUR" : "NOUVEL ÉLÉMENT"}</span><h3>{editingId ? "Modifier le contenu" : "Ajouter un contenu"}</h3></div><button type="button" style={styles.close} onClick={() => setShowForm(false)}><X size={18}/></button></div>
          <label style={styles.field}>Titre *<input style={styles.input} required value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="Nom du contenu"/></label>
          <div style={styles.twoCols}>
            <label style={styles.field}>Catégorie<input style={styles.input} value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} placeholder="Action, Documentaire..."/></label>
            <label style={styles.field}>{section === "live" ? "Sport" : "État"}{section === "live" ? <select style={styles.input} value={form.sport} onChange={e => setForm({ ...form, sport: e.target.value })}><option>Football</option><option>Formule 1</option><option>MMA</option></select> : <select style={styles.input} value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}><option value="published">Publié</option><option value="draft">Brouillon</option></select>}</label>
          </div>
          <label style={styles.field}>Description<textarea style={{ ...styles.input, minHeight: 88, resize: "vertical" }} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="Résumé et informations..."/></label>
          <label style={styles.field}>Lien vidéo / flux / Plex<input style={styles.input} value={form.videoUrl} onChange={e => setForm({ ...form, videoUrl: e.target.value })} placeholder="https://..."/></label>
          {section === "live" && <label style={styles.field}>Date et heure de début (heure locale)<input style={styles.input} type="datetime-local" value={form.startAt} onChange={e => setForm({ ...form, startAt: e.target.value })}/><small style={{color:"#8793a5",fontWeight:400}}>Le compte à rebours sera affiché sur les cartes du direct et dans Expo.</small></label>}
          {(section === "series" || section === "anime") && <label style={styles.field}>Nombre de saisons<input style={styles.input} value={form.seasonCount} onChange={e => setForm({ ...form, seasonCount: e.target.value })} placeholder="Ex. 2"/></label>}
          <div style={styles.twoCols}>
            <label style={styles.field}>URL de l’affiche<input style={styles.input} value={form.posterUrl} onChange={e => setForm({ ...form, posterUrl: e.target.value })} placeholder="https://..."/></label>
            <label style={styles.field}>URL de la bannière<input style={styles.input} value={form.bannerUrl} onChange={e => setForm({ ...form, bannerUrl: e.target.value })} placeholder="https://..."/></label>
          </div>
          <div style={styles.twoCols}>
            <label style={styles.field}>Importer une affiche<input style={styles.file} type="file" accept="image/*" onChange={e => { const file = e.target.files?.[0]; if (file) void uploadImage(file, "poster").catch(() => setError("Échec de l’envoi de l’affiche. Vérifie Firebase Storage.")); }}/></label>
            <label style={styles.field}>Importer une bannière<input style={styles.file} type="file" accept="image/*" onChange={e => { const file = e.target.files?.[0]; if (file) void uploadImage(file, "banner").catch(() => setError("Échec de l’envoi de la bannière. Vérifie Firebase Storage.")); }}/></label>
          </div>
          <label style={styles.field}>Pistes audio (informations / langues)<input style={styles.input} value={form.audioTracks} onChange={e => setForm({ ...form, audioTracks: e.target.value })} placeholder="Français, English..."/></label>
          <label style={styles.field}>Sous-titres (URL .vtt)<input style={styles.input} value={form.subtitles} onChange={e => setForm({ ...form, subtitles: e.target.value })} placeholder="https://.../fr.vtt"/></label>
          <div style={styles.formActions}><button type="button" style={styles.secondary} onClick={() => setShowForm(false)}>Annuler</button><button type="submit" style={styles.primary} disabled={busy}><Save size={16}/>{busy ? "Enregistrement..." : "Enregistrer"}</button></div>
        </form>}

        {busy && !showForm ? <div style={styles.empty}><LoaderCircle className="auth-spinner"/><span>Chargement des contenus…</span></div> : filteredRecords.length === 0 ? <div style={styles.empty}><Film size={30}/><strong>{adminSearch ? "Aucun résultat" : "Cette rubrique est vide"}</strong><span>{adminSearch ? "Essaie un autre terme de recherche." : "Ajoute ton premier élément avec le bouton « Ajouter un contenu »."}</span></div> : <div style={styles.list}>{filteredRecords.map(record => <article key={record.id} style={styles.item}>{record.posterUrl ? <img src={record.posterUrl} alt="" style={styles.thumb}/> : <div style={styles.thumbBlank}><Film size={20}/></div>}<div style={styles.itemInfo}><strong>{record.title || "Sans titre"}</strong><span>{record.category || record.sport || activeSection.label} · {record.status === "draft" ? "Brouillon" : "Publié"}</span><small>{record.description || "Aucune description"}</small></div><button style={styles.iconBtn} title="Modifier" onClick={() => startEdit(record)}><Pencil size={16}/></button><button style={styles.iconBtnDanger} title="Supprimer" onClick={() => void removeRecord(record)}><Trash2 size={16}/></button></article>)}</div>}
      </section>
    </div>
    <footer style={styles.footer}>AI FREE MOVIES · CONSOLE D’ADMINISTRATION · {user.email}</footer>
  </main>;
}

const styles: Record<string, React.CSSProperties> = {
  page: { minHeight: "100vh", background: "#090c13", color: "#f5f6fa", padding: "0 5% 50px", fontFamily: "Arial, sans-serif" },
  center: { minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 15, padding: 24, background: "#090c13", color: "#f5f6fa", textAlign: "center" },
  header: { minHeight: 76, display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: "1px solid #ffffff16", gap: 12 },
  back: { display: "flex", alignItems: "center", gap: 7, border: "1px solid #ffffff20", borderRadius: 7, background: "#ffffff08", color: "#d7dbe4", padding: "9px 12px", cursor: "pointer" },
  brand: { display: "block", fontWeight: 900, letterSpacing: -1, fontSize: 17, textAlign: "center" },
  subBrand: { display: "block", marginTop: 4, color: "#e45b70", fontSize: 8, letterSpacing: 2, fontWeight: 800, textAlign: "center" },
  intro: { maxWidth: 1200, margin: "38px auto 24px", display: "flex", justifyContent: "space-between", alignItems: "end", gap: 16 },
  kicker: { color: "#e45b70", fontSize: 9, letterSpacing: 2, fontWeight: 800 },
  secure: { display: "flex", alignItems: "center", gap: 7, color: "#86d8ac", fontSize: 11 },
  tabs: { maxWidth: 1200, margin: "0 auto 22px", display: "flex", flexWrap: "wrap", gap: 8 },
  tab: { display: "flex", alignItems: "center", gap: 8, padding: "11px 14px", border: "1px solid #ffffff20", borderRadius: 7, background: "#ffffff08", color: "#aeb6c5", cursor: "pointer" },
  tabActive: { background: "#e50925", borderColor: "#e50925", color: "#fff" },
  panel: { maxWidth: 1200, margin: "auto", padding: 22, border: "1px solid #ffffff18", borderRadius: 12, background: "#111722" },
  panelHead: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 15, flexWrap: "wrap", marginBottom: 18 },
  primary: { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7, border: 0, borderRadius: 7, padding: "10px 14px", background: "#e50925", color: "#fff", fontWeight: 700, cursor: "pointer" },
  secondary: { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7, border: "1px solid #ffffff25", borderRadius: 7, padding: "10px 13px", background: "#ffffff09", color: "#e0e4eb", cursor: "pointer" },
  success: { padding: 12, borderRadius: 7, background: "#123524", color: "#9ce6ba", fontSize: 12 },
  form: { display: "flex", flexDirection: "column", gap: 14, padding: 18, margin: "16px 0 22px", border: "1px solid #e5092555", borderRadius: 10, background: "#0b1019" },
  formHead: { display: "flex", justifyContent: "space-between", alignItems: "center" },
  close: { border: 0, background: "transparent", color: "#bfc5d0", cursor: "pointer" },
  field: { display: "flex", flexDirection: "column", gap: 7, color: "#cbd1dc", fontSize: 11, fontWeight: 700 },
  input: { width: "100%", boxSizing: "border-box", padding: "11px 12px", border: "1px solid #ffffff22", borderRadius: 6, background: "#111925", color: "#fff", outline: "none", font: "12px Arial" },
  file: { width: "100%", padding: 8, border: "1px dashed #ffffff30", borderRadius: 6, color: "#bfc6d2", background: "#111925", fontSize: 11 },
  twoCols: { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 13 },
  formActions: { display: "flex", justifyContent: "flex-end", gap: 9, marginTop: 4 },
  empty: { minHeight: 230, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10, color: "#8c96a8", textAlign: "center" },
  muted: { color: "#9da6b5", fontSize: 12 },
  list: { display: "flex", flexDirection: "column", gap: 9 },
  item: { display: "flex", alignItems: "center", gap: 13, padding: 10, border: "1px solid #ffffff14", borderRadius: 8, background: "#ffffff05", minWidth: 0 },
  thumb: { width: 55, height: 68, objectFit: "cover", borderRadius: 5, background: "#202634" },
  thumbBlank: { width: 55, height: 68, display: "grid", placeItems: "center", borderRadius: 5, background: "#202634", color: "#8d96a6", flexShrink: 0 },
  itemInfo: { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4 },
  iconBtn: { border: "1px solid #ffffff20", borderRadius: 6, padding: 9, background: "#ffffff08", color: "#d5dbe5", cursor: "pointer" },
  iconBtnDanger: { border: "1px solid #f05a6c44", borderRadius: 6, padding: 9, background: "#e5092514", color: "#ff8190", cursor: "pointer" },
  brandGroup: { display:"flex", alignItems:"center", gap:12 },
  brandMark: { width:38, height:38, display:"grid", placeItems:"center", borderRadius:11, background:"linear-gradient(145deg,#f02d48,#a9001b)", color:"#fff", fontSize:13, fontWeight:900, boxShadow:"0 8px 24px #e5092533" },
  headerActions: { display:"flex", alignItems:"center", gap:10, flexWrap:"wrap" },
  adminIdentity: { display:"flex", alignItems:"center", gap:8, color:"#aab4c4", fontSize:11, marginRight:8 },
  onlineDot: { width:7, height:7, borderRadius:"50%", background:"#52d58a", boxShadow:"0 0 0 4px #52d58a20" },
  logout: { display:"inline-flex", alignItems:"center", gap:7, padding:"10px 13px", border:"1px solid #5a2630", borderRadius:8, background:"#2a1118", color:"#ff9aaa", cursor:"pointer", fontWeight:700 },
  hero: { maxWidth:1400, margin:"38px auto 24px", display:"flex", alignItems:"end", justifyContent:"space-between", gap:18, flexWrap:"wrap" },
  stats: { maxWidth:1400, margin:"0 auto 24px", display:"grid", gridTemplateColumns:"repeat(3,minmax(0,1fr))", gap:13 },
  statCard: { display:"flex", alignItems:"center", gap:13, minWidth:0, padding:17, border:"1px solid #202b3b", borderRadius:13, background:"linear-gradient(145deg,#141d2b,#101722)" },
  statIcon: { width:42, height:42, display:"grid", placeItems:"center", flexShrink:0, borderRadius:11, background:"#e509251a", color:"#ff7184" },
  workspace: { maxWidth:1400, margin:"0 auto", display:"grid", gridTemplateColumns:"245px minmax(0,1fr)", alignItems:"start", gap:18 },
  sidebar: { position:"sticky", top:18, display:"flex", flexDirection:"column", gap:6, padding:13, border:"1px solid #202b3b", borderRadius:13, background:"#101722" },
  sideLabel: { padding:"12px 9px 7px", color:"#657286", fontSize:9, fontWeight:900, letterSpacing:1.5 },
  navItem: { width:"100%", display:"flex", alignItems:"center", gap:11, padding:"12px 11px", border:"1px solid transparent", borderRadius:8, background:"transparent", color:"#aeb8c8", textAlign:"left", cursor:"pointer", fontSize:12, fontWeight:650 },
  navActive: { borderColor:"#6a2734", background:"linear-gradient(90deg,#3a1721,#24151d)", color:"#fff", boxShadow:"inset 3px 0 #ef334e" },
  sideDivider: { height:1, margin:"8px 4px", background:"#ffffff12" },
  plexLink: { display:"flex", alignItems:"center", gap:10, padding:"12px 10px", border:"1px solid #244d3a", borderRadius:8, background:"#10251b", color:"#a9e6bf", textAlign:"left", cursor:"pointer", fontSize:11, fontWeight:700 },
  sidebarNote: { display:"flex", gap:8, marginTop:12, padding:"12px 9px", borderTop:"1px solid #ffffff12", color:"#758297", fontSize:10, lineHeight:1.6 },
  sectionEyebrow: { color:"#f16b7e", fontSize:9, fontWeight:900, letterSpacing:1.6 },
  panelActions: { display:"flex", gap:9, flexWrap:"wrap" },
  toolbar: { display:"flex", alignItems:"center", justifyContent:"space-between", gap:12, margin:"14px 0 18px", padding:"10px 0", borderTop:"1px solid #ffffff12", borderBottom:"1px solid #ffffff12" },
  searchBox: { display:"flex", alignItems:"center", gap:9, flex:1, maxWidth:560, padding:"0 12px", border:"1px solid #2a3545", borderRadius:8, background:"#0b111b", color:"#77869a" },
  resultCount: { color:"#758297", fontSize:10, whiteSpace:"nowrap" },
  error: { display:"flex", alignItems:"center", gap:8, padding:12, borderRadius:8, background:"#421b25", color:"#ffabb6", fontSize:12, overflowWrap:"anywhere" },
  footer: { maxWidth: 1200, margin: "28px auto 0", color: "#687386", fontSize: 10, textAlign: "center" },
};
