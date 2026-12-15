import { Location } from '@angular/common';
import { Injectable, computed, inject, signal } from '@angular/core';
import { NavigationEnd, NavigationStart, Router } from '@angular/router';
import { filter } from 'rxjs';

const NAV_STORAGE_KEY = 'pescecane_nav_state_v1';
const MAX_STACK = 50;

interface PersistedNavState {
  stack: string[];
  lastAppUrlBeforeBackoffice: string;
  lastTabUrls: Record<string, string>;
  scrollMap: Record<string, number>;
}

@Injectable({ providedIn: 'root' })
export class NavigationHistoryService {
  private readonly router = inject(Router);
  private readonly location = inject(Location);

  private pendingPopState = false;
  private inSessionNavigations = 0;

  readonly stack = signal<string[]>([]);
  readonly lastAppUrlBeforeBackoffice = signal<string>('/tabs/evento');
  readonly lastTabUrls = signal<Record<string, string>>({});
  readonly scrollMap = signal<Record<string, number>>({});
  readonly lastTriggerWasPopState = signal<boolean>(false);

  readonly currentUrl = computed<string>(() => {
    const s = this.stack();
    return s.length > 0 ? s[s.length - 1] : this.router.url || '/tabs/evento';
  });

  readonly previousUrl = computed<string | null>(() => {
    const s = this.stack();
    return s.length >= 2 ? s[s.length - 2] : null;
  });

  readonly canGoBack = computed<boolean>(() => this.previousUrl() !== null);

  constructor() {
    this.restoreState();

    this.router.events
      .pipe(filter((ev): ev is NavigationStart => ev instanceof NavigationStart))
      .subscribe((ev) => {
        this.pendingPopState = ev.navigationTrigger === 'popstate';
      });

    this.router.events
      .pipe(filter((ev): ev is NavigationEnd => ev instanceof NavigationEnd))
      .subscribe((ev) => {
        const url = ev.urlAfterRedirects || ev.url;
        const wasPop = this.pendingPopState;
        this.pendingPopState = false;
        this.lastTriggerWasPopState.set(wasPop);

        this.recordUrl(url, wasPop);
        if (this.stack().length > 1 || this.inSessionNavigations > 0) {
          this.inSessionNavigations++;
        } else {
          // First NavigationEnd after boot
          this.inSessionNavigations = 0;
        }
      });
  }

  private recordUrl(url: string, isPopState: boolean): void {
    const currentStack = [...this.stack()];

    if (isPopState && currentStack.length >= 2 && currentStack[currentStack.length - 2] === url) {
      currentStack.pop();
    } else if (currentStack[currentStack.length - 1] !== url) {
      currentStack.push(url);
      if (currentStack.length > MAX_STACK) {
        currentStack.splice(0, currentStack.length - MAX_STACK);
      }
    }

    this.stack.set(currentStack);

    // Remember last app view before entering /backoffice
    if (!url.startsWith('/backoffice') && !url.startsWith('/tabs/profilo?returnUrl=')) {
      this.lastAppUrlBeforeBackoffice.set(url);
    }

    // Remember last full URL (with query params) for each tab
    if (url.startsWith('/tabs/')) {
      const tabPart = url.slice('/tabs/'.length).split('?')[0].split('/')[0];
      if (tabPart) {
        this.lastTabUrls.update((prev) => ({
          ...prev,
          [tabPart]: url,
        }));
      }
    }

    this.persistState();
  }

  lastTabUrl(tabName: string, fallback: string): string {
    return this.lastTabUrls()[tabName] ?? fallback;
  }

  sanitizeReturnUrl(raw: string | null | undefined, fallback = '/tabs/evento'): string {
    if (!raw || typeof raw !== 'string') return fallback;
    const trimmed = raw.trim();
    if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return fallback;
    if (trimmed.startsWith('/tabs/profilo')) return fallback;
    return trimmed;
  }

  describeUrl(url: string | null | undefined): string {
    if (!url) return 'Evento';
    const [path, qs] = url.split('?');
    const params = new URLSearchParams(qs ?? '');

    if (path.startsWith('/backoffice')) {
      const tab = params.get('tab');
      if (tab === 'dev') return 'Impostazioni & Stili';
      if (tab === 'regole') return 'Gestione Banlist';
      if (tab === 'evento') return 'Eventi & Avvisi';
      return 'Plancia Master';
    }
    if (path.startsWith('/tabs/evento')) {
      const view = params.get('view');
      if (view === 'standings') return 'Classifica';
      if (view === 'players') return "Chi c'è";
      if (view === 'hub') return 'Info Evento';
      if (view === 'live') return 'Il tuo turno';
      return 'Torneo';
    }
    if (path.startsWith('/tabs/regole')) {
      if (params.get('card')) return 'Lista Banlist';
      if (params.get('tab') === 'banlist') return 'Banlist';
      return 'Regole';
    }
    if (path.startsWith('/tabs/limited')) return 'Limited';
    if (path.startsWith('/tabs/campionato')) {
      return params.get('track') === 'limited' ? 'Campionato Limited' : 'Campionato';
    }
    if (path.startsWith('/tabs/profilo')) return 'Profilo';
    if (path.startsWith('/tv')) return 'TV Sala';
    return 'Indietro';
  }

  async goBack(fallbackUrl = '/tabs/evento'): Promise<void> {
    const prev = this.previousUrl();
    if (prev) {
      if (
        this.inSessionNavigations > 0 &&
        typeof window !== 'undefined' &&
        window.history.length > 1
      ) {
        this.location.back();
        return;
      }

      // After a full page refresh, sessionStorage still knows the previous view
      const nextStack = this.stack().slice(0, -1);
      this.stack.set(nextStack);
      this.lastTriggerWasPopState.set(true);
      this.persistState();
      await this.router.navigateByUrl(prev, { replaceUrl: true });
      return;
    }

    await this.router.navigateByUrl(fallbackUrl);
  }

  async exitBackoffice(): Promise<void> {
    const target = this.lastAppUrlBeforeBackoffice() || '/tabs/evento';
    await this.router.navigateByUrl(target);
  }

  saveScroll(url: string, top: number): void {
    const cleanTop = Math.max(0, Math.round(top));
    this.scrollMap.update((prev) => ({
      ...prev,
      [url]: cleanTop,
    }));
    this.persistState();
  }

  getScroll(url: string): number {
    return this.scrollMap()[url] ?? 0;
  }

  private persistState(): void {
    try {
      if (typeof sessionStorage === 'undefined') return;
      const state: PersistedNavState = {
        stack: this.stack(),
        lastAppUrlBeforeBackoffice: this.lastAppUrlBeforeBackoffice(),
        lastTabUrls: this.lastTabUrls(),
        scrollMap: this.scrollMap(),
      };
      sessionStorage.setItem(NAV_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota errors
    }
  }

  private restoreState(): void {
    try {
      if (typeof sessionStorage === 'undefined') return;
      const raw = sessionStorage.getItem(NAV_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<PersistedNavState>;
      if (Array.isArray(parsed.stack)) {
        this.stack.set(parsed.stack.filter((x): x is string => typeof x === 'string'));
      }
      if (typeof parsed.lastAppUrlBeforeBackoffice === 'string') {
        this.lastAppUrlBeforeBackoffice.set(parsed.lastAppUrlBeforeBackoffice);
      }
      if (parsed.lastTabUrls && typeof parsed.lastTabUrls === 'object') {
        this.lastTabUrls.set(parsed.lastTabUrls);
      }
      if (parsed.scrollMap && typeof parsed.scrollMap === 'object') {
        this.scrollMap.set(parsed.scrollMap);
      }
    } catch {
      // ignore malformed sessionStorage
    }
  }
}
