import { Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { forceHardRefreshPwa } from '../../app';
import { AuthStore } from '../../core/services/auth.store';
import { ConfigStore, VISUAL_STYLES } from '../../core/services/config.store';
import { NavigationHistoryService } from '../../core/services/navigation-history.service';
import { BackButtonComponent } from '../../shared/back-button.component';
import { BrandMarkComponent } from '../../shared/brand-mark.component';
import { ScrollMemoryDirective } from '../../shared/scroll-memory.directive';

@Component({
  selector: 'app-profilo-page',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonContent,
    IonIcon,
    BackButtonComponent,
    BrandMarkComponent,
    ScrollMemoryDirective,
  ],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <app-back-button />
        </ion-buttons>
        <ion-title>
          <app-brand-mark [size]="24" label="Profilo" />
        </ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content appScrollMemory>
      <div class="pg-container pg-stack">
        @if (!auth.isSignedIn()) {
          <div class="pg-hero pg-stack">
            <div>
              <span class="pg-kicker">Accesso rapido</span>
              <h1 class="pg-display" style="font-size: 22px; margin-top: 2px">
                Entra nel Pescecane Grand Prix
              </h1>
              <p class="pg-muted" style="margin-top: 6px">
                Accedi in un attimo per iscriverti al torneo, dichiarare il tuo Comandante e segnare i risultati al tavolo.
              </p>
            </div>

            @if (returnUrl()) {
              <div class="pg-badge pg-badge-accent" style="align-self: flex-start">
                Dopo l'accesso tornerai a: {{ navHistory.describeUrl(returnUrl()) }}
              </div>
            }

            @if (auth.authError()) {
              <div class="pg-badge pg-badge-danger" style="white-space: normal">
                {{ auth.authError() }}
              </div>
            }

            <button
              type="button"
              class="pg-btn pg-btn-primary pg-btn-block"
              [disabled]="auth.busy()"
              (click)="loginGoogleAndReturn()"
            >
              <ion-icon name="log-in-outline" />
              <span>Continua con Google</span>
            </button>

            <div class="pg-divider"></div>

            <div class="pg-pill-bar">
              <button
                type="button"
                class="pg-pill-btn"
                [class.active]="emailMode() === 'login'"
                (click)="emailMode.set('login')"
              >
                Ho già un account Email
              </button>
              <button
                type="button"
                class="pg-pill-btn"
                [class.active]="emailMode() === 'register'"
                (click)="emailMode.set('register')"
              >
                Registrati con Email
              </button>
            </div>

            <div class="pg-stack" style="gap: 10px">
              @if (emailMode() === 'register') {
                <div class="pg-field">
                  <label class="pg-label">Nickname al tavolo</label>
                  <input class="pg-input" type="text" placeholder="Es. Marco B." [(ngModel)]="regNickname" />
                </div>
              }
              <div class="pg-field">
                <label class="pg-label">Email</label>
                <input class="pg-input" type="email" placeholder="nome@esempio.it" [(ngModel)]="emailInput" />
              </div>
              <div class="pg-field">
                <label class="pg-label">Password</label>
                <input class="pg-input" type="password" placeholder="Minimo 6 caratteri" [(ngModel)]="passwordInput" />
              </div>
              <button
                type="button"
                class="pg-btn pg-btn-soft pg-btn-block"
                [disabled]="auth.busy() || !emailInput || !passwordInput"
                (click)="submitEmailAuth()"
              >
                <span>{{ emailMode() === 'login' ? 'Entra con Email' : 'Crea account ed entra' }}</span>
              </button>
            </div>
          </div>
        } @else {
          <div class="pg-hero pg-stack">
            <div class="pg-row-between" style="flex-wrap: wrap">
              <div class="pg-row" style="gap: 12px">
                <span class="pg-avatar" style="width: 44px; height: 44px; font-size: 17px">
                  {{ auth.displayNickname().charAt(0).toUpperCase() }}
                </span>
                <div>
                  <h1 class="pg-display" style="font-size: 20px">{{ auth.displayNickname() }}</h1>
                  <div class="pg-muted" style="font-size: 13px">{{ auth.firebaseUser()?.email }}</div>
                </div>
              </div>
              <span class="pg-badge pg-badge-accent">{{ roleLabel() }}</span>
            </div>

            @if (auth.isAnyMaster()) {
              <a class="pg-btn pg-btn-primary pg-btn-block" routerLink="/backoffice">
                <ion-icon name="settings-outline" />
                <span>Apri Regia &amp; Pannello di Controllo</span>
              </a>
            }

            <div class="pg-divider"></div>

            <div class="pg-field">
              <label class="pg-label">Nome visibile ai tavoli</label>
              <input class="pg-input" type="text" [(ngModel)]="nicknameEdit" />
            </div>

            <div class="pg-field">
              <label class="pg-label">Wizards Companion / EventLink (opzionale)</label>
              <input
                class="pg-input"
                type="text"
                placeholder="Email o nickname EventLink per export lista"
                [(ngModel)]="companionEdit"
              />
            </div>

            @if (saveStatus()) {
              <div class="pg-badge pg-badge-success" style="align-self: flex-start">{{ saveStatus() }}</div>
            }

            <div class="pg-row">
              <button
                type="button"
                class="pg-btn pg-btn-primary"
                style="flex: 1"
                [disabled]="savingProfile()"
                (click)="saveProfile()"
              >
                <ion-icon name="checkmark-outline" />
                <span>Salva profilo</span>
              </button>
              <button type="button" class="pg-btn pg-btn-ghost" (click)="auth.logout()">
                <ion-icon name="log-out-outline" />
                <span>Esci</span>
              </button>
            </div>
          </div>
        }

        <!-- 3 Visual Styles Switcher -->
        <div class="pg-card pg-stack">
          <div class="pg-row-between">
            <div>
              <span class="pg-kicker">Personalizzazione</span>
              <h2 class="pg-display" style="font-size: 17px; margin-top: 2px">Stile grafico dell'app</h2>
            </div>
            @if (config.localStyleOverride()) {
              <button
                type="button"
                class="pg-btn pg-btn-sm pg-btn-ghost"
                (click)="config.setLocalVisualStyle(null)"
              >
                Default circolo
              </button>
            }
          </div>

          <div class="pg-grid-3">
            @for (st of visualStyles; track st.id) {
              <button
                type="button"
                class="pg-style-card"
                [class.selected]="config.activeStyle() === st.id"
                (click)="config.setLocalVisualStyle(st.id)"
              >
                <div class="pg-row-between" style="width: 100%">
                  <div class="pg-swatch-row">
                    <span class="pg-swatch-dot" [style.background]="st.swatchBg"></span>
                    <span class="pg-swatch-dot" [style.background]="st.swatchSurface"></span>
                    <span class="pg-swatch-dot" [style.background]="st.swatchAccent"></span>
                  </div>
                  @if (config.activeStyle() === st.id) {
                    <span class="pg-badge pg-badge-accent">Attivo</span>
                  }
                </div>
                <strong style="font-size: 14px; text-align: left">{{ st.label }}</strong>
                <span class="pg-muted" style="font-size: 12px; text-align: left">{{ st.subtitle }}</span>
              </button>
            }
          </div>
        </div>

        <!-- Subtle Maintenance Section -->
        <div class="pg-card" style="padding: 12px 16px">
          <button
            type="button"
            class="pg-row-between"
            style="width: 100%; background: none; border: none; color: var(--pg-text-muted); cursor: pointer; font-size: 13px; font-weight: 600"
            (click)="showMaintenance.set(!showMaintenance())"
          >
            <span>Opzioni avanzate app</span>
            <ion-icon [name]="showMaintenance() ? 'chevron-up-outline' : 'chevron-down-outline'" />
          </button>
          @if (showMaintenance()) {
            <div class="pg-stack" style="margin-top: 12px; gap: 10px">
              <div class="pg-muted" style="font-size: 12.5px">
                Se non vedi l'ultima versione pubblicata sul dispositivo, puoi ricaricare e svuotare la cache locale.
              </div>
              <button type="button" class="pg-btn pg-btn-sm pg-btn-ghost" (click)="hardRefreshApp()">
                <ion-icon name="refresh-outline" />
                <span>Aggiorna app alla versione più recente</span>
              </button>
            </div>
          }
        </div>
      </div>
    </ion-content>
  `,
  styles: [
    `
      .pg-style-card {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 6px;
        padding: 12px;
        border-radius: var(--pg-radius-md);
        border: 1.5px solid var(--pg-border);
        background: var(--pg-surface-raised);
        color: var(--pg-text);
        cursor: pointer;
        transition: border-color 140ms ease, background-color 140ms ease;
      }
      .pg-style-card.selected {
        border-color: var(--pg-accent);
        background: var(--pg-surface);
        box-shadow: var(--pg-shadow-sm);
      }
      .pg-swatch-row {
        display: inline-flex;
        align-items: center;
        gap: 4px;
      }
      .pg-swatch-dot {
        width: 14px;
        height: 14px;
        border-radius: 999px;
        border: 1px solid rgba(15, 23, 42, 0.2);
      }
    `,
  ],
})
export class ProfiloPage {
  readonly auth = inject(AuthStore);
  readonly config = inject(ConfigStore);
  readonly navHistory = inject(NavigationHistoryService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly visualStyles = VISUAL_STYLES;
  private readonly queryParams = toSignal(this.route.queryParamMap);
  readonly returnUrl = computed(() => {
    const raw = this.queryParams()?.get('returnUrl');
    return raw ? this.navHistory.sanitizeReturnUrl(raw) : null;
  });

  readonly emailMode = signal<'login' | 'register'>('login');
  readonly savingProfile = signal(false);
  readonly saveStatus = signal<string | null>(null);
  readonly showMaintenance = signal(false);

  emailInput = '';
  passwordInput = '';
  regNickname = '';
  nicknameEdit = '';
  companionEdit = '';

  readonly roleLabel = computed(() => {
    const r = this.auth.effectiveRole();
    if (r === 'supermaster_dev') return 'Supermaster';
    if (r === 'master') return 'Master';
    return 'Giocatore';
  });

  constructor() {
    effect(() => {
      const docData = this.auth.userDoc();
      if (docData) {
        this.nicknameEdit = docData.nickname || docData.displayName || '';
        this.companionEdit = docData.wizardsCompanionId ?? '';
      }
    });
  }

  async loginGoogleAndReturn(): Promise<void> {
    await this.auth.loginWithGoogle();
    await this.maybeReturnAfterLogin();
  }

  async submitEmailAuth(): Promise<void> {
    if (this.emailMode() === 'login') {
      await this.auth.loginWithEmail(this.emailInput, this.passwordInput);
    } else {
      await this.auth.registerWithEmail(this.emailInput, this.passwordInput, this.regNickname);
    }
    await this.maybeReturnAfterLogin();
  }

  private async maybeReturnAfterLogin(): Promise<void> {
    const target = this.returnUrl();
    if (this.auth.isSignedIn() && target) {
      await this.router.navigateByUrl(target, { replaceUrl: true });
    }
  }

  async saveProfile(): Promise<void> {
    this.savingProfile.set(true);
    this.saveStatus.set(null);
    try {
      await this.auth.updateOwnProfile({
        nickname: this.nicknameEdit,
        wizardsCompanionId: this.companionEdit,
      });
      this.saveStatus.set('Profilo aggiornato.');
    } finally {
      this.savingProfile.set(false);
    }
  }

  async hardRefreshApp(): Promise<void> {
    await forceHardRefreshPwa();
  }
}
