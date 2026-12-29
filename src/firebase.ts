import { normalizeSnapshot } from "@/lib/padel/engine";
import { initialSnapshot, type FirebaseConfig, type Snapshot } from "@/lib/padel/types";

export type { FirebaseConfig };

const CFG_KEY = "cancha-oro-firebase";

export const FIRESTORE_RULES = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /tournaments/{docId} {
      allow read, write: if true;
    }
  }
}`;

export function envFirebaseConfig(): FirebaseConfig | null {
  const env = import.meta.env;
  const apiKey = env.VITE_FIREBASE_API_KEY?.trim();
  const projectId = env.VITE_FIREBASE_PROJECT_ID?.trim();
  const appId = env.VITE_FIREBASE_APP_ID?.trim();
  if (!apiKey || !projectId || !appId) return null;
  return {
    apiKey,
    projectId,
    appId,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || `${projectId}.firebaseapp.com`,
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || `${projectId}.appspot.com`,
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || "000000000000",
  };
}

export function loadStoredConfig(): FirebaseConfig | null {
  if (typeof localStorage === "undefined") return null;
  const raw = localStorage.getItem(CFG_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as FirebaseConfig;
    if (!parsed.apiKey || !parsed.projectId || !parsed.appId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveStoredConfig(config: FirebaseConfig | null) {
  if (config) localStorage.setItem(CFG_KEY, JSON.stringify(config));
  else localStorage.removeItem(CFG_KEY);
}

export function encodeConfig(config: FirebaseConfig) {
  const bytes = new TextEncoder().encode(JSON.stringify(config));
  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function decodeConfig(token: string): FirebaseConfig | null {
  try {
    const padded = token.replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as FirebaseConfig;
    if (!parsed.apiKey || !parsed.projectId || !parsed.appId) return null;
    return {
      apiKey: parsed.apiKey,
      projectId: parsed.projectId,
      appId: parsed.appId,
      authDomain: parsed.authDomain || `${parsed.projectId}.firebaseapp.com`,
      storageBucket: parsed.storageBucket || "",
      messagingSenderId: parsed.messagingSenderId || "",
    };
  } catch {
    return null;
  }
}

export function readHashConfig() {
  if (typeof location === "undefined") return null;
  const match = location.hash.match(/(?:^#|[?&])fb=([^&]+)/);
  if (!match?.[1]) return null;
  return decodeConfig(decodeURIComponent(match[1]));
}

export interface Repo {
  mode: "local" | "firebase";
  subscribe: (cb: (snapshot: Snapshot) => void, onError?: (message: string) => void) => () => void;
  commit: (mutate: (snapshot: Snapshot) => Snapshot) => Promise<void>;
  destroy: () => void;
}

const LOCAL_KEY = "cancha-oro-v1";
const CHANNEL = "cancha-oro";

function readLocal(): Snapshot {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return initialSnapshot();
    return normalizeSnapshot(JSON.parse(raw));
  } catch {
    return initialSnapshot();
  }
}

export function createLocalRepo(): Repo {
  let state = readLocal();
  const listeners = new Set<(snapshot: Snapshot) => void>();
  const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(CHANNEL);
  const emit = () => listeners.forEach((listener) => listener(state));
  const onStorage = (event: StorageEvent) => {
    if (event.key !== LOCAL_KEY || !event.newValue) return;
    state = normalizeSnapshot(JSON.parse(event.newValue));
    emit();
  };
  window.addEventListener("storage", onStorage);
  if (channel) {
    channel.onmessage = (event: MessageEvent<{ snap?: unknown }>) => {
      if (!event.data?.snap) return;
      state = normalizeSnapshot(event.data.snap);
      emit();
    };
  }
  return {
    mode: "local",
    subscribe(cb) {
      listeners.add(cb);
      cb(state);
      return () => listeners.delete(cb);
    },
    async commit(mutate) {
      state = mutate(state);
      const payload = JSON.stringify(state);
      if (payload.length > 4_500_000) {
        throw new Error("El torneo local supera el espacio del navegador. Borrá jugadores.");
      }
      localStorage.setItem(LOCAL_KEY, payload);
      channel?.postMessage({ snap: state });
      emit();
    },
    destroy() {
      window.removeEventListener("storage", onStorage);
      channel?.close();
    },
  };
}

function firebaseMessage(error: unknown) {
  if (error && typeof error === "object" && "code" in error) {
    const code = String((error as { code?: string }).code ?? "");
    if (code.includes("permission")) {
      return "Firestore rechazó el acceso. Activá la base y pegá las reglas del panel.";
    }
  }
  const text = error instanceof Error ? error.message : "No se pudo hablar con Firestore.";
  if (/permission/i.test(text)) {
    return "Firestore rechazó el acceso. Activá la base y pegá las reglas del panel.";
  }
  return text;
}

export async function createFirebaseRepo(config: FirebaseConfig, initialIfMissing: Snapshot): Promise<Repo> {
  const { getApps, initializeApp } = await import("firebase/app");
  const { doc, getDoc, getFirestore, onSnapshot, runTransaction, setDoc } = await import("firebase/firestore");
  const name = `cancha-${config.projectId}`;
  const app = getApps().find((item) => item.name === name) ?? initializeApp(config, name);
  const db = getFirestore(app);
  const ref = doc(db, "tournaments", "live");
  const existing = await getDoc(ref);
  if (!existing.exists()) await setDoc(ref, initialIfMissing);

  return {
    mode: "firebase",
    subscribe(cb, onError) {
      return onSnapshot(
        ref,
        (snap) => cb(snap.exists() ? normalizeSnapshot(snap.data()) : initialIfMissing),
        (error) => onError?.(firebaseMessage(error)),
      );
    },
    async commit(mutate) {
      try {
        await runTransaction(db, async (tx) => {
          const snap = await tx.get(ref);
          const current = snap.exists() ? normalizeSnapshot(snap.data()) : initialSnapshot();
          const next = mutate(current);
          const size = JSON.stringify(next).length;
          if (size > 900_000) {
            throw new Error("El documento supera 1 MB. Sacá fotos o jugadores antes de seguir.");
          }
          tx.set(ref, next);
        });
      } catch (error) {
        throw new Error(firebaseMessage(error));
      }
    },
    destroy() {},
  };
}

export function deviceLink(config: FirebaseConfig) {
  const url = new URL(location.href);
  url.hash = `fb=${encodeConfig(config)}`;
  return url.toString();
}
