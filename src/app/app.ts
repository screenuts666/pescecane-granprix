import { Component, inject } from '@angular/core';
import { SwUpdate, VersionReadyEvent } from '@angular/service-worker';
import { IonApp, IonRouterOutlet } from '@ionic/angular';
import { filter } from 'rxjs';
import { APP_ENVIRONMENT } from './core/firebase.client';
import { registerAppIcons } from './core/icons';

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
    }
  }
}
