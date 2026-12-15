export type TransitModeKind = 'metro' | 'bus' | 'combo' | 'road';

export interface LeafletModeColors {
  metroBlue: string;
  metroGreen: string;
  bus: string;
  combo: string;
  road: string;
}

export interface ModeStyleTokens {
  mode: TransitModeKind;
  cssVar: string;
  textClass: string;
  bgSoftClass: string;
  borderClass: string;
  borderLeftClass: string;
  badgeClass: string;
}

export interface CmrlLineStyleTokens {
  line: 'Blue' | 'Green' | 'Interchange';
  label: string;
  cssVar: string;
  textClass: string;
  bgSoftClass: string;
  borderClass: string;
  dotClass: string;
}

export const MODE_CSS_VARS = {
  metro: 'hsl(var(--mode-metro))',
  metroForeground: 'hsl(var(--mode-metro-foreground))',
  bus: 'hsl(var(--mode-bus))',
  busForeground: 'hsl(var(--mode-bus-foreground))',
  combo: 'hsl(var(--mode-combo))',
  comboForeground: 'hsl(var(--mode-combo-foreground))',
  metroBlueLine: 'hsl(var(--metro-blue-line))',
  metroGreenLine: 'hsl(var(--metro-green-line))',
} as const;

export const MODE_STYLE_MAP: Record<TransitModeKind, ModeStyleTokens> = {
  metro: {
    mode: 'metro',
    cssVar: MODE_CSS_VARS.metro,
    textClass: 'text-mode-metro',
    bgSoftClass: 'bg-mode-metro/10',
    borderClass: 'border-mode-metro/40',
    borderLeftClass: 'border-l-4 border-l-mode-metro',
    badgeClass: 'bg-mode-metro text-mode-metro-foreground hover:bg-mode-metro/90',
  },
  bus: {
    mode: 'bus',
    cssVar: MODE_CSS_VARS.bus,
    textClass: 'text-mode-bus',
    bgSoftClass: 'bg-mode-bus/10',
    borderClass: 'border-mode-bus/40',
    borderLeftClass: 'border-l-4 border-l-mode-bus',
    badgeClass: 'bg-mode-bus text-mode-bus-foreground hover:bg-mode-bus/90',
  },
  combo: {
    mode: 'combo',
    cssVar: MODE_CSS_VARS.combo,
    textClass: 'text-mode-combo',
    bgSoftClass: 'bg-mode-combo/10',
    borderClass: 'border-mode-combo/40',
    borderLeftClass: 'border-l-4 border-l-mode-combo',
    badgeClass: 'bg-mode-combo text-mode-combo-foreground hover:bg-mode-combo/90',
  },
  road: {
    mode: 'road',
    cssVar: 'hsl(var(--primary))',
    textClass: 'text-primary',
    bgSoftClass: 'bg-primary/10',
    borderClass: 'border-border',
    borderLeftClass: '',
    badgeClass: 'bg-primary text-primary-foreground hover:bg-primary/90',
  },
};

export function normalizeTransitMode(mode: string): TransitModeKind {
  const normalized = (mode || '').trim().toLowerCase();
  if (normalized === 'metro' || normalized === 'metro_only' || normalized === 'train') {
    return 'metro';
  }
  if (normalized === 'bus' || normalized === 'bus_only') {
    return 'bus';
  }
  if (normalized === 'combo' || normalized === 'bus_plus_metro' || normalized === 'bus+metro') {
    return 'combo';
  }
  return 'road';
}

export function getModeStyle(mode: string): ModeStyleTokens {
  return MODE_STYLE_MAP[normalizeTransitMode(mode)];
}

export function getCmrlLineStyle(linesOrLine: string | string[]): CmrlLineStyleTokens {
  const lines = Array.isArray(linesOrLine) ? linesOrLine : [linesOrLine];
  const hasBlue = lines.some((l) => l.toLowerCase().includes('blue'));
  const hasGreen = lines.some((l) => l.toLowerCase().includes('green'));

  if (hasBlue && hasGreen) {
    return {
      line: 'Interchange',
      label: 'Blue + Green Interchange',
      cssVar: MODE_CSS_VARS.metroBlueLine,
      textClass: 'text-mode-metro',
      bgSoftClass: 'bg-mode-metro/10',
      borderClass: 'border-mode-metro/40',
      dotClass: 'bg-metro-blue ring-2 ring-metro-green',
    };
  }
  if (hasGreen) {
    return {
      line: 'Green',
      label: 'Green Line',
      cssVar: MODE_CSS_VARS.metroGreenLine,
      textClass: 'text-metro-green',
      bgSoftClass: 'bg-metro-green/10',
      borderClass: 'border-metro-green/40',
      dotClass: 'bg-metro-green',
    };
  }
  return {
    line: 'Blue',
    label: 'Blue Line',
    cssVar: MODE_CSS_VARS.metroBlueLine,
    textClass: 'text-metro-blue',
    bgSoftClass: 'bg-metro-blue/10',
    borderClass: 'border-metro-blue/40',
    dotClass: 'bg-metro-blue',
  };
}

/**
 * Returns resolved hex colors for Leaflet vector layers (L.polyline / L.circleMarker),
 * which do not automatically repaint from CSS variables on light/dark theme toggle.
 */
export function getLeafletModeColors(theme: 'light' | 'dark'): LeafletModeColors {
  if (theme === 'dark') {
    return {
      metroBlue: '#38BDF8',
      metroGreen: '#34D399',
      bus: '#F59E0B',
      combo: '#A78BFA',
      road: '#94A3B8',
    };
  }
  return {
    metroBlue: '#0284C7',
    metroGreen: '#059669',
    bus: '#D97706',
    combo: '#7C3AED',
    road: '#475569',
  };
}
