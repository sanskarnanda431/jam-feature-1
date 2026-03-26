import { useEffect, useRef } from 'react';

/**
 * Synchronizes YouTube player state over Socket.io.
 *
 * @param {object} params
 * @param {import('socket.io-client').Socket} params.socket
 * @param {string} params.roomId
 * @param {boolean} params.isHost
 * @param {() => YT.Player | null} params.getPlayer
 */
export function useSyncPlayback({ socket, roomId, isHost, getPlayer }) {
  const suppressLocalEmitRef = useRef(false);

  useEffect(() => {
    if (!socket || !roomId) return;

    const onVideoStateUpdated = ({ action, playback, sentAt, toleranceMs = 500 }) => {
      const player = getPlayer?.();
      if (!player) return;

      suppressLocalEmitRef.current = true;

      const now = Date.now();
      const networkDelaySeconds = Math.max(0, (now - sentAt) / 1000);
      const targetTime = playback.status === 'playing'
        ? playback.currentTime + networkDelaySeconds
        : playback.currentTime;

      if (action === 'seek') {
        player.seekTo(targetTime, true);
      }

      if (action === 'play') {
        const drift = Math.abs(player.getCurrentTime() - targetTime);
        if (drift > toleranceMs / 1000) {
          player.seekTo(targetTime, true);
        }
        player.playVideo();
      }

      if (action === 'pause') {
        player.pauseVideo();
        const drift = Math.abs(player.getCurrentTime() - targetTime);
        if (drift > toleranceMs / 1000) {
          player.seekTo(targetTime, true);
        }
      }

      if (action === 'load' && playback.videoId) {
        player.loadVideoById({
          videoId: playback.videoId,
          startSeconds: playback.currentTime || 0,
        });
      }

      window.setTimeout(() => {
        suppressLocalEmitRef.current = false;
      }, 80);
    };

    socket.on('video-state-updated', onVideoStateUpdated);

    return () => {
      socket.off('video-state-updated', onVideoStateUpdated);
    };
  }, [socket, roomId, getPlayer]);

  const emitSyncEvent = (action, payload) => {
    if (!socket || !roomId) return;
    if (!isHost) return; // Host-authoritative for MVP.
    if (suppressLocalEmitRef.current) return;

    socket.emit('sync-video-state', {
      roomId,
      action,
      payload,
    });
  };

  return {
    emitSyncEvent,
  };
}
