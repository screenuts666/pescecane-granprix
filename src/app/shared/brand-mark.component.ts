import { Component, input } from '@angular/core';
import { APP_ENVIRONMENT } from '../core/firebase.client';

@Component({
  selector: 'app-brand-mark',
  standalone: true,
  template: `
    <span class="pg-brand" [style.gap.px]="9">
      <!-- Low-Poly Faceted Silver Shark Trophy Mark -->
      <svg
        [attr.width]="size()"
        [attr.height]="size()"
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <!-- Faceted dorsal body / head -->
        <polygon points="20,2 28,12 20,17 12,12" fill="#E2E8F0" stroke="#081521" stroke-width="1.3" />
        <polygon points="12,12 20,17 11,24 6,18" fill="#94A3B8" stroke="#081521" stroke-width="1.3" />
        <polygon points="28,12 34,18 29,24 20,17" fill="#CBD5E1" stroke="#081521" stroke-width="1.3" />
        <!-- Open faceted jaws -->
        <polygon points="13,18 20,14 27,18 24,25 16,25" fill="#081521" stroke="#081521" stroke-width="1.2" />
        <polygon points="15,18 17,20 19,18 21,20 23,18 25,18 24,20 16,20" fill="#F8FAFC" />
        <polygon points="16,24 18,22 20,24 22,22 24,24" fill="#F8FAFC" />
        <!-- Low-poly muscular arms -->
        <polygon points="11,24 5,18 3,23 9,28" fill="#64748B" stroke="#081521" stroke-width="1.3" />
        <polygon points="29,24 35,18 37,23 31,28" fill="#94A3B8" stroke="#081521" stroke-width="1.3" />
        <!-- Water splash & plinth base -->
        <polygon points="4,29 14,27 26,27 36,29 33,32 7,32" fill="#CBD5E1" stroke="#081521" stroke-width="1.3" />
        <rect x="7" y="32" width="26" height="6" fill="#0B3954" stroke="#081521" stroke-width="1.3" />
        <rect x="11" y="33.5" width="18" height="3" fill="#C8962A" />
      </svg>

      @if (showLabel()) {
        <span class="pg-brand-stack">
          <span class="pg-brand-text">PESCECANE</span>
          @if (showPlaque()) {
            <span class="pg-badge pg-badge-brass" style="padding: 1px 5px; font-size: 10px">
              GP 20/26
            </span>
          }
        </span>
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
      .pg-brand-stack {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      .pg-brand-text {
        font-family: 'Archivo Black', 'Space Grotesk', sans-serif;
        font-weight: 400;
        font-size: 15px;
        letter-spacing: 0.04em;
      }
    `,
  ],
})
export class BrandMarkComponent {
  readonly size = input<number>(26);
  readonly showLabel = input<boolean>(true);
  readonly showPlaque = input<boolean>(true);
  readonly isDevEnv = APP_ENVIRONMENT.isDevEnv;
}
