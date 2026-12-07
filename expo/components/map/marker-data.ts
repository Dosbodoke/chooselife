import { RigStatuses } from '@chooselife/ui';
import type {
  BBox,
  Feature,
  FeatureCollection,
  LineString,
  Point,
} from 'geojson';
import { useMemo } from 'react';
import SuperclusterClass, {
  isClusterFeature,
  type Supercluster,
} from 'react-native-clusterer';

import type { Highline } from '~/hooks/use-highline';

import { calculateMidpoint, haversineDistance } from './utils';

export interface PointProperties {
  cluster: boolean;
  category: string;
  highID: string;
  status: RigStatuses;
}

/** A highline whose two anchors are both known, ready to draw. */
export type HighlineDetail = {
  highline: Highline;
  distance: number;
  midpoint: [number, number];
  anchorA: [number, number];
  anchorB: [number, number];
  isHighlighted: boolean;
};

type StaticHighlineDetail = Omit<HighlineDetail, 'isHighlighted'>;

export type LineProperties = {
  highID: string;
  color: string;
  status: RigStatuses;
  highlighted: boolean;
};

export type AnchorProperties = {
  highID: string;
  color: string;
  end: 'a' | 'b';
  highlighted: boolean;
};

export const lineStatusColor: Record<RigStatuses, string> = {
  planned: '#ffd54f',
  rigged: '#22C55E',
  unrigged: '#f44336',
};

/** Last zoom level at which Supercluster groups highlines. */
const MAX_CLUSTER_ZOOM = 15;

/** At this level every highline has its own anchors and line. */
export const UNCLUSTERED_ZOOM = MAX_CLUSTER_ZOOM + 1;

export type MarkerCluster = ReturnType<
  SuperclusterClass<PointProperties>['getClusters']
>[number];
export type MarkerClusterList = MarkerCluster[];

export type MarkerData = {
  points: Supercluster.PointFeature<PointProperties>[];
  supercluster: SuperclusterClass<PointProperties>;
  clusters: MarkerClusterList;
  lineFeatures: FeatureCollection<LineString, LineProperties>;
  anchorFeatures: FeatureCollection<Point, AnchorProperties>;
  focusedDetail: HighlineDetail | null;
};

function computeStaticDetail(highline: Highline): StaticHighlineDetail | null {
  const { anchor_a_lat, anchor_a_long, anchor_b_lat, anchor_b_long } = highline;

  if (
    typeof anchor_a_lat !== 'number' ||
    typeof anchor_a_long !== 'number' ||
    typeof anchor_b_lat !== 'number' ||
    typeof anchor_b_long !== 'number'
  ) {
    return null;
  }

  const distance = haversineDistance(
    anchor_a_lat,
    anchor_a_long,
    anchor_b_lat,
    anchor_b_long,
  );

  if (distance < 5) return null;

  return {
    highline,
    distance,
    midpoint: calculateMidpoint(
      anchor_a_lat,
      anchor_a_long,
      anchor_b_lat,
      anchor_b_long,
    ),
    anchorA: [anchor_a_long, anchor_a_lat],
    anchorB: [anchor_b_long, anchor_b_lat],
  };
}

/**
 * Derives all viewport-dependent marker data without synchronizing derived
 * state. The rendering component can therefore focus on native layers and
 * interaction callbacks.
 */
export const useMarkerData = ({
  highlines,
  cameraBounds,
  cameraZoom,
  highlightedMarker,
}: {
  highlines: Highline[] | null;
  cameraBounds: BBox;
  cameraZoom: number;
  highlightedMarker: Highline | null;
}): MarkerData => {
  const { points, staticDetailById, highlineById } = useMemo(() => {
    const nextPoints: Supercluster.PointFeature<PointProperties>[] = [];
    const nextDetailById = new Map<string, StaticHighlineDetail>();
    const nextHighlineById = new Map<string, Highline>();

    if (!highlines) {
      return {
        points: nextPoints,
        staticDetailById: nextDetailById,
        highlineById: nextHighlineById,
      };
    }

    for (let i = 0; i < highlines.length; i += 1) {
      const highline = highlines[i];
      nextHighlineById.set(highline.id, highline);

      nextPoints.push({
        type: 'Feature',
        properties: {
          cluster: false,
          category: 'highline',
          highID: highline.id,
          status: highline.status as RigStatuses,
        },
        geometry: {
          type: 'Point',
          coordinates: [highline.anchor_a_long, highline.anchor_a_lat],
        },
      });

      const detail = computeStaticDetail(highline);
      if (detail) {
        nextDetailById.set(highline.id, detail);
      }
    }

    return {
      points: nextPoints,
      staticDetailById: nextDetailById,
      highlineById: nextHighlineById,
    };
  }, [highlines]);

  const supercluster = useMemo(() => {
    return new SuperclusterClass<PointProperties>({
      radius: 40,
      maxZoom: MAX_CLUSTER_ZOOM,
    }).load(points);
  }, [points]);

  // Supercluster buckets on whole zoom levels, so flooring before the memo
  // means a fractional zoom inside the same level costs nothing.
  const clusterZoom = Math.floor(cameraZoom);

  const clusters = useMemo<MarkerClusterList>(() => {
    return supercluster.getClusters(cameraBounds, clusterZoom);
  }, [supercluster, cameraBounds, clusterZoom]);

  // Extract a primitive key of visible unclustered highline IDs so panning
  // when the visible unclustered set is unchanged (including zoomed-out empty
  // set) keeps lineFeatures & anchorFeatures referentially identical and skips
  // Mapbox native GeoJSON re-uploads.
  const visibleAnchorAKey = useMemo(() => {
    const ids: string[] = [];

    for (let i = 0; i < clusters.length; i += 1) {
      const point = clusters[i];
      if (!isClusterFeature<PointProperties, Supercluster.AnyProps>(point)) {
        ids.push(point.properties.highID);
      }
    }

    if (ids.length === 0) return '';
    ids.sort();
    return ids.join(',');
  }, [clusters]);

  const visibleAnchorAIds = useMemo(
    () => (visibleAnchorAKey ? visibleAnchorAKey.split(',') : []),
    [visibleAnchorAKey],
  );

  const detailFeatures = useMemo<HighlineDetail[]>(() => {
    if (highlightedMarker) {
      const staticDetail =
        staticDetailById.get(highlightedMarker.id) ??
        computeStaticDetail(highlightedMarker);

      return staticDetail ? [{ ...staticDetail, isHighlighted: true }] : [];
    }

    if (visibleAnchorAIds.length === 0) return [];

    const details: HighlineDetail[] = [];
    for (let i = 0; i < visibleAnchorAIds.length; i += 1) {
      const staticDetail = staticDetailById.get(visibleAnchorAIds[i]);
      if (staticDetail) {
        details.push({ ...staticDetail, isHighlighted: false });
      }
    }

    return details;
  }, [highlightedMarker, staticDetailById, visibleAnchorAIds]);

  const lineFeatures = useMemo<FeatureCollection<LineString, LineProperties>>(
    () => ({
      type: 'FeatureCollection',
      features: detailFeatures.map(
        ({ highline, anchorA, anchorB, isHighlighted }) => ({
          type: 'Feature',
          id: highline.id,
          properties: {
            highID: highline.id,
            color: highline.status
              ? lineStatusColor[highline.status as RigStatuses]
              : '#000000',
            status: highline.status as RigStatuses,
            highlighted: isHighlighted,
          },
          geometry: {
            type: 'LineString',
            coordinates: [anchorA, anchorB],
          },
        }),
      ),
    }),
    [detailFeatures],
  );

  /** Build the single native point source for visible A and detail B anchors. */
  const anchorFeatures = useMemo<
    FeatureCollection<Point, AnchorProperties>
  >(() => {
    const features: Feature<Point, AnchorProperties>[] = [];

    const push = (
      highID: string,
      end: 'a' | 'b',
      coordinates: [number, number],
      status: RigStatuses | null,
      highlighted: boolean,
    ) => {
      features.push({
        type: 'Feature',
        id: `${highID}-${end}`,
        properties: {
          highID,
          color: status ? lineStatusColor[status] : '#000000',
          end,
          highlighted,
        },
        geometry: { type: 'Point', coordinates },
      });
    };

    if (highlightedMarker) {
      const target =
        highlineById.get(highlightedMarker.id) ?? highlightedMarker;
      if (
        typeof target.anchor_a_long === 'number' &&
        typeof target.anchor_a_lat === 'number'
      ) {
        push(
          target.id,
          'a',
          [target.anchor_a_long, target.anchor_a_lat],
          target.status as RigStatuses,
          true,
        );
      }
    } else {
      for (let i = 0; i < visibleAnchorAIds.length; i += 1) {
        const highline = highlineById.get(visibleAnchorAIds[i]);
        if (
          !highline ||
          typeof highline.anchor_a_long !== 'number' ||
          typeof highline.anchor_a_lat !== 'number'
        ) {
          continue;
        }
        push(
          highline.id,
          'a',
          [highline.anchor_a_long, highline.anchor_a_lat],
          highline.status as RigStatuses,
          false,
        );
      }
    }

    for (let i = 0; i < detailFeatures.length; i += 1) {
      const { highline, anchorB, isHighlighted } = detailFeatures[i];
      push(
        highline.id,
        'b',
        anchorB,
        highline.status as RigStatuses,
        isHighlighted,
      );
    }

    return { type: 'FeatureCollection', features };
  }, [detailFeatures, highlineById, highlightedMarker, visibleAnchorAIds]);

  const focusedDetail = useMemo(
    () => detailFeatures.find((detail) => detail.isHighlighted) ?? null,
    [detailFeatures],
  );

  return {
    points,
    supercluster,
    clusters,
    lineFeatures,
    anchorFeatures,
    focusedDetail,
  };
};
