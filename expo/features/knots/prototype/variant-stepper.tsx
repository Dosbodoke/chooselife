// PROTOTYPE variant C (Stepper): the video stays pinned at the top while the steps form a
// vertical checklist. Only the active step is expanded. You watch it, then confirm "Got it"
// to move on, so progress is something you mark rather than a timeline you scrub.
import {
  manifest,
  poster,
  type LessonPlayer,
} from '~/features/knots/use-lesson-player';
import { Image } from 'expo-image';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { VideoView } from 'expo-video';
import { CheckIcon, PauseIcon, PlayIcon } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';

import { Button } from '~/components/ui/button';
import { Icon } from '~/components/ui/icon';
import { Text } from '~/components/ui/text';

const LAST = manifest.chapters.length - 1;

export function StepperLesson({
  lesson,
  onRetry,
}: {
  lesson: LessonPlayer;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState(0);
  const [done, setDone] = useState<number[]>([]);
  const headerHeight = useHeaderHeight();
  const { player, time, ready, isPlaying } = lesson;
  const active = manifest.chapters[selected];
  const stepProgress = Math.min(
    1,
    Math.max(0, (time - active.start) / (active.end - active.start)),
  );

  function select(index: number) {
    setSelected(index);
    lesson.seek(manifest.chapters[index].start);
  }

  function confirm() {
    setDone((value) =>
      value.includes(selected) ? value : [...value, selected],
    );
    if (selected < LAST) select(selected + 1);
  }

  return (
    <View className="flex-1 bg-background" style={{ paddingTop: headerHeight }}>
      <View style={{ aspectRatio: 1.6, backgroundColor: '#dcdad6' }}>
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
        <View
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            height: 3,
            backgroundColor: 'rgba(28,25,23,0.12)',
          }}
        >
          <View
            className="bg-primary"
            style={{ width: `${stepProgress * 100}%`, height: '100%' }}
          />
        </View>
      </View>

      {lesson.status === 'error' ? (
        <View style={{ padding: 16, gap: 12 }}>
          <Text accessibilityRole="alert">{t('knots.error')}</Text>
          <Button onPress={onRetry} size="lg">
            <Text>{t('knots.retry')}</Text>
          </Button>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120 }}>
          <Text
            className="mb-4 text-sm text-muted-foreground"
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {t('knots.stepper.progress', {
              done: done.length,
              total: manifest.chapters.length,
            })}
          </Text>
          {manifest.chapters.map((item, index) => {
            const isActive = index === selected;
            const isDone = done.includes(index);
            return (
              <View key={item.key} style={{ flexDirection: 'row', gap: 14 }}>
                <View style={{ alignItems: 'center', width: 28 }}>
                  <View
                    className={
                      isDone
                        ? 'bg-primary'
                        : isActive
                          ? 'border-2 border-primary bg-background'
                          : 'border border-border bg-background'
                    }
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 14,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {isDone ? (
                      <Icon
                        as={CheckIcon}
                        size={16}
                        strokeWidth={3}
                        className="text-primary-foreground"
                      />
                    ) : (
                      <Text
                        className={
                          isActive
                            ? 'text-sm font-semibold'
                            : 'text-sm text-muted-foreground'
                        }
                      >
                        {index + 1}
                      </Text>
                    )}
                  </View>
                  {index < LAST && (
                    <View
                      className={isDone ? 'bg-primary' : 'bg-border'}
                      style={{ width: 2, flex: 1, minHeight: 16 }}
                    />
                  )}
                </View>
                <View style={{ flex: 1, paddingBottom: 20 }}>
                  <Pressable
                    onPress={() => select(index)}
                    disabled={!ready}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isActive }}
                    style={{ minHeight: 28, justifyContent: 'center' }}
                  >
                    <Text
                      className={
                        isActive
                          ? 'text-lg font-semibold'
                          : 'text-base text-muted-foreground'
                      }
                    >
                      {t(`knots.chapters.${item.key}.title`)}
                    </Text>
                  </Pressable>
                  {isActive && (
                    <View style={{ gap: 12, marginTop: 6 }}>
                      <Text className="text-base leading-6">
                        {t(`knots.chapters.${item.key}.body`)}
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <Button
                          variant="outline"
                          disabled={!ready}
                          onPress={() =>
                            isPlaying
                              ? lesson.pause()
                              : lesson.playChapter(selected)
                          }
                        >
                          <Icon
                            as={isPlaying ? PauseIcon : PlayIcon}
                            size={16}
                          />
                          <Text>
                            {t(
                              isPlaying ? 'knots.pause' : 'knots.stepper.watch',
                            )}
                          </Text>
                        </Button>
                        <Button
                          variant="outline"
                          disabled={!ready}
                          onPress={lesson.toggleSpeed}
                          accessibilityLabel={t('knots.speed')}
                        >
                          <Text>{lesson.playbackRate}×</Text>
                        </Button>
                      </View>
                      <Button size="lg" disabled={!ready} onPress={confirm}>
                        <Text>
                          {t(
                            index === LAST
                              ? 'knots.stepper.finish'
                              : 'knots.stepper.gotIt',
                          )}
                        </Text>
                      </Button>
                    </View>
                  )}
                </View>
              </View>
            );
          })}
          <Text className="text-sm text-muted-foreground">
            {t('knots.reviewNote')}
          </Text>
        </ScrollView>
      )}
    </View>
  );
}
