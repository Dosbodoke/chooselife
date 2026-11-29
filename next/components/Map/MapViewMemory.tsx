"use client";

import { useMapEvents } from "react-leaflet";

import { setLastMapView, setLastUserLocation } from "./map-view-store";

export function MapViewMemory() {
  const map = useMapEvents({
    moveend() {
      const center = map.getCenter();
      setLastMapView({ center: [center.lat, center.lng], zoom: map.getZoom() });
    },
    locationfound(e) {
      setLastUserLocation(e.latlng);
    },
  });

  return null;
}
