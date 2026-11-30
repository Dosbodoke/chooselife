"use client";

import "leaflet/dist/leaflet.css";
import "leaflet-defaulticon-compatibility/dist/leaflet-defaulticon-compatibility.webpack.css";
import "leaflet-defaulticon-compatibility";
import "./leaflet-reset.css";

import type { Map } from "leaflet";
import React, { useRef, useState } from "react";
import { MapContainer } from "react-leaflet";

import { MapControls } from "./Controls";
import { LocationPicker } from "./LocationPicker";
import { DEFAULT_MAP_VIEW, getLastMapView } from "./map-view-store";
import { MapViewMemory } from "./MapViewMemory";
import { Markers } from "./Markers";
import { Selected } from "./Selected";
import { UserLocationMarker } from "./UserLocationMarker";

const MapComponent: React.FC<{
  isPickingLocation: boolean;
  focusedMarker: string | null;
}> = ({ isPickingLocation, focusedMarker }) => {
  const mapRef = useRef<Map | null>(null);
  const [highlineIds, setHighlineIds] = useState<string[]>([]);
  const [initialView] = useState(() => getLastMapView() ?? DEFAULT_MAP_VIEW);

  return (
    <div
      className="fixed inset-0 w-full"
      id="leaflet-container"
      style={{ height: "100dvh" }}
    >
      <MapContainer
        center={initialView.center}
        zoom={initialView.zoom}
        maxZoom={18}
        minZoom={2}
        zoomControl={false}
        ref={mapRef}
        className="h-full w-full"
      >
        <LocationPicker
          isPicking={isPickingLocation}
          focusedMarker={focusedMarker}
        />
        {!isPickingLocation && (
          <Markers
            setHighlineIds={setHighlineIds}
            focusedMarker={focusedMarker}
          />
        )}
        <UserLocationMarker focusedMarker={focusedMarker} />
        <MapControls />
        <MapViewMemory />
      </MapContainer>
      <Selected highlineIds={highlineIds} focusedMarker={focusedMarker} />
    </div>
  );
};

export default MapComponent;
