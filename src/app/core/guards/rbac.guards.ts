import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthStore } from '../services/auth.store';
import { ConfigStore } from '../services/config.store';

export const masterGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthStore);
  const router = inject(Router);
  await auth.whenInitialized();
  if (auth.isAnyMaster()) {
    return true;
  }
  if (!auth.isSignedIn()) {
    return router.createUrlTree(['/tabs/profilo'], {
      queryParams: { returnUrl: state.url },
    });
  }
  return router.parseUrl('/tabs/evento');
};

export const supermasterGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthStore);
  const router = inject(Router);
  await auth.whenInitialized();
  if (auth.isSupermaster()) {
    return true;
  }
  if (!auth.isSignedIn()) {
    return router.createUrlTree(['/tabs/profilo'], {
      queryParams: { returnUrl: state.url },
    });
  }
  return router.parseUrl('/tabs/evento');
};

export const limitedEnabledGuard: CanActivateFn = async () => {
  const config = inject(ConfigStore);
  const auth = inject(AuthStore);
  const router = inject(Router);
  await auth.whenInitialized();
  if (config.appConfig().limitedSectionEnabled || auth.isSupermaster()) {
    return true;
  }
  return router.parseUrl('/tabs/evento');
};

export const championshipGuard: CanActivateFn = async () => {
  const config = inject(ConfigStore);
  const auth = inject(AuthStore);
  const router = inject(Router);
  await auth.whenInitialized();
  // Completely hidden from players and masters when disabled; only supermaster_dev can preview
  if (config.appConfig().annualChampionshipEnabled || auth.isSupermaster()) {
    return true;
  }
  return router.parseUrl('/tabs/evento');
};
