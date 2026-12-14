import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthStore } from '../services/auth.store';
import { ConfigStore } from '../services/config.store';

export const masterGuard: CanActivateFn = () => {
  const auth = inject(AuthStore);
  const router = inject(Router);
  if (auth.isAnyMaster()) {
    return true;
  }
  return router.parseUrl('/tabs/profilo');
};

export const supermasterGuard: CanActivateFn = () => {
  const auth = inject(AuthStore);
  const router = inject(Router);
  if (auth.isSupermaster()) {
    return true;
  }
  return router.parseUrl('/tabs/evento');
};

export const limitedEnabledGuard: CanActivateFn = () => {
  const config = inject(ConfigStore);
  const auth = inject(AuthStore);
  const router = inject(Router);
  if (config.appConfig().limitedSectionEnabled || auth.isSupermaster()) {
    return true;
  }
  return router.parseUrl('/tabs/evento');
};

export const championshipGuard: CanActivateFn = () => {
  const config = inject(ConfigStore);
  const auth = inject(AuthStore);
  const router = inject(Router);
  // Completely hidden from players and masters when disabled; only supermaster_dev can preview
  if (config.appConfig().annualChampionshipEnabled || auth.isSupermaster()) {
    return true;
  }
  return router.parseUrl('/tabs/evento');
};
