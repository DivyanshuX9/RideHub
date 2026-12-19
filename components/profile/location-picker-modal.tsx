'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useProfile } from '@/components/profile/profile-context';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { reverseGeocode, useNominatim, type NominatimResult } from '@/hooks/use-nominatim';
import {
  PRESET_LOCATION_LABELS,
  type SavedLocation,
  type SavedLocationCreate,
} from '@/types/profile';
import {
  Briefcase,
  Dumbbell,
  Home,
  Loader2,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Plane,
  Search,
  Star,
} from 'lucide-react';

const LocationPickerMap = dynamic(() => import('./location-picker-map'), {
  ssr: false,
  loading: () => <Skeleton className="h-56 sm:h-64 w-full rounded-lg" />,
});

const DEFAULT_CENTER = { lat: 13.0827, lon: 80.2707 };

type PickerMode = 'search' | 'map';

export interface LocationPickerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialLocation?: SavedLocation | null;
  initialPresetLabel?: string;
  onSave: (payload: SavedLocationCreate) => Promise<void>;
}

function getPresetIcon(preset: string) {
  switch (preset) {
    case 'Home':
      return Home;
    case 'Office':
      return Briefcase;
    case 'Gym':
      return Dumbbell;
    case 'Airport':
      return Plane;
    default:
      return MapPin;
  }
}

export function LocationPickerModal({
  open,
  onOpenChange,
  initialLocation = null,
  initialPresetLabel,
  onSave,
}: LocationPickerModalProps) {
  const { primaryLocation, savedLocations } = useProfile();

  const isEditMode = Boolean(initialLocation);
  const [label, setLabel] = useState('Home');
  const [isCustomMode, setIsCustomMode] = useState(false);
  const [mode, setMode] = useState<PickerMode>('search');
  const [searchQuery, setSearchQuery] = useState('');
  const [address, setAddress] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lon: number }>(DEFAULT_CENTER);
  const [hasCoords, setHasCoords] = useState(false);
  const [isPrimary, setIsPrimary] = useState(false);
  const [saving, setSaving] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [reversing, setReversing] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const openRef = useRef(open);
  openRef.current = open;
  const gpsEpochRef = useRef(0);
  const reverseAbortRef = useRef<AbortController | null>(null);
  const reverseEpochRef = useRef(0);

  const cancelPendingReverseAndGps = useCallback(() => {
    gpsEpochRef.current += 1;
    reverseEpochRef.current += 1;
    if (reverseAbortRef.current) {
      reverseAbortRef.current.abort();
      reverseAbortRef.current = null;
    }
    if (mountedRef.current) {
      setReversing(false);
      setLocatingGps(false);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      gpsEpochRef.current += 1;
      reverseEpochRef.current += 1;
      if (reverseAbortRef.current) {
        reverseAbortRef.current.abort();
        reverseAbortRef.current = null;
      }
    };
  }, []);

  const fallbackCenter = useMemo(() => {
    if (initialLocation) {
      return { lat: initialLocation.lat, lon: initialLocation.lon };
    }
    if (primaryLocation) {
      return { lat: primaryLocation.lat, lon: primaryLocation.lon };
    }
    return undefined;
  }, [initialLocation, primaryLocation]);

  useEffect(() => {
    if (!open) {
      cancelPendingReverseAndGps();
      return;
    }

    cancelPendingReverseAndGps();
    setFormError(null);
    setSaving(false);
    setMode('search');

    if (initialLocation) {
      const presetMatch = PRESET_LOCATION_LABELS.includes(
        initialLocation.label as (typeof PRESET_LOCATION_LABELS)[number]
      );
      setLabel(initialLocation.label);
      setIsCustomMode(!presetMatch);
      setAddress(initialLocation.address);
      setSearchQuery(initialLocation.address);
      setCoords({ lat: initialLocation.lat, lon: initialLocation.lon });
      setHasCoords(true);
      setIsPrimary(initialLocation.is_primary);
    } else {
      const starterLabel = initialPresetLabel?.trim() || 'Home';
      const presetMatch = PRESET_LOCATION_LABELS.includes(
        starterLabel as (typeof PRESET_LOCATION_LABELS)[number]
      );
      setLabel(starterLabel);
      setIsCustomMode(!presetMatch);
      setAddress('');
      setSearchQuery('');
      setCoords(
        primaryLocation
          ? { lat: primaryLocation.lat, lon: primaryLocation.lon }
          : DEFAULT_CENTER
      );
      setHasCoords(false);
      setIsPrimary(savedLocations.length === 0);
    }
  }, [open, initialLocation, initialPresetLabel, primaryLocation, savedLocations.length, cancelPendingReverseAndGps]);

  const { results: searchResults, loading: searchLoading } = useNominatim(
    searchQuery,
    open && mode === 'search',
    fallbackCenter
  );

  const populateReverseAddress = useCallback(async (lat: number, lon: number) => {
    if (!mountedRef.current || !openRef.current) return;
    const epoch = ++reverseEpochRef.current;
    if (reverseAbortRef.current) {
      reverseAbortRef.current.abort();
    }
    const controller = new AbortController();
    reverseAbortRef.current = controller;
    setReversing(true);
    try {
      const resolved = await reverseGeocode(lat, lon, controller.signal);
      if (
        mountedRef.current &&
        openRef.current &&
        reverseEpochRef.current === epoch &&
        !controller.signal.aborted
      ) {
        setAddress(resolved);
      }
    } finally {
      if (mountedRef.current && openRef.current && reverseEpochRef.current === epoch) {
        setReversing(false);
      }
      if (reverseAbortRef.current === controller) {
        reverseAbortRef.current = null;
      }
    }
  }, []);

  const handleModeChange = useCallback(
    (nextMode: PickerMode) => {
      cancelPendingReverseAndGps();
      setMode(nextMode);
      if (nextMode === 'map' && !hasCoords) {
        setHasCoords(true);
      }
    },
    [cancelPendingReverseAndGps, hasCoords]
  );

  const handleSelectSearchResult = (item: NominatimResult) => {
    cancelPendingReverseAndGps();
    const latNum = parseFloat(String(item.lat));
    const lonNum = parseFloat(String(item.lon));
    if (!Number.isFinite(latNum) || !Number.isFinite(lonNum)) {
      setFormError('Selected place returned invalid coordinates.');
      return;
    }
    setCoords({ lat: latNum, lon: lonNum });
    setHasCoords(true);
    setAddress(item.display_name);
    setSearchQuery(item.display_name);
    setFormError(null);
  };

  const handleMapSelectCoords = useCallback(
    (newLat: number, newLon: number) => {
      cancelPendingReverseAndGps();
      setCoords({ lat: newLat, lon: newLon });
      setHasCoords(true);
      setFormError(null);
    },
    [cancelPendingReverseAndGps]
  );

  const handleMapAddressResolved = useCallback((resolvedAddress: string) => {
    if (!mountedRef.current || !openRef.current) return;
    setAddress(resolvedAddress);
  }, []);

  const handleUseCurrentGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setFormError('Browser geolocation is unavailable on this device.');
      return;
    }
    const gpsEpoch = ++gpsEpochRef.current;
    setLocatingGps(true);
    setFormError(null);
    navigator.geolocation.getCurrentPosition(
      ({ coords: pos }) => {
        if (!mountedRef.current || !openRef.current || gpsEpochRef.current !== gpsEpoch) {
          return;
        }
        const nextLat = pos.latitude;
        const nextLon = pos.longitude;
        setCoords({ lat: nextLat, lon: nextLon });
        setHasCoords(true);
        setLocatingGps(false);
        setMode('map');
        void populateReverseAddress(nextLat, nextLon);
      },
      () => {
        if (!mountedRef.current || !openRef.current || gpsEpochRef.current !== gpsEpoch) {
          return;
        }
        setLocatingGps(false);
        setFormError('Could not retrieve GPS location. Check location permissions or pick on the map.');
      },
      { enableHighAccuracy: false, timeout: 5000, maximumAge: 60000 }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const cleanLabel = label.replace(/[\x00-\x1f\x7f]/g, '').replace(/\s+/g, ' ').trim();
    const cleanAddress = address.replace(/[\x00-\x1f\x7f]/g, '').replace(/\s+/g, ' ').trim();

    if (cleanLabel.length < 1 || cleanLabel.length > 50) {
      setFormError('Please enter a location label (1–50 characters).');
      return;
    }
    if (!hasCoords || !Number.isFinite(coords.lat) || !Number.isFinite(coords.lon)) {
      setFormError('Please select a location from search results, GPS, or the map.');
      return;
    }
    if (cleanAddress.length < 1 || cleanAddress.length > 300) {
      setFormError('Please provide an address (1–300 characters).');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      await onSave({
        label: cleanLabel,
        address: cleanAddress,
        lat: Number(coords.lat.toFixed(6)),
        lon: Number(coords.lon.toFixed(6)),
        is_primary: isPrimary,
      });
      onOpenChange(false);
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Unable to save location.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-1.5rem)] sm:max-w-xl max-h-[90vh] overflow-y-auto bg-background text-foreground border-border p-4 sm:p-6">
        <DialogHeader className="text-left">
          <DialogTitle className="text-lg font-semibold text-foreground">
            {isEditMode ? 'Edit Saved Location' : 'Add Saved Location'}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Label frequently visited places so RideHub prioritizes them first in search.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 min-w-0">
          {/* Preset Label Pills */}
          <div className="space-y-2">
            <Label className="text-xs font-medium text-foreground">Label</Label>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_LOCATION_LABELS.map((preset) => {
                const Icon = getPresetIcon(preset);
                const active = !isCustomMode && label === preset;
                return (
                  <Button
                    key={preset}
                    type="button"
                    size="sm"
                    variant={active ? 'default' : 'outline'}
                    onClick={() => {
                      setIsCustomMode(false);
                      setLabel(preset);
                    }}
                    className="h-8 px-3 text-xs gap-1.5"
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {preset}
                  </Button>
                );
              })}
              <Button
                type="button"
                size="sm"
                variant={isCustomMode ? 'default' : 'outline'}
                onClick={() => {
                  setIsCustomMode(true);
                  if (
                    PRESET_LOCATION_LABELS.includes(
                      label as (typeof PRESET_LOCATION_LABELS)[number]
                    )
                  ) {
                    setLabel('');
                  }
                }}
                className="h-8 px-3 text-xs"
              >
                Custom
              </Button>
            </div>
            <Input
              id="location-label-input"
              value={label}
              onChange={(e) => {
                const val = e.target.value;
                setLabel(val);
                const matchesPreset = PRESET_LOCATION_LABELS.includes(
                  val as (typeof PRESET_LOCATION_LABELS)[number]
                );
                setIsCustomMode(!matchesPreset);
              }}
              placeholder="e.g., Home, Office, Gym, Mom's House"
              maxLength={50}
              className="h-9 text-sm"
            />
          </div>

          {/* Search Address vs Pick on Map Toggle */}
          <div className="space-y-2.5 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="Location selection mode"
                className="grid grid-cols-2 rounded-lg bg-muted p-1 border border-border w-full sm:w-auto sm:min-w-[260px]"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'search'}
                  onClick={() => handleModeChange('search')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    mode === 'search'
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Search className="h-3.5 w-3.5" />
                  Search Address
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'map'}
                  onClick={() => handleModeChange('map')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    mode === 'map'
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <MapIcon className="h-3.5 w-3.5" />
                  Pick on Map
                </button>
              </div>

              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleUseCurrentGps}
                disabled={locatingGps}
                className="h-8 text-xs gap-1.5 w-full sm:w-auto"
              >
                {locatingGps ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                ) : (
                  <LocateFixed className="h-3.5 w-3.5 text-primary" />
                )}
                Use current GPS location
              </Button>
            </div>

            {mode === 'search' ? (
              <div className="space-y-2">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search street, landmark, or neighborhood..."
                    className="pl-9 h-9 text-sm"
                  />
                </div>

                {searchQuery.trim().length >= 2 && (
                  <div className="rounded-lg border border-border bg-card max-h-48 overflow-y-auto divide-y divide-border">
                    {searchLoading ? (
                      <div className="flex items-center gap-2 px-3 py-3 text-xs text-muted-foreground">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                        Searching places...
                      </div>
                    ) : searchResults.length === 0 ? (
                      <div className="px-3 py-3 text-xs text-muted-foreground">
                        No places matched. Try another query or switch to Pick on Map.
                      </div>
                    ) : (
                      searchResults.map((result) => {
                        const rLat = parseFloat(String(result.lat));
                        const rLon = parseFloat(String(result.lon));
                        const selected =
                          hasCoords &&
                          Number.isFinite(rLat) &&
                          Number.isFinite(rLon) &&
                          Math.abs(coords.lat - rLat) < 0.0001 &&
                          Math.abs(coords.lon - rLon) < 0.0001;
                        return (
                          <button
                            key={String(result.place_id)}
                            type="button"
                            onClick={() => handleSelectSearchResult(result)}
                            className={`w-full text-left px-3 py-2.5 text-xs flex items-start gap-2 transition-colors hover:bg-accent ${
                              selected ? 'bg-accent/60' : ''
                            }`}
                          >
                            <MapPin className="h-3.5 w-3.5 mt-0.5 shrink-0 text-primary" />
                            <div className="min-w-0 flex-1">
                              <p className="text-foreground font-medium line-clamp-2">
                                {result.display_name}
                              </p>
                              {Number.isFinite(rLat) && Number.isFinite(rLon) && (
                                <p className="text-xs text-muted-foreground font-mono tabular-nums mt-0.5">
                                  {rLat.toFixed(4)}, {rLon.toFixed(4)}
                                </p>
                              )}
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            ) : (
              <LocationPickerMap
                lat={coords.lat}
                lon={coords.lon}
                onSelectCoords={handleMapSelectCoords}
                onAddressResolved={handleMapAddressResolved}
                onReverseStateChange={setReversing}
                onLocationError={setFormError}
              />
            )}
          </div>

          {/* Address & Coordinate Readout */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="location-address-input" className="text-xs font-medium text-foreground">
                Address
              </Label>
              <span className="text-xs font-mono tabular-nums text-muted-foreground">
                {reversing
                  ? 'Resolving address...'
                  : hasCoords
                  ? `${coords.lat.toFixed(5)}, ${coords.lon.toFixed(5)}`
                  : 'No coordinates selected'}
              </span>
            </div>
            <Input
              id="location-address-input"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Selected address appears here (you can refine it)"
              maxLength={300}
              className="h-9 text-sm"
            />
          </div>

          {/* Primary Location Toggle */}
          <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card p-3">
            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-1.5">
                <Star className="h-3.5 w-3.5 text-primary shrink-0" />
                <Label htmlFor="location-primary-switch" className="text-xs font-medium text-foreground">
                  Set as primary location
                </Label>
              </div>
              <p className="text-xs text-muted-foreground">
                Serves as your fallback 50 km search center when GPS is unavailable.
              </p>
            </div>
            <Switch
              id="location-primary-switch"
              checked={isPrimary}
              onCheckedChange={setIsPrimary}
            />
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive font-medium"
            >
              {formError}
            </div>
          )}

          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
              className="text-xs"
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving || reversing} className="text-xs">
              {saving ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                  Saving...
                </>
              ) : isEditMode ? (
                'Update Location'
              ) : (
                'Save Location'
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
