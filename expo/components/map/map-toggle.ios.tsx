import { Button, Host, HStack, Image, Text } from '@expo/ui/swift-ui';
import {
  buttonStyle,
  font,
  foregroundStyle,
  frame,
} from '@expo/ui/swift-ui/modifiers';
import { isLiquidGlassAvailable } from 'expo-glass-effect';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { MapToggle as BaseMapToggle } from './map-toggle-button';

interface MapToggleProps {
  onPress: () => void;
}

const isGlassAvailable = isLiquidGlassAvailable();
const BUTTON_MODIFIERS = [buttonStyle('glass')];
const HSTACK_MODIFIERS = [frame({ minHeight: 32, minWidth: 96 })];
const TEXT_MODIFIERS = [foregroundStyle('white'), font({ weight: 'medium' })];
const IMAGE_MODIFIERS = [frame({ width: 24, height: 24 })];

export const MapToggle: React.FC<MapToggleProps> = React.memo(({ onPress }) => {
  const { t } = useTranslation();

  if (!isGlassAvailable) {
    return <BaseMapToggle onPress={onPress} />;
  }

  return (
    <View className="absolute bottom-20 w-full items-center">
      <Host matchContents>
        <Button onPress={onPress} role="default" modifiers={BUTTON_MODIFIERS}>
          <HStack alignment="center" spacing={8} modifiers={HSTACK_MODIFIERS}>
            <Text modifiers={TEXT_MODIFIERS}>
              {t('components.map.bottom-sheet.map')}
            </Text>
            <Image
              systemName="map"
              size={18}
              color="white"
              modifiers={IMAGE_MODIFIERS}
            />
          </HStack>
        </Button>
      </Host>
    </View>
  );
});

MapToggle.displayName = 'MapToggle';
