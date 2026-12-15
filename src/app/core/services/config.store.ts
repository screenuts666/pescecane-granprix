import { Injectable, computed, effect, signal } from '@angular/core';
import { onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { envDoc, getFirebaseDb } from '../firebase.client';
import {
  AppConfigDoc,
  CommanderRulesConfigDoc,
  ScoringConfigDoc,
  ThemeConfigDoc,
  VisualStyleId,
} from '../models/firestore.models';
import {
  DEFAULT_APP_CONFIG,
  DEFAULT_COMMANDER_RULES,
  DEFAULT_SCORING_CONFIG,
  DEFAULT_THEME_CONFIG,
} from '../seeds/initial-seed.data';

const LOCAL_STYLE_KEY = 'pescecane_local_style_v4';

export interface VisualStyleMeta {
  id: VisualStyleId;
  label: string;
  subtitle: string;
  mode: 'light' | 'dark';
  defaultAccentHex: string;
  swatchBg: string;
  swatchSurface: string;
  swatchAccent: string;
}

export const VISUAL_STYLES: VisualStyleMeta[] = [
  {
    id: 'pub_dark',
    label: 'Abisso Pelagico (Default)',
    subtitle: 'Blu notte profondo come il panno del trofeo, azzurro oceano e oro caldo.',
    mode: 'dark',
    defaultAccentHex: '#2196F3',
    swatchBg: '#08111E',
    swatchSurface: '#101D2F',
    swatchAccent: '#E2B04A',
  },
  {
    id: 'club_sport',
    label: 'Club Marino (Chiaro)',
    subtitle: 'Sfondo ghiaccio nitido, card bianche staccate bene e blu cobalto vivo.',
    mode: 'light',
    defaultAccentHex: '#0B5CAD',
    swatchBg: '#E9EFF7',
    swatchSurface: '#FFFFFF',
    swatchAccent: '#0B5CAD',
  },
  {
    id: 'editorial_warm',
    label: 'Circolo Avorio (Caldo)',
    subtitle: 'Carta avorio calda, inchiostro profondo e dettagli in bronzo/oro.',
    mode: 'light',
    defaultAccentHex: '#123C52',
    swatchBg: '#F3EDE2',
    swatchSurface: '#FFFDF8',
    swatchAccent: '#A66D23',
  },
];

function computeContrastColor(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#FFFFFF';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#08111E' : '#FFFFFF';
}

function isValidStyleId(val: unknown): val is VisualStyleId {
  return val === 'club_sport' || val === 'pub_dark' || val === 'editorial_warm';
}

@Injectable({ providedIn: 'root' })
export class ConfigStore {
  private readonly db = getFirebaseDb();

  readonly appConfig = signal<AppConfigDoc>(DEFAULT_APP_CONFIG);
  readonly themeConfig = signal<ThemeConfigDoc>(DEFAULT_THEME_CONFIG);
  readonly scoringConfig = signal<ScoringConfigDoc>(DEFAULT_SCORING_CONFIG);
  readonly rulesConfig = signal<CommanderRulesConfigDoc>(DEFAULT_COMMANDER_RULES);

  readonly isUsingFallbackAppConfig = signal<boolean>(true);
  readonly isUsingFallbackRules = signal<boolean>(true);
  readonly firestoreReachable = signal<boolean>(false);

  readonly localStyleOverride = signal<VisualStyleId | null>(this.readStoredStyle());
  readonly previewStyle = signal<VisualStyleId | null>(null);
  readonly previewAccentHex = signal<string | null>(null);

  readonly activeStyle = computed<VisualStyleId>(() => {
    const p = this.previewStyle();
    if (p) return p;
    const local = this.localStyleOverride();
    if (local) return local;
    const remote = this.themeConfig().visualStyle;
    if (isValidStyleId(remote)) return remote;
    return this.themeConfig().defaultMode === 'light' ? 'club_sport' : 'pub_dark';
  });

  readonly activeMode = computed<'dark' | 'light'>(() =>
    this.activeStyle() === 'pub_dark' ? 'dark' : 'light',
  );

  readonly activeStyleLabel = computed<string>(
    () => VISUAL_STYLES.find((s) => s.id === this.activeStyle())?.label ?? 'Abisso Pelagico',
  );

  readonly activeAccentHex = computed<string>(() => {
    if (this.previewAccentHex()) return this.previewAccentHex()!;
    const remoteAccent = this.themeConfig().accentColorHex;
    const style = this.activeStyle();
    if (style === 'pub_dark' && (!remoteAccent || remoteAccent === '#0F4C75' || remoteAccent === '#0B3954' || remoteAccent === '#123C52')) {
      return '#2196F3';
    }
    if (style === 'club_sport' && (!remoteAccent || remoteAccent === '#0F4C75' || remoteAccent === '#2196F3')) {
      return '#0B5CAD';
    }
    if (style === 'editorial_warm' && (!remoteAccent || remoteAccent === '#2196F3' || remoteAccent === '#0B5CAD')) {
      return '#123C52';
    }
    return remoteAccent || '#2196F3';
  });

  readonly activeAccentContrast = computed<string>(() =>
    computeContrastColor(this.activeAccentHex()),
  );

  constructor() {
    this.subscribeConfigs();

    effect(() => {
      if (typeof document === 'undefined') return;
      const style = this.activeStyle();
      const mode = this.activeMode();
      const accent = this.activeAccentHex();
      const contrast = this.activeAccentContrast();
      const root = document.documentElement;
      root.setAttribute('data-style', style);
      root.setAttribute('data-theme', mode);
      root.style.setProperty('--pg-accent', accent);
      root.style.setProperty('--pg-accent-contrast', contrast);
    });
  }

  private readStoredStyle(): VisualStyleId | null {
    try {
      const val = localStorage.getItem(LOCAL_STYLE_KEY);
      return isValidStyleId(val) ? val : null;
    } catch {
      return null;
    }
  }

  setLocalVisualStyle(style: VisualStyleId | null): void {
    this.localStyleOverride.set(style);
    try {
      if (style) {
        localStorage.setItem(LOCAL_STYLE_KEY, style);
      } else {
        localStorage.removeItem(LOCAL_STYLE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }

  toggleLocalThemeMode(): void {
    const next: VisualStyleId = this.activeStyle() === 'pub_dark' ? 'club_sport' : 'pub_dark';
    this.setLocalVisualStyle(next);
  }

  setLocalPreviewStyle(style: VisualStyleId | null, accentHex: string | null): void {
    this.previewStyle.set(style);
    this.previewAccentHex.set(accentHex);
  }

  setLocalPreviewTheme(accentHex: string | null, mode: 'dark' | 'light' | null): void {
    this.previewAccentHex.set(accentHex);
    this.previewStyle.set(mode === 'dark' ? 'pub_dark' : mode === 'light' ? 'club_sport' : null);
  }

  clearLocalPreview(): void {
    this.previewStyle.set(null);
    this.previewAccentHex.set(null);
  }

  async saveAppConfig(partial: Partial<AppConfigDoc>, updatedByUid: string): Promise<void> {
    const merged: AppConfigDoc = {
      ...this.appConfig(),
      ...partial,
      updatedBy: updatedByUid,
    };
    await setDoc(envDoc(this.db, 'config', 'app'), {
      ...merged,
      updatedAt: serverTimestamp(),
    });
  }

  async saveThemeConfig(
    accentColorHex: string,
    accentPresetName: string,
    visualStyle: VisualStyleId,
    updatedByUid: string,
  ): Promise<void> {
    const mode: 'dark' | 'light' = visualStyle === 'pub_dark' ? 'dark' : 'light';
    const next: ThemeConfigDoc = {
      ...this.themeConfig(),
      schemaVersion: 4,
      visualStyle,
      defaultMode: mode,
      accentColorHex,
      accentPresetName,
      updatedBy: updatedByUid,
    };
    await setDoc(envDoc(this.db, 'config', 'theme'), {
      ...next,
      updatedAt: serverTimestamp(),
    });
    this.clearLocalPreview();
    this.setLocalVisualStyle(null);
  }

  async saveScoringConfig(next: ScoringConfigDoc, updatedByUid: string): Promise<void> {
    await setDoc(envDoc(this.db, 'config', 'scoring'), {
      ...next,
      updatedBy: updatedByUid,
      updatedAt: serverTimestamp(),
    });
  }

  async saveRulesConfig(next: CommanderRulesConfigDoc, updatedByUid: string): Promise<void> {
    await setDoc(envDoc(this.db, 'config', 'rules_commander'), {
      ...next,
      updatedBy: updatedByUid,
      updatedAt: serverTimestamp(),
    });
  }

  private subscribeConfigs(): void {
    onSnapshot(
      envDoc(this.db, 'config', 'app'),
      (snap) => {
        this.firestoreReachable.set(true);
        if (snap.exists()) {
          this.appConfig.set(snap.data() as AppConfigDoc);
          this.isUsingFallbackAppConfig.set(false);
        } else {
          this.appConfig.set(DEFAULT_APP_CONFIG);
          this.isUsingFallbackAppConfig.set(true);
        }
      },
      () => {
        this.isUsingFallbackAppConfig.set(true);
      },
    );

    onSnapshot(
      envDoc(this.db, 'config', 'theme'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as ThemeConfigDoc;
          if (!data.schemaVersion || data.schemaVersion < 4 || data.accentColorHex === '#E63946') {
            this.themeConfig.set(DEFAULT_THEME_CONFIG);
          } else {
            this.themeConfig.set(data);
          }
        } else {
          this.themeConfig.set(DEFAULT_THEME_CONFIG);
        }
      },
      () => {
        this.themeConfig.set(DEFAULT_THEME_CONFIG);
      },
    );

    onSnapshot(
      envDoc(this.db, 'config', 'scoring'),
      (snap) => {
        if (snap.exists()) {
          this.scoringConfig.set(snap.data() as ScoringConfigDoc);
        } else {
          this.scoringConfig.set(DEFAULT_SCORING_CONFIG);
        }
      },
      () => {
        this.scoringConfig.set(DEFAULT_SCORING_CONFIG);
      },
    );

    onSnapshot(
      envDoc(this.db, 'config', 'rules_commander'),
      (snap) => {
        if (snap.exists()) {
          this.rulesConfig.set(snap.data() as CommanderRulesConfigDoc);
          this.isUsingFallbackRules.set(false);
        } else {
          this.rulesConfig.set(DEFAULT_COMMANDER_RULES);
          this.isUsingFallbackRules.set(true);
        }
      },
      () => {
        this.rulesConfig.set(DEFAULT_COMMANDER_RULES);
        this.isUsingFallbackRules.set(true);
      },
    );
  }
}
