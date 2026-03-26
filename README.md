# SyncStream MVP (Monorepo Scaffold)

This repository contains a starter architecture for **SyncStream**, a collaborative YouTube-powered listening app.

## Monorepo Folder Structure

```txt
syncstream/
├── apps/
│   ├── server/
│   │   └── src/
│   │       ├── index.js              # Express + Socket.io server bootstrap
│   │       └── roomStore.js          # In-memory room state + queue/vote helpers
│   └── web/
│       └── src/
│           ├── components/
│           │   └── YouTubeSyncPlayer.jsx   # IFrame Player + socket listeners
│           └── hooks/
│               └── useSyncPlayback.js       # Host/guest synchronization hook
└── README.md
```

## What’s implemented

- Room creation/join with unique room IDs.
- Shared queue with upvote-based ordering.
- Host-authoritative playback sync (`play`, `pause`, `seek`) with timestamp.
- Basic host toggle for allowing/disallowing guest skip requests.
- Frontend synchronization hook and YouTube player component.

> Note: This is MVP-oriented code with in-memory state. For production, replace roomStore with Redis/Postgres and add auth/rate limiting.
