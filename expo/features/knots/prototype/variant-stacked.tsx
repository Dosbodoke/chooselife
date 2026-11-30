// PROTOTYPE variant A (Stacked): the original layout. Video card, step text, timeline
// slider and button rows, then a full chapter list. Every control is visible at once.
import { Host, Slider } from '@expo/ui';
import {
  manifest,
  poster,
  type LessonPlayer,
} from '~/features/knots/use-lesson-player';
import { Image } from 'expo-image';
import { VideoView } from 'expo-video';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { Button } from '~/components/ui/button';
import { Text } from '~/components/ui/text';

export function StackedLesson({
  lesson,
  onRetry,
}: {
  lesson: LessonPlayer;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  const { player, time, status, ready, chapterIndex, chapter } = lesson;
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ padding: 16, paddingBottom: 120, gap: 20 }}
    >
      <View
        style={{
          borderRadius: 20,
          overflow: 'hidden',
          backgroundColor: '#dcdad6',
          aspectRatio: 1.6,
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
      <Text className="text-sm text-muted-foreground">
        {t('knots.preview')}
      </Text>
      {status === 'error' ? (
        <View style={{ gap: 12 }}>
          <Text accessibilityRole="alert">{t('knots.error')}</Text>
          <Button onPress={onRetry} size="lg">
            <Text>{t('knots.retry')}</Text>
          </Button>
        </View>
      ) : (
        <>
          <View style={{ gap: 8 }}>
            <Text className="text-sm text-muted-foreground">
              {t('knots.step', {
                current: chapterIndex + 1,
                total: manifest.chapters.length,
              })}
            </Text>
            <Text className="text-xl font-semibold">
              {t(`knots.chapters.${chapter.key}.title`)}
            </Text>
            <Text>{t(`knots.chapters.${chapter.key}.body`)}</Text>
          </View>
          <View style={{ gap: 8 }}>
            <Text className="text-xs text-muted-foreground">
              {Math.floor(time)} / {manifest.durationSeconds} s ·{' '}
              {t('knots.offline')}
            </Text>
            <Host
              style={{ height: 44 }}
              accessibilityLabel={t('knots.timeline')}
            >
              <Slider
                value={time}
                min={0}
                max={manifest.durationSeconds}
                step={1 / manifest.fps}
                onValueChange={lesson.seek}
                disabled={!ready}
                testID="knot-timeline"
              />
            </Host>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <Button
                size="lg"
                disabled={!ready}
                onPress={lesson.playStep}
                testID="knot-play"
              >
                <Text>
                  {t(lesson.isPlaying ? 'knots.pause' : 'knots.play')}
                </Text>
              </Button>
              <Button
                size="lg"
                variant="outline"
                disabled={!ready}
                onPress={lesson.toggleSpeed}
                accessibilityLabel={t('knots.speed')}
              >
                <Text>{lesson.playbackRate}×</Text>
              </Button>
              <Button
                size="lg"
                variant="outline"
                disabled={!ready}
                onPress={() => lesson.seek(0)}
              >
                <Text>{t('knots.restart')}</Text>
              </Button>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button
                size="lg"
                variant="outline"
                disabled={!ready || chapterIndex === 0}
                onPress={() =>
                  lesson.seek(manifest.chapters[chapterIndex - 1].start)
                }
              >
                <Text>{t('knots.previous')}</Text>
              </Button>
              <Button
                size="lg"
                variant="outline"
                disabled={
                  !ready || chapterIndex === manifest.chapters.length - 1
                }
                onPress={() =>
                  lesson.seek(manifest.chapters[chapterIndex + 1].start)
                }
              >
                <Text>{t('knots.next')}</Text>
              </Button>
            </View>
            {!ready && <Text>{t('knots.loading')}</Text>}
          </View>
          <View style={{ gap: 8 }}>
            {manifest.chapters.map((item, index) => (
              <Button
                key={item.key}
                size="lg"
                variant={index === chapterIndex ? 'secondary' : 'ghost'}
                disabled={!ready}
                onPress={() => lesson.seek(item.start)}
                accessibilityState={{ selected: index === chapterIndex }}
              >
                <Text>
                  {index + 1}. {t(`knots.chapters.${item.key}.title`)}
                </Text>
              </Button>
            ))}
          </View>
          <Text className="text-sm text-muted-foreground">
            {t('knots.reviewNote')}
          </Text>
        </>
      )}
    </ScrollView>
  );
}
