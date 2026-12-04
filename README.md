# TuneTogether

> **Music sounds better together.**

TuneTogether is a full-stack, mobile-first real-time social music listening platform built with **React, TypeScript, Vite, Tailwind CSS, Node.js, Express, MongoDB, Socket.IO, and WebRTC**.

---

## Features Implemented

### Core Social Listening & Sync
- **Splash Screen & PWA**: Mobile-first dark UI (`#121212` / `#7C3AED`), installable Progressive Web App manifest (`manifest.webmanifest`) and Service Worker (`sw.js`).
- **Authentication**: Sign Up (with profile picture upload), Log In, Forgot Password / Reset Password, JWT persistence, and bcrypt password hashing.
- **Music Catalogue (750-track capacity)**:
  - Organized across **Telugu**, **Hindi**, and **English** × **Romantic**, **Item / Party**, **Action**, **Drama**, and **Other** (50 tracks per combination).
  - Pre-seeded with **150 original CC0 synthesized WAV demo tracks** (playable immediately with seekable HTML5 Audio) plus **600 placeholder catalogue slots** ready for licensed audio via the Admin Panel — **zero copyrighted music is downloaded or bundled**.
- **User Song Uploads**: Upload MP3, WAV, OGG, M4A, AAC, FLAC, or WebM tracks with progress bar, file validation, mandatory rights confirmation, storage abstraction (S3/R2 or local disk fallback), play, queue, and strict owner-only deletion.
- **Global Search**: Real-time search across title, artist, album, language, and genre with suggestions and recent search history.
- **Jam Sessions**: Create public or private rooms (with optional room password and participant cap), generate unique 8-character Room IDs, shareable `/join/:roomId` links, QR code invites, WhatsApp/Telegram/Native Share.
- **Authoritative Real-Time Playback Sync**: Server clock-anchored playback state (`playbackPosition`, `isPlaying`, `lastSyncAt`), drift correction (`>1.2s`), shuffle/repeat modes, auto-advance from shared queue, and mobile autoplay unlock prompt ("Join and Start Listening").
- **Bottom-Sheet Social Experience**:
  - **Live Chat**: Room-isolated messaging, timestamps, typing indicators, anti-spam throttling, auto-scroll.
  - **Emoji Reactions**: Real-time floating reactions (`❤️ 🔥 😂 😍 👏 🎶`).
  - **Shared Queue**: Collaborative add, reorder, permission-checked remove, and queue-from-uploads.
  - **Group Voting**: Majority-threshold skip & queue-removal polls preventing duplicate votes.
  - **Voice Chat (WebRTC)**: Real peer-to-peer WebRTC audio mesh signaled over Socket.IO, mic mute/unmute, speaker mute, voice activity speaking indicator, STUN/TURN configuration.
  - **Participants**: Online/listening/speaking/muted badges, host badge, host kick & end-session controls.
- **Listening Statistics & Profile**: Room-level listening stats (total duration, songs played, most played song, most active participant, reactions, history) and User Profile (favourites, history, created Jams, uploads, edit profile).
- **Admin Dashboard**: Role-protected panel to add licensed tracks, moderate user uploads, manage users/rooms, and resolve copyright/content reports.

---

## Project Structure

```text
TuneTogether/
├── backend/
│   ├── .env.example
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── config/          # Environment & MongoDB connection (Atlas + local dev fallback)
│       ├── controllers/     # Auth, User, Song, Upload, Room, Admin, Voice controllers
│       ├── middleware/      # JWT auth, role guards, Multer validation, error handler
│       ├── models/          # Mongoose schemas (User, Song, Room, Message, Reaction, Vote, Upload, ListeningHistory, Report)
│       ├── routes/          # Express route modules
│       ├── scripts/         # Seed script (750 catalogue tracks + demo & admin accounts)
│       ├── services/        # Cloud/local object storage + authoritative room state helpers
│       ├── sockets/         # Socket.IO room sync, chat, queue, voting & WebRTC signaling
│       ├── tests/           # Automated REST + Socket.IO integration tests
│       ├── utils/           # Original CC0 WAV synthesizer & SVG cover generator
│       ├── app.ts
│       └── server.ts
├── frontend/
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── tailwind.config.js
│   ├── vite.config.ts
│   ├── public/              # PWA manifest, app icon, service worker
│   └── src/
│       ├── components/      # Reusable UI, BottomSheet, SongCard, UploadModal, room panels
│       ├── context/         # AuthContext & ToastContext
│       ├── hooks/           # useVoiceChat (WebRTC + VAD)
│       ├── pages/           # Auth, Home, CreateSession, JoinSession, RoomPlayer, Profile, Admin
│       ├── services/        # Fetch/XHR API client & Socket.IO client
│       ├── styles/
│       ├── types/
│       └── utils/
├── .gitignore
└── README.md
```

---

## Local Setup (Windows PowerShell)

### 1. Configure Environment Variables

```powershell
Copy-Item C:\Users\gudip\.gemini\antigravity\scratch\TuneTogether\backend\.env.example C:\Users\gudip\.gemini\antigravity\scratch\TuneTogether\backend\.env
Copy-Item C:\Users\gudip\.gemini\antigravity\scratch\TuneTogether\frontend\.env.example C:\Users\gudip\.gemini\antigravity\scratch\TuneTogether\frontend\.env
```

> **Note:** In local development, if `MONGODB_URI` is left empty (or `USE_IN_MEMORY_DB=true`), the backend automatically starts an embedded in-memory MongoDB instance so you can run and test immediately. Data in memory resets on server restart; set `MONGODB_URI` to your MongoDB Atlas connection string for persistent storage.

### 2. Install Dependencies

```powershell
Set-Location C:\Users\gudip\.gemini\antigravity\scratch\TuneTogether\backend
npm install

Set-Location C:\Users\gudip\.gemini\antigravity\scratch\TuneTogether\frontend
npm install
```

### 3. Run the Application Locally

Open **two** PowerShell terminals:

**Terminal 1 — Backend (port 5000):**
```powershell
Set-Location C:\Users\gudip\.gemini\antigravity\scratch\TuneTogether\backend
npm run dev
```

**Terminal 2 — Frontend (port 5173):**
```powershell
Set-Location C:\Users\gudip\.gemini\antigravity\scratch\TuneTogether\frontend
npm run dev
```

Open `http://localhost:5173` in your browser (or mobile device on the same LAN).

### Seeded Test Accounts
- **Demo Listener**: `demo@tunetogether.app` / `Demo@1234` (or click **Quick Demo Login** on `/auth`)
- **Admin Account**: `admin@tunetogether.app` / `Admin@TuneTogether2026!` (change in `.env` before deploying!)

### 4. Run Automated Tests & Builds

```powershell
Set-Location C:\Users\gudip\.gemini\antigravity\scratch\TuneTogether\backend
npm run build
npm test

Set-Location C:\Users\gudip\.gemini\antigravity\scratch\TuneTogether\frontend
npm run build
```

---

## Configuring External Infrastructure

### 1. MongoDB Atlas (Persistent Database)
1. Create a free M0 cluster on [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Create a database user and add your backend server IP (or `0.0.0.0/0` for PaaS hosts) under Network Access.
3. Copy your `mongodb+srv://...` connection string into `backend/.env`:
   ```env
   MONGODB_URI=mongodb+srv://<user>:<password>@cluster.mongodb.net/tunetogether?retryWrites=true&w=majority
   USE_IN_MEMORY_DB=false
   ```

### 2. Cloud Object Storage (S3 / Cloudflare R2 / Backblaze B2)
Audio files are stored in object storage (never inside MongoDB). To switch from local disk (`STORAGE_PROVIDER=local`) to Cloudflare R2 or AWS S3:
```env
STORAGE_PROVIDER=s3
S3_BUCKET=tunetogether-audio
S3_REGION=auto
S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
S3_ACCESS_KEY_ID=<your-access-key>
S3_SECRET_ACCESS_KEY=<your-secret-key>
S3_PUBLIC_BASE_URL=https://pub-<your-bucket>.r2.dev
```
*Note: Free storage tiers (e.g., Cloudflare R2 10GB free, Backblaze B2 10GB free) have egress/storage caps. Monitor bandwidth as your audio library grows.*

### 3. WebRTC STUN / TURN Infrastructure
TuneTogether uses public Google STUN servers by default (`stun:stun.l.google.com:19302`), which establish direct peer-to-peer voice connections across most home Wi-Fi networks. However, **symmetric NATs (common on mobile cellular carriers) and strict corporate firewalls block direct P2P UDP** and require a **TURN relay server** for reliable voice connectivity.
Configure a TURN provider (e.g., Metered.ca, Twilio Network Traversal, or self-hosted `coturn`) in `backend/.env`:
```env
WEBRTC_ICE_SERVERS=[{"urls":"stun:stun.l.google.com:19302"},{"urls":"turn:standard.relay.metered.ca:80","username":"<user>","credential":"<cred>"}]
```

### 4. Deployment & Free-Tier Considerations
- **Frontend**: Deploy `frontend/` to **Vercel** or **Netlify** (`npm run build`, output `dist/`, set `VITE_API_URL` and `VITE_SOCKET_URL` to your backend HTTPS URL, and add SPA rewrite rule to `/index.html`).
- **Backend**: Deploy `backend/` to **Render**, **Railway**, or **Fly.io** (`npm run build`, start `npm start`).
  - *Free-tier limitations*: Free Node.js dynos (e.g., Render Free) sleep after 15 minutes of inactivity (causing ~30–50s cold starts), have limited concurrent WebSocket memory, and cannot persist local disk uploads across redeploys — always configure `MONGODB_URI` + `STORAGE_PROVIDER=s3` for production.
  - *Email Reset*: `POST /api/auth/forgot-password` currently generates a reset token and returns a dev preview only when `NODE_ENV !== 'production'`. Wire an email provider (Resend / SendGrid / SES) in `authController.ts` before public launch.
