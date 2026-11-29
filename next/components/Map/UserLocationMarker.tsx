"use client";

import L, { type LatLng } from "leaflet";
import { useEffect, useRef, useState } from "react";
import ReactDOMServer from "react-dom/server";
import { Marker, useMapEvent } from "react-leaflet";

import { getLastMapView, getLastUserLocation } from "./map-view-store";

export function UserLocationMarker({
  focusedMarker,
}: {
  focusedMarker: string | null;
}) {
  const [position, setPosition] = useState<LatLng | null>(getLastUserLocation);
  // Only locate on the first open; a focused highline or a restored view
  // already decides where the map should be.
  const shouldLocate = useRef(!focusedMarker && !getLastMapView());

  const map = useMapEvent("locationfound", (e) => {
    setPosition(e.latlng);
  });

  useEffect(() => {
    if (!shouldLocate.current) return;
    shouldLocate.current = false;
    map.locate();
  }, [map]);

  const iconHTML = ReactDOMServer.renderToString(
    <div className="h-5 w-5 rounded-full border-2 border-white bg-blue-500" />
  );
  const icon = new L.DivIcon({
    html: iconHTML,
    iconSize: [20, 20],
  });

  return position ? <Marker position={position} icon={icon}></Marker> : null;
}
