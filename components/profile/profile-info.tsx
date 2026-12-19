'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/components/auth/auth-context';
import { useProfile } from '@/components/profile/profile-context';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { Calendar, Check, Loader2, MapPin, Pencil, X, Zap } from 'lucide-react';

function getInitials(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return 'U';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}

function formatMemberSince(createdAt?: string | null): string {
  if (createdAt) {
    const parsed = new Date(createdAt);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    }
  }
  return new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export function ProfileInfo() {
  const { user, isGuest } = useAuth();
  const { profile, displayName, savedLocations, primaryLocation, updateDisplayName } = useProfile();
  const { toast } = useToast();

  const [editing, setEditing] = useState(false);
  const [nameInput, setNameInput] = useState(displayName);
  const [saving, setSaving] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!editing) {
      setNameInput(profile?.display_name ?? (isGuest ? 'Guest User' : user?.username || ''));
    }
  }, [editing, profile?.display_name, isGuest, user?.username]);

  const handle = isGuest ? 'guest' : user?.username || 'guest';
  const initials = getInitials(displayName);

  const startEditing = () => {
    setNameInput(profile?.display_name ?? (isGuest ? '' : user?.username || ''));
    setValidationError(null);
    setEditing(true);
  };

  const cancelEditing = () => {
    setEditing(false);
    setValidationError(null);
    setNameInput(displayName);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const cleaned = nameInput.replace(/[\x00-\x1f\x7f]/g, '').replace(/\s+/g, ' ').trim();
    if (cleaned.length < 1 || cleaned.length > 60) {
      setValidationError('Profile name must be between 1 and 60 characters.');
      return;
    }

    setSaving(true);
    setValidationError(null);
    try {
      await updateDisplayName(cleaned);
      setEditing(false);
      toast({
        title: 'Profile name updated',
        description: isGuest
          ? 'Saved locally in guest preview mode.'
          : `Your profile name is now ${cleaned}.`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to update profile name.';
      setValidationError(msg);
      toast({
        title: 'Could not update name',
        description: msg,
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col items-center text-center w-full min-w-0">
      <div
        className="w-20 h-20 mb-4 rounded-full bg-primary/15 border border-primary/25 text-primary flex items-center justify-center text-2xl font-bold select-none"
        aria-hidden="true"
      >
        {initials}
      </div>

      {editing ? (
        <form onSubmit={handleSave} className="w-full space-y-2.5 text-left">
          <div className="space-y-1">
            <label
              htmlFor="profile-display-name"
              className="text-xs font-medium text-muted-foreground block"
            >
              Display name
            </label>
            <Input
              id="profile-display-name"
              value={nameInput}
              onChange={(e) => {
                setNameInput(e.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder={isGuest ? 'Guest User' : user?.username || 'Enter display name'}
              maxLength={60}
              autoFocus
              disabled={saving}
              aria-invalid={Boolean(validationError)}
              className="h-9 text-sm"
            />
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>1–60 characters</span>
              <span className="tabular-nums">{nameInput.trim().length}/60</span>
            </div>
          </div>

          {validationError && (
            <p role="alert" className="text-xs text-destructive font-medium">
              {validationError}
            </p>
          )}

          <div className="flex items-center gap-2 pt-1">
            <Button type="submit" size="sm" className="flex-1" disabled={saving}>
              {saving ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Check className="h-3.5 w-3.5 mr-1.5" />
                  Save
                </>
              )}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={cancelEditing}
              disabled={saving}
            >
              <X className="h-3.5 w-3.5 mr-1" />
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <div className="w-full min-w-0 flex flex-col items-center">
          <div className="flex items-center justify-center gap-2 max-w-full">
            <h3 className="text-xl font-bold text-foreground truncate">{displayName}</h3>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={startEditing}
              aria-label="Edit profile name"
              title="Edit profile name"
              className="h-8 w-8 shrink-0 text-muted-foreground hover:text-foreground"
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          </div>
          <p className="text-sm text-muted-foreground truncate max-w-full">@{handle}</p>
        </div>
      )}

      {isGuest && (
        <div className="mt-3 w-full rounded-lg border border-border bg-muted/50 px-3 py-2 text-xs text-muted-foreground flex items-start gap-2 text-left">
          <Zap className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
          <span>Saved locally in guest mode — sign in to sync across devices</span>
        </div>
      )}

      <div className="space-y-2.5 mt-4 pt-4 border-t border-border w-full text-left">
        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="flex items-center gap-2 min-w-0">
            <Calendar className="h-4 w-4 shrink-0" />
            <span className="truncate">
              {isGuest ? 'Guest preview session' : `Member since ${formatMemberSince(profile?.created_at)}`}
            </span>
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="flex items-center gap-2 text-muted-foreground min-w-0">
            <MapPin className="h-4 w-4 shrink-0 text-primary" />
            <span className="truncate">
              {primaryLocation
                ? `Primary: ${primaryLocation.label}`
                : 'No primary place set'}
            </span>
          </span>
          <Badge variant="secondary" className="shrink-0 tabular-nums text-xs">
            {savedLocations.length} saved
          </Badge>
        </div>
      </div>
    </div>
  );
}
