import { Component, input } from '@angular/core';
import { APP_ENVIRONMENT } from '../core/firebase.client';

@Component({
  selector: 'app-brand-mark',
  standalone: true,
  template: `
    <span class="pg-brand">
      <svg
        [attr.width]="size()"
        [attr.height]="size()"
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <rect width="40" height="40" rx="10" fill="#0F4C75" />
        <polygon points="20,6 28,15 20,20 12,15" fill="#E2E8F0" />
        <polygon points="12,15 20,20 11,26 7,20" fill="#94A3B8" />
        <polygon points="28,15 33,20 29,26 20,20" fill="#CBD5E1" />
        <polygon points="14,19 20,16 26,19 24,25 16,25" fill="#0F172A" />
        <polygon points="16,19 18,21 20,19 22,21 24,19" fill="#F8FAFC" />
        <polygon points="16,25 18,23 20,25 22,23 24,25" fill="#E2E8F0" />
        <rect x="10" y="30" width="20" height="3.5" rx="1.75" fill="#D4A234" />
      </svg>

      @if (showLabel()) {
        <span class="pg-brand-text">{{ label() }}</span>
      }
      @if (isDevEnv && showDevBadge()) {
        <span class="pg-badge pg-badge-warning" style="font-size: 10px; padding: 2px 7px">DEV</span>
      }
    </span>
  `,
  styles: [
    `
      .pg-brand {
        display: inline-flex;
        align-items: center;
        gap: 9px;
      }
      .pg-brand-text {
        font-family: 'Plus Jakarta Sans', 'Inter', sans-serif;
        font-weight: 700;
        font-size: 16px;
        letter-spacing: -0.02em;
        color: var(--pg-text);
      }
    `,
  ],
})
export class BrandMarkComponent {
  readonly size = input<number>(26);
  readonly showLabel = input<boolean>(true);
  readonly label = input<string>('Pescecane GP');
  readonly showDevBadge = input<boolean>(true);
  readonly isDevEnv = APP_ENVIRONMENT.isDevEnv;
}
