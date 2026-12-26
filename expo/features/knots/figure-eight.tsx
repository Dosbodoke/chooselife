import {
  manifest,
  poster,
  useLessonPlayer,
} from '~/features/knots/use-lesson-player';
import { Image } from 'expo-image';
import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { VideoView } from 'expo-video';
import { PauseIcon, PlayIcon, XIcon } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '~/components/ui/button';
import { Text } from '~/components/ui/text';

// The lesson sits on the same light studio backdrop as the render, in both themes.
const BACKDROP = '#ecebe8';
const INK = '#1c1917';
const LAST = manifest.chapters.length - 1;

export function FigureEightLesson() {
  const [attempt, setAttempt] = useState(0);
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style="dark" />
      <LessonStories
        key={attempt}
        onRetry={() => setAttempt((value) => value + 1)}
      />
    </>
  );
}

// One segment per step. Tap the right side to play or advance, the left side to
// replay or go back, and hold to pause. The lesson never auto-advances.
function LessonStories({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const lesson = useLessonPlayer();
  const [index, setIndex] = useState(0);
  const { player, time, ready, isPlaying } = lesson;
  const chapter = manifest.chapters[index];
  const finished = time >= chapter.end - 0.2;
  const started = time > chapter.start + 0.05 || isPlaying;

  function forward() {
    if (!ready) return;
    if (!isPlaying && !finished) {
      lesson.playStep();
      return;
    }
    const next = index === LAST ? 0 : index + 1;
    setIndex(next);
    lesson.playChapter(next);
  }

  function back() {
    if (!ready) return;
    if (time - chapter.start > 1 || index === 0) {
      lesson.playChapter(index);
      return;
    }
    setIndex(index - 1);
    lesson.playChapter(index - 1);
  }

  return (
    <View style={{ flex: 1, backgroundColor: BACKDROP }}>
      <View
        style={{ paddingTop: insets.top + 8, paddingHorizontal: 16, gap: 12 }}
      >
        <View style={{ flexDirection: 'row', gap: 4 }}>
          {manifest.chapters.map((item, i) => {
            const fill =
              i < index
                ? 1
                : i > index
                  ? 0
                  : Math.min(
                      1,
                      Math.max(
                        0,
                        (time - item.start) / (item.end - item.start),
                      ),
                    );
            return (
              <View
                key={item.key}
                style={{
                  flex: item.end - item.start,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: 'rgba(28,25,23,0.15)',
                  overflow: 'hidden',
                }}
              >
                <View
                  style={{
                    width: `${fill * 100}%`,
                    height: '100%',
                    backgroundColor: INK,
                  }}
                />
              </View>
            );
          })}
        </View>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Text style={{ color: INK, fontSize: 13, fontWeight: '600' }}>
            {t('knots.title')}
          </Text>
          <Pressable
            onPress={() => router.back()}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={t('knots.close')}
          >
            <XIcon size={22} color={INK} />
          </Pressable>
        </View>
      </View>

      <View style={{ flex: 1, justifyContent: 'center' }}>
        <View
          style={{
            aspectRatio: 1.6,
            marginHorizontal: 12,
            borderRadius: 24,
            borderCurve: 'continuous',
            overflow: 'hidden',
          }}
        >
          <VideoView
            player={player}
            style={{ flex: 1 }}
            contentFit="contain"
            nativeControls={false}
            allowsPictureInPicture={false}
          />
          {!ready && (
            <Image
              source={poster}
              style={{ position: 'absolute', inset: 0 }}
              contentFit="contain"
            />
          )}
        </View>
        <View style={{ position: 'absolute', inset: 0, flexDirection: 'row' }}>
          <Pressable
            style={{ flex: 1 }}
            onPress={back}
            onLongPress={lesson.pause}
            accessibilityRole="button"
            accessibilityLabel={t('knots.previous')}
          />
          <Pressable
            style={{ flex: 2 }}
            onPress={forward}
            onLongPress={lesson.pause}
            accessibilityRole="button"
            accessibilityLabel={t('knots.next')}
          />
        </View>
        {ready && !started && (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              alignSelf: 'center',
              bottom: 24,
              paddingHorizontal: 14,
              paddingVertical: 8,
              borderRadius: 999,
              backgroundColor: 'rgba(28,25,23,0.8)',
            }}
          >
            <Text style={{ color: '#fff', fontSize: 13, fontWeight: '600' }}>
              {t('knots.tapHint')}
            </Text>
          </View>
        )}
      </View>

      <View
        style={{
          paddingHorizontal: 20,
          paddingTop: 16,
          paddingBottom: insets.bottom + 24,
          gap: 8,
        }}
      >
        {lesson.status === 'error' ? (
          <>
            <Text accessibilityRole="alert" style={{ color: INK }}>
              {t('knots.error')}
            </Text>
            <Button onPress={onRetry} size="lg">
              <Text>{t('knots.retry')}</Text>
            </Button>
          </>
        ) : (
          <>
            <Text
              style={{
                color: INK,
                opacity: 0.6,
                fontSize: 13,
                fontWeight: '600',
                fontVariant: ['tabular-nums'],
              }}
            >
              {t('knots.step', {
                current: index + 1,
                total: manifest.chapters.length,
              })}
            </Text>
            <Text style={{ color: INK, fontSize: 24, fontWeight: '700' }}>
              {t(`knots.chapters.${chapter.key}.title`)}
            </Text>
            <Text style={{ color: INK, fontSize: 16, lineHeight: 22 }}>
              {t(`knots.chapters.${chapter.key}.body`)}
            </Text>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
              <Pressable
                onPress={isPlaying ? lesson.pause : forward}
                disabled={!ready}
                accessibilityRole="button"
                accessibilityLabel={t(isPlaying ? 'knots.pause' : 'knots.play')}
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 22,
                  backgroundColor: INK,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {isPlaying ? (
                  <PauseIcon size={18} color="#fff" fill="#fff" />
                ) : (
                  <PlayIcon size={18} color="#fff" fill="#fff" />
                )}
              </Pressable>
              <Pressable
                onPress={lesson.toggleSpeed}
                disabled={!ready}
                accessibilityRole="button"
                accessibilityLabel={t('knots.speed')}
                style={{
                  height: 44,
                  paddingHorizontal: 16,
                  borderRadius: 22,
                  borderWidth: 1,
                  borderColor: 'rgba(28,25,23,0.25)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={{ color: INK, fontWeight: '600' }}>
                  {lesson.playbackRate}×
                </Text>
              </Pressable>
            </View>
          </>
        )}
      </View>
    </View>
  );
}
