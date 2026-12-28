import { useEffect } from "react";
import { MapContainer, TileLayer, CircleMarker, Tooltip, useMap, useMapEvents } from "react-leaflet";
import "leaflet/dist/leaflet.css";
type Point = { id: string; lat: number; lng: number; label: string };

/** The map fix: Leaflet must re-measure when a hidden or resized box changes, or tiles stay grey. */
function Fit({ points }: { points: Point[] }) {
  const map = useMap();
  const key = points.map((p) => `${p.lat},${p.lng}`).join("|");
  useEffect(() => {
    const fit = () => {
      map.invalidateSize();
      if (points.length && map.getSize().x) map.fitBounds(points.map((p) => [p.lat, p.lng] as [number, number]), { padding: [40, 40], maxZoom: 15 });
    };
    const ro = new ResizeObserver(fit);
    ro.observe(map.getContainer());
    fit();
    return () => ro.disconnect();
  }, [map, key]);
  return null;
}
function Picker({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onPick(e.latlng.lat, e.latlng.lng) });
  return null;
}
export function HouseMap({ points, onSelect, onPick }: { points: Point[]; onSelect?: (id: string) => void; onPick?: (lat: number, lng: number) => void }) {
  return (
    <MapContainer center={[-17.825, 31.045]} zoom={12} className="h-full w-full">
      <TileLayer attribution="&copy; OpenStreetMap contributors" url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
      {!onPick && <Fit points={points} />}
      {onPick && <Picker onPick={onPick} />}
      {points.map((p) => (
        <CircleMarker key={p.id} center={[p.lat, p.lng]} radius={10} pathOptions={{ color: "#fff", fillColor: "#1F3D2B", fillOpacity: 1 }} eventHandlers={{ click: () => onSelect?.(p.id) }}>
          <Tooltip direction="top" permanent>{p.label}</Tooltip>
        </CircleMarker>
      ))}
    </MapContainer>
  );
}
