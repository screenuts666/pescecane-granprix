import { Injectable, computed, effect, signal } from '@angular/core';
import { onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { envDoc, getFirebaseDb } from '../firebase.client';
import {
  AppConfigDoc,
  CommanderRulesConfigDoc,
  ScoringConfigDoc,
  ThemeConfigDoc,
} from '../models/firestore.models';
import {
  DEFAULT_APP_CONFIG,
  DEFAULT_COMMANDER_RULES,
  DEFAULT_SCORING_CONFIG,
  DEFAULT_THEME_CONFIG,
} from '../seeds/initial-seed.data';

const LOCAL_THEME_KEY = 'pescecane_local_mode_v2';

function computeContrastColor(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#FFFFFF';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#081521' : '#FFFFFF';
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

  readonly localModeOverride = signal<'dark' | 'light' | null>(this.readStoredMode());
  readonly previewAccentHex = signal<string | null>(null);
  readonly previewMode = signal<'dark' | 'light' | null>(null);

  readonly activeMode = computed<'dark' | 'light'>(
    () => this.previewMode() ?? this.localModeOverride() ?? this.themeConfig().defaultMode ?? 'light',
  );

  readonly activeAccentHex = computed<string>(
    () => this.previewAccentHex() ?? this.themeConfig().accentColorHex ?? '#0B3954',
  );

  readonly activeAccentContrast = computed<string>(() =>
    computeContrastColor(this.activeAccentHex()),
  );

  constructor() {
    this.subscribeConfigs();

    effect(() => {
      if (typeof document === 'undefined') return;
      const mode = this.activeMode();
      const accent = this.activeAccentHex();
      const contrast = this.activeAccentContrast();
      const root = document.documentElement;
      root.setAttribute('data-theme', mode);
      root.style.setProperty('--pg-accent', accent);
      root.style.setProperty('--pg-accent-contrast', contrast);
    });
  }

  private readStoredMode(): 'dark' | 'light' | null {
    try {
      const val = localStorage.getItem(LOCAL_THEME_KEY);
      return val === 'dark' || val === 'light' ? val : null;
    } catch {
      return null;
    }
  }

  toggleLocalThemeMode(): void {
    const next = this.activeMode() === 'dark' ? 'light' : 'dark';
    this.localModeOverride.set(next);
    try {
      localStorage.setItem(LOCAL_THEME_KEY, next);
    } catch {
      // ignore storage errors
    }
  }

  setLocalPreviewTheme(accentHex: string | null, mode: 'dark' | 'light' | null): void {
    this.previewAccentHex.set(accentHex);
    this.previewMode.set(mode);
  }

  clearLocalPreview(): void {
    this.previewAccentHex.set(null);
    this.previewMode.set(null);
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
    defaultMode: 'dark' | 'light',
    updatedByUid: string,
  ): Promise<void> {
    const next: ThemeConfigDoc = {
      ...this.themeConfig(),
      schemaVersion: 2,
      defaultMode,
      accentColorHex,
      accentPresetName,
      updatedBy: updatedByUid,
    };
    await setDoc(envDoc(this.db, 'config', 'theme'), {
      ...next,
      updatedAt: serverTimestamp(),
    });
    this.clearLocalPreview();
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
          // Auto-upgrade legacy v1 dark/red config so old Artisan-like palette never overrides v2
          if (!data.schemaVersion || data.schemaVersion < 2 || data.accentColorHex === '#E63946') {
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
