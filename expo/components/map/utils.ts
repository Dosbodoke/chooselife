import { BBox, Position } from 'geojson';

import { Point } from '~/utils/database.types';
import { INITIAL_REGION } from '~/utils/constants';

export const regionToBoundingBox = (region: typeof INITIAL_REGION): BBox => {
  let lngD: number;
  if (region.longitudeDelta < 0) lngD = region.longitudeDelta + 360;
  else lngD = region.longitudeDelta;

  return [
    region.longitude - lngD, // westLng - min lng
    region.latitude - region.latitudeDelta, // southLat - min lat
    region.longitude + lngD, // eastLng - max lng
    region.latitude + region.latitudeDelta, // northLat - max lat
  ];
};

export const haversineDistance = (
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
) => {
  const toRad = (x: number) => (x * Math.PI) / 180;
  const R = 6371e3; // Earth radius in meters
  const φ1 = toRad(lat1);
  const φ2 = toRad(lat2);
  const Δφ = toRad(lat2 - lat1);
  const Δλ = toRad(lon2 - lon1);
  const a = Math.sin(Δφ / 2) ** 2 +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

type BrowseCoordinateInput = {
  anchorALat?: number | null;
  anchorALong?: number | null;
  anchorBLat?: number | null;
  anchorBLong?: number | null;
};

const isFiniteNumber = (value: number | null | undefined): value is number =>
  typeof value === 'number' && Number.isFinite(value);

export const getHighlineBrowseCoordinate = ({
  anchorALat,
  anchorALong,
  anchorBLat,
  anchorBLong,
}: BrowseCoordinateInput): [number, number] | null => {
  if (!isFiniteNumber(anchorALat) || !isFiniteNumber(anchorALong)) {
    return null;
  }

  const anchorALatValue = anchorALat;
  const anchorALongValue = anchorALong;

  if (isFiniteNumber(anchorBLat) && isFiniteNumber(anchorBLong)) {
    const anchorBLatValue = anchorBLat;
    const anchorBLongValue = anchorBLong;

    return [
      (anchorALongValue + anchorBLongValue) / 2,
      (anchorALatValue + anchorBLatValue) / 2,
    ];
  }

  return [anchorALongValue, anchorALatValue];
};

export const approximateDistanceScore = (
  originLat: number,
  originLon: number,
  targetLat: number,
  targetLon: number,
) => {
  const averageLatitudeInRadians =
    (((originLat + targetLat) / 2) * Math.PI) / 180;
  const longitudeDelta =
    (targetLon - originLon) * Math.cos(averageLatitudeInRadians);
  const latitudeDelta = targetLat - originLat;

  return longitudeDelta ** 2 + latitudeDelta ** 2;
};

export function positionToPostGISPoint(
  position: Position,
): `POINT(${number} ${number})` {
  return `POINT(${position[0]} ${position[1]})`; // POINT(longitude, latitude)
}

export function postGISPointToPosition(point: Point): [number, number] {
  const match = point.match(/^POINT\(([-\d.]+) ([-\d.]+)\)$/);
  if (!match) {
    throw new Error(`Invalid PostGIS point format: ${point}`);
  }
  const [, lon, lat] = match;
  return [parseFloat(lon), parseFloat(lat)];
}

export const calculateMidpoint = (
  lat1d: number,
  lon1d: number,
  lat2d: number,
  lon2d: number,
): [number, number] => {
  const lat1 = (lat1d * Math.PI) / 180;
  const lon1 = (lon1d * Math.PI) / 180;
  const lat2 = (lat2d * Math.PI) / 180;
  const lon2 = (lon2d * Math.PI) / 180;

  const Bx = Math.cos(lat2) * Math.cos(lon2 - lon1);
  const By = Math.cos(lat2) * Math.sin(lon2 - lon1);

  const lat3 = Math.atan2(
    Math.sin(lat1) + Math.sin(lat2),
    Math.sqrt((Math.cos(lat1) + Bx) * (Math.cos(lat1) + Bx) + By * By),
  );
  const lon3 = lon1 + Math.atan2(By, Math.cos(lat1) + Bx);

  return [(lon3 * 180) / Math.PI, (lat3 * 180) / Math.PI];
};

const numberFormatterCache = new Map<string, Intl.NumberFormat>();

function getNumberFormatter(locale: string, fractionDigits: number) {
  const key = `${locale}:${fractionDigits}`;
  let formatter = numberFormatterCache.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, {
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    });
    numberFormatterCache.set(key, formatter);
  }
  return formatter;
}

export const formatDistanceFromUser = (
  distanceFromUserMeters: number,
  locale: string,
) => {
  if (distanceFromUserMeters < 1000) {
    return `${getNumberFormatter(locale, 0).format(distanceFromUserMeters)}m`;
  }

  const distanceInKilometers = distanceFromUserMeters / 1000;
  const fractionDigits = distanceInKilometers >= 10 ? 0 : 1;

  return `${getNumberFormatter(locale, fractionDigits).format(
    distanceInKilometers,
  )}km`;
};
