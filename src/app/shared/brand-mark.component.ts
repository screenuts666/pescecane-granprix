import { Component, input } from '@angular/core';
import { APP_ENVIRONMENT } from '../core/firebase.client';

@Component({
  selector: 'app-brand-mark',
  standalone: true,
  template: `
    <span class="pg-brand" [style.gap.px]="8">
      <svg
        [attr.width]="size()"
        [attr.height]="size()"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <rect x="1" y="1" width="30" height="30" stroke="currentColor" stroke-width="1.5" />
        <path
          d="M7 24L18.5 7L17.2 18.5L25 24H7Z"
          fill="var(--pg-accent)"
        />
        <line x1="4" y1="26.5" x2="28" y2="26.5" stroke="currentColor" stroke-width="1.5" />
      </svg>
      @if (showLabel()) {
        <span class="pg-brand-text">PESCECANE</span>
      }
      @if (isDevEnv) {
        <span class="pg-badge pg-badge-warning">DEV</span>
      }
    </span>
  `,
  styles: [
    `
      .pg-brand {
        display: inline-flex;
        align-items: center;
      }
      .pg-brand-text {
        font-family: 'Space Grotesk', sans-serif;
        font-weight: 700;
        font-size: 14px;
        letter-spacing: 0.1em;
      }
    `,
  ],
})
export class BrandMarkComponent {
  readonly size = input<number>(24);
  readonly showLabel = input<boolean>(true);
  readonly isDevEnv = APP_ENVIRONMENT.isDevEnv;
}
