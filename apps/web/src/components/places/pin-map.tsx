"use client";
import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";
export type Pin = {
  name: string;
  latitude: number | null;
  longitude: number | null;
  href?: string;
};
export function PinMap({
  pins,
  route = false,
}: {
  pins: Pin[];
  route?: boolean;
}) {
  const container = useRef<HTMLDivElement>(null);
  const key = JSON.stringify(pins);
  useEffect(() => {
    let closed = false;
    let map: import("leaflet").Map | undefined;
    const data: Pin[] = JSON.parse(key);
    void import("leaflet").then((L) => {
      if (closed || !container.current) return;
      const m = L.map(container.current, { scrollWheelZoom: false });
      map = m;
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(m);
      const coords: [number, number][] = [];
      data.forEach(({ name, latitude, longitude, href }, i) => {
        if (latitude == null || longitude == null) return;
        coords.push([latitude, longitude]);
        const label = document.createElement(href ? "a" : "span");
        label.textContent = name;
        if (label instanceof HTMLAnchorElement && href?.startsWith("/places/"))
          label.href = href;
        L.marker([latitude, longitude], {
          title: name,
          icon: L.divIcon({
            className: "map-dot",
            html: String(i + 1),
            iconSize: [32, 32],
          }),
        })
          .bindPopup(label)
          .addTo(m);
      });
      if (coords.length)
        m.fitBounds(coords, { padding: [36, 36], maxZoom: 15 });
      else m.setView([17.39, 78.45], 11);
      if (route)
        L.polyline(coords, { dashArray: "5 8", color: "#d4572a" }).addTo(m);
    });
    return () => {
      closed = true;
      map?.remove();
    };
  }, [key, route]);
  if (!pins.some((p) => p.latitude != null && p.longitude != null))
    return (
      <p className="text-sm text-muted-foreground">
        No map pins available for these places.
      </p>
    );
  return (
    <div
      ref={container}
      aria-label="Interactive place map"
      className="relative isolate z-0 my-4 h-80 rounded-3xl"
    />
  );
}
