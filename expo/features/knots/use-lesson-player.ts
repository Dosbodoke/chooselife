import manifest from '~/assets/knots/figure-eight/manifest.json';
import { useEvent, useEventListener } from 'expo';
import { useFocusEffect } from 'expo-router';
import { useVideoPlayer } from 'expo-video';
import { useCallback, useRef, useState } from 'react';
import { AppState } from 'react-native';

// eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro bundles local video assets via require.
const video = require('~/assets/knots/figure-eight/lesson.mp4');
// eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro bundles local image assets via require.
export const poster = require('~/assets/knots/figure-eight/poster.png');

export { manifest };

const END_EPSILON = 0.15;

export function useLessonPlayer() {
  const [time, setTime] = useState(0);
  const stopAt = useRef<number | null>(null);
  const player = useVideoPlayer(video, (instance) => {
    instance.loop = false;
    instance.muted = true;
    instance.timeUpdateEventInterval = 0.1;
    instance.seekTolerance = { toleranceBefore: 0, toleranceAfter: 0 };
  });
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: false });
  const { status } = useEvent(player, 'statusChange', {
    status: player.status,
  });
  const { playbackRate } = useEvent(player, 'playbackRateChange', {
    playbackRate: 1,
  });
  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    if (stopAt.current !== null && currentTime >= stopAt.current) {
      player.pause();
      stopAt.current = null;
    }
    setTime(currentTime);
  });
  useEventListener(player, 'playToEnd', () => {
    stopAt.current = null;
    setTime(manifest.durationSeconds);
  });
  useFocusEffect(
    useCallback(() => {
      const subscription = AppState.addEventListener('change', (state) => {
        if (state !== 'active') player.pause();
      });
      return () => {
        player.pause();
        subscription.remove();
      };
    }, [player]),
  );

  const chapterIndex = Math.max(
    0,
    manifest.chapters.findLastIndex((chapter) => time >= chapter.start),
  );
  const atEnd = time >= manifest.durationSeconds - END_EPSILON;

  function seek(seconds: number) {
    player.pause();
    stopAt.current = null;
    player.currentTime = seconds;
    setTime(seconds);
  }

  // Plays one chapter from its start and pauses at its end.
  function playChapter(index: number) {
    const target = manifest.chapters[index];
    seek(target.start);
    stopAt.current = target.end;
    player.play();
  }

  // Continues the current chapter from where it is and pauses at its end.
  function playStep() {
    if (isPlaying) {
      player.pause();
      return;
    }
    if (atEnd) {
      playChapter(0);
      return;
    }
    stopAt.current = manifest.chapters[chapterIndex].end;
    player.play();
  }

  function toggleSpeed() {
    player.playbackRate = playbackRate === 1 ? 0.5 : 1;
  }

  return {
    player,
    time,
    status,
    ready: status === 'readyToPlay',
    isPlaying,
    playbackRate,
    chapterIndex,
    chapter: manifest.chapters[chapterIndex],
    atEnd,
    seek,
    playChapter,
    playStep,
    toggleSpeed,
    pause: () => player.pause(),
  };
}

export type LessonPlayer = ReturnType<typeof useLessonPlayer>;
