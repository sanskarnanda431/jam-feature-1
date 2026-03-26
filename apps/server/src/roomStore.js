const crypto = require('crypto');

/** @type {Map<string, any>} */
const rooms = new Map();

function createRoom({ hostSocketId, hostUserId }) {
  const roomId = crypto.randomBytes(4).toString('hex');

  const room = {
    id: roomId,
    hostSocketId,
    hostUserId,
    settings: {
      allowGuestSkip: false,
    },
    playback: {
      videoId: null,
      status: 'paused', // 'playing' | 'paused'
      currentTime: 0,
      updatedAt: Date.now(),
    },
    queue: [], // { id, videoId, title, thumbnail, addedBy, votes, addedAt }
    members: new Set(),
  };

  room.members.add(hostSocketId);
  rooms.set(roomId, room);
  return room;
}

function getRoom(roomId) {
  return rooms.get(roomId);
}

function joinRoom(roomId, socketId) {
  const room = rooms.get(roomId);
  if (!room) return null;

  room.members.add(socketId);
  return room;
}

function removeMember(socketId) {
  for (const room of rooms.values()) {
    if (room.members.has(socketId)) {
      room.members.delete(socketId);

      // Promote a new host if host disconnects.
      if (room.hostSocketId === socketId) {
        room.hostSocketId = room.members.values().next().value ?? null;
      }

      // Clean up empty rooms.
      if (room.members.size === 0) {
        rooms.delete(room.id);
      }
    }
  }
}

function addToQueue(roomId, track) {
  const room = rooms.get(roomId);
  if (!room) return null;

  const item = {
    id: crypto.randomUUID(),
    videoId: track.videoId,
    title: track.title,
    thumbnail: track.thumbnail,
    addedBy: track.addedBy,
    votes: 0,
    addedAt: Date.now(),
  };

  room.queue.push(item);
  sortQueue(room.queue);
  return item;
}

function voteQueueItem(roomId, queueItemId, delta = 1) {
  const room = rooms.get(roomId);
  if (!room) return null;

  const item = room.queue.find((q) => q.id === queueItemId);
  if (!item) return null;

  item.votes += delta;
  sortQueue(room.queue);
  return item;
}

function sortQueue(queue) {
  queue.sort((a, b) => {
    if (b.votes !== a.votes) return b.votes - a.votes;
    return a.addedAt - b.addedAt;
  });
}

function updatePlayback(roomId, playbackPatch) {
  const room = rooms.get(roomId);
  if (!room) return null;

  room.playback = {
    ...room.playback,
    ...playbackPatch,
    updatedAt: Date.now(),
  };

  return room.playback;
}

function setAllowGuestSkip(roomId, allowGuestSkip) {
  const room = rooms.get(roomId);
  if (!room) return null;

  room.settings.allowGuestSkip = Boolean(allowGuestSkip);
  return room.settings;
}

module.exports = {
  createRoom,
  getRoom,
  joinRoom,
  removeMember,
  addToQueue,
  voteQueueItem,
  updatePlayback,
  setAllowGuestSkip,
};
