const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const {
  createRoom,
  getRoom,
  joinRoom,
  removeMember,
  addToQueue,
  voteQueueItem,
  updatePlayback,
  setAllowGuestSkip,
} = require('./roomStore');

const app = express();
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

app.post('/rooms', (req, res) => {
  const hostUserId = req.body?.hostUserId || `host-${Date.now()}`;
  const room = createRoom({ hostSocketId: null, hostUserId });
  res.status(201).json({ roomId: room.id, joinUrl: `/rooms/${room.id}` });
});

io.on('connection', (socket) => {
  socket.on('create-room', ({ hostUserId }, ack) => {
    const room = createRoom({ hostSocketId: socket.id, hostUserId });
    socket.join(room.id);

    ack?.({ ok: true, roomId: room.id, room });
  });

  // === Core event 1: join-room ===
  socket.on('join-room', ({ roomId, userId }, ack) => {
    const room = joinRoom(roomId, socket.id);
    if (!room) {
      ack?.({ ok: false, error: 'ROOM_NOT_FOUND' });
      return;
    }

    socket.join(roomId);
    ack?.({
      ok: true,
      room: {
        id: room.id,
        hostSocketId: room.hostSocketId,
        queue: room.queue,
        playback: room.playback,
        settings: room.settings,
      },
    });

    socket.to(roomId).emit('member-joined', {
      socketId: socket.id,
      userId,
      joinedAt: Date.now(),
    });
  });

  // === Core event 2: add-to-queue ===
  socket.on('add-to-queue', ({ roomId, track, userId }, ack) => {
    const room = getRoom(roomId);
    if (!room) {
      ack?.({ ok: false, error: 'ROOM_NOT_FOUND' });
      return;
    }

    const item = addToQueue(roomId, {
      ...track,
      addedBy: userId,
    });

    io.to(roomId).emit('queue-updated', {
      queue: room.queue,
      lastAction: {
        type: 'ADD',
        item,
      },
    });

    ack?.({ ok: true, item, queue: room.queue });
  });

  socket.on('vote-queue-item', ({ roomId, queueItemId, delta = 1 }, ack) => {
    const room = getRoom(roomId);
    if (!room) {
      ack?.({ ok: false, error: 'ROOM_NOT_FOUND' });
      return;
    }

    const item = voteQueueItem(roomId, queueItemId, delta);
    if (!item) {
      ack?.({ ok: false, error: 'QUEUE_ITEM_NOT_FOUND' });
      return;
    }

    io.to(roomId).emit('queue-updated', {
      queue: room.queue,
      lastAction: {
        type: 'VOTE',
        item,
      },
    });

    ack?.({ ok: true, queue: room.queue });
  });

  socket.on('set-guest-skip', ({ roomId, allowGuestSkip }, ack) => {
    const room = getRoom(roomId);
    if (!room) {
      ack?.({ ok: false, error: 'ROOM_NOT_FOUND' });
      return;
    }

    if (room.hostSocketId !== socket.id) {
      ack?.({ ok: false, error: 'NOT_HOST' });
      return;
    }

    const settings = setAllowGuestSkip(roomId, allowGuestSkip);
    io.to(roomId).emit('room-settings-updated', settings);
    ack?.({ ok: true, settings });
  });

  // === Core event 3: sync-video-state ===
  socket.on('sync-video-state', ({ roomId, action, payload }, ack) => {
    const room = getRoom(roomId);
    if (!room) {
      ack?.({ ok: false, error: 'ROOM_NOT_FOUND' });
      return;
    }

    const isHost = room.hostSocketId === socket.id;

    // Host-authoritative model for MVP.
    if (!isHost) {
      if (action === 'skip' && room.settings.allowGuestSkip) {
        // Allowed guest skip; convert into room event.
      } else {
        ack?.({ ok: false, error: 'NOT_ALLOWED' });
        return;
      }
    }

    const nextPlayback = updatePlayback(roomId, {
      videoId: payload?.videoId ?? room.playback.videoId,
      status: payload?.status ?? room.playback.status,
      currentTime: payload?.currentTime ?? room.playback.currentTime,
    });

    // Broadcast to everyone except sender to prevent action loops.
    socket.to(roomId).emit('video-state-updated', {
      action,
      playback: nextPlayback,
      sentAt: Date.now(),
      toleranceMs: 500,
    });

    ack?.({ ok: true, playback: nextPlayback });
  });

  socket.on('disconnect', () => {
    removeMember(socket.id);
  });
});

const PORT = process.env.PORT || 4000;
server.listen(PORT, () => {
  console.log(`SyncStream server listening on :${PORT}`);
});
