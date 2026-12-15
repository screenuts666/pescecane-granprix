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
import { EventDoc, MatchDoc, MatchOutcome } from '../../core/models/firestore.models';
import { AuthStore } from '../../core/services/auth.store';
import { EventsStore } from '../../core/services/events.store';
import { NavigationHistoryService } from '../../core/services/navigation-history.service';
import { BackButtonComponent } from '../../shared/back-button.component';
import { BrandMarkComponent } from '../../shared/brand-mark.component';
import { ReportResultModalComponent } from '../../shared/report-result-modal.component';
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
    ReportResultModalComponent,
    ScrollMemoryDirective,
  ],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <app-back-button />
        </ion-buttons>
        <ion-title>
          <app-brand-mark [size]="24" label="Limited & Draft" />
        </ion-title>
        <ion-buttons slot="end">
          @if (auth.isAnyMaster()) {
            <a class="pg-btn pg-btn-soft pg-btn-sm" routerLink="/backoffice">
              <ion-icon name="settings-outline" />
              <span>Regia</span>
            </a>
          }
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content appScrollMemory>
      <div class="pg-container pg-stack">
        @if (eventsStore.limitedEvents().length > 1) {
          <select
            class="pg-select"
            [ngModel]="selectedLimited()?.id ?? ''"
            (ngModelChange)="selectLimited($event)"
          >
            @for (ev of eventsStore.limitedEvents(); track ev.id) {
              <option [value]="ev.id">
                {{ ev.title }} · {{ ev.limitedSubformat === 'chaos_draft' ? 'Chaos Draft' : 'Booster Draft' }}
              </option>
            }
          </select>
        }

        @if (selectedLimited(); as ev) {
          <!-- Active 1v1 Bo3 Match Hero -->
          @if (myLimitedMatch(); as myMatch) {
            <div class="pg-match-hero">
              <div class="pg-match-hero-top pg-row-between" style="flex-wrap: wrap">
                <div>
                  <div style="font-size: 12px; opacity: 0.85; font-weight: 600">
                    Turno {{ myMatch.roundNumber }} · Match 1v1 Bo3
                  </div>
                  <div class="pg-display" style="font-size: 24px; color: inherit; margin-top: 2px">
                    Tavolo {{ myMatch.tableNumber }}
                  </div>
                </div>
                <div style="text-align: right">
                  <div style="font-size: 11px; opacity: 0.82; font-weight: 600">Timer</div>
                  <div class="pg-mono" style="font-size: 26px; font-weight: 700">
                    {{ eventsStore.timerFormatted() }}
                  </div>
                </div>
              </div>

              <div class="pg-match-hero-body pg-stack">
                @for (p of myMatch.players; track p.uid) {
                  <div class="pg-card-soft pg-row-between" style="padding: 10px 12px">
                    <div class="pg-row" style="gap: 10px">
                      <span class="pg-avatar">{{ initialOf(p.nickname) }}</span>
                      <strong>{{ p.nickname }}</strong>
                    </div>
                    @if (myMatch.confirmedResult?.winnerUid === p.uid) {
                      <span class="pg-badge pg-badge-success">Vince</span>
                    }
                  </div>
                }

                @if (myMatch.status === 'confirmed') {
                  <div class="pg-badge pg-badge-success" style="align-self: flex-start">
                    Risultato confermato dal Master
                  </div>
                } @else {
                  @if (myMatch.status === 'reported_pending') {
                    <div class="pg-badge pg-badge-warning" style="align-self: flex-start">
                      Proposta inviata — In attesa di conferma
                    </div>
                  }
                  <button
                    type="button"
                    class="pg-btn pg-btn-primary pg-btn-block"
                    (click)="reportModalMatch.set(myMatch)"
                  >
                    <ion-icon name="checkmark-circle-outline" />
                    <span>{{ myMatch.status === 'reported_pending' ? 'Modifica risultato Bo3' : 'Segna risultato Bo3' }}</span>
                  </button>
                }
              </div>
            </div>
          }

          <!-- Draft Event Summary & Signup -->
          <div class="pg-hero pg-stack">
            <div class="pg-row-between" style="flex-wrap: wrap; align-items: flex-start">
              <div>
                <div class="pg-row" style="gap: 6px; margin-bottom: 6px">
                  <span class="pg-badge pg-badge-accent">
                    {{ ev.limitedSubformat === 'chaos_draft' ? 'Chaos Draft' : 'Booster Draft' }}
                  </span>
                  <span class="pg-badge">
                    {{ ev.limitedStructure === 'single_elim_bo3' ? 'Eliminazione Diretta Bo3' : '3 Turni Svizzera Bo3' }}
                  </span>
                </div>
                <h1 class="pg-display" style="font-size: 22px">{{ ev.title }}</h1>
                <div class="pg-muted" style="margin-top: 4px">{{ ev.locationMeta.venueName }} · {{ ev.locationMeta.city }}</div>
              </div>
              <div class="pg-card-soft" style="text-align: center; padding: 8px 14px">
                <div class="pg-mono" style="font-size: 18px; font-weight: 700">
                  {{ ev.registeredCount }}{{ ev.maxCapacity ? '/' + ev.maxCapacity : '' }}
                </div>
                <div class="pg-label" style="font-size: 11px">Iscritti</div>
              </div>
            </div>

            @if (auth.isSignedIn()) {
              @if (eventsStore.myRegistration(); as myReg) {
                <div class="pg-card-soft pg-stack" style="gap: 12px">
                  <div class="pg-row-between">
                    <span class="pg-badge pg-badge-success">{{ regStatusLabel(myReg.status) }}</span>
                    @if (myReg.status === 'registered' || myReg.status === 'waitlisted') {
                      <button
                        type="button"
                        class="pg-btn pg-btn-sm pg-btn-danger"
                        (click)="eventsStore.cancelRegistration(ev)"
                      >
                        Annulla
                      </button>
                    }
                  </div>
                  <div class="pg-row-between" style="flex-wrap: wrap">
                    <span class="pg-label">Colori giocati nel Draft</span>
                    <div class="pg-row" style="gap: 6px">
                      @for (c of ['W', 'U', 'B', 'R', 'G']; track c) {
                        <button
                          type="button"
                          class="pg-pip pg-pip-{{ c }}"
                          style="width: 30px; height: 30px; cursor: pointer"
                          [style.box-shadow]="(myReg.draftColorsPlayed ?? []).includes(c) ? '0 0 0 2px var(--pg-accent)' : 'none'"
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
                  type="button"
                  class="pg-btn pg-btn-primary pg-btn-block"
                  (click)="eventsStore.registerForEvent(ev)"
                >
                  <ion-icon name="checkmark-circle-outline" />
                  <span>Ci sono — Iscriviti al Draft</span>
                </button>
              }
            } @else {
              <a
                class="pg-btn pg-btn-primary pg-btn-block"
                [routerLink]="['/tabs/profilo']"
                [queryParams]="{ returnUrl: navHistory.currentUrl() }"
              >
                Accedi per iscriverti al Draft
              </a>
            }
          </div>

          <!-- Adaptive Pills: Tables vs Standings -->
          <div class="pg-pill-bar">
            <button
              type="button"
              class="pg-pill-btn"
              [class.active]="activeTab() === 'tables'"
              (click)="activeTab.set('tables')"
            >
              Tavoli Bo3 ({{ limitedMatches().length }})
            </button>
            <button
              type="button"
              class="pg-pill-btn"
              [class.active]="activeTab() === 'standings'"
              (click)="activeTab.set('standings')"
            >
              Classifica Draft
            </button>
          </div>

          @if (activeTab() === 'tables') {
            <div class="pg-grid-2">
              @for (m of limitedMatches(); track m.id) {
                <div class="pg-card pg-stack" style="gap: 8px">
                  <div class="pg-row-between">
                    <strong class="pg-mono">Tavolo {{ m.tableNumber }} · Turno {{ m.roundNumber }}</strong>
                    <span class="pg-badge">{{ m.status === 'confirmed' ? 'Chiuso' : m.status === 'reported_pending' ? 'Da confermare' : 'In corso' }}</span>
                  </div>
                  @for (p of m.players; track p.uid) {
                    <div class="pg-row-between">
                      <span>{{ p.nickname }}</span>
                      @if (m.confirmedResult?.winnerUid === p.uid) {
                        <span class="pg-badge pg-badge-success">Vince</span>
                      }
                    </div>
                  }
                </div>
              } @empty {
                <div class="pg-card pg-muted">Nessun turno ancora generato per questo Draft.</div>
              }
            </div>
          } @else {
            <div class="pg-card pg-stack">
              <div class="pg-table-wrap">
                <table class="pg-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Giocatore</th>
                      <th>Pt</th>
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
                        <td colspan="5" class="pg-muted">Classifica disponibile al termine del Turno 1.</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          }

          <app-report-result-modal
            [isOpen]="reportModalMatch() !== null"
            [match]="reportModalMatch()"
            [isMasterConfirm]="false"
            (submitted)="onReportSubmitted(ev.id, $event)"
            (closed)="reportModalMatch.set(null)"
          />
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
  readonly eventsStore = inject(EventsStore);
  readonly navHistory = inject(NavigationHistoryService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  private readonly queryParams = toSignal(this.route.queryParamMap);
  readonly activeTab = signal<'tables' | 'standings'>('tables');
  readonly reportModalMatch = signal<MatchDoc | null>(null);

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

  initialOf(name: string): string {
    return (name || '?').trim().charAt(0).toUpperCase();
  }

  regStatusLabel(status: string): string {
    if (status === 'checked_in') return 'Presente al banco';
    if (status === 'waitlisted') return "Lista d'attesa";
    if (status === 'dropped') return 'Ritirato';
    return 'Iscritto';
  }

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

  async onReportSubmitted(
    eventId: string,
    payload: { match: MatchDoc; outcome: MatchOutcome },
  ): Promise<void> {
    await this.eventsStore.submitMatchProposal(eventId, payload.match.id, payload.outcome);
  }
}
