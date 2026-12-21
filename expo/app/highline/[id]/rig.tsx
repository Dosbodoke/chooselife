import { rigSetupKeyFactory, useRigSetup } from '@chooselife/ui';
import DateTimePicker from '@expo/ui/community/datetime-picker';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import i18next from 'i18next';
import {
  CalendarIcon,
  ClockIcon,
  InfoIcon,
  ZapIcon,
  type LucideIcon,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Controller, type SubmitHandler } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  View,
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import Animated, {
  FadeInDown,
  FadeInRight,
  FadeOut,
  FadeOutLeft,
  LinearTransition,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useUniwind } from 'uniwind';

import { useAuth } from '~/context/auth';
import {
  RigFormProvider,
  RigSchema,
  useRiggingForm,
  type WebbingSchemaWithPreffiled,
} from '~/context/rig-form';
import { useHighline } from '~/hooks/use-highline';
import { getWebbingName } from '~/hooks/use-webbings';
import { HighlineRigIllustration } from '~/lib/icons/highline-rig';
import { supabase } from '~/lib/supabase';
import { cn } from '~/lib/utils';
import { TablesInsert } from '~/utils/database.types';
import { requestReview } from '~/utils/request-review';

import SuccessAnimation from '~/components/animations/success-animation';
import { AnchorPhotoEditor } from '~/components/highline/anchor-photos/anchor-photo-editor';
import { OnboardHeader, OnboardNavigator } from '~/components/onboard';
import { Button } from '~/components/ui/button';
import { Card, CardContent } from '~/components/ui/card';
import { Icon } from '~/components/ui/icon';
import { Text } from '~/components/ui/text';
import { WebbingSetup } from '~/components/webbing-setup';

const DAMPING = 14;
export const _layoutAnimation = LinearTransition.springify().damping(DAMPING);
export const _exitingAnimation = FadeOut.springify().damping(DAMPING);
export const _enteringAnimation = FadeInDown.springify().damping(DAMPING);

// Extended form schema to include rig type
type RigType = 'plan' | 'immediate';

export default function Screen() {
  const { id: highlineID } = useLocalSearchParams<{ id: string }>();
  const { highline } = useHighline({ id: highlineID });
  if (!highline) return null;

  return (
    <RigFormProvider highlineLength={highline.length}>
      <HighlineSetup />
    </RigFormProvider>
  );
}

export const HighlineSetup: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { id: highlineID } = useLocalSearchParams<{ id: string }>();
  const { highline } = useHighline({ id: highlineID });
  if (!highline) return null;

  const router = useRouter();
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { session } = useAuth();
  const { form } = useRiggingForm();
  const {
    latestSetup,
    query: { isPending: setupIsPending },
  } = useRigSetup({
    highlineID,
  });

  const [step, setStep] = useState(() => {
    const isAlreadyPlanned =
      latestSetup &&
      latestSetup.is_rigged === false &&
      !latestSetup.unrigged_at;

    if (isAlreadyPlanned) return 2;

    return 0;
  });
  const [rigType, setRigType] = useState<RigType>('plan');

  const steps = useMemo(() => {
    const stepComponents = [
      <RigTypeSelection
        key="RigTypeSelection"
        rigType={rigType}
        onRigTypeChange={setRigType}
        isLoading={setupIsPending}
      />,
    ];

    // Only add DateForm step if planning (not immediate rigging)
    if (rigType === 'plan') {
      stepComponents.push(
        <DateForm
          key="DateForm"
          rigType={rigType}
          isLoading={setupIsPending}
        />,
      );
    }

    stepComponents.push(
      <WebbingSetupWithOptionalIndicator key="WebbingSetup" />,
    );

    return stepComponents;
  }, [rigType, setupIsPending]);

  const handleNextStep = async (newStep: number) => {
    // Move back
    if (newStep >= 0 && newStep < step) {
      setStep((prevStep) => prevStep - 1);
      return;
    }
    // Move forward
    if (step < steps.length - 1) {
      setStep((prevStep) => prevStep + 1);
    }
  };

  // ---------------------------
  // Hydrate the form with the saved data
  // ---------------------------
  React.useEffect(
    function hydrateForm() {
      // Rig is planned
      if (
        latestSetup &&
        latestSetup.is_rigged === false &&
        !latestSetup.unrigged_at
      ) {
        const main: WebbingSchemaWithPreffiled[] = latestSetup.rig_setup_webbing
          .filter((row) => row.webbing_type === 'main')
          .map((row) => ({
            length: row.length.toString(),
            leftLoop: row.left_loop,
            rightLoop: row.right_loop,
            webbingId: row.webbing_id ? row.webbing_id.toString() : undefined,
            tagName: getWebbingName(row.webbing_id),
          }));

        const backup: WebbingSchemaWithPreffiled[] =
          latestSetup.rig_setup_webbing
            .filter((row) => row.webbing_type === 'backup')
            .map((row) => ({
              length: row.length.toString(),
              leftLoop: row.left_loop,
              rightLoop: row.right_loop,
              webbingId: row.webbing_id ? row.webbing_id.toString() : undefined,
              tagName: getWebbingName(row.webbing_id),
            }));

        // Reset the form with the saved values.
        form.reset({
          rigDate: new Date(latestSetup.rig_date),
          webbing: { main, backup },
        });

        // Set rig type based on existing setup
        const isToday =
          new Date(latestSetup.rig_date).toDateString() ===
          new Date().toDateString();
        setRigType(isToday ? 'immediate' : 'plan');
      }
    },
    [latestSetup],
  );

  const mutation = useMutation({
    mutationFn: async (data: RigSchema & { rigType: RigType }) => {
      let setupID: number;
      let riggers: string[];
      const isRiggingNow = data.rigType === 'immediate';

      // Check if highline has a planned rig setup
      if (latestSetup && !latestSetup.is_rigged && !latestSetup.unrigged_at) {
        setupID = latestSetup.id;

        // Delete existing webbing rows associated with this rig setup.
        const { error: deleteError } = await supabase
          .from('rig_setup_webbing')
          .delete()
          .eq('setup_id', setupID);

        if (deleteError) {
          throw new Error(deleteError.message);
        }

        const { data: rigSetupData, error: rigSetupError } = await supabase
          .from('rig_setup')
          .update({
            rig_date: data.rigDate.toISOString(),
            is_rigged: isRiggingNow,
          })
          .eq('id', setupID)
          .select()
          .single();

        if (rigSetupError || !rigSetupData) {
          throw new Error(
            rigSetupError?.message || 'Failed to update rig setup',
          );
        }
        riggers = rigSetupData.riggers;
      } else {
        const { data: rigSetupData, error: rigSetupError } = await supabase
          .from('rig_setup')
          .insert({
            highline_id: highlineID,
            is_rigged: isRiggingNow,
            rig_date: data.rigDate.toISOString(),
            // The database only accepts the signed-in user as first rigger.
            riggers: session?.user.id ? [session.user.id] : [],
            unrigged_at: null,
          })
          .select()
          .single();

        if (rigSetupError || !rigSetupData) {
          throw new Error(
            rigSetupError?.message || 'Failed to insert rig setup',
          );
        }

        setupID = rigSetupData.id;
        riggers = rigSetupData.riggers;
      }

      // Prepare webbing rows for insertion into `rig_setup_webbing`
      const webbingRows: TablesInsert<'rig_setup_webbing'>[] = [];

      // Process the "main" webbing items
      data.webbing.main.forEach((item) => {
        webbingRows.push({
          left_loop: item.leftLoop,
          length: Number(item.length),
          right_loop: item.rightLoop,
          setup_id: setupID,
          webbing_id: item.webbingId ? Number(item.webbingId) : null,
          webbing_type: 'main',
        });
      });

      // Process the "backup" webbing items
      data.webbing.backup.forEach((item) => {
        webbingRows.push({
          left_loop: item.leftLoop,
          length: Number(item.length),
          right_loop: item.rightLoop,
          setup_id: setupID,
          webbing_id: item.webbingId ? Number(item.webbingId) : null,
          webbing_type: 'backup',
        });
      });

      // Insert the new webbing rows for the current setup
      const { data: webbingData, error: webbingError } = await supabase
        .from('rig_setup_webbing')
        .insert(webbingRows)
        .select();

      if (webbingError) {
        throw new Error(webbingError.message);
      }

      return {
        setupID,
        webbings: webbingData,
        isRigged: isRiggingNow,
        rigDate: data.rigDate.toISOString(),
        riggers,
      };
    },
    onSuccess: async () => {
      queryClient.invalidateQueries({
        queryKey: rigSetupKeyFactory.all({ highlineID }),
      });
      await requestReview();
    },
    onError: (error) => {
      console.error('Error saving rig setup:', error);
    },
  });

  // Implement handleSave to call the mutation.
  const handleSave: SubmitHandler<RigSchema> = async (data) => {
    await mutation.mutateAsync({ ...data, rigType });
  };

  if (mutation.isSuccess && mutation.data.isRigged) {
    // The rig is saved; anchor photos are optional and saved separately, so
    // a failed photo never undoes the rig and can be retried here or later
    // from the rig history.
    return (
      <ScrollView
        contentContainerClassName="gap-6 px-6"
        contentContainerStyle={{
          paddingTop: insets.top + 24,
          paddingBottom: insets.bottom + 24,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="items-center gap-2">
          <Text variant="h1" className="text-center">
            {t('app.highline.rig.success.rigged.title')}
          </Text>
          <Text className="text-center text-xl">
            {t('app.highline.rig.success.rigged.subtitle')}
          </Text>
        </View>
        <View className="h-32 items-center justify-center">
          <SuccessAnimation />
        </View>
        <Text className="text-center">
          {t('app.highline.rig.success.rigged.message')}
        </Text>
        <Card>
          <CardContent className="gap-4 p-4">
            <View className="gap-1">
              <Text className="text-lg font-semibold">
                {t('app.highline.rig.success.anchors.title')}
              </Text>
              <Text variant="muted">
                {t('app.highline.rig.success.anchors.description')}
              </Text>
            </View>
            <AnchorPhotoEditor
              highlineID={highline.id}
              setup={{
                id: mutation.data.setupID,
                rig_date: mutation.data.rigDate,
                riggers: mutation.data.riggers,
                is_rigged: true,
                unrigged_at: null,
              }}
            />
          </CardContent>
        </Card>
        <Link
          href={{
            pathname: '/highline/[id]',
            params: { id: highline.id },
          }}
          replace
          asChild
        >
          <Button>
            <Text>{t('app.highline.rig.success.button')}</Text>
          </Button>
        </Link>
      </ScrollView>
    );
  }

  if (mutation.isSuccess) {
    const isRigged = mutation.data?.isRigged;
    return (
      <View className="h-full items-center justify-center gap-8">
        <View>
          <Text variant="h1" className="text-center">
            {isRigged
              ? t('app.highline.rig.success.rigged.title')
              : t('app.highline.rig.success.planned.title')}
          </Text>
          <Text className="text-3xl text-center">
            {isRigged
              ? t('app.highline.rig.success.rigged.subtitle')
              : t('app.highline.rig.success.planned.subtitle')}
          </Text>
        </View>
        <View className="h-52 items-center justify-center">
          <SuccessAnimation />
        </View>
        <Text className="text-center w-3/4">
          {isRigged
            ? t('app.highline.rig.success.rigged.message')
            : t('app.highline.rig.success.planned.message', {
                date: form.getValues('rigDate').toLocaleDateString('pt-BR'),
              })}
        </Text>
        <Link
          href={{
            pathname: '/highline/[id]',
            params: { id: highline.id },
          }}
          replace
          asChild
        >
          <Button>
            <Text>{t('app.highline.rig.success.button')}</Text>
          </Button>
        </Link>
      </View>
    );
  }

  return (
    <KeyboardAwareScrollView
      contentContainerClassName="flex-grow px-6 gap-4"
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        paddingTop: insets.top,
        paddingBottom: Platform.OS === 'ios' ? 24 + insets.bottom : 0,
      }}
    >
      <OnboardHeader
        total={steps.length}
        selectedIndex={step}
        onBack={step > 0 ? () => handleNextStep(step - 1) : undefined}
      />
      <Animated.View
        className="gap-4 items-center"
        entering={FadeInRight}
        exiting={FadeOutLeft}
      >
        {steps[step]}
      </Animated.View>
      <View className="grow" />
      <View className="gap-4 pb-8">
        <OnboardNavigator
          total={steps.length}
          selectedIndex={step}
          onIndexChange={handleNextStep}
          onFinish={form.handleSubmit(handleSave)}
          finishLabel={
            rigType === 'immediate'
              ? t('app.highline.rig.navigator.rigNow')
              : t('app.highline.rig.navigator.planRig')
          }
          goBack={router.back}
          isLoading={mutation.isPending || setupIsPending}
          showBack={false}
        />
      </View>
    </KeyboardAwareScrollView>
  );
};

const RigTypeSelection: React.FC<{
  rigType: RigType;
  onRigTypeChange: (type: RigType) => void;
  isLoading?: boolean;
}> = ({ rigType, onRigTypeChange, isLoading }) => {
  const { t } = useTranslation();
  const { theme } = useUniwind();
  const colorScheme = theme as 'light' | 'dark';

  if (isLoading) {
    return <ActivityIndicator size="large" />;
  }

  return (
    <>
      <View className="w-full" style={{ aspectRatio: 400 / 199 }}>
        <HighlineRigIllustration mode={colorScheme} width="100%" height="100%" />
      </View>

      <View className="w-full">
        <Text variant="h3" className="text-left mb-2">
          {t('app.highline.rig.typeSelection.title')}
        </Text>
        <Text variant="muted" className="text-left">
          {t('app.highline.rig.typeSelection.description')}
        </Text>
      </View>

      <View className="w-full gap-3">
        <RigTypeOption
          type="immediate"
          isSelected={rigType === 'immediate'}
          onSelect={() => onRigTypeChange('immediate')}
          icon={ZapIcon}
          title={t('app.highline.rig.typeSelection.immediate.title')}
          description={t(
            'app.highline.rig.typeSelection.immediate.description',
          )}
        />

        <RigTypeOption
          type="plan"
          isSelected={rigType === 'plan'}
          onSelect={() => onRigTypeChange('plan')}
          icon={CalendarIcon}
          title={t('app.highline.rig.typeSelection.plan.title')}
          description={t('app.highline.rig.typeSelection.plan.description')}
        />
      </View>
    </>
  );
};

const RigTypeOption: React.FC<{
  type: RigType;
  isSelected: boolean;
  onSelect: () => void;
  icon: LucideIcon;
  title: string;
  description: string;
}> = ({ isSelected, onSelect, icon, title, description }) => (
  <Pressable
    onPress={onSelect}
    style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
  >
    <Card
      className={cn(
        'border-2 transition-colors',
        isSelected ? 'border-primary bg-primary/5' : 'border-border bg-card',
      )}
    >
      <CardContent className="p-4">
        <View className="flex-row items-center gap-3">
          <View
            className={cn(
              'p-2 rounded-full',
              isSelected ? 'bg-primary/20' : 'bg-muted',
            )}
          >
            <Icon
              as={icon}
              className={cn(
                'size-5',
                isSelected ? 'text-primary' : 'text-muted-foreground',
              )}
            />
          </View>
          <View className="flex-1">
            <Text className="font-semibold text-base mb-1">{title}</Text>
            <Text className="text-muted-foreground text-sm">{description}</Text>
          </View>
        </View>
      </CardContent>
    </Card>
  </Pressable>
);

const DateForm: React.FC<{
  rigType: RigType;
  isLoading?: boolean;
}> = ({ rigType, isLoading }) => {
  const { t } = useTranslation();
  const { form } = useRiggingForm();
  const { theme } = useUniwind();
  const colorScheme = theme as 'light' | 'dark';

  return (
    <>
      <View className="w-full" style={{ aspectRatio: 400 / 199 }}>
        <HighlineRigIllustration mode={colorScheme} width="100%" height="100%" />
      </View>

      {isLoading ? (
        <ActivityIndicator size="large" />
      ) : (
        <>
          <View className="w-full">
            <Text variant="h3" className="text-left">
              {rigType === 'immediate'
                ? t('app.highline.rig.dateForm.immediate.title')
                : t('app.highline.rig.dateForm.plan.title')}
            </Text>
            <Text variant="muted" className="text-left">
              {rigType === 'immediate'
                ? t('app.highline.rig.dateForm.immediate.description')
                : t('app.highline.rig.dateForm.plan.description')}
            </Text>
          </View>

          {rigType === 'plan' && (
            <Controller
              control={form.control}
              name="rigDate"
              render={({ field: { value, onChange } }) => (
                <DateTimePicker
                  style={{ width: '100%' }}
                  mode="date"
                  locale={i18next.language}
                  display="inline"
                  presentation="inline"
                  value={value}
                  minimumDate={new Date()}
                  timeZoneName="UTC"
                  themeVariant={colorScheme}
                  onValueChange={(_event, selectedDate) =>
                    onChange(selectedDate)
                  }
                />
              )}
            />
          )}

          {rigType === 'immediate' && (
            <View className="items-center gap-4">
              <View className="flex-row items-center gap-2 p-4 bg-green-50 dark:bg-green-950 rounded-lg border border-green-200 dark:border-green-800">
                <Icon as={ClockIcon} className="text-green-600 size-5" />
                <Text className="text-green-700 dark:text-green-300 font-medium">
                  {t('app.highline.rig.dateForm.immediate.currentTime', {
                    time: new Date().toLocaleTimeString('pt-BR', {
                      hour: '2-digit',
                      minute: '2-digit',
                    }),
                    date: new Date().toLocaleDateString('pt-BR'),
                  })}
                </Text>
              </View>
            </View>
          )}
        </>
      )}
    </>
  );
};

const WebbingSetupWithOptionalIndicator: React.FC = () => {
  const { t } = useTranslation();

  return (
    <View className="gap-4 w-full">
      <View className="bg-blue-50 dark:bg-blue-950 p-4 rounded-lg border border-blue-200 dark:border-blue-800">
        <View className="flex-row items-center gap-2 mb-2">
          <Icon as={InfoIcon} className="text-blue-600 size-5" />
          <Text className="text-blue-700 dark:text-blue-300 font-semibold">
            {t('app.highline.rig.optional.title')}
          </Text>
        </View>
        <Text className="text-blue-600 dark:text-blue-400 text-sm">
          {t('app.highline.rig.optional.description')}
        </Text>
      </View>
      <WebbingSetup />
    </View>
  );
};
