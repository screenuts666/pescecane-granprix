import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { NavigationHistoryService } from './navigation-history.service';

@Component({ template: '', standalone: true })
class DummyRouteComponent {}

describe('NavigationHistoryService', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  function setupService(): { service: NavigationHistoryService; router: Router } {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'tabs/evento', component: DummyRouteComponent },
          { path: 'tabs/regole', component: DummyRouteComponent },
          { path: 'tabs/campionato', component: DummyRouteComponent },
          { path: 'tabs/profilo', component: DummyRouteComponent },
          { path: 'backoffice', component: DummyRouteComponent },
        ]),
      ],
    });
    const service = TestBed.inject(NavigationHistoryService);
    const router = TestBed.inject(Router);
    return { service, router };
  }

  it('tracks stack, previousUrl, lastTabUrl, and lastAppUrlBeforeBackoffice across sub-views', async () => {
    const { service, router } = setupService();

    await router.navigateByUrl('/tabs/evento');
    await router.navigateByUrl('/tabs/evento?view=standings');
    await router.navigateByUrl('/tabs/profilo');
    await router.navigateByUrl('/backoffice?tab=dev');
    await router.navigateByUrl('/backoffice?tab=regole');

    expect(service.currentUrl()).toBe('/backoffice?tab=regole');
    expect(service.previousUrl()).toBe('/backoffice?tab=dev');
    expect(service.canGoBack()).toBe(true);
    expect(service.lastTabUrl('evento', '/tabs/evento')).toBe('/tabs/evento?view=standings');
    expect(service.lastAppUrlBeforeBackoffice()).toBe('/tabs/profilo');
    expect(service.describeUrl('/tabs/evento?view=standings')).toBe('Classifica');
    expect(service.describeUrl('/backoffice?tab=dev')).toBe('Impostazioni & Stili');
  });

  it('persists and restores history from sessionStorage across page reloads', async () => {
    const first = setupService();
    await first.router.navigateByUrl('/tabs/regole?tab=banlist&filter=game_changer');
    await first.router.navigateByUrl('/tabs/regole?tab=banlist&filter=game_changer&card=seed-gc-rhystic-study');

    TestBed.resetTestingModule();

    const second = setupService();
    expect(second.service.canGoBack()).toBe(true);
    expect(second.service.previousUrl()).toBe('/tabs/regole?tab=banlist&filter=game_changer');
    expect(second.service.lastTabUrl('regole', '/tabs/regole')).toBe(
      '/tabs/regole?tab=banlist&filter=game_changer&card=seed-gc-rhystic-study',
    );
  });

  it('sanitizes returnUrl against external redirects and profile loops', () => {
    const { service } = setupService();
    expect(service.sanitizeReturnUrl('/tabs/evento?view=hub')).toBe('/tabs/evento?view=hub');
    expect(service.sanitizeReturnUrl('/backoffice?tab=dev')).toBe('/backoffice?tab=dev');
    expect(service.sanitizeReturnUrl('https://evil.example')).toBe('/tabs/evento');
    expect(service.sanitizeReturnUrl('//evil.example')).toBe('/tabs/evento');
    expect(service.sanitizeReturnUrl('/tabs/profilo?returnUrl=/tabs/evento')).toBe('/tabs/evento');
  });
});
