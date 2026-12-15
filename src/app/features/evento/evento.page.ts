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
} from '../../core/models/firestore.models';
import { AuthStore } from '../../core/services/auth.store';
import { EventsStore } from '../../core/services/events.store';
import { NavigationHistoryService } from '../../core/services/navigation-history.service';
import { BrandMarkComponent } from '../../shared/brand-mark.component';
import {
  CommanderPickResult,
  CommanderPickerModalComponent,
} from '../../shared/commander-picker-modal.component';
import { ReportResultModalComponent } from '../../shared/report-result-modal.component';
import { ScrollMemoryDirective } from '../../shared/scroll-memory.directive';

type LeftPanelTab = 'players' | 'tables' | 'hub';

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
    CommanderPickerModalComponent,
    ReportResultModalComponent,
    ScrollMemoryDirective,
  ],
  template: `
    <!-- Mobile-only Header (Desktop uses top navbar in ShellComponent) -->
    <ion-header class="pg-mobile-page-header">
      <ion-toolbar>
        <ion-title>
          <app-brand-mark [size]="24" label="Pescecane GP" />
        </ion-title>
        <ion-buttons slot="end">
          @if (auth.isAnyMaster()) {
            <a class="pg-btn pg-btn-sm pg-btn-gold" routerLink="/backoffice">
              <ion-icon name="settings-outline" />
              <span>Plancia</span>
            </a>
          }
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content appScrollMemory>
      <div class="pg-container pg-stack">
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
              OK
            </button>
          </div>
        }

        @for (ann of eventsStore.announcements(); track ann.id) {
          <div
            class="pg-card pg-row"
            style="gap: 10px"
            [style.border-color]="ann.priority === 'alert' ? 'var(--pg-danger)' : 'var(--pg-accent)'"
          >
            <span class="pg-badge" [class.pg-badge-danger]="ann.priority === 'alert'" [class.pg-badge-accent]="ann.priority !== 'alert'">
              {{ ann.priority === 'alert' ? 'Avviso' : 'Master' }}
            </span>
            <span style="font-size: 14px; font-weight: 500">{{ ann.message }}</span>
          </div>
        }

        @if (eventsStore.activeEvent(); as ev) {
          <!-- ==================== 1. EVENT HEADER + 4-STAGE PROGRESS ==================== -->
          <div class="pg-hero pg-stack" style="gap: 14px">
            <div class="pg-row-between" style="flex-wrap: wrap; align-items: flex-start">
              <div>
                <div class="pg-row" style="gap: 8px; flex-wrap: wrap; margin-bottom: 6px">
                  <span class="pg-badge pg-badge-accent">
                    Commander Bracket 2{{ ev.hasTop8Draft ? ' + Top 8 Draft' : '' }}
                  </span>
                  <span class="pg-badge pg-badge-gold">{{ phaseSummary(ev) }}</span>
                </div>
                <h1 class="pg-display" style="font-size: 25px">{{ ev.title }}</h1>
                <div class="pg-muted" style="margin-top: 3px">
                  {{ ev.locationMeta.venueName }} · {{ ev.locationMeta.city }}
                </div>
              </div>

              <div class="pg-row" style="gap: 8px">
                <div class="pg-card-soft" style="text-align: center; padding: 8px 14px">
                  <div class="pg-mono" style="font-size: 19px; font-weight: 700">
                    {{ ev.registeredCount }}{{ ev.maxCapacity ? '/' + ev.maxCapacity : '' }}
                  </div>
                  <div class="pg-label" style="font-size: 11px">Iscritti</div>
                </div>
                <div class="pg-card-soft" style="text-align: center; padding: 8px 14px">
                  <div class="pg-mono" style="font-size: 19px; font-weight: 700; color: var(--pg-success)">
                    {{ ev.checkedInCount }}
                  </div>
                  <div class="pg-label" style="font-size: 11px">Presenti</div>
                </div>
              </div>
            </div>

            <!-- Visual 4-Stage Progress Bar -->
            <div class="pg-progress-track">
              <div class="pg-progress-stage" [class.done]="stageIndex(ev) > 1" [class.active]="stageIndex(ev) === 1">
                <span>1. Iscrizioni</span>
              </div>
              <div class="pg-progress-stage" [class.done]="stageIndex(ev) > 2" [class.active]="stageIndex(ev) === 2">
                <span>2. Check-in</span>
              </div>
              <div class="pg-progress-stage" [class.done]="stageIndex(ev) > 3" [class.active]="stageIndex(ev) === 3">
                <span>3. Svizzera</span>
              </div>
              <div class="pg-progress-stage" [class.done]="stageIndex(ev) > 4" [class.active]="stageIndex(ev) === 4">
                <span>{{ ev.hasTop8Draft ? '4. Top 8 Draft' : '4. Finale' }}</span>
              </div>
            </div>
          </div>

          <!-- ==================== 2. PROTAGONIST CARD (YOUR MATCH OR SIGNUP) ==================== -->
          @if (isLivePhase(ev) && eventsStore.myActiveMatch(); as myMatch) {
            <div class="pg-match-hero">
              <div class="pg-match-hero-top pg-row-between" style="flex-wrap: wrap">
                <div>
                  <div style="font-size: 12px; opacity: 0.88; font-weight: 600">
                    Il tuo tavolo · Turno {{ myMatch.roundNumber }}
                  </div>
                  <div class="pg-display" style="font-size: 26px; color: #ffffff; margin-top: 2px">
                    {{ myMatch.bracketSlot ? myMatch.bracketSlot : 'Tavolo ' + myMatch.tableNumber }}
                  </div>
                </div>
                <div style="text-align: right">
                  <div style="font-size: 11px; opacity: 0.85; font-weight: 600">Tempo turno</div>
                  <div class="pg-mono" style="font-size: 28px; font-weight: 700; line-height: 1.05">
                    {{ eventsStore.timerFormatted() }}
                  </div>
                </div>
              </div>

              <div class="pg-match-hero-body pg-stack">
                @if (eventsStore.isTimerExpired()) {
                  <div class="pg-alert-expired">
                    Tempo scaduto — Finisce solo il turno del giocatore attivo.
                  </div>
                }

                <div class="pg-grid-2" style="gap: 8px">
                  @for (p of myMatch.players; track p.uid) {
                    <div
                      class="pg-card-soft pg-row-between"
                      style="padding: 10px 12px"
                      [class.pg-row-me]="p.uid === auth.firebaseUser()?.uid"
                    >
                      <div class="pg-row" style="gap: 10px; min-width: 0">
                        @if (commanderImgByUid()[p.uid]; as imgUrl) {
                          <img class="pg-cmd-thumb-sm" [src]="imgUrl" [alt]="p.commanderName || p.nickname" />
                        } @else {
                          <span class="pg-avatar">{{ initialOf(p.nickname) }}</span>
                        }
                        <div style="min-width: 0">
                          <div class="pg-row" style="gap: 6px; flex-wrap: wrap">
                            <strong style="font-size: 14px">{{ p.nickname }}</strong>
                            @if (p.uid === auth.firebaseUser()?.uid) {
                              <span class="pg-badge pg-badge-accent" style="padding: 2px 7px; font-size: 10px">TU</span>
                            }
                            @if (p.draftSeat) {
                              <span class="pg-badge pg-badge-gold">Seat {{ p.draftSeat }}</span>
                            }
                            @if (myMatch.higherSeedUid === p.uid) {
                              <span class="pg-badge pg-badge-accent">Play/Draw</span>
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
                      Proposta inviata — In attesa conferma Master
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
          } @else {
            <!-- Registration & My Commander Status Card -->
            <div class="pg-card pg-stack">
              @if (!auth.isSignedIn()) {
                <div class="pg-row-between" style="flex-wrap: wrap">
                  <div>
                    <h2 class="pg-display" style="font-size: 18px">Vuoi partecipare?</h2>
                    <div class="pg-muted">Accedi con Google o Email per iscriverti in 1 tap e scegliere il Comandante.</div>
                  </div>
                  <a
                    class="pg-btn pg-btn-primary"
                    [routerLink]="['/tabs/profilo']"
                    [queryParams]="{ returnUrl: navHistory.currentUrl() }"
                  >
                    <ion-icon name="log-in-outline" />
                    <span>Accedi e Iscriviti</span>
                  </a>
                </div>
              } @else if (eventsStore.myRegistration(); as myReg) {
                <div class="pg-row-between" style="flex-wrap: wrap; gap: 12px">
                  <div class="pg-row" style="gap: 12px; min-width: 0; flex: 1">
                    @if (myReg.commander?.imageUrl; as cmdImg) {
                      <img class="pg-cmd-thumb" [src]="cmdImg" [alt]="myReg.commander?.name || 'Comandante'" />
                    } @else {
                      <span class="pg-avatar" style="width: 46px; height: 46px">{{ initialOf(myReg.nickname) }}</span>
                    }
                    <div style="min-width: 0">
                      <div class="pg-row" style="gap: 8px; flex-wrap: wrap">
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
                      <div style="font-weight: 700; font-size: 16px; margin-top: 4px">
                        {{ myReg.commander?.name || 'Comandante ancora da scegliere' }}
                        @if (myReg.partnerCommander) {
                          <span style="font-weight: 500"> + {{ myReg.partnerCommander.name }}</span>
                        }
                      </div>
                      @if (myReg.commanderLegalityWarning) {
                        <span class="pg-badge pg-badge-danger" style="margin-top: 4px">{{ myReg.commanderLegalityWarning }}</span>
                      }
                    </div>
                  </div>

                  <div class="pg-row" style="gap: 8px; flex-wrap: wrap">
                    @if (!myReg.commanderLocked) {
                      <button type="button" class="pg-btn pg-btn-sm pg-btn-soft" (click)="openPickerModal()">
                        {{ myReg.commander ? 'Cambia Comandante' : 'Scegli Comandante' }}
                      </button>
                    }
                    @if (myReg.status === 'registered' || myReg.status === 'waitlisted') {
                      <button type="button" class="pg-btn pg-btn-sm pg-btn-danger" (click)="cancelSignup(ev)">
                        Disdici
                      </button>
                    } @else if (myReg.status === 'checked_in' && ev.status === 'swiss_active') {
                      <button type="button" class="pg-btn pg-btn-sm pg-btn-danger" (click)="dropSelf(ev.id, myReg.uid, ev.currentRoundNumber)">
                        Drop
                      </button>
                    }
                  </div>
                </div>
              } @else {
                <div class="pg-stack" style="gap: 10px">
                  <div class="pg-row-between" style="flex-wrap: wrap">
                    <div>
                      <h2 class="pg-display" style="font-size: 18px">Iscrizione rapida (stile calcetto)</h2>
                      <div class="pg-muted">Nessun pagamento in app: prenoti il posto ora e paghi al banco.</div>
                    </div>
                    @if (pendingCommander(); as pending) {
                      <span class="pg-badge pg-badge-accent">{{ pending.name }}</span>
                    }
                  </div>
                  <div class="pg-row" style="flex-wrap: wrap">
                    <button type="button" class="pg-btn pg-btn-soft" style="flex: 1; min-width: 170px" (click)="openPickerModal()">
                      <ion-icon name="search-outline" />
                      <span>{{ pendingCommander() ? 'Cambia Comandante' : 'Scegli Comandante (opzionale)' }}</span>
                    </button>
                    <button type="button" class="pg-btn pg-btn-primary" style="flex: 1.4; min-width: 210px" (click)="signupNow(ev)">
                      <ion-icon name="checkmark-circle-outline" />
                      <span>Ci sono — Iscriviti in 1 tap</span>
                    </button>
                  </div>
                </div>
              }
            </div>
          }

          <!-- ==================== 3. 2-COLUMN OVERVIEW GRID ==================== -->
          <div class="pg-grid-2">
            <!-- LEFT PANEL: CHI C'È / TAVOLI / INFO -->
            <div class="pg-card pg-stack">
              <div class="pg-pill-bar">
                <button
                  type="button"
                  class="pg-pill-btn"
                  [class.active]="effectiveLeftTab(ev) === 'players'"
                  (click)="leftTab.set('players')"
                >
                  Chi c'è ({{ eventsStore.registrations().length }})
                </button>
                <button
                  type="button"
                  class="pg-pill-btn"
                  [class.active]="effectiveLeftTab(ev) === 'tables'"
                  (click)="leftTab.set('tables')"
                >
                  Tavoli ({{ swissMatches().length + top8BracketMatches().length }})
                </button>
                <button
                  type="button"
                  class="pg-pill-btn"
                  [class.active]="effectiveLeftTab(ev) === 'hub'"
                  (click)="leftTab.set('hub')"
                >
                  Info &amp; Orari
                </button>
              </div>

              @if (effectiveLeftTab(ev) === 'players') {
                <div class="pg-stack" style="gap: 8px">
                  @for (r of eventsStore.registrations(); track r.uid) {
                    <div
                      class="pg-card-soft pg-row-between"
                      style="padding: 10px 12px"
                      [class.pg-row-me]="r.uid === auth.firebaseUser()?.uid"
                    >
                      <div class="pg-row" style="gap: 10px; min-width: 0">
                        @if (r.commander?.imageUrl; as img) {
                          <img class="pg-cmd-thumb-sm" [src]="img" [alt]="r.commander?.name || r.nickname" />
                        } @else {
                          <span class="pg-avatar">{{ initialOf(r.nickname) }}</span>
                        }
                        <div style="min-width: 0">
                          <div class="pg-row" style="gap: 6px">
                            <strong style="font-size: 14px">{{ r.nickname }}</strong>
                            @if (r.uid === auth.firebaseUser()?.uid) {
                              <span class="pg-badge pg-badge-accent" style="padding: 1px 6px; font-size: 10px">TU</span>
                            }
                          </div>
                          <div class="pg-muted" style="font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap">
                            {{ r.commander?.name || 'Comandante da dichiarare' }}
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
                          <span class="pg-badge pg-badge-warning">Wait #{{ r.waitlistOrder }}</span>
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
              } @else if (effectiveLeftTab(ev) === 'tables') {
                <div class="pg-stack" style="gap: 10px">
                  @if (ev.hasTop8Draft && top8DraftSeatingMatch(); as draftTable) {
                    <div class="pg-card-soft pg-stack" style="gap: 8px; border-color: var(--pg-gold)">
                      <div class="pg-row-between">
                        <strong class="pg-display">Draft Top 8</strong>
                        <span class="pg-badge pg-badge-gold">Seating casuale</span>
                      </div>
                      @for (p of draftTable.players; track p.uid) {
                        <div class="pg-row-between" style="font-size: 13px">
                          <span><strong class="pg-mono" style="color: var(--pg-gold)">Seat {{ p.draftSeat }}</strong> · {{ p.nickname }}</span>
                          <span class="pg-mono pg-muted">Seed #{{ p.swissSeed }}</span>
                        </div>
                      }
                    </div>
                  }

                  @for (m of top8BracketMatches(); track m.id) {
                    <div class="pg-card-soft pg-stack" style="gap: 6px; border-color: var(--pg-gold)">
                      <div class="pg-row-between">
                        <span class="pg-badge pg-badge-gold">{{ m.bracketSlot }}</span>
                        <span class="pg-badge">{{ matchStatusLabel(m.status) }}</span>
                      </div>
                      @for (p of m.players; track p.uid) {
                        <div class="pg-row-between" style="font-size: 13px">
                          <strong>{{ p.nickname }}</strong>
                          @if (m.confirmedResult?.winnerUid === p.uid) {
                            <span class="pg-badge pg-badge-success">Vince</span>
                          }
                        </div>
                      }
                    </div>
                  }

                  @for (m of swissMatches(); track m.id) {
                    <div class="pg-card-soft pg-stack" style="gap: 6px">
                      <div class="pg-row-between">
                        <strong class="pg-mono" style="font-size: 13px">Tavolo {{ m.tableNumber }} · Turno {{ m.roundNumber }}</strong>
                        <span class="pg-badge">{{ matchStatusLabel(m.status) }}</span>
                      </div>
                      @for (p of m.players; track p.uid) {
                        <div class="pg-row-between" style="font-size: 13px">
                          <span>{{ p.nickname }}</span>
                          @if (m.confirmedResult?.winnerUid === p.uid) {
                            <span class="pg-badge pg-badge-success">+5 pt</span>
                          } @else if (m.confirmedResult?.outcomeType === 'draw') {
                            <span class="pg-badge pg-badge-warning">+1 pt</span>
                          }
                        </div>
                      }
                    </div>
                  } @empty {
                    @if (top8BracketMatches().length === 0) {
                      <div class="pg-muted">I tavoli verranno pubblicati all'avvio del Turno 1.</div>
                    }
                  }
                </div>
              } @else {
                <div class="pg-stack" style="gap: 12px">
                  <div>
                    <span class="pg-kicker">Orari</span>
                    <div style="white-space: pre-line; font-size: 13.5px; margin-top: 3px">{{ ev.hubInfo.scheduleMarkdown }}</div>
                  </div>
                  <div class="pg-divider"></div>
                  <div>
                    <span class="pg-kicker">Dove &amp; Mappa</span>
                    <div style="font-weight: 600; margin-top: 3px">{{ ev.locationMeta.venueName }}</div>
                    <div class="pg-muted">{{ ev.locationMeta.address }} · {{ ev.locationMeta.city }}</div>
                    @if (ev.locationMeta.mapsUrl) {
                      <a class="pg-btn pg-btn-sm pg-btn-soft" style="margin-top: 8px" [href]="ev.locationMeta.mapsUrl" target="_blank" rel="noopener">
                        <ion-icon name="location-outline" /> Apri in Google Maps
                      </a>
                    }
                  </div>
                  <div class="pg-divider"></div>
                  <div>
                    <span class="pg-kicker">Premi, Cibo &amp; Proxy</span>
                    <div style="white-space: pre-line; font-size: 13.5px; margin-top: 3px">{{ ev.hubInfo.prizesMarkdown }}</div>
                    @if (ev.hubInfo.foodDrinksMarkdown) {
                      <div class="pg-muted" style="white-space: pre-line; margin-top: 6px">{{ ev.hubInfo.foodDrinksMarkdown }}</div>
                    }
                    <div class="pg-badge" style="margin-top: 8px">
                      Proxy:
                      {{
                        ev.proxyPolicy === 'free_color_print'
                          ? 'Libere (Stampe a colori)'
                          : ev.proxyPolicy === 'capped'
                            ? 'Max ' + (ev.proxyCap ?? 10)
                            : 'Non ammesse'
                      }}
                    </div>
                  </div>
                </div>
              }
            </div>

            <!-- RIGHT PANEL: CLASSIFICA LIVE TOP 8 -->
            <div class="pg-card pg-stack">
              <div class="pg-row-between">
                <div>
                  <h2 class="pg-display" style="font-size: 18px">Classifica Live</h2>
                  <div class="pg-muted" style="font-size: 12px">
                    {{ ev.hasTop8Draft ? 'I primi 8 accedono al Top 8 Draft' : 'Punteggio Svizzera Commander' }}
                  </div>
                </div>
                @if (ev.hasTop8Draft) {
                  <span class="pg-badge pg-badge-gold">Top 8 Cut</span>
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
                      <th>Pt</th>
                      <th>OMW%</th>
                      <th>W-D-L</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (row of eventsStore.standings().ranked; track row.uid) {
                      <tr
                        [class.pg-cut-line]="ev.hasTop8Draft && row.rank === 8"
                        [class.pg-row-me]="row.uid === auth.firebaseUser()?.uid"
                      >
                        <td class="pg-mono" style="font-weight: 700">
                          @if (ev.hasTop8Draft && row.rank <= 8) {
                            <span class="pg-badge pg-badge-gold" style="padding: 2px 7px">{{ row.rank }}</span>
                          } @else {
                            {{ row.rank }}
                          }
                        </td>
                        <td>
                          <div class="pg-row" style="gap: 6px">
                            <strong>{{ row.registration.nickname }}</strong>
                            @if (row.uid === auth.firebaseUser()?.uid) {
                              <span class="pg-badge pg-badge-accent" style="padding: 1px 6px; font-size: 10px">TU</span>
                            }
                          </div>
                          @if (row.registration.commander?.name) {
                            <div class="pg-muted" style="font-size: 11.5px">{{ row.registration.commander?.name }}</div>
                          }
                        </td>
                        <td class="pg-mono" style="font-weight: 700">{{ row.stats.points }}</td>
                        <td class="pg-mono">{{ (row.stats.omwPercent * 100).toFixed(0) }}%</td>
                        <td class="pg-mono">{{ row.stats.wins }}-{{ row.stats.draws }}-{{ row.stats.losses }}</td>
                      </tr>
                    } @empty {
                      <tr>
                        <td colspan="5" class="pg-muted">
                          La classifica si aggiornerà in diretta alla chiusura dei tavoli del Turno 1.
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          </div>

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

  readonly leftTab = signal<LeftPanelTab | null>(null);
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

  effectiveLeftTab(ev: EventDoc): LeftPanelTab {
    const chosen = this.leftTab();
    if (chosen) return chosen;
    return this.isLivePhase(ev) ? 'tables' : 'players';
  }

  isLivePhase(ev: EventDoc): boolean {
    return (
      ev.status === 'swiss_active' ||
      ev.status === 'top8_draft_seating' ||
      ev.status === 'top8_active'
    );
  }

  stageIndex(ev: EventDoc): number {
    switch (ev.status) {
      case 'draft':
      case 'registration_open':
        return 1;
      case 'check_in':
        return 2;
      case 'swiss_active':
        return 3;
      case 'top8_draft_seating':
      case 'top8_active':
        return 4;
      case 'completed':
        return 5;
      default:
        return 1;
    }
  }

  phaseSummary(ev: EventDoc): string {
    switch (ev.status) {
      case 'registration_open':
        return 'Iscrizioni aperte';
      case 'check_in':
        return 'Check-in in corso';
      case 'swiss_active':
        return `Turno ${ev.currentRoundNumber} di ${ev.plannedSwissRounds}`;
      case 'top8_draft_seating':
        return 'Top 8 Draft Seating';
      case 'top8_active':
        return 'Top 8 Eliminazione';
      case 'completed':
        return 'Torneo concluso';
      default:
        return 'In preparazione';
    }
  }

  matchStatusLabel(status: MatchDoc['status']): string {
    if (status === 'confirmed') return 'Chiuso';
    if (status === 'reported_pending') return 'Da confermare';
    return 'In corso';
  }

  initialOf(name: string): string {
    return (name || '?').trim().charAt(0).toUpperCase();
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
