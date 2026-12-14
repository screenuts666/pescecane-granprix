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
import { ConfigStore } from '../../core/services/config.store';
import { NavigationHistoryService } from '../../core/services/navigation-history.service';
import { BackButtonComponent } from '../../shared/back-button.component';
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
    ScrollMemoryDirective,
  ],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <app-back-button />
        </ion-buttons>
        <ion-title>
          <span class="pg-display">PROFILO &amp; ACCESSO</span>
        </ion-title>
        <ion-buttons slot="end">
          <button class="pg-btn pg-btn-ghost pg-btn-sm" (click)="config.toggleLocalThemeMode()">
            <ion-icon name="contrast-outline" />
            <span>{{ config.activeMode() === 'light' ? 'Abisso' : 'Acciaio' }}</span>
          </button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content appScrollMemory>
      <div class="pg-container pg-stack">
        @if (!auth.isSignedIn()) {
          <div class="pg-card pg-card-accent pg-stack">
            <div class="pg-label">Accesso Rapido Giocatore</div>
            <h2 class="pg-display">PESCECANE GRAND PRIX</h2>
            <p class="pg-muted">
              Accedi con Google o Email/Password per iscriverti ai tornei, dichiarare il Comandante
              e segnalare i risultati al tavolo.
            </p>

            @if (returnUrl()) {
              <div class="pg-badge">
                Dopo l'accesso tornerai a: {{ navHistory.describeUrl(returnUrl()) }}
              </div>
            }

            @if (auth.authError()) {
              <div class="pg-badge pg-badge-danger">{{ auth.authError() }}</div>
            }

            <button
              class="pg-btn pg-btn-accent pg-btn-block"
              [disabled]="auth.busy()"
              (click)="loginGoogleAndReturn()"
            >
              <ion-icon name="log-in-outline" />
              <span>Accedi con Google</span>
            </button>

            <div class="pg-divider"></div>

            <div class="pg-seg-bar">
              <button
                class="pg-seg-btn"
                [class.active]="emailMode() === 'login'"
                (click)="emailMode.set('login')"
              >
                Accedi Email
              </button>
              <button
                class="pg-seg-btn"
                [class.active]="emailMode() === 'register'"
                (click)="emailMode.set('register')"
              >
                Nuovo Account
              </button>
            </div>

            <div class="pg-stack">
              @if (emailMode() === 'register') {
                <div class="pg-field">
                  <label class="pg-label">Nickname al Tavolo</label>
                  <input
                    class="pg-input"
                    type="text"
                    placeholder="Es. Marco B."
                    [(ngModel)]="regNickname"
                  />
                </div>
              }
              <div class="pg-field">
                <label class="pg-label">Email</label>
                <input
                  class="pg-input"
                  type="email"
                  placeholder="nome@esempio.it"
                  [(ngModel)]="emailInput"
                />
              </div>
              <div class="pg-field">
                <label class="pg-label">Password</label>
                <input
                  class="pg-input"
                  type="password"
                  placeholder="Minimo 6 caratteri"
                  [(ngModel)]="passwordInput"
                />
              </div>
              <button
                class="pg-btn pg-btn-block"
                [disabled]="auth.busy() || !emailInput || !passwordInput"
                (click)="submitEmailAuth()"
              >
                <span>{{
                  emailMode() === 'login' ? 'Entra con Email' : 'Crea Account & Entra'
                }}</span>
              </button>
            </div>
          </div>
        } @else {
          <div class="pg-card pg-card-accent pg-stack">
            <div class="pg-row-between">
              <div>
                <div class="pg-label">Account Attivo</div>
                <h2 class="pg-display">{{ auth.displayNickname() }}</h2>
                <div class="pg-muted">{{ auth.firebaseUser()?.email }}</div>
              </div>
              <span class="pg-badge pg-badge-accent">{{ auth.effectiveRole() }}</span>
            </div>

            @if (auth.isAnyMaster()) {
              <a class="pg-btn pg-btn-accent pg-btn-block" routerLink="/backoffice">
                <ion-icon name="settings-outline" />
                <span>Apri Backoffice &amp; Regia Torneo</span>
              </a>
            }

            <div class="pg-divider"></div>

            <div class="pg-field">
              <label class="pg-label">Nickname Visibile ai Tavoli</label>
              <input class="pg-input" type="text" [(ngModel)]="nicknameEdit" />
            </div>

            <div class="pg-field">
              <label class="pg-label">Wizards Companion / EventLink (Opzionale)</label>
              <input
                class="pg-input"
                type="text"
                placeholder="Email o nickname EventLink per export lista"
                [(ngModel)]="companionEdit"
              />
            </div>

            @if (saveStatus()) {
              <div class="pg-badge pg-badge-success">{{ saveStatus() }}</div>
            }

            <div class="pg-row">
              <button
                class="pg-btn pg-btn-accent"
                style="flex: 1"
                [disabled]="savingProfile()"
                (click)="saveProfile()"
              >
                <ion-icon name="checkmark-outline" />
                <span>Salva Profilo</span>
              </button>
              <button class="pg-btn pg-btn-ghost" (click)="auth.logout()">
                <ion-icon name="log-out-outline" />
                <span>Esci</span>
              </button>
            </div>
          </div>
        }

        <div class="pg-card pg-stack">
          <div class="pg-row-between">
            <div>
              <div class="pg-label">Aspetto Interfaccia</div>
              <div class="pg-muted">
                Tema attuale: {{ config.activeMode() === 'light' ? 'Acciaio Squalo (Metallico)' : 'Abisso Marino (Oceano)' }}
              </div>
            </div>
            <button class="pg-btn pg-btn-sm" (click)="config.toggleLocalThemeMode()">
              Cambia Tema
            </button>
          </div>
          <div class="pg-divider"></div>
          <div class="pg-row-between" style="flex-wrap: wrap; gap: 8px">
            <div>
              <div class="pg-label">Cache PWA &amp; Service Worker</div>
              <div class="pg-muted">Svuota cache locale e scarica l'ultima build pubblicata.</div>
            </div>
            <button class="pg-btn pg-btn-sm pg-btn-ghost" (click)="hardRefreshApp()">
              <ion-icon name="refresh-outline" /> Forza Update Cache App
            </button>
          </div>
        </div>
      </div>
    </ion-content>
  `,
})
export class ProfiloPage {
  readonly auth = inject(AuthStore);
  readonly config = inject(ConfigStore);
  readonly navHistory = inject(NavigationHistoryService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  private readonly queryParams = toSignal(this.route.queryParamMap);
  readonly returnUrl = computed(() => {
    const raw = this.queryParams()?.get('returnUrl');
    return raw ? this.navHistory.sanitizeReturnUrl(raw) : null;
  });

  readonly emailMode = signal<'login' | 'register'>('login');
  readonly savingProfile = signal(false);
  readonly saveStatus = signal<string | null>(null);

  emailInput = '';
  passwordInput = '';
  regNickname = '';
  nicknameEdit = '';
  companionEdit = '';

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
      this.saveStatus.set('Profilo salvato.');
    } finally {
      this.savingProfile.set(false);
    }
  }

  async hardRefreshApp(): Promise<void> {
    await forceHardRefreshPwa();
  }
}
