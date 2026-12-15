import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import {
  IonIcon,
  IonLabel,
  IonTabBar,
  IonTabButton,
  IonTabs,
} from '@ionic/angular';
import { AuthStore } from '../core/services/auth.store';
import { ConfigStore } from '../core/services/config.store';
import { BrandMarkComponent } from '../shared/brand-mark.component';

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [
    RouterLink,
    RouterLinkActive,
    IonTabs,
    IonTabBar,
    IonTabButton,
    IonIcon,
    IonLabel,
    BrandMarkComponent,
  ],
  template: `
    <div class="pg-shell-frame">
      <!-- Desktop Top Navigation Bar (hidden on mobile < 768px) -->
      <header class="pg-desktop-header">
        <div class="pg-desktop-nav">
          <a routerLink="/tabs/evento" style="text-decoration: none">
            <app-brand-mark [size]="28" label="Pescecane GP" />
          </a>

          <nav class="pg-topnav-links" aria-label="Navigazione principale">
            <a class="pg-topnav-link" routerLink="/tabs/evento" routerLinkActive="active">
              <ion-icon name="flash-outline" />
              <span>Torneo</span>
            </a>
            <a class="pg-topnav-link" routerLink="/tabs/regole" routerLinkActive="active">
              <ion-icon name="book-outline" />
              <span>Regole &amp; Carte</span>
            </a>
            @if (showLimitedTab()) {
              <a class="pg-topnav-link" routerLink="/tabs/limited" routerLinkActive="active">
                <ion-icon name="layers-outline" />
                <span>Draft</span>
              </a>
            }
            @if (showChampionshipTab()) {
              <a class="pg-topnav-link" routerLink="/tabs/campionato" routerLinkActive="active">
                <ion-icon name="trophy-outline" />
                <span>Campionato</span>
              </a>
            }
          </nav>

          <div class="pg-row" style="gap: 8px">
            @if (auth.isAnyMaster()) {
              <a class="pg-btn pg-btn-sm pg-btn-gold" routerLink="/backoffice">
                <ion-icon name="settings-outline" />
                <span>Plancia Master</span>
              </a>
            }
            <a
              class="pg-btn pg-btn-sm"
              [class.pg-btn-primary]="isRouteActive('/tabs/profilo')"
              [class.pg-btn-soft]="!isRouteActive('/tabs/profilo')"
              routerLink="/tabs/profilo"
            >
              <ion-icon name="person-circle-outline" />
              <span>{{ auth.isSignedIn() ? auth.displayNickname() : 'Accedi' }}</span>
            </a>
          </div>
        </div>
      </header>

      <!-- Ionic Tabs Canvas -->
      <div class="pg-shell-tabs-wrap">
        <ion-tabs>
          <ion-tab-bar slot="bottom" class="pg-mobile-tabbar">
            <ion-tab-button tab="evento">
              <ion-icon name="flash-outline" />
              <ion-label>Torneo</ion-label>
            </ion-tab-button>

            <ion-tab-button tab="regole">
              <ion-icon name="book-outline" />
              <ion-label>Regole</ion-label>
            </ion-tab-button>

            @if (showLimitedTab()) {
              <ion-tab-button tab="limited">
                <ion-icon name="layers-outline" />
                <ion-label>Draft</ion-label>
              </ion-tab-button>
            }

            @if (showChampionshipTab()) {
              <ion-tab-button tab="campionato">
                <ion-icon name="trophy-outline" />
                <ion-label>Campionato</ion-label>
              </ion-tab-button>
            }

            <ion-tab-button tab="profilo">
              <ion-icon name="person-circle-outline" />
              <ion-label>{{ auth.isSignedIn() ? 'Profilo' : 'Accedi' }}</ion-label>
            </ion-tab-button>
          </ion-tab-bar>
        </ion-tabs>
      </div>
    </div>
  `,
  styles: [
    `
      .pg-shell-frame {
        display: flex;
        flex-direction: column;
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
      }
      .pg-shell-tabs-wrap {
        position: relative;
        flex: 1;
        min-height: 0;
        width: 100%;
      }
    `,
  ],
})
export class ShellComponent {
  private readonly config = inject(ConfigStore);
  private readonly router = inject(Router);
  readonly auth = inject(AuthStore);

  readonly showLimitedTab = computed(
    () => this.config.appConfig().limitedSectionEnabled || this.auth.isSupermaster(),
  );

  readonly showChampionshipTab = computed(
    () => this.config.appConfig().annualChampionshipEnabled || this.auth.isSupermaster(),
  );

  isRouteActive(prefix: string): boolean {
    return this.router.url.startsWith(prefix);
  }
}
