'use client';

import { useState } from 'react';
import { useAuth } from '@/components/auth/auth-context';
import { LocationPickerModal } from '@/components/profile/location-picker-modal';
import {
  MAX_SAVED_LOCATIONS,
  useProfile,
} from '@/components/profile/profile-context';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import type { SavedLocation, SavedLocationCreate } from '@/types/profile';
import {
  Briefcase,
  Dumbbell,
  Home,
  Loader2,
  MapPin,
  Pencil,
  Plane,
  Plus,
  Star,
  Trash2,
  Zap,
} from 'lucide-react';

function getCategoryIcon(label: string) {
  const lower = label.trim().toLowerCase();
  if (lower.includes('home')) return Home;
  if (lower.includes('office') || lower.includes('work')) return Briefcase;
  if (lower.includes('gym') || lower.includes('fitness')) return Dumbbell;
  if (lower.includes('airport') || lower.includes('terminal')) return Plane;
  return MapPin;
}

export function SavedLocations() {
  const { isGuest } = useAuth();
  const {
    savedLocations,
    loading,
    error,
    refreshProfile,
    addSavedLocation,
    updateSavedLocation,
    deleteSavedLocation,
  } = useProfile();
  const { toast } = useToast();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingLocation, setEditingLocation] = useState<SavedLocation | null>(null);
  const [presetLabel, setPresetLabel] = useState<string | undefined>(undefined);
  const [deleteTarget, setDeleteTarget] = useState<SavedLocation | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [settingPrimaryId, setSettingPrimaryId] = useState<string | null>(null);

  const atLimit = savedLocations.length >= MAX_SAVED_LOCATIONS;

  const openAddModal = (starterLabel?: string) => {
    setEditingLocation(null);
    setPresetLabel(starterLabel);
    setModalOpen(true);
  };

  const openEditModal = (loc: SavedLocation) => {
    setEditingLocation(loc);
    setPresetLabel(undefined);
    setModalOpen(true);
  };

  const handleSaveLocation = async (payload: SavedLocationCreate) => {
    if (editingLocation) {
      await updateSavedLocation(editingLocation.id, payload);
      toast({
        title: 'Location updated',
        description: `${payload.label} has been updated.`,
      });
    } else {
      await addSavedLocation(payload);
      toast({
        title: 'Location saved',
        description: `${payload.label} added to your saved places.`,
      });
    }
  };

  const handleSetPrimary = async (loc: SavedLocation) => {
    if (loc.is_primary || settingPrimaryId) return;
    setSettingPrimaryId(loc.id);
    try {
      await updateSavedLocation(loc.id, { is_primary: true });
      toast({
        title: 'Primary location updated',
        description: `${loc.label} is now your fallback 50 km search center.`,
      });
    } catch (err: unknown) {
      toast({
        title: 'Could not set primary location',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setSettingPrimaryId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deletingId) return;
    const target = deleteTarget;
    setDeletingId(target.id);
    try {
      await deleteSavedLocation(target.id);
      setDeleteTarget(null);
      toast({
        title: 'Location removed',
        description: `${target.label} was deleted from your saved places.`,
      });
    } catch (err: unknown) {
      toast({
        title: 'Delete failed',
        description: err instanceof Error ? err.message : 'Unable to delete location.',
        variant: 'destructive',
      });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-4 w-full min-w-0">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <p className="text-xs text-muted-foreground">
            Saved places appear first when searching routes.
          </p>
          <Badge variant="secondary" className="tabular-nums text-xs shrink-0">
            {savedLocations.length} / {MAX_SAVED_LOCATIONS}
          </Badge>
        </div>

        <Button
          type="button"
          size="sm"
          onClick={() => openAddModal()}
          disabled={atLimit}
          className="text-xs gap-1.5 w-full sm:w-auto shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Location
        </Button>
      </div>

      {isGuest && (
        <div className="rounded-lg border border-border bg-muted/50 px-3 py-2.5 text-xs text-muted-foreground flex items-start gap-2">
          <Zap className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
          <span>Saved locally in guest mode — sign in to sync across devices</span>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-xs text-destructive flex flex-wrap items-center justify-between gap-2">
          <span>{error}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void refreshProfile()}
            className="h-7 text-xs"
          >
            Retry
          </Button>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full rounded-lg" />
          <Skeleton className="h-24 w-full rounded-lg" />
        </div>
      ) : savedLocations.length === 0 ? (
        <Card className="border-dashed border-border bg-card">
          <CardContent className="p-6 text-center space-y-4">
            <div className="mx-auto w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center">
              <MapPin className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-foreground">
                No saved locations yet
              </h3>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                Save your Home, Office, or frequent stops to pick them instantly in route
                search and anchor local 50 km geocoding.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => openAddModal('Home')}
                className="text-xs gap-1.5"
              >
                <Home className="h-3.5 w-3.5 text-primary" />
                Add Home
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => openAddModal('Office')}
                className="text-xs gap-1.5"
              >
                <Briefcase className="h-3.5 w-3.5 text-primary" />
                Add Office
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {savedLocations.map((loc) => {
            const Icon = getCategoryIcon(loc.label);
            const isSettingPrimary = settingPrimaryId === loc.id;
            return (
              <Card
                key={loc.id}
                className="border-border bg-card hover:bg-accent/20 transition-colors"
              >
                <CardContent className="p-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 min-w-0">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div className="w-9 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0 mt-0.5">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-foreground truncate">
                            {loc.label}
                          </span>
                          {loc.is_primary && (
                            <Badge className="text-xs gap-1 px-2 py-0.5">
                              <Star className="h-3 w-3 fill-current" />
                              Primary
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground break-words">
                          {loc.address}
                        </p>
                        <p className="text-xs font-mono tabular-nums text-muted-foreground">
                          {loc.lat.toFixed(5)}, {loc.lon.toFixed(5)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0 sm:justify-end">
                      {!loc.is_primary && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => void handleSetPrimary(loc)}
                          disabled={isSettingPrimary}
                          className="h-8 px-2.5 text-xs gap-1"
                        >
                          {isSettingPrimary ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Star className="h-3.5 w-3.5" />
                          )}
                          Set primary
                        </Button>
                      )}
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() => openEditModal(loc)}
                        aria-label={`Edit ${loc.label}`}
                        title={`Edit ${loc.label}`}
                        className="h-8 w-8 text-muted-foreground hover:text-foreground"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() => setDeleteTarget(loc)}
                        aria-label={`Delete ${loc.label}`}
                        title={`Delete ${loc.label}`}
                        className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <LocationPickerModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        initialLocation={editingLocation}
        initialPresetLabel={presetLabel}
        onSave={handleSaveLocation}
      />

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deletingId) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent className="w-[calc(100vw-1.5rem)] sm:max-w-md bg-background text-foreground border-border">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base font-semibold text-foreground">
              Delete saved location?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-muted-foreground">
              {deleteTarget
                ? `Remove "${deleteTarget.label}" (${deleteTarget.address}) from your saved places? This action cannot be undone.`
                : 'This action cannot be undone.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={Boolean(deletingId)} className="text-xs">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmDelete();
              }}
              disabled={Boolean(deletingId)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 text-xs"
            >
              {deletingId ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                  Deleting...
                </>
              ) : (
                'Delete'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
