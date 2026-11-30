import { useLessonPlayer } from '~/features/knots/use-lesson-player';
import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { PrototypeSwitcher } from '~/components/prototype-switcher';

// PROTOTYPE: three tutorial layouts on /knots/figure-eight, switchable via `?variant=`.
// Fold the winner in and move the rest to a throwaway branch (see prototype skill).
import { StackedLesson } from './prototype/variant-stacked';
import { StepperLesson } from './prototype/variant-stepper';
import { StoriesLesson } from './prototype/variant-stories';

const VARIANTS = [
  { key: 'A', name: 'Stacked', Component: StackedLesson, header: true },
  { key: 'B', name: 'Stories', Component: StoriesLesson, header: false },
  { key: 'C', name: 'Stepper', Component: StepperLesson, header: true },
] as const;

export function FigureEightLesson() {
  const { t } = useTranslation();
  const { variant } = useLocalSearchParams<{ variant?: string }>();
  const [attempt, setAttempt] = useState(0);
  const current = VARIANTS.find((item) => item.key === variant) ?? VARIANTS[0];
  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen
        options={{ title: t('knots.title'), headerShown: current.header }}
      />
      {/* Remount per variant so each one starts from a fresh player. */}
      <LessonHost
        key={`${current.key}-${attempt}`}
        Component={current.Component}
        onRetry={() => setAttempt((value) => value + 1)}
      />
      <PrototypeSwitcher
        variants={VARIANTS.map(({ key, name }) => ({ key, name }))}
        current={current.key}
      />
    </View>
  );
}

function LessonHost({
  Component,
  onRetry,
}: {
  Component: (typeof VARIANTS)[number]['Component'];
  onRetry: () => void;
}) {
  const lesson = useLessonPlayer();
  return <Component lesson={lesson} onRetry={onRetry} />;
}
