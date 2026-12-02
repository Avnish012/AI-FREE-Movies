import { getApp, getApps, initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: "AIzaSyAmGWWYvP4-uq5Ia5llJ-j2q0vqQB-Ieqw",
  authDomain: "ai-free-movies.firebaseapp.com",
  projectId: "ai-free-movies",
  storageBucket: "ai-free-movies.firebasestorage.app",
  messagingSenderId: "896180848901",
  appId: "1:896180848901:web:3aff536f8e81b901ee0f6c",
  measurementId: "G-NH98ZBVTWT",
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);

export default app;
