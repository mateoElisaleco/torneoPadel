# Cancha Oro

Torneo de pádel en vivo. Celulares para los jugadores y una pantalla de TV para el marcador.

## Local

```bash
npm install
npm run dev
```

## Firebase

1. Creá un proyecto en [Firebase Console](https://console.firebase.google.com).
2. Activá Cloud Firestore.
3. Pegá las reglas de `firestore.rules` (abiertas solo durante el evento).
4. Registrá una app web y copiá la config.

No hace falta Storage ni Authentication. Las fotos se comprimen a 160×160 y se guardan en el documento.

## Variables

```
VITE_FIREBASE_API_KEY
VITE_FIREBASE_AUTH_DOMAIN
VITE_FIREBASE_PROJECT_ID
VITE_FIREBASE_STORAGE_BUCKET
VITE_FIREBASE_MESSAGING_SENDER_ID
VITE_FIREBASE_APP_ID
```

Definilas en Vercel antes del deploy. HTTPS habilita la cámara del celular.

## Vercel

Importá el repo. El build es `npm run build`. Después del deploy, abrí la URL, entrá a Admin con el PIN `1234`, cargá jugadores y generá los partidos.

También podés pegar la config de Firebase a mano en Admin → Tiempo real.
