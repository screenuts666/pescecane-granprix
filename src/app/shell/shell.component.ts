import { Component, computed, inject } from '@angular/core';
import {
  IonIcon,
  IonLabel,
  IonTabBar,
  IonTabButton,
  IonTabs,
} from '@ionic/angular';
import { AuthStore } from '../core/services/auth.store';
import { ConfigStore } from '../core/services/config.store';
import { NavigationHistoryService } from '../core/services/navigation-history.service';

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [IonTabs, IonTabBar, IonTabButton, IonIcon, IonLabel],
  template: `
    <ion-tabs>
      <ion-tab-bar slot="bottom">
        <ion-tab-button tab="evento" [href]="navHistory.lastTabUrl('evento', '/tabs/evento')">
          <ion-icon name="flash-outline" />
          <ion-label>Evento</ion-label>
        </ion-tab-button>

        <ion-tab-button tab="regole" [href]="navHistory.lastTabUrl('regole', '/tabs/regole')">
          <ion-icon name="book-outline" />
          <ion-label>Regole</ion-label>
        </ion-tab-button>

        @if (showLimitedTab()) {
          <ion-tab-button tab="limited" [href]="navHistory.lastTabUrl('limited', '/tabs/limited')">
            <ion-icon name="layers-outline" />
            <ion-label>Limited</ion-label>
          </ion-tab-button>
        }

        @if (showChampionshipTab()) {
          <ion-tab-button tab="campionato" [href]="navHistory.lastTabUrl('campionato', '/tabs/campionato')">
            <ion-icon name="trophy-outline" />
            <ion-label>Campionato</ion-label>
          </ion-tab-button>
        }

        <ion-tab-button tab="profilo" [href]="navHistory.lastTabUrl('profilo', '/tabs/profilo')">
          <ion-icon name="person-circle-outline" />
          <ion-label>Profilo</ion-label>
        </ion-tab-button>
      </ion-tab-bar>
    </ion-tabs>
  `,
})
export class ShellComponent {
  private readonly config = inject(ConfigStore);
  private readonly auth = inject(AuthStore);
  readonly navHistory = inject(NavigationHistoryService);

  readonly showLimitedTab = computed(
    () => this.config.appConfig().limitedSectionEnabled || this.auth.isSupermaster(),
  );

  readonly showChampionshipTab = computed(
    () => this.config.appConfig().annualChampionshipEnabled || this.auth.isSupermaster(),
  );
}
