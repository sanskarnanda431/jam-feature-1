import { useEffect, useRef } from 'react';
import { useSyncPlayback } from '../hooks/useSyncPlayback';

/**
 * Props:
 * - socket: Socket.io client instance
 * - roomId: active room id
 * - isHost: whether current user is host
 * - initialVideoId: initial YouTube video id
 */
export default function YouTubeSyncPlayer({
  socket,
  roomId,
  isHost,
  initialVideoId,
}) {
  const containerRef = useRef(null);
  const playerRef = useRef(null);

  const { emitSyncEvent } = useSyncPlayback({
    socket,
    roomId,
    isHost,
    getPlayer: () => playerRef.current,
  });

  useEffect(() => {
    if (!containerRef.current) return;

    const mountPlayer = () => {
      playerRef.current = new window.YT.Player(containerRef.current, {
        height: '360',
        width: '640',
        videoId: initialVideoId,
        playerVars: {
          rel: 0,
          modestbranding: 1,
        },
        events: {
          onStateChange: (event) => {
            if (!isHost || !playerRef.current) return;

            const currentTime = playerRef.current.getCurrentTime();

            // 1 => play, 2 => pause
            if (event.data === window.YT.PlayerState.PLAYING) {
              emitSyncEvent('play', {
                status: 'playing',
                currentTime,
                videoId: playerRef.current.getVideoData()?.video_id,
              });
            }

            if (event.data === window.YT.PlayerState.PAUSED) {
              emitSyncEvent('pause', {
                status: 'paused',
                currentTime,
                videoId: playerRef.current.getVideoData()?.video_id,
              });
            }
          },
        },
      });
    };

    if (window.YT?.Player) {
      mountPlayer();
      return;
    }

    const existingScript = document.getElementById('youtube-iframe-api');
    if (!existingScript) {
      const script = document.createElement('script');
      script.id = 'youtube-iframe-api';
      script.src = 'https://www.youtube.com/iframe_api';
      document.body.appendChild(script);
    }

    const previousReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previousReady?.();
      mountPlayer();
    };

    return () => {
      if (playerRef.current?.destroy) playerRef.current.destroy();
      playerRef.current = null;
    };
  }, [emitSyncEvent, initialVideoId, isHost]);

  const handleSeekSync = () => {
    if (!isHost || !playerRef.current) return;

    emitSyncEvent('seek', {
      status: 'playing',
      currentTime: playerRef.current.getCurrentTime(),
      videoId: playerRef.current.getVideoData()?.video_id,
    });
  };

  return (
    <div className="space-y-3">
      <div ref={containerRef} className="rounded-lg overflow-hidden" />
      {isHost && (
        <button
          type="button"
          className="px-3 py-2 rounded bg-indigo-600 text-white text-sm"
          onClick={handleSeekSync}
        >
          Sync Current Position
        </button>
      )}
    </div>
  );
}
