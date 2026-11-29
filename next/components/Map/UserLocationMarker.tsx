"use client";

import L, { type LatLng } from "leaflet";
import { useState } from "react";
import ReactDOMServer from "react-dom/server";
import { Marker, useMapEvent } from "react-leaflet";

import { useMountEffect } from "@/hooks/use-mount-effect";

import { getLastMapView, getLastUserLocation } from "./map-view-store";

export function UserLocationMarker({
  focusedMarker,
}: {
  focusedMarker: string | null;
}) {
  const [position, setPosition] = useState<LatLng | null>(getLastUserLocation);

  const map = useMapEvent("locationfound", (e) => {
    setPosition(e.latlng);
  });

  // Only locate on the first open; a focused highline or a restored view
  // already decides where the map should be.
  useMountEffect(() => {
    if (focusedMarker || getLastMapView()) return;
    map.locate();
  });

  const iconHTML = ReactDOMServer.renderToString(
    <div className="h-5 w-5 rounded-full border-2 border-white bg-blue-500" />
  );
  const icon = new L.DivIcon({
    html: iconHTML,
    iconSize: [20, 20],
  });

  return position ? <Marker position={position} icon={icon}></Marker> : null;
}
