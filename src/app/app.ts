import { Component } from '@angular/core';
import { IonApp, IonRouterOutlet } from '@ionic/angular';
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
  constructor() {
    registerAppIcons();
    if (typeof document !== 'undefined' && APP_ENVIRONMENT.isDevEnv) {
      document.title = '[DEV] PESCECANE GRAND PRIX — Sandbox Test';
    }
  }
}
