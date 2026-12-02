"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithEmailAndPassword, updateProfile } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { ArrowLeft, Eye, EyeOff, Film, LoaderCircle, Mail, Lock, UserRound } from "lucide-react";

type Mode = "login" | "register";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const switchMode = (next: Mode) => {
    setMode(next);
    setError("");
    setMessage("");
  };

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");

    if (mode === "register") {
      if (name.trim().length < 2) return setError("Entre un nom d’au moins 2 caractères.");
      if (password.length < 6) return setError("Le mot de passe doit contenir au moins 6 caractères.");
      if (password !== confirmPassword) return setError("Les deux mots de passe ne correspondent pas.");
    }

    setBusy(true);
    try {
      if (mode === "register") {
        const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(credential.user, { displayName: name.trim() });
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
      router.replace("/");
    } catch (err: unknown) {
      const code = typeof err === "object" && err !== null && "code" in err ? String((err as {code: string}).code) : "";
      const messages: Record<string, string> = {
        "auth/email-already-in-use": "Cette adresse e-mail possède déjà un compte. Connecte-toi plutôt.",
        "auth/invalid-email": "Cette adresse e-mail n’est pas valide.",
        "auth/invalid-credential": "Adresse e-mail ou mot de passe incorrect.",
        "auth/user-not-found": "Aucun compte ne correspond à cette adresse.",
        "auth/wrong-password": "Le mot de passe est incorrect.",
        "auth/weak-password": "Choisis un mot de passe d’au moins 6 caractères.",
        "auth/too-many-requests": "Trop de tentatives. Réessaie un peu plus tard.",
        "auth/network-request-failed": "Connexion Internet indisponible. Vérifie ton réseau."
      };
      setError(messages[code] || "Une erreur est survenue. Vérifie les informations et réessaie.");
    } finally {
      setBusy(false);
    }
  }

  async function handleReset() {
    setError("");
    setMessage("");
    if (!email.trim()) return setError("Entre d’abord ton adresse e-mail.");
    setBusy(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setMessage("Un e-mail de réinitialisation vient d’être envoyé.");
    } catch {
      setError("Impossible d’envoyer l’e-mail. Vérifie l’adresse saisie.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-glow auth-glow-one" />
      <div className="auth-glow auth-glow-two" />
      <header className="auth-topbar">
        <Link href="/" className="auth-brand"><span>AI FREE</span><b>MOVIES</b></Link>
        <Link href="/" className="auth-back"><ArrowLeft size={16} /> Retour au catalogue</Link>
      </header>

      <section className="auth-card">
        <div className="auth-mark"><Film size={25} /></div>
        <p className="auth-eyebrow">VOTRE ESPACE CINÉMA</p>
        <h1>{mode === "login" ? "Bon retour parmi nous" : "Rejoignez AI FREE Movies"}</h1>
        <p className="auth-subtitle">{mode === "login" ? "Connectez-vous pour retrouver votre espace personnel." : "Créez votre compte et retrouvez vos films et séries."}</p>

        <div className="auth-tabs">
          <button type="button" className={mode === "login" ? "active" : ""} onClick={() => switchMode("login")}>Connexion</button>
          <button type="button" className={mode === "register" ? "active" : ""} onClick={() => switchMode("register")}>Créer un compte</button>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          {mode === "register" && (
            <label className="auth-field">
              <span>Nom complet</span>
              <div className="auth-input-wrap"><UserRound size={17} /><input autoComplete="name" value={name} onChange={e => setName(e.target.value)} placeholder="Votre nom" required /></div>
            </label>
          )}
          <label className="auth-field">
            <span>Adresse e-mail</span>
            <div className="auth-input-wrap"><Mail size={17} /><input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="vous@exemple.com" required /></div>
          </label>
          <label className="auth-field">
            <span>Mot de passe</span>
            <div className="auth-input-wrap"><Lock size={17} /><input type={showPassword ? "text" : "password"} autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={e => setPassword(e.target.value)} placeholder="Au moins 6 caractères" minLength={6} required /><button type="button" className="auth-eye" aria-label="Afficher le mot de passe" onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div>
          </label>
          {mode === "register" && (
            <label className="auth-field">
              <span>Confirmer le mot de passe</span>
              <div className="auth-input-wrap"><Lock size={17} /><input type={showPassword ? "text" : "password"} autoComplete="new-password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} placeholder="Répétez le mot de passe" required /></div>
            </label>
          )}
          {mode === "login" && <button type="button" className="auth-forgot" onClick={handleReset} disabled={busy}>Mot de passe oublié ?</button>}
          {error && <p className="auth-alert error" role="alert">{error}</p>}
          {message && <p className="auth-alert success" role="status">{message}</p>}
          <button className="auth-submit" type="submit" disabled={busy}>
            {busy ? <><LoaderCircle className="auth-spinner" size={18} /> Patientez...</> : mode === "login" ? "Se connecter" : "Créer mon compte"}
          </button>
        </form>

        <p className="auth-switch">{mode === "login" ? "Pas encore de compte ?" : "Vous avez déjà un compte ?"} <button type="button" onClick={() => switchMode(mode === "login" ? "register" : "login")}>{mode === "login" ? "Inscrivez-vous" : "Connectez-vous"}</button></p>
        <p className="auth-secure"><Lock size={12} /> Connexion sécurisée avec Firebase Authentication</p>
      </section>
      <footer className="auth-footer">© {new Date().getFullYear()} AI FREE MOVIES · Tous vos divertissements au même endroit</footer>
    </main>
  );
}
