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
import {
  CommanderSelection,
  EventDoc,
  MatchDoc,
  MatchOutcome,
  RegistrationDoc,
} from '../../core/models/firestore.models';
import { AuthStore } from '../../core/services/auth.store';
import { EventsStore } from '../../core/services/events.store';
import { NavigationHistoryService } from '../../core/services/navigation-history.service';
import { BackButtonComponent } from '../../shared/back-button.component';
import { BrandMarkComponent } from '../../shared/brand-mark.component';
import {
  CommanderPickResult,
  CommanderPickerModalComponent,
} from '../../shared/commander-picker-modal.component';
import { ReportResultModalComponent } from '../../shared/report-result-modal.component';
import { ScrollMemoryDirective } from '../../shared/scroll-memory.directive';

type EventoSubView = 'live' | 'tables' | 'standings' | 'players' | 'hub';

@Component({
  selector: 'app-evento-page',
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
    CommanderPickerModalComponent,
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
          <app-brand-mark [size]="24" />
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
        <!-- Event Selector when multiple Commander events exist -->
        @if (eventsStore.commanderEvents().length > 1) {
          <select
            class="pg-select"
            [ngModel]="eventsStore.activeEvent()?.id ?? ''"
            (ngModelChange)="selectEventWithUrl($event)"
          >
            @for (ev of eventsStore.commanderEvents(); track ev.id) {
              <option [value]="ev.id">{{ ev.title }} · {{ ev.locationMeta.city }}</option>
            }
          </select>
        }

        @if (actionError()) {
          <div class="pg-card pg-row-between" style="border-color: var(--pg-danger)">
            <span style="color: var(--pg-danger); font-size: 13px">{{ actionError() }}</span>
            <button type="button" class="pg-btn pg-btn-sm pg-btn-ghost" (click)="actionError.set(null)">
              Chiudi
            </button>
          </div>
        }

        <!-- Live Master Announcements -->
        @for (ann of eventsStore.announcements(); track ann.id) {
          <div
            class="pg-card pg-row-between"
            [style.border-color]="ann.priority === 'alert' ? 'var(--pg-danger)' : 'var(--pg-border)'"
          >
            <div class="pg-row" style="gap: 10px">
              <span class="pg-badge" [class.pg-badge-danger]="ann.priority === 'alert'" [class.pg-badge-accent]="ann.priority !== 'alert'">
                {{ ann.priority === 'alert' ? 'Urgente' : 'Master' }}
              </span>
              <span style="font-size: 14px; font-weight: 500">{{ ann.message }}</span>
            </div>
          </div>
        }

        @if (eventsStore.activeEvent(); as ev) {
          <!-- ==================== LIVE MODE: ACTIVE TABLE HERO ==================== -->
          @if (phaseMode() === 'live' && eventsStore.myActiveMatch(); as myMatch) {
            <div class="pg-match-hero">
              <div class="pg-match-hero-top pg-row-between" style="flex-wrap: wrap">
                <div>
                  <div style="font-size: 12px; opacity: 0.85; font-weight: 600">
                    Turno {{ myMatch.roundNumber }} · {{ myMatch.matchType === 'duel_bo3' ? 'Top 8 Draft Bo3' : 'Tavolo Commander' }}
                  </div>
                  <div class="pg-display" style="font-size: 26px; color: inherit; margin-top: 2px">
                    {{ myMatch.bracketSlot ? myMatch.bracketSlot : 'Tavolo ' + myMatch.tableNumber }}
                  </div>
                </div>
                <div style="text-align: right">
                  <div style="font-size: 11px; opacity: 0.82; font-weight: 600">Tempo rimasto</div>
                  <div class="pg-mono" style="font-size: 28px; font-weight: 700; line-height: 1.05">
                    {{ eventsStore.timerFormatted() }}
                  </div>
                </div>
              </div>

              <div class="pg-match-hero-body pg-stack">
                @if (eventsStore.isTimerExpired()) {
                  <div class="pg-alert-expired">
                    Tempo scaduto — Si conclude solo il turno del giocatore attivo.
                  </div>
                }

                <div class="pg-stack" style="gap: 8px">
                  @for (p of myMatch.players; track p.uid; let idx = $index) {
                    <div class="pg-card-soft pg-row-between" style="padding: 10px 12px">
                      <div class="pg-row" style="gap: 10px; min-width: 0">
                        @if (commanderImgByUid()[p.uid]; as imgUrl) {
                          <img class="pg-cmd-thumb-sm" [src]="imgUrl" [alt]="p.commanderName || p.nickname" />
                        } @else {
                          <span class="pg-avatar">{{ initialOf(p.nickname) }}</span>
                        }
                        <div style="min-width: 0">
                          <div class="pg-row" style="gap: 6px; flex-wrap: wrap">
                            <strong style="font-size: 14px">{{ p.nickname }}</strong>
                            @if (p.draftSeat) {
                              <span class="pg-badge pg-badge-gold">Seat {{ p.draftSeat }}</span>
                            }
                            @if (myMatch.higherSeedUid === p.uid) {
                              <span class="pg-badge pg-badge-accent">Play / Draw</span>
                            }
                          </div>
                          @if (p.commanderName) {
                            <div class="pg-muted" style="font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap">
                              {{ p.commanderName }}
                            </div>
                          }
                        </div>
                      </div>
                      <div class="pg-pips">
                        @for (c of p.colorIdentity ?? []; track c) {
                          <span class="pg-pip pg-pip-{{ c }}">{{ c }}</span>
                        }
                      </div>
                    </div>
                  }
                </div>

                @if (myMatch.status === 'confirmed') {
                  <div class="pg-badge pg-badge-success" style="align-self: flex-start">
                    <ion-icon name="checkmark-done-outline" />
                    <span>Risultato confermato dal Master</span>
                  </div>
                } @else {
                  @if (myMatch.status === 'reported_pending') {
                    <div class="pg-badge pg-badge-warning" style="align-self: flex-start">
                      Proposta inviata — In attesa di conferma Master
                    </div>
                  }
                  <button
                    type="button"
                    class="pg-btn pg-btn-primary pg-btn-block"
                    (click)="openReportModal(myMatch)"
                  >
                    <ion-icon name="checkmark-circle-outline" />
                    <span>{{ myMatch.status === 'reported_pending' ? 'Modifica risultato segnalato' : 'Segna risultato tavolo' }}</span>
                  </button>
                }
              </div>
            </div>
          }

          <!-- ==================== DONE MODE: WINNER PODIUM ==================== -->
          @if (phaseMode() === 'done' && topStandings().length > 0) {
            <div class="pg-hero pg-stack">
              <div class="pg-row" style="gap: 8px">
                <span class="pg-badge pg-badge-gold">Torneo concluso</span>
                <span class="pg-muted">{{ ev.title }}</span>
              </div>
              <div class="pg-row" style="gap: 12px">
                @if (topStandings()[0].registration.commander?.imageUrl; as winImg) {
                  <img class="pg-cmd-thumb" [src]="winImg" [alt]="topStandings()[0].registration.nickname" />
                } @else {
                  <span class="pg-avatar" style="width: 46px; height: 46px; background: var(--pg-gold-soft); color: var(--pg-gold-ink)">1°</span>
                }
                <div>
                  <span class="pg-kicker">1° Classificato</span>
                  <h2 class="pg-display" style="font-size: 22px">{{ topStandings()[0].registration.nickname }}</h2>
                  <div class="pg-muted">
                    {{ topStandings()[0].registration.commander?.name || 'Commander' }} ·
                    {{ topStandings()[0].stats.points }} pt
                  </div>
                </div>
              </div>
            </div>
          }

          <!-- ==================== EVENT SUMMARY / SIGNUP CARD ==================== -->
          @if (phaseMode() === 'pre' || effectiveView() === 'live') {
            <div class="pg-hero pg-stack">
              <div class="pg-row-between" style="flex-wrap: wrap; align-items: flex-start">
                <div>
                  <div class="pg-row" style="gap: 6px; flex-wrap: wrap; margin-bottom: 6px">
                    <span class="pg-badge pg-badge-accent">
                      Bracket 2{{ ev.hasTop8Draft ? ' + Top 8 Draft' : '' }}
                    </span>
                    <span class="pg-badge">{{ phaseLabel(ev) }}</span>
                  </div>
                  <h1 class="pg-display" style="font-size: 24px">{{ ev.title }}</h1>
                  <div class="pg-muted" style="margin-top: 4px">
                    {{ ev.locationMeta.venueName }} · {{ ev.locationMeta.city }}
                  </div>
                </div>

                <div class="pg-row" style="gap: 8px">
                  <div class="pg-card-soft" style="text-align: center; padding: 8px 14px">
                    <div class="pg-mono" style="font-size: 18px; font-weight: 700">
                      {{ ev.registeredCount }}{{ ev.maxCapacity ? '/' + ev.maxCapacity : '' }}
                    </div>
                    <div class="pg-label" style="font-size: 11px">Iscritti</div>
                  </div>
                  <div class="pg-card-soft" style="text-align: center; padding: 8px 14px">
                    <div class="pg-mono" style="font-size: 18px; font-weight: 700; color: var(--pg-accent)">
                      {{ ev.checkedInCount }}
                    </div>
                    <div class="pg-label" style="font-size: 11px">Presenti</div>
                  </div>
                </div>
              </div>

              <!-- Calcetto Signup / My Commander Block -->
              @if (!auth.isSignedIn()) {
                <a
                  class="pg-btn pg-btn-primary pg-btn-block"
                  [routerLink]="['/tabs/profilo']"
                  [queryParams]="{ returnUrl: navHistory.currentUrl() }"
                >
                  <ion-icon name="log-in-outline" />
                  <span>Accedi per iscriverti in 1 tap</span>
                </a>
              } @else if (eventsStore.myRegistration(); as myReg) {
                <div class="pg-card-soft pg-stack" style="gap: 12px">
                  <div class="pg-row-between" style="flex-wrap: wrap">
                    <div class="pg-row" style="gap: 8px">
                      @switch (myReg.status) {
                        @case ('checked_in') {
                          <span class="pg-badge pg-badge-success">Check-in confermato</span>
                        }
                        @case ('registered') {
                          <span class="pg-badge pg-badge-accent">Sei iscritto</span>
                        }
                        @case ('waitlisted') {
                          <span class="pg-badge pg-badge-warning">Lista d'attesa #{{ myReg.waitlistOrder }}</span>
                        }
                        @case ('dropped') {
                          <span class="pg-badge pg-badge-danger">Ritirato</span>
                        }
                      }
                      <span class="pg-muted" style="font-size: 12px">Quota al banco check-in</span>
                    </div>

                    @if (myReg.status === 'registered' || myReg.status === 'waitlisted') {
                      <button type="button" class="pg-btn pg-btn-sm pg-btn-danger" (click)="cancelSignup(ev)">
                        Annulla
                      </button>
                    } @else if (myReg.status === 'checked_in' && ev.status === 'swiss_active') {
                      <button type="button" class="pg-btn pg-btn-sm pg-btn-danger" (click)="dropSelf(ev.id, myReg.uid, ev.currentRoundNumber)">
                        Drop
                      </button>
                    }
                  </div>

                  <div class="pg-divider"></div>

                  <div class="pg-row-between" style="flex-wrap: wrap">
                    <div class="pg-row" style="gap: 12px; min-width: 0; flex: 1">
                      @if (myReg.commander?.imageUrl; as cmdImg) {
                        <img class="pg-cmd-thumb" [src]="cmdImg" [alt]="myReg.commander?.name || 'Comandante'" />
                      }
                      <div style="min-width: 0">
                        <span class="pg-kicker">Il tuo Comandante</span>
                        <div style="font-weight: 700; font-size: 15px; margin-top: 2px">
                          {{ myReg.commander?.name || 'Da scegliere' }}
                        </div>
                        @if (myReg.partnerCommander) {
                          <div class="pg-muted" style="font-size: 12px">+ {{ myReg.partnerCommander.name }}</div>
                        }
                        @if (myReg.combinedColorIdentity.length > 0) {
                          <div class="pg-pips" style="margin-top: 4px">
                            @for (c of myReg.combinedColorIdentity; track c) {
                              <span class="pg-pip pg-pip-{{ c }}">{{ c }}</span>
                            }
                          </div>
                        }
                      </div>
                    </div>

                    @if (!myReg.commanderLocked) {
                      <button
                        type="button"
                        class="pg-btn pg-btn-sm pg-btn-soft"
                        (click)="openPickerModal()"
                      >
                        {{ myReg.commander ? 'Cambia' : 'Scegli Comandante' }}
                      </button>
                    } @else {
                      <span class="pg-badge">Lista bloccata</span>
                    }
                  </div>

                  @if (myReg.commanderLegalityWarning) {
                    <div class="pg-badge pg-badge-danger" style="align-self: flex-start">
                      {{ myReg.commanderLegalityWarning }}
                    </div>
                  }
                </div>
              } @else {
                <!-- Not registered yet -->
                <div class="pg-stack" style="gap: 10px">
                  @if (pendingCommander(); as pending) {
                    <div class="pg-card-soft pg-row-between">
                      <div class="pg-row" style="gap: 10px">
                        @if (pending.imageUrl) {
                          <img class="pg-cmd-thumb-sm" [src]="pending.imageUrl" [alt]="pending.name" />
                        }
                        <div>
                          <span class="pg-kicker">Comandante scelto</span>
                          <div style="font-weight: 600; font-size: 14px">
                            {{ pending.name }}
                            @if (pendingPartner(); as pp) {
                              <span> + {{ pp.name }}</span>
                            }
                          </div>
                        </div>
                      </div>
                      <button type="button" class="pg-btn pg-btn-sm pg-btn-ghost" (click)="openPickerModal()">
                        Modifica
                      </button>
                    </div>
                  }
                  <div class="pg-row" style="flex-wrap: wrap">
                    <button type="button" class="pg-btn pg-btn-soft" style="flex: 1; min-width: 170px" (click)="openPickerModal()">
                      <ion-icon name="search-outline" />
                      <span>{{ pendingCommander() ? 'Cambia Comandante' : 'Scegli Comandante (opzionale)' }}</span>
                    </button>
                    <button type="button" class="pg-btn pg-btn-primary" style="flex: 1.4; min-width: 210px" (click)="signupNow(ev)">
                      <ion-icon name="checkmark-circle-outline" />
                      <span>Ci sono — Iscriviti ora</span>
                    </button>
                  </div>
                </div>
              }
            </div>
          }

          <!-- ==================== PHASE-ADAPTIVE PILL NAVIGATION ==================== -->
          <div class="pg-pill-bar">
            @if (phaseMode() === 'live') {
              <button type="button" class="pg-pill-btn" [class.active]="effectiveView() === 'live'" (click)="setSubView('live')">
                Il tuo turno
              </button>
              <button type="button" class="pg-pill-btn" [class.active]="effectiveView() === 'tables'" (click)="setSubView('tables')">
                Tutti i tavoli
              </button>
              <button type="button" class="pg-pill-btn" [class.active]="effectiveView() === 'standings'" (click)="setSubView('standings')">
                Classifica
              </button>
              <button type="button" class="pg-pill-btn" [class.active]="effectiveView() === 'players'" (click)="setSubView('players')">
                Chi c'è ({{ ev.registeredCount }})
              </button>
              <button type="button" class="pg-pill-btn" [class.active]="effectiveView() === 'hub'" (click)="setSubView('hub')">
                Info
              </button>
            } @else if (phaseMode() === 'pre') {
              <button type="button" class="pg-pill-btn" [class.active]="effectiveView() === 'players'" (click)="setSubView('players')">
                Chi c'è ({{ ev.registeredCount }})
              </button>
              <button type="button" class="pg-pill-btn" [class.active]="effectiveView() === 'hub'" (click)="setSubView('hub')">
                Info, Orari &amp; Premi
              </button>
              @if (swissMatches().length > 0 || top8BracketMatches().length > 0) {
                <button type="button" class="pg-pill-btn" [class.active]="effectiveView() === 'tables'" (click)="setSubView('tables')">
                  Tavoli
                </button>
              }
            } @else {
              <button type="button" class="pg-pill-btn" [class.active]="effectiveView() === 'standings'" (click)="setSubView('standings')">
                Classifica finale
              </button>
              <button type="button" class="pg-pill-btn" [class.active]="effectiveView() === 'tables'" (click)="setSubView('tables')">
                Tavoli &amp; Top 8
              </button>
              <button type="button" class="pg-pill-btn" [class.active]="effectiveView() === 'players'" (click)="setSubView('players')">
                Partecipanti ({{ ev.registeredCount }})
              </button>
              <button type="button" class="pg-pill-btn" [class.active]="effectiveView() === 'hub'" (click)="setSubView('hub')">
                Info
              </button>
            }
          </div>

          <!-- ==================== VIEW: LIVE EXTRA (TOP 8 DRAFT SEATING) ==================== -->
          @if (effectiveView() === 'live' && phaseMode() === 'live') {
            @if (ev.hasTop8Draft && top8DraftSeatingMatch(); as draftTable) {
              <div class="pg-card pg-stack">
                <div class="pg-row-between">
                  <h3 class="pg-display">Tavolo Draft Top 8 ({{ ev.top8DraftSubformat || 'Booster Draft' }})</h3>
                  <span class="pg-badge pg-badge-gold">Seating casuale</span>
                </div>
                <div class="pg-grid-2">
                  @for (p of draftTable.players; track p.uid) {
                    <div class="pg-card-soft pg-row-between" style="padding: 8px 12px">
                      <div>
                        <span class="pg-mono" style="font-weight: 700; color: var(--pg-accent)">Seat {{ p.draftSeat }}</span>
                        <strong style="margin-left: 8px">{{ p.nickname }}</strong>
                      </div>
                      <span class="pg-mono pg-muted">Seed #{{ p.swissSeed }}</span>
                    </div>
                  }
                </div>
              </div>
            }
          }

          <!-- ==================== VIEW: TUTTI I TAVOLI & TOP 8 ==================== -->
          @if (effectiveView() === 'tables') {
            <div class="pg-stack">
              @if (top8BracketMatches().length > 0) {
                <div class="pg-card pg-stack">
                  <h3 class="pg-display">Tabellone Top 8 Draft (Bo3 Cross-Pod)</h3>
                  <div class="pg-grid-2">
                    @for (m of top8BracketMatches(); track m.id) {
                      <div class="pg-card-soft pg-stack" style="gap: 8px">
                        <div class="pg-row-between">
                          <span class="pg-badge pg-badge-gold">{{ m.bracketSlot }}</span>
                          <span class="pg-badge">{{ matchStatusLabel(m.status) }}</span>
                        </div>
                        @for (p of m.players; track p.uid) {
                          <div class="pg-row-between">
                            <div>
                              <strong>{{ p.nickname }}</strong>
                              <span class="pg-muted" style="margin-left: 6px; font-size: 12px">(S{{ p.draftSeat }} · #{{ p.swissSeed }})</span>
                              @if (m.higherSeedUid === p.uid) {
                                <span class="pg-badge pg-badge-accent" style="margin-left: 4px">Play/Draw</span>
                              }
                            </div>
                            @if (m.confirmedResult?.winnerUid === p.uid) {
                              <span class="pg-badge pg-badge-success">Vince</span>
                            }
                          </div>
                        }
                      </div>
                    }
                  </div>
                </div>
              }

              <div class="pg-card pg-stack">
                <div class="pg-row-between">
                  <h3 class="pg-display">Tavoli Svizzera Commander</h3>
                  <span class="pg-mono pg-muted">{{ eventsStore.timerFormatted() }}</span>
                </div>
                <div class="pg-grid-2">
                  @for (m of swissMatches(); track m.id) {
                    <div class="pg-card-soft pg-stack" style="gap: 8px">
                      <div class="pg-row-between">
                        <strong class="pg-mono">Tavolo {{ m.tableNumber }} · Turno {{ m.roundNumber }}</strong>
                        <span class="pg-badge">{{ matchStatusLabel(m.status) }}</span>
                      </div>
                      @for (p of m.players; track p.uid) {
                        <div class="pg-row-between" style="font-size: 13px">
                          <div style="min-width: 0">
                            <span style="font-weight: 500">{{ p.nickname }}</span>
                            @if (p.commanderName) {
                              <span class="pg-muted"> · {{ p.commanderName }}</span>
                            }
                          </div>
                          @if (m.confirmedResult?.winnerUid === p.uid) {
                            <span class="pg-badge pg-badge-success">+5 pt</span>
                          } @else if (m.confirmedResult?.outcomeType === 'draw') {
                            <span class="pg-badge pg-badge-warning">+1 pt</span>
                          }
                        </div>
                      }
                    </div>
                  } @empty {
                    <div class="pg-muted">I tavoli verranno pubblicati all'avvio del Turno 1.</div>
                  }
                </div>
              </div>
            </div>
          }

          <!-- ==================== VIEW: CLASSIFICA ==================== -->
          @if (effectiveView() === 'standings') {
            <div class="pg-card pg-stack">
              <div class="pg-row-between">
                <h3 class="pg-display">Classifica Live</h3>
                @if (ev.hasTop8Draft) {
                  <span class="pg-badge pg-badge-gold">Cut Top 8 Draft</span>
                }
              </div>
              @if (eventsStore.standings().hasUnresolvedEighthPlaceTie) {
                <div class="pg-badge pg-badge-warning">
                  Parità sull'8° posto: in attesa di spareggio Master.
                </div>
              }
              <div class="pg-table-wrap">
                <table class="pg-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Giocatore</th>
                      <th>Comandante</th>
                      <th>Pt</th>
                      <th>OMW%</th>
                      <th>W-D-L</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (row of eventsStore.standings().ranked; track row.uid) {
                      <tr [class.pg-cut-line]="ev.hasTop8Draft && row.rank === 8">
                        <td class="pg-mono" style="font-weight: 700">{{ row.rank }}</td>
                        <td>
                          <strong>{{ row.registration.nickname }}</strong>
                          @for (b of row.registration.specialBadges; track b) {
                            <span class="pg-badge pg-badge-gold" style="margin-left: 4px">{{ b }}</span>
                          }
                        </td>
                        <td class="pg-muted">{{ row.registration.commander?.name || '—' }}</td>
                        <td class="pg-mono" style="font-weight: 700">{{ row.stats.points }}</td>
                        <td class="pg-mono">{{ (row.stats.omwPercent * 100).toFixed(1) }}%</td>
                        <td class="pg-mono">{{ row.stats.wins }}-{{ row.stats.draws }}-{{ row.stats.losses }}</td>
                      </tr>
                    } @empty {
                      <tr>
                        <td colspan="6" class="pg-muted">La classifica sarà disponibile al termine del Turno 1.</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          }

          <!-- ==================== VIEW: CHI C'È ==================== -->
          @if (effectiveView() === 'players') {
            <div class="pg-card pg-stack">
              <div class="pg-row-between">
                <h3 class="pg-display">Chi c'è ({{ eventsStore.registrations().length }})</h3>
                <span class="pg-muted" style="font-size: 12px">{{ ev.checkedInCount }} presenti confermati</span>
              </div>
              <div class="pg-stack" style="gap: 8px">
                @for (r of eventsStore.registrations(); track r.uid) {
                  <div class="pg-card-soft pg-row-between" style="padding: 10px 12px">
                    <div class="pg-row" style="gap: 10px; min-width: 0">
                      @if (r.commander?.imageUrl; as img) {
                        <img class="pg-cmd-thumb-sm" [src]="img" [alt]="r.commander?.name || r.nickname" />
                      } @else {
                        <span class="pg-avatar">{{ initialOf(r.nickname) }}</span>
                      }
                      <div style="min-width: 0">
                        <div class="pg-row" style="gap: 6px">
                          <strong style="font-size: 14px">{{ r.nickname }}</strong>
                          <div class="pg-pips">
                            @for (c of r.combinedColorIdentity; track c) {
                              <span class="pg-pip pg-pip-{{ c }}">{{ c }}</span>
                            }
                          </div>
                        </div>
                        <div class="pg-muted" style="font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap">
                          {{ r.commander?.name || 'Comandante da dichiarare' }}
                          @if (r.partnerCommander) {
                            <span> + {{ r.partnerCommander.name }}</span>
                          }
                        </div>
                      </div>
                    </div>
                    @switch (r.status) {
                      @case ('checked_in') {
                        <span class="pg-badge pg-badge-success">Presente</span>
                      }
                      @case ('registered') {
                        <span class="pg-badge">Iscritto</span>
                      }
                      @case ('waitlisted') {
                        <span class="pg-badge pg-badge-warning">Waitlist #{{ r.waitlistOrder }}</span>
                      }
                      @case ('dropped') {
                        <span class="pg-badge pg-badge-danger">Ritirato</span>
                      }
                    }
                  </div>
                } @empty {
                  <div class="pg-muted">Nessun iscritto ancora. Rompi il ghiaccio!</div>
                }
              </div>
            </div>
          }

          <!-- ==================== VIEW: INFO & BANCHINA ==================== -->
          @if (effectiveView() === 'hub') {
            <div class="pg-grid-2">
              <div class="pg-card pg-stack">
                <span class="pg-kicker">Orari Evento</span>
                <div style="white-space: pre-line; font-size: 14px; line-height: 1.5">
                  {{ ev.hubInfo.scheduleMarkdown }}
                </div>
              </div>
              <div class="pg-card pg-stack">
                <span class="pg-kicker">Location &amp; Mappa</span>
                <strong>{{ ev.locationMeta.venueName }}</strong>
                <div class="pg-muted">{{ ev.locationMeta.address }} · {{ ev.locationMeta.city }}</div>
                @if (ev.locationMeta.mapsUrl) {
                  <a class="pg-btn pg-btn-sm pg-btn-soft" [href]="ev.locationMeta.mapsUrl" target="_blank" rel="noopener">
                    <ion-icon name="location-outline" /> Apri in Google Maps
                  </a>
                }
              </div>
              <div class="pg-card pg-stack">
                <span class="pg-kicker">Cibo &amp; Bevande</span>
                <div style="white-space: pre-line; font-size: 14px; line-height: 1.5">
                  {{ ev.hubInfo.foodDrinksMarkdown || 'Info disponibili in sala.' }}
                </div>
              </div>
              <div class="pg-card pg-stack">
                <span class="pg-kicker">Premi, Musica &amp; Proxy</span>
                <div style="white-space: pre-line; font-size: 14px; line-height: 1.5">
                  {{ ev.hubInfo.prizesMarkdown }}
                </div>
                <span class="pg-badge" style="align-self: flex-start">
                  Proxy:
                  {{
                    ev.proxyPolicy === 'free_color_print'
                      ? 'Libere (Stampe a colori leggibili)'
                      : ev.proxyPolicy === 'capped'
                        ? 'Tetto max ' + (ev.proxyCap ?? 10)
                        : 'Non ammesse (Solo originali WPN)'
                  }}
                </span>
                @if (ev.hubInfo.musicUrl) {
                  <a class="pg-btn pg-btn-sm pg-btn-ghost" [href]="ev.hubInfo.musicUrl" target="_blank" rel="noopener">
                    {{ ev.hubInfo.musicLabel || 'Playlist Evento' }}
                  </a>
                }
              </div>
            </div>
          }

          <!-- Shared Modals -->
          <app-commander-picker-modal
            [isOpen]="pickerOpen()"
            [currentCommander]="eventsStore.myRegistration()?.commander ?? pendingCommander()"
            [currentPartner]="eventsStore.myRegistration()?.partnerCommander ?? pendingPartner()"
            (saved)="onCommanderPicked(ev, $event)"
            (closed)="closePickerModal()"
          />

          <app-report-result-modal
            [isOpen]="reportModalMatch() !== null"
            [match]="reportModalMatch()"
            [isMasterConfirm]="false"
            (submitted)="onReportSubmitted(ev.id, $event)"
            (closed)="reportModalMatch.set(null)"
          />
        }
      </div>
    </ion-content>
  `,
})
export class EventoPage {
  readonly auth = inject(AuthStore);
  readonly eventsStore = inject(EventsStore);
  readonly navHistory = inject(NavigationHistoryService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  private readonly queryParams = toSignal(this.route.queryParamMap);

  readonly phaseMode = computed<'pre' | 'live' | 'done'>(() => {
    const st = this.eventsStore.activeEvent()?.status;
    if (st === 'swiss_active' || st === 'top8_draft_seating' || st === 'top8_active') return 'live';
    if (st === 'completed' || st === 'cancelled') return 'done';
    return 'pre';
  });

  readonly effectiveView = computed<EventoSubView>(() => {
    const raw = this.queryParams()?.get('view');
    if (raw === 'live' || raw === 'tables' || raw === 'standings' || raw === 'players' || raw === 'hub') {
      return raw;
    }
    const mode = this.phaseMode();
    if (mode === 'live') return 'live';
    if (mode === 'done') return 'standings';
    return 'players';
  });

  readonly pickerOpen = computed<boolean>(() => this.queryParams()?.get('picker') === '1');
  readonly reportModalMatch = signal<MatchDoc | null>(null);
  readonly pendingCommander = signal<CommanderSelection | null>(null);
  readonly pendingPartner = signal<CommanderSelection | null>(null);
  readonly actionError = signal<string | null>(null);

  readonly commanderImgByUid = computed<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const r of this.eventsStore.registrations()) {
      if (r.commander?.imageUrl) {
        map[r.uid] = r.commander.imageUrl;
      }
    }
    return map;
  });

  readonly topStandings = computed(() => this.eventsStore.standings().ranked);

  readonly swissMatches = computed(() =>
    this.eventsStore
      .matches()
      .filter((m) => m.phase === 'commander_swiss')
      .sort((a, b) => b.roundNumber - a.roundNumber || a.tableNumber - b.tableNumber),
  );

  readonly top8DraftSeatingMatch = computed(
    () => this.eventsStore.matches().find((m) => m.id === 'top8-draft-table') ?? null,
  );

  readonly top8BracketMatches = computed(() =>
    this.eventsStore
      .matches()
      .filter(
        (m) =>
          m.phase === 'top8_quarterfinals' ||
          m.phase === 'top8_semifinals' ||
          m.phase === 'top8_final',
      ),
  );

  constructor() {
    effect(() => {
      const evId = this.queryParams()?.get('event');
      if (evId && evId !== this.eventsStore.selectedEventId()) {
        this.eventsStore.selectEvent(evId);
      }
    });
  }

  initialOf(name: string): string {
    return (name || '?').trim().charAt(0).toUpperCase();
  }

  phaseLabel(ev: EventDoc): string {
    switch (ev.status) {
      case 'registration_open':
        return 'Iscrizioni aperte';
      case 'check_in':
        return 'Check-in al banco';
      case 'swiss_active':
        return `Turno ${ev.currentRoundNumber} di ${ev.plannedSwissRounds}`;
      case 'top8_draft_seating':
        return 'Top 8 Draft Seating';
      case 'top8_active':
        return 'Top 8 Eliminazione';
      case 'completed':
        return 'Concluso';
      default:
        return 'In preparazione';
    }
  }

  matchStatusLabel(status: MatchDoc['status']): string {
    if (status === 'confirmed') return 'Chiuso';
    if (status === 'reported_pending') return 'Da confermare';
    return 'In corso';
  }

  setSubView(view: EventoSubView): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { view },
      queryParamsHandling: 'merge',
    });
  }

  openPickerModal(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { picker: '1' },
      queryParamsHandling: 'merge',
    });
  }

  closePickerModal(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { picker: null },
      queryParamsHandling: 'merge',
    });
  }

  openReportModal(match: MatchDoc): void {
    this.reportModalMatch.set(match);
  }

  selectEventWithUrl(eventId: string): void {
    this.eventsStore.selectEvent(eventId);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { event: eventId || null },
      queryParamsHandling: 'merge',
    });
  }

  async onCommanderPicked(ev: EventDoc, res: CommanderPickResult): Promise<void> {
    const myReg = this.eventsStore.myRegistration();
    if (myReg) {
      await this.eventsStore.updateDeclaredCommander(ev.id, myReg.uid, res.commander, res.partner);
    } else {
      this.pendingCommander.set(res.commander);
      this.pendingPartner.set(res.partner);
    }
  }

  async signupNow(ev: EventDoc): Promise<void> {
    this.actionError.set(null);
    try {
      await this.eventsStore.registerForEvent(
        ev,
        this.pendingCommander(),
        this.pendingPartner(),
      );
      this.pendingCommander.set(null);
      this.pendingPartner.set(null);
    } catch (err: unknown) {
      this.actionError.set(err instanceof Error ? err.message : String(err));
    }
  }

  async cancelSignup(ev: EventDoc): Promise<void> {
    this.actionError.set(null);
    try {
      await this.eventsStore.cancelRegistration(ev);
    } catch (err: unknown) {
      this.actionError.set(err instanceof Error ? err.message : String(err));
    }
  }

  async dropSelf(eventId: string, uid: string, roundNumber: number): Promise<void> {
    await this.eventsStore.dropFromEvent(eventId, uid, roundNumber);
  }

  async onReportSubmitted(
    eventId: string,
    payload: { match: MatchDoc; outcome: MatchOutcome },
  ): Promise<void> {
    await this.eventsStore.submitMatchProposal(eventId, payload.match.id, payload.outcome);
  }
}
