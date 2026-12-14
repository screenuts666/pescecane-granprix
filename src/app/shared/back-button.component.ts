import { Component, computed, inject, input } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { NavigationHistoryService } from '../core/services/navigation-history.service';

@Component({
  selector: 'app-back-button',
  standalone: true,
  imports: [IonIcon],
  template: `
    @if (visible()) {
      <button
        type="button"
        class="pg-btn pg-btn-sm pg-btn-ghost pg-back-btn"
        [attr.aria-label]="'Torna a ' + label()"
        (click)="navHistory.goBack(fallback())"
      >
        <ion-icon name="arrow-back-outline" />
        <span class="pg-back-label">{{ label() }}</span>
      </button>
    }
  `,
  styles: [
    `
      .pg-back-btn {
        min-height: 32px;
        padding: 4px 8px;
        gap: 5px;
      }
      .pg-back-label {
        max-width: 120px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
    `,
  ],
})
export class BackButtonComponent {
  readonly navHistory = inject(NavigationHistoryService);

  readonly fallback = input<string>('/tabs/evento');
  readonly alwaysShow = input<boolean>(false);

  readonly visible = computed(() => this.navHistory.canGoBack() || this.alwaysShow());

  readonly label = computed(() =>
    this.navHistory.describeUrl(this.navHistory.previousUrl() ?? this.fallback()),
  );
}
