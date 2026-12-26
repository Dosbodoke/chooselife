import { RigStatuses } from '@chooselife/ui';
import BottomSheet, {
  useBottomSheetScrollableCreator,
} from '@gorhom/bottom-sheet';
import { LegendList } from '@legendapp/list/react-native';
import { synchronousScroll } from '@legendapp/list-synchronous-scroll';
import { useMapStore } from '~/store/map-store';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import type { Position } from 'geojson';
import React, {
  useCallback,
  useDeferredValue,
  useLayoutEffect,
  useMemo,
  useRef,
} from 'react';
import { useTranslation } from 'react-i18next';
import { useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useShallow } from 'zustand/react/shallow';

import {
  useHighline,
  useToggleFavoriteMutation,
  type Highline,
  type ToggleFavoriteVariables,
} from '~/hooks/use-highline';

import { useFloatingTabBarHeight } from '~/components/floating-tab-bar';

import { HighlineCard } from '../highline/highline-card';
import ExploreHeader from './explore-header';
import { MapToggle } from './map-toggle';
import {
  approximateDistanceScore,
  formatDistanceFromUser,
  getHighlineBrowseCoordinate,
  haversineDistance,
} from './utils';

// HighlineCard is h-48 (192dp) plus its own mb-3 (12dp) gap. Every row is
// wrapped in a View pinned to this exact height so what LegendList measures
// always equals what `getFixedItemSize` promises - if the two ever disagree the
// list re-measures each row forever and the positions it scrolls to drift away
// from where the rows actually are, leaving cards past the end of the scroll.
const LISTING_ITEM_HEIGHT = 204;

// Keep the final card above the floating map control (80dp above the tab bar).
// Rendered as a trailing spacer row rather than contentContainerStyle.paddingBottom:
// gorhom's useBottomSheetContentContainerStyle spreads Legend List's 3-element
// contentContainerStyle into 2-arg StyleSheet.compose (dropping Legend List's
// paddingBottom reset), and rendering the clearance as a real fixed-size row
// ensures native synchronous-scroll coverage reaches past the final card on
// both iOS and Android.
const LISTINGS_BOTTOM_PADDING = 144;

const BOTTOM_SPACER_KEY = '__listings-bottom-spacer__';

const SHEET_RADIUS = 24;

// Stable identities: LegendList caches layout per key, and BottomSheetScrollView
// is memoized, so re-created prop objects would throw both away on each render.
const listingItemStyle = { height: LISTING_ITEM_HEIGHT } as const;
const listContentContainerStyle = { paddingHorizontal: 16 } as const;

// Keep shadow on the leaf background surface (no children, no overflow:hidden)
// rather than on BottomSheet's clipping body so Core Animation never allocates
// an offscreen render pass across the full sheet on every drag/spring frame.
const SHEET_BACKGROUND_STYLE = {
  borderTopLeftRadius: SHEET_RADIUS,
  borderTopRightRadius: SHEET_RADIUS,
  boxShadow: '1px 1px 4px rgba(0, 0, 0, 0.3)',
} as const;

type NearbyHighlineItem = {
  type: 'highline';
  highline: Highline;
  distanceLabel: string | null;
  statusLabel: string;
};

type ListingSpacerItem = {
  type: 'spacer';
  height: number;
};

type ListingRow = NearbyHighlineItem | ListingSpacerItem;

const keyExtractor = (item: ListingRow) =>
  item.type === 'spacer' ? BOTTOM_SPACER_KEY : item.highline.id;

const getListingItemType = (item: ListingRow) => item.type;

const getListingItemSize = (item: ListingRow) =>
  item.type === 'spacer' ? item.height : LISTING_ITEM_HEIGHT;

const itemsAreEqual = (prev: ListingRow, next: ListingRow) => {
  if (prev.type !== next.type) return false;
  if (prev.type === 'spacer' && next.type === 'spacer') {
    return prev.height === next.height;
  }
  if (prev.type === 'highline' && next.type === 'highline') {
    return (
      prev.highline === next.highline &&
      prev.distanceLabel === next.distanceLabel &&
      prev.statusLabel === next.statusLabel
    );
  }
  return false;
};

const ListingBottomSpacer: React.FC<{ height: number }> = React.memo(
  ({ height }) => (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ height }}
    />
  ),
);
ListingBottomSpacer.displayName = 'ListingBottomSpacer';

const ListingsBottomSheet: React.FC<{ onHighlineOpen?: () => void }> =
  React.memo(({ onHighlineOpen }) => {
    const router = useRouter();
    const { i18n, t } = useTranslation();
    const { width: windowWidth, height: windowHeight } = useWindowDimensions();
    const { top } = useSafeAreaInsets();
    // The tab bar floats over the bottom of the sheet, so the collapsed sheet,
    // the end of the list and the "Map" toggle all sit above it.
    const tabBarHeight = useFloatingTabBarHeight();
    const bottomSheetHandlerHeight = useMapStore(
      (state) => state.bottomSheetHandlerHeight,
    );
    const searchQuery = useMapStore((state) => state.searchQuery);
    const activeCategory = useMapStore((state) => state.activeCategory);
    const userLocation = useMapStore((state) => state.userLocation);

    // The user's own position wins whenever we have it, and only then does the
    // map centre matter. Selecting the resolved origin under `useShallow` means
    // that once we have a fix, panning the map stops re-rendering this sheet and
    // re-sorting every highline behind it.
    const sortOrigin = useMapStore(
      useShallow(
        (state): Position =>
          state.userLocation
            ? [state.userLocation.longitude, state.userLocation.latitude]
            : state.camera.center,
      ),
    );

    const bottomSheetRef = useRef<BottomSheet>(null);
    const BottomSheetScrollView = useBottomSheetScrollableCreator();
    const deferredSortOrigin = useDeferredValue(sortOrigin);

    const { mutateAsync: toggleFavorite, isPending: isToggleFavoritePending } =
      useToggleFavoriteMutation();
    const isTogglePendingRef = useRef(isToggleFavoritePending);
    useLayoutEffect(() => {
      isTogglePendingRef.current = isToggleFavoritePending;
    }, [isToggleFavoritePending]);

    const handleToggleFavorite = useCallback(
      (variables: ToggleFavoriteVariables) => {
        if (isTogglePendingRef.current) return;
        toggleFavorite(variables).catch((e) => {
          console.error('Failed to toggle favorite status:', e);
        });
      },
      [toggleFavorite],
    );

    const handleOpenHighline = useCallback(
      (id: string) => {
        onHighlineOpen?.();
        router.push(`/highline/${id}`);
      },
      [onHighlineOpen, router],
    );

    const { highlines } = useHighline({
      searchTerm: searchQuery,
      category: activeCategory,
    });

    const locale = i18n.resolvedLanguage ?? i18n.language;

    const statusLabels = useMemo<Record<RigStatuses, string>>(
      () => ({
        planned: t('components.map.explore-header.categories.planned'),
        rigged: t('components.map.explore-header.categories.rigged'),
        unrigged: t('components.map.explore-header.categories.unrigged'),
      }),
      [t],
    );

    const highlinesWithBrowseCoordinate = useMemo(() => {
      return highlines.map((highline) => ({
        highline,
        browseCoordinate: getHighlineBrowseCoordinate({
          anchorALat: highline.anchor_a_lat,
          anchorALong: highline.anchor_a_long,
          anchorBLat: highline.anchor_b_lat,
          anchorBLong: highline.anchor_b_long,
        }),
      }));
    }, [highlines]);

    const nearbyHighlines = useMemo<NearbyHighlineItem[]>(() => {
      const [originLongitude, originLatitude] = deferredSortOrigin;

      if (
        !Number.isFinite(originLongitude) ||
        !Number.isFinite(originLatitude)
      ) {
        return highlines.map((highline) => ({
          type: 'highline' as const,
          highline,
          distanceLabel: null,
          statusLabel: statusLabels[highline.status as RigStatuses] ?? '',
        }));
      }

      const scoredHighlines = highlinesWithBrowseCoordinate.map(
        ({ highline, browseCoordinate }, index) => {
          const distanceFromUserMeters =
            userLocation && browseCoordinate
              ? haversineDistance(
                  userLocation.latitude,
                  userLocation.longitude,
                  browseCoordinate[1],
                  browseCoordinate[0],
                )
              : null;

          return {
            highline,
            index,
            distanceLabel:
              distanceFromUserMeters !== null
                ? t('components.highline.card.distanceFromYou', {
                    distance: formatDistanceFromUser(
                      distanceFromUserMeters,
                      locale,
                    ),
                  })
                : null,
            statusLabel: statusLabels[highline.status as RigStatuses] ?? '',
            distanceScore: browseCoordinate
              ? approximateDistanceScore(
                  originLatitude,
                  originLongitude,
                  browseCoordinate[1],
                  browseCoordinate[0],
                )
              : Number.POSITIVE_INFINITY,
          };
        },
      );

      scoredHighlines.sort((left, right) => {
        if (left.distanceScore === right.distanceScore) {
          return left.index - right.index;
        }

        return left.distanceScore - right.distanceScore;
      });

      return scoredHighlines.map(({ highline, distanceLabel, statusLabel }) => ({
        type: 'highline' as const,
        highline,
        distanceLabel,
        statusLabel,
      }));
    }, [
      deferredSortOrigin,
      highlines,
      highlinesWithBrowseCoordinate,
      locale,
      statusLabels,
      t,
      userLocation,
    ]);

    const snapPoints = useMemo(() => {
      return [
        bottomSheetHandlerHeight
          ? bottomSheetHandlerHeight + tabBarHeight
          : '35%',
        '100%',
      ];
    }, [bottomSheetHandlerHeight, tabBarHeight]);

    // gorhom sizes BottomSheetContent through a Reanimated animated style, so its
    // height never reaches Yoga during layout: `flex: 1` inside it resolves against
    // an auto-height parent and the scrollable grows to fit its own content. That
    // makes LegendList measure the whole content as its viewport, so it believes
    // every row is on screen and there is nothing left to scroll to. The sheet
    // container is inset by `top` and the handle sits above the content, so this is
    // the height the content area actually gets.
    const listHeight = Math.max(
      windowHeight - top - bottomSheetHandlerHeight,
      1,
    );
    const listStyle = useMemo(() => ({ height: listHeight }), [listHeight]);
    const estimatedListSize = useMemo(
      () => ({ width: windowWidth, height: listHeight }),
      [listHeight, windowWidth],
    );
    const bottomSpacerHeight = LISTINGS_BOTTOM_PADDING + tabBarHeight;
    const listData = useMemo<ListingRow[]>(() => {
      if (nearbyHighlines.length === 0) return [];
      return [
        ...nearbyHighlines,
        { type: 'spacer', height: bottomSpacerHeight },
      ];
    }, [bottomSpacerHeight, nearbyHighlines]);

    const containerStyle = useMemo(() => ({ marginTop: top }), [top]);
    const mapToggleWrapperStyle = useMemo(
      () =>
        ({
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: tabBarHeight,
        }) as const,
      [tabBarHeight],
    );

    const onShowMap = useCallback(() => {
      bottomSheetRef.current?.collapse();
    }, []);

    const renderItem = useCallback(
      ({ item }: { item: ListingRow }) => {
        if (item.type === 'spacer') {
          return <ListingBottomSpacer height={item.height} />;
        }

        return (
          <View style={listingItemStyle}>
            <HighlineCard
              item={item.highline}
              distanceLabel={item.distanceLabel}
              statusLabel={item.statusLabel}
              animateMount={false}
              onOpenId={handleOpenHighline}
              onToggleFavorite={handleToggleFavorite}
            />
          </View>
        );
      },
      [handleOpenHighline, handleToggleFavorite],
    );

    const renderHandle = useCallback(() => <ExploreHeader />, []);

    const onSnapChange = useCallback(() => {
      Haptics.selectionAsync();
    }, []);

    return (
      <BottomSheet
        ref={bottomSheetRef}
        snapPoints={snapPoints}
        enablePanDownToClose={false}
        enableDynamicSizing={false}
        keyboardBehavior="extend"
        keyboardBlurBehavior="restore"
        android_keyboardInputMode="adjustResize"
        handleComponent={renderHandle}
        onChange={onSnapChange}
        backgroundStyle={SHEET_BACKGROUND_STYLE}
        containerStyle={containerStyle}
      >
        <View style={listStyle}>
          {listData.length > 0 ? (
            <LegendList
              data={listData}
              renderItem={renderItem}
              keyExtractor={keyExtractor}
              getItemType={getListingItemType}
              itemsAreEqual={itemsAreEqual}
              contentContainerStyle={listContentContainerStyle}
              estimatedItemSize={LISTING_ITEM_HEIGHT}
              estimatedListSize={estimatedListSize}
              getFixedItemSize={getListingItemSize}
              drawDistance={LISTING_ITEM_HEIGHT * 3}
              maintainVisibleContentPosition={false}
              style={listStyle}
              renderScrollComponent={BottomSheetScrollView}
              synchronous={synchronousScroll}
              keyboardShouldPersistTaps="always"
              recycleItems
            />
          ) : null}
        </View>
        <View pointerEvents="box-none" style={mapToggleWrapperStyle}>
          <MapToggle onPress={onShowMap} />
        </View>
      </BottomSheet>
    );
  });

ListingsBottomSheet.displayName = 'ListingsBottomSheet';

export default ListingsBottomSheet;
