"use client";

import type { LatLng, LatLngTuple } from "leaflet";
import { useMapEvents } from "react-leaflet";

type MapView = { center: LatLngTuple; zoom: number };

// Brasília, used until the user's location is known.
export const DEFAULT_MAP_VIEW: MapView = {
  center: [-15.7783994, -47.9308375],
  zoom: 12,
};

// The map unmounts whenever the home page toggles to the list view, so keep
// the last view and user position at module level to resume from them.
let lastView: MapView | null = null;
let lastUserLocation: LatLng | null = null;

export const getLastMapView = () => lastView;
export const getLastUserLocation = () => lastUserLocation;

export function MapViewMemory() {
  const map = useMapEvents({
    moveend() {
      const center = map.getCenter();
      lastView = { center: [center.lat, center.lng], zoom: map.getZoom() };
    },
    locationfound(e) {
      lastUserLocation = e.latlng;
    },
  });

  return null;
}
