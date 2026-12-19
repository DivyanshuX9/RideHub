'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Button } from '@/components/ui/button';
import { reverseGeocode } from '@/hooks/use-nominatim';
import { Loader2, LocateFixed } from 'lucide-react';

export interface LocationPickerMapProps {
  lat: number;
  lon: number;
  onSelectCoords: (lat: number, lon: number) => void;
  onAddressResolved?: (address: string) => void;
  onReverseStateChange?: (loading: boolean) => void;
  onLocationError?: (message: string | null) => void;
}

const pickerPin = L.divIcon({
  html: `<div style="background:hsl(var(--primary));color:hsl(var(--primary-foreground));width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;border:2px solid hsl(var(--background));box-shadow:0 3px 10px rgba(0,0,0,0.35)"><div style="width:8px;height:8px;border-radius:50%;background:currentColor"></div></div>`,
  className: '',
  iconSize: [30, 30],
  iconAnchor: [15, 15],
});

export default function LocationPickerMap({
  lat,
  lon,
  onSelectCoords,
  onAddressResolved,
  onReverseStateChange,
  onLocationError,
}: LocationPickerMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);

  const onSelectRef = useRef(onSelectCoords);
  const onAddressRef = useRef(onAddressResolved);
  const onReverseStateRef = useRef(onReverseStateChange);
  const onErrorRef = useRef(onLocationError);

  onSelectRef.current = onSelectCoords;
  onAddressRef.current = onAddressResolved;
  onReverseStateRef.current = onReverseStateChange;
  onErrorRef.current = onLocationError;

  const mountedRef = useRef(true);
  const gpsEpochRef = useRef(0);
  const reverseAbortRef = useRef<AbortController | null>(null);
  const reverseEpochRef = useRef(0);
  const [locating, setLocating] = useState(false);

  const resolveCoords = useCallback(async (nextLat: number, nextLon: number) => {
    if (!mountedRef.current) return;
    onErrorRef.current?.(null);
    onSelectRef.current(nextLat, nextLon);

    const epoch = ++reverseEpochRef.current;
    if (reverseAbortRef.current) {
      reverseAbortRef.current.abort();
    }
    const controller = new AbortController();
    reverseAbortRef.current = controller;

    onReverseStateRef.current?.(true);
    try {
      const address = await reverseGeocode(nextLat, nextLon, controller.signal);
      if (mountedRef.current && reverseEpochRef.current === epoch && !controller.signal.aborted) {
        onAddressRef.current?.(address);
      }
    } finally {
      if (mountedRef.current && reverseEpochRef.current === epoch) {
        onReverseStateRef.current?.(false);
      }
      if (reverseAbortRef.current === controller) {
        reverseAbortRef.current = null;
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    const container = containerRef.current;
    if (!container) return;

    const initialLat = Number.isFinite(lat) ? lat : 13.0827;
    const initialLon = Number.isFinite(lon) ? lon : 80.2707;

    const map = L.map(container, {
      zoomControl: true,
    }).setView([initialLat, initialLon], 14);
    mapRef.current = map;

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);

    const marker = L.marker([initialLat, initialLon], {
      icon: pickerPin,
      draggable: true,
    }).addTo(map);
    markerRef.current = marker;

    marker.on('dragend', () => {
      gpsEpochRef.current += 1;
      setLocating(false);
      const pos = marker.getLatLng();
      void resolveCoords(pos.lat, pos.lng);
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      gpsEpochRef.current += 1;
      setLocating(false);
      marker.setLatLng(e.latlng);
      void resolveCoords(e.latlng.lat, e.latlng.lng);
    });

    const resizeTimer = window.setTimeout(() => {
      if (mountedRef.current) {
        map.invalidateSize();
      }
    }, 150);

    return () => {
      mountedRef.current = false;
      gpsEpochRef.current += 1;
      reverseEpochRef.current += 1;
      window.clearTimeout(resizeTimer);
      if (reverseAbortRef.current) {
        reverseAbortRef.current.abort();
        reverseAbortRef.current = null;
      }
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // Initialize map once on mount; external coordinate updates sync in the effect below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolveCoords]);

  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!map || !marker) return;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;

    const current = marker.getLatLng();
    const moved =
      Math.abs(current.lat - lat) > 0.00001 || Math.abs(current.lng - lon) > 0.00001;
    if (moved) {
      marker.setLatLng([lat, lon]);
      map.panTo([lat, lon], { animate: true });
    }
  }, [lat, lon]);

  const handleUseGpsOnMap = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      onErrorRef.current?.('Browser geolocation is unavailable on this device.');
      return;
    }
    const gpsEpoch = ++gpsEpochRef.current;
    setLocating(true);
    onErrorRef.current?.(null);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (!mountedRef.current || gpsEpochRef.current !== gpsEpoch) return;
        setLocating(false);
        const nextLat = coords.latitude;
        const nextLon = coords.longitude;
        if (markerRef.current && mapRef.current) {
          markerRef.current.setLatLng([nextLat, nextLon]);
          mapRef.current.setView([nextLat, nextLon], 15, { animate: true });
        }
        void resolveCoords(nextLat, nextLon);
      },
      () => {
        if (!mountedRef.current || gpsEpochRef.current !== gpsEpoch) return;
        setLocating(false);
        onErrorRef.current?.(
          'Could not retrieve GPS location. Check permissions or tap the map directly.'
        );
      },
      { enableHighAccuracy: false, timeout: 5000, maximumAge: 60000 }
    );
  };

  return (
    <div className="relative w-full h-56 sm:h-64 rounded-lg overflow-hidden border border-border bg-muted">
      <div ref={containerRef} className="w-full h-full z-0" />
      <Button
        type="button"
        size="sm"
        variant="secondary"
        onClick={handleUseGpsOnMap}
        disabled={locating}
        className="absolute top-2 right-2 z-[400] h-8 px-2.5 text-xs shadow-sm border border-border bg-card/95 text-foreground hover:bg-accent gap-1.5"
      >
        {locating ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
        ) : (
          <LocateFixed className="h-3.5 w-3.5 text-primary" />
        )}
        Center GPS
      </Button>
      <div className="pointer-events-none absolute bottom-2 left-2 right-2 z-[400] flex items-center justify-between gap-2 rounded-md border border-border bg-card/90 backdrop-blur-sm px-2.5 py-1.5 text-xs text-foreground shadow-sm">
        <span className="text-muted-foreground truncate">
          Tap map or drag pin to refine
        </span>
        <span className="font-mono tabular-nums shrink-0">
          {lat.toFixed(5)}, {lon.toFixed(5)}
        </span>
      </div>
    </div>
  );
}
