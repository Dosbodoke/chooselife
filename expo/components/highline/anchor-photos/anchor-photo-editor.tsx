import {
  ANCHOR_PHOTO_LIMITS,
  ANCHOR_SIDES,
  anchorPhotoKeyFactory,
  eventAnchorSlots,
  useAnchorPhotos,
  type AnchorReference,
  type AnchorSide,
  type AnchorSlot,
} from '@chooselife/ui';
import { useQueryClient } from '@tanstack/react-query';
import { PHOTO_SPECS } from '~/features/photos/pick-photo';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { ImageIcon, InfoIcon } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { useAuth } from '~/context/auth';
import { supabase } from '~/lib/supabase';

import { PhotoTile } from '~/components/photo-picker';
import { Button } from '~/components/ui/button';
import { Icon } from '~/components/ui/icon';
import { Input } from '~/components/ui/input';
import { Skeleton } from '~/components/ui/skeleton';
import { Text } from '~/components/ui/text';

import type { RigSetup } from '../rig-setup-utils';
import { anchorPhotoUri, useAnchorSourceLabel } from './shared';
import { useAnchorPhotoSlot } from './use-anchor-photo-slot';

const translationKey = 'components.highline.anchors';

type EventSetup = Pick<
  RigSetup,
  'id' | 'rig_date' | 'riggers' | 'is_rigged' | 'unrigged_at'
>;

/**
 * Anchor A and B photos of one rig event. Its listed riggers can add,
 * replace or remove them; everyone else sees them read-only. A slot without
 * its own photo shows the latest earlier one, labeled with that rig's date.
 */
export function AnchorPhotoEditor({
  highlineID,
  setup,
  onBeforeNavigate,
}: {
  highlineID: string;
  setup: EventSetup;
  /** Clears whatever sits over the screen before the viewer opens. */
  onBeforeNavigate?: () => void;
}) {
  const { t } = useTranslation();
  const { session } = useAuth();
  const { query } = useAnchorPhotos({ highlineID });
  const userID = session?.user.id;
  const isRigger = !!userID && setup.riggers.includes(userID);
  const confirmed = setup.is_rigged || !!setup.unrigged_at;

  if (!confirmed) {
    return <Notice text={t(`${translationKey}.plannedHint`)} />;
  }

  const slots = query.data ? eventAnchorSlots(query.data, setup) : null;

  return (
    <View className="gap-4">
      {ANCHOR_SIDES.map((anchor) =>
        slots ? (
          <AnchorSlotRow
            key={anchor}
            highlineID={highlineID}
            setupID={setup.id}
            anchor={anchor}
            slot={slots[anchor]}
            editable={isRigger}
            onBeforeNavigate={onBeforeNavigate}
          />
        ) : (
          <View key={anchor} className="flex-row gap-3">
            <Skeleton className="h-24 w-20 rounded-xl" />
            <View className="flex-1 gap-2 pt-1">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-3 w-40" />
            </View>
          </View>
        ),
      )}
      {session && !isRigger ? (
        <Notice text={t(`${translationKey}.riggersOnly`)} />
      ) : null}
      <Text className="text-xs text-muted-foreground">
        {t(`${translationKey}.disclaimer`)}
      </Text>
    </View>
  );
}

function AnchorSlotRow({
  highlineID,
  setupID,
  anchor,
  slot,
  editable,
  onBeforeNavigate,
}: {
  highlineID: string;
  setupID: number;
  anchor: AnchorSide;
  slot: AnchorSlot;
  editable: boolean;
  onBeforeNavigate?: () => void;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const sourceLabel = useAnchorSourceLabel();
  const photoSlot = useAnchorPhotoSlot({ highlineID, setupID, anchor });
  const name = t(`${translationKey}.anchor.${anchor}`);

  const own = slot.kind === 'own' ? slot.photo : null;
  const suggestion = slot.kind === 'suggestion' ? slot.photo : null;
  const shown = own ?? suggestion;

  const view = (photo: AnchorReference) => {
    onBeforeNavigate?.();
    router.push({
      pathname: '/highline/[id]/photo',
      params: { id: highlineID, setup: String(photo.setupID), anchor },
    });
  };

  const confirmRemove = () =>
    Alert.alert(
      t(`${translationKey}.remove.title`, { anchor: name }),
      t(`${translationKey}.remove.message`),
      [
        { text: t(`${translationKey}.remove.cancel`), style: 'cancel' },
        {
          text: t(`${translationKey}.remove.confirm`),
          style: 'destructive',
          onPress: photoSlot.remove,
        },
      ],
    );

  const description =
    slot.kind === 'own'
      ? sourceLabel(slot.photo)
      : slot.kind === 'suggestion'
        ? t(`${translationKey}.suggestion`, { source: sourceLabel(slot.photo) })
        : t(`${translationKey}.${slot.kind}`);

  return (
    <View className="flex-row gap-3">
      {editable ? (
        <PhotoTile
          spec={PHOTO_SPECS.anchor}
          value={
            photoSlot.local
              ? { uri: photoSlot.local.uri }
              : own
                ? { uri: anchorPhotoUri(own.objectID, 'preview') }
                : null
          }
          fallbackUri={
            suggestion
              ? anchorPhotoUri(suggestion.objectID, 'preview')
              : undefined
          }
          onChange={(photo) =>
            photo
              ? photoSlot.choose(photo)
              : photoSlot.local
                ? photoSlot.discard()
                : confirmRemove()
          }
          transfer={photoSlot.transfer}
          onRetry={photoSlot.retry}
          disabled={photoSlot.removing}
          name={name}
        />
      ) : (
        <ReadOnlyThumbnail
          photo={shown}
          dimmed={!own}
          label={name}
          onPress={shown ? () => view(shown) : undefined}
        />
      )}

      <View className="flex-1 gap-1 pt-0.5">
        <View className="flex-row items-center justify-between gap-2">
          <Text className="font-semibold text-foreground">{name}</Text>
          {shown && editable ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => view(shown)}
              hitSlop={8}
            >
              <Text className="text-sm font-medium text-primary">
                {t(`${translationKey}.view`)}
              </Text>
            </Pressable>
          ) : null}
        </View>
        <Text className="text-sm text-muted-foreground">{description}</Text>
        {own ? (
          <AnchorNote
            highlineID={highlineID}
            setupID={setupID}
            anchor={anchor}
            note={own.note}
            editable={editable}
          />
        ) : null}
        {photoSlot.removeError ? (
          <Text className="text-sm text-destructive">
            {photoSlot.removeError}
          </Text>
        ) : null}
        {photoSlot.transfer.state === 'failed' ? (
          <Text className="text-sm text-destructive">
            {photoSlot.transfer.message}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

function ReadOnlyThumbnail({
  photo,
  dimmed,
  label,
  onPress,
}: {
  photo: AnchorReference | null;
  dimmed: boolean;
  label: string;
  onPress?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole={photo ? 'imagebutton' : undefined}
      accessibilityLabel={
        photo ? t(`${translationKey}.a11y.view`, { anchor: label }) : label
      }
      disabled={!onPress}
      onPress={onPress}
      className="h-24 w-20 items-center justify-center overflow-hidden rounded-xl border border-border bg-muted active:opacity-80"
    >
      {photo ? (
        <Image
          source={{ uri: anchorPhotoUri(photo.objectID, 'preview') }}
          contentFit="cover"
          transition={{ duration: 200, effect: 'cross-dissolve' }}
          style={[StyleSheet.absoluteFill, dimmed ? { opacity: 0.7 } : null]}
        />
      ) : (
        <Icon as={ImageIcon} className="size-5 text-muted-foreground" />
      )}
    </Pressable>
  );
}

function AnchorNote({
  highlineID,
  setupID,
  anchor,
  note,
  editable,
}: {
  highlineID: string;
  setupID: number;
  anchor: AnchorSide;
  note: string | null;
  editable: boolean;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setSaving(true);
    setError(null);
    const { error: rpcError } = await supabase.rpc('set_anchor_photo_note', {
      p_setup_id: setupID,
      p_anchor: anchor,
      p_note: draft ?? '',
    });
    setSaving(false);
    if (rpcError) {
      setError(
        t(`${translationKey}.errors.${rpcError.message}`, {
          defaultValue: t(`${translationKey}.errors.unknown`),
        }),
      );
      return;
    }
    setDraft(null);
    await queryClient.invalidateQueries({
      queryKey: anchorPhotoKeyFactory.all({ highlineID }),
    });
  };

  if (draft !== null) {
    return (
      <View className="gap-2 pt-1">
        <Input
          value={draft}
          onChangeText={setDraft}
          maxLength={ANCHOR_PHOTO_LIMITS.maxNoteLength}
          placeholder={t(`${translationKey}.note.placeholder`)}
          autoFocus
          editable={!saving}
        />
        {error ? (
          <Text className="text-sm text-destructive">{error}</Text>
        ) : null}
        <View className="flex-row gap-2">
          <Button size="sm" onPress={() => void save()} disabled={saving}>
            <Text>{t(`${translationKey}.note.save`)}</Text>
          </Button>
          <Button
            size="sm"
            variant="outline"
            onPress={() => setDraft(null)}
            disabled={saving}
          >
            <Text>{t(`${translationKey}.note.cancel`)}</Text>
          </Button>
        </View>
      </View>
    );
  }

  return (
    <View className="gap-1">
      {note ? <Text className="text-sm text-foreground">{note}</Text> : null}
      {editable ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => setDraft(note ?? '')}
          hitSlop={8}
          className="self-start"
        >
          <Text className="text-sm font-medium text-primary">
            {t(`${translationKey}.note.${note ? 'edit' : 'add'}`)}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function Notice({ text }: { text: string }) {
  return (
    <View className="flex-row gap-2 rounded-xl bg-muted p-3">
      <Icon as={InfoIcon} className="mt-0.5 size-4 text-muted-foreground" />
      <Text className="flex-1 text-sm text-muted-foreground">{text}</Text>
    </View>
  );
}
