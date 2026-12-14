import { Component, inject } from '@angular/core';
import { SwUpdate, VersionReadyEvent } from '@angular/service-worker';
import { IonApp, IonRouterOutlet } from '@ionic/angular';
import { filter } from 'rxjs';
import { APP_ENVIRONMENT } from './core/firebase.client';
import { registerAppIcons } from './core/icons';

export async function forceHardRefreshPwa(): Promise<void> {
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.map((reg) => reg.unregister()));
  }
  if (typeof caches !== 'undefined') {
    const keys = await caches.keys();
    await Promise.all(keys.map((key) => caches.delete(key)));
  }
  if (typeof document !== 'undefined') {
    const url = new URL(document.location.href);
    url.searchParams.set('v', String(Date.now()));
    document.location.replace(url.toString());
  }
}

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [IonApp, IonRouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  private readonly swUpdate = inject(SwUpdate, { optional: true });

  constructor() {
    registerAppIcons();
    if (typeof document !== 'undefined' && APP_ENVIRONMENT.isDevEnv) {
      document.title = '[DEV] PESCECANE GRAND PRIX — Sandbox Test';
    }
    if (this.swUpdate?.isEnabled) {
      this.swUpdate.versionUpdates
        .pipe(filter((evt): evt is VersionReadyEvent => evt.type === 'VERSION_READY'))
        .subscribe(async () => {
          await this.swUpdate!.activateUpdate();
          document.location.reload();
        });
      void this.swUpdate.checkForUpdate().catch(() => undefined);
    }
  }
}
