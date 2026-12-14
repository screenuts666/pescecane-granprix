import { Component, computed, effect, inject } from '@angular/core';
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
import { EventDoc, MatchDoc } from '../../core/models/firestore.models';
import { AuthStore } from '../../core/services/auth.store';
import { ConfigStore } from '../../core/services/config.store';
import { EventsStore } from '../../core/services/events.store';
import { NavigationHistoryService } from '../../core/services/navigation-history.service';
import { BackButtonComponent } from '../../shared/back-button.component';
import { BrandMarkComponent } from '../../shared/brand-mark.component';
import { ScrollMemoryDirective } from '../../shared/scroll-memory.directive';

@Component({
  selector: 'app-limited-page',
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
    BrandMarkComponent,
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
          <app-brand-mark [size]="26" />
        </ion-title>
        <ion-buttons slot="end" style="gap: 6px">
          <button
            type="button"
            class="pg-btn pg-btn-ghost pg-btn-sm"
            (click)="config.toggleLocalThemeMode()"
          >
            <ion-icon name="contrast-outline" />
            <span>{{ config.activeMode() === 'light' ? 'Abisso' : 'Acciaio' }}</span>
          </button>
          @if (auth.isAnyMaster()) {
            <a class="pg-btn pg-btn-brass pg-btn-sm" routerLink="/backoffice">Regia</a>
          }
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content appScrollMemory>
      <div class="pg-container pg-stack">
        <div class="pg-masthead pg-stack">
          <div class="pg-plaque-box">
            <div class="pg-row" style="gap: 8px; flex-wrap: wrap">
              <strong class="pg-display" style="font-size: 13px; letter-spacing: 0.08em">
                SEZIONE LIMITED
              </strong>
              <span style="font-size: 11px; font-weight: 700; text-transform: uppercase">
                · BOOSTER &amp; CHAOS DRAFT
              </span>
            </div>
            <div class="pg-year-fraction" aria-label="20/26">
              <span>20</span>
              <span>26</span>
            </div>
          </div>
          <div class="pg-row-between" style="flex-wrap: wrap">
            <div class="pg-row" style="gap: 12px; align-items: center">
              <app-brand-mark [size]="40" [showLabel]="false" />
              <h1 class="pg-poster-title" style="font-size: 24px">LIMITED / DRAFT</h1>
            </div>
            @if (eventsStore.limitedEvents().length > 0) {
              <select
                class="pg-select"
                style="max-width: 300px"
                [ngModel]="selectedLimited()?.id ?? ''"
                (ngModelChange)="selectLimited($event)"
              >
                @for (ev of eventsStore.limitedEvents(); track ev.id) {
                  <option [value]="ev.id">
                    {{ ev.title }} [{{ ev.limitedSubformat || 'booster_draft' }}]
                  </option>
                }
              </select>
            }
          </div>
        </div>

        @if (selectedLimited(); as ev) {
          <!-- Active Limited Match HUD -->
          @if (myLimitedMatch(); as myMatch) {
            <div class="pg-ticket">
              <div class="pg-ticket-head pg-row-between" style="flex-wrap: wrap">
                <div>
                  <div style="font-size: 11px; font-weight: 700; letter-spacing: 0.08em; opacity: 0.85">
                    IL TUO MATCH 1V1 BO3 · TURNO {{ myMatch.roundNumber }}
                  </div>
                  <div class="pg-mono" style="font-size: 28px; font-weight: 700; line-height: 1.05">
                    TAVOLO {{ myMatch.tableNumber }}
                  </div>
                </div>
                <div style="background: var(--pg-surface); color: var(--pg-text); border: 2px solid var(--pg-border); padding: 6px 12px; text-align: right">
                  <div class="pg-label">CRONOMETRO</div>
                  <div class="pg-mono" style="font-size: 26px; font-weight: 700; line-height: 1; color: var(--pg-accent)">
                    {{ eventsStore.timerFormatted() }}
                  </div>
                </div>
              </div>
              <div class="pg-ticket-body pg-stack">

              @for (p of myMatch.players; track p.uid) {
                <div class="pg-row-between" style="padding: 6px 8px; border: 1px solid var(--pg-border)">
                  <strong>{{ p.nickname }}</strong>
                  @if (myMatch.confirmedResult?.winnerUid === p.uid) {
                    <span class="pg-badge pg-badge-success">WIN</span>
                  }
                </div>
              }

              @if (myMatch.status !== 'confirmed') {
                <div class="pg-row" style="flex-wrap: wrap">
                  @for (p of myMatch.players; track p.uid) {
                    <button class="pg-btn pg-btn-sm" (click)="reportBo3(ev.id, myMatch, p.uid, 2, 0)">
                      {{ p.nickname }} 2-0
                    </button>
                    <button class="pg-btn pg-btn-sm pg-btn-ghost" (click)="reportBo3(ev.id, myMatch, p.uid, 2, 1)">
                      {{ p.nickname }} 2-1
                    </button>
                  }
                </div>
              }
              </div>
            </div>
          }

          <!-- Signup + Draft Colors -->
          <div class="pg-card pg-stack">
            <div class="pg-row-between" style="flex-wrap: wrap">
              <div>
                <div class="pg-row" style="gap: 6px">
                  <span class="pg-badge pg-badge-accent">
                    {{ ev.limitedSubformat === 'chaos_draft' ? 'CHAOS DRAFT' : 'BOOSTER DRAFT' }}
                  </span>
                  <span class="pg-badge">
                    {{ ev.limitedStructure === 'single_elim_bo3' ? 'Eliminazione Diretta Bo3' : '3 Turni Svizzera Bo3' }}
                  </span>
                </div>
                <h2 class="pg-display" style="margin-top: 6px">{{ ev.title }}</h2>
                <div class="pg-muted">{{ ev.locationMeta.venueName }} · {{ ev.locationMeta.city }}</div>
              </div>
              <div class="pg-mono" style="font-size: 20px; font-weight: 700">
                {{ ev.registeredCount }}{{ ev.maxCapacity ? '/' + ev.maxCapacity : '' }} iscritti
              </div>
            </div>

            @if (auth.isSignedIn()) {
              @if (eventsStore.myRegistration(); as myReg) {
                <div class="pg-card-raised pg-stack">
                  <div class="pg-row-between">
                    <span class="pg-badge pg-badge-success">Stato: {{ myReg.status }}</span>
                    @if (myReg.status === 'registered' || myReg.status === 'waitlisted') {
                      <button
                        class="pg-btn pg-btn-sm pg-btn-danger"
                        (click)="eventsStore.cancelRegistration(ev)"
                      >
                        Annulla Iscrizione
                      </button>
                    }
                  </div>
                  <div class="pg-row-between" style="flex-wrap: wrap">
                    <span class="pg-label">Colori Giocati nel Draft (Statistica Campionato)</span>
                    <div class="pg-row" style="gap: 6px">
                      @for (c of ['W', 'U', 'B', 'R', 'G']; track c) {
                        <button
                          class="pg-pip pg-pip-{{ c }}"
                          style="width: 28px; height: 28px; cursor: pointer"
                          [style.outline]="(myReg.draftColorsPlayed ?? []).includes(c) ? '2px solid var(--pg-accent)' : 'none'"
                          (click)="toggleDraftColor(ev.id, myReg.uid, myReg.draftColorsPlayed ?? [], c)"
                        >
                          {{ c }}
                        </button>
                      }
                    </div>
                  </div>
                </div>
              } @else {
                <button
                  class="pg-btn pg-btn-accent pg-btn-block"
                  (click)="eventsStore.registerForEvent(ev)"
                >
                  <ion-icon name="checkmark-circle-outline" />
                  <span>Iscriviti al Draft (1 Tap)</span>
                </button>
              }
            } @else {
              <a
                class="pg-btn pg-btn-accent pg-btn-block"
                [routerLink]="['/tabs/profilo']"
                [queryParams]="{ returnUrl: navHistory.currentUrl() }"
              >
                Accedi per iscriverti al Draft
              </a>
            }
          </div>

          <!-- Pairings & Limited Standings -->
          <div class="pg-grid-2">
            <div class="pg-card pg-stack">
              <h3 class="pg-display">Tavoli Bo3</h3>
              @for (m of limitedMatches(); track m.id) {
                <div class="pg-card-raised pg-stack" style="gap: 6px">
                  <div class="pg-row-between">
                    <span class="pg-mono" style="font-weight: 700">TAVOLO {{ m.tableNumber }} · R{{ m.roundNumber }}</span>
                    <span class="pg-badge">{{ m.status }}</span>
                  </div>
                  @for (p of m.players; track p.uid) {
                    <div class="pg-row-between">
                      <span>{{ p.nickname }}</span>
                      @if (m.confirmedResult?.winnerUid === p.uid) {
                        <span class="pg-badge pg-badge-success">WIN</span>
                      }
                    </div>
                  }
                </div>
              } @empty {
                <div class="pg-muted">Nessun turno ancora generato.</div>
              }
            </div>

            <div class="pg-card pg-stack">
              <h3 class="pg-display">Classifica Limited (Bo3)</h3>
              <div class="pg-table-wrap">
                <table class="pg-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Giocatore</th>
                      <th>PT</th>
                      <th>OMW%</th>
                      <th>GW%</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (row of eventsStore.standings().ranked; track row.uid) {
                      <tr>
                        <td class="pg-mono">{{ row.rank }}</td>
                        <td><strong>{{ row.registration.nickname }}</strong></td>
                        <td class="pg-mono" style="font-weight: 700">{{ row.stats.points }}</td>
                        <td class="pg-mono">{{ (row.stats.omwPercent * 100).toFixed(1) }}%</td>
                        <td class="pg-mono">{{ (row.stats.gwPercent * 100).toFixed(1) }}%</td>
                      </tr>
                    } @empty {
                      <tr>
                        <td colspan="5" class="pg-muted">Classifica disponibile dopo il Turno 1.</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        } @else {
          <div class="pg-card pg-stack">
            <h3 class="pg-display">Nessun evento Draft standalone attivo</h3>
            <p class="pg-muted">
              I Master possono creare un nuovo Booster Draft o Chaos Draft dal Backoffice → Setup Evento.
            </p>
          </div>
        }
      </div>
    </ion-content>
  `,
})
export class LimitedPage {
  readonly auth = inject(AuthStore);
  readonly config = inject(ConfigStore);
  readonly eventsStore = inject(EventsStore);
  readonly navHistory = inject(NavigationHistoryService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  private readonly queryParams = toSignal(this.route.queryParamMap);

  constructor() {
    effect(() => {
      const evId = this.queryParams()?.get('event');
      if (evId && evId !== this.eventsStore.selectedEventId()) {
        this.eventsStore.selectEvent(evId);
      }
    });
  }

  readonly selectedLimited = computed<EventDoc | null>(() => {
    const paramId = this.queryParams()?.get('event');
    const limited = this.eventsStore.limitedEvents();
    if (paramId) {
      const found = limited.find((e) => e.id === paramId);
      if (found) return found;
    }
    const active = this.eventsStore.activeEvent();
    if (active?.formatCategory === 'limited') return active;
    return limited[0] ?? null;
  });

  readonly limitedMatches = computed(() =>
    this.eventsStore
      .matches()
      .filter((m) => m.phase === 'limited_swiss' || m.phase === 'limited_elim')
      .sort((a, b) => b.roundNumber - a.roundNumber || a.tableNumber - b.tableNumber),
  );

  readonly myLimitedMatch = computed(() => {
    const uid = this.auth.firebaseUser()?.uid;
    if (!uid) return null;
    return (
      this.limitedMatches().find((m) => m.playerUids.includes(uid) && m.status !== 'confirmed') ??
      this.limitedMatches().find((m) => m.playerUids.includes(uid)) ??
      null
    );
  });

  selectLimited(eventId: string): void {
    this.eventsStore.selectEvent(eventId);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { event: eventId || null },
      queryParamsHandling: 'merge',
    });
  }

  async toggleDraftColor(
    eventId: string,
    uid: string,
    current: string[],
    color: string,
  ): Promise<void> {
    const next = new Set(current);
    if (next.has(color)) next.delete(color);
    else next.add(color);
    await this.eventsStore.updateDraftColors(eventId, uid, [...next]);
  }

  async reportBo3(
    eventId: string,
    match: MatchDoc,
    winnerUid: string,
    w: number,
    l: number,
  ): Promise<void> {
    const other = match.playerUids.find((u) => u !== winnerUid);
    const gamesScore: Record<string, number> = { [winnerUid]: w };
    if (other) gamesScore[other] = l;
    await this.eventsStore.submitMatchProposal(eventId, match.id, {
      outcomeType: 'bo3_score',
      winnerUid,
      gamesScore,
    });
  }
}
