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
import { CommanderSelection, EventDoc, MatchDoc } from '../../core/models/firestore.models';
import { AuthStore } from '../../core/services/auth.store';
import { ConfigStore } from '../../core/services/config.store';
import { EventsStore } from '../../core/services/events.store';
import { NavigationHistoryService } from '../../core/services/navigation-history.service';
import { ScryfallCardSummary, ScryfallService } from '../../core/services/scryfall.service';
import { BackButtonComponent } from '../../shared/back-button.component';
import { BrandMarkComponent } from '../../shared/brand-mark.component';
import { ScrollMemoryDirective } from '../../shared/scroll-memory.directive';

type EventoSubView = 'tables' | 'standings' | 'players' | 'hub';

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
            <a class="pg-btn pg-btn-brass pg-btn-sm" routerLink="/backoffice">
              <ion-icon name="settings-outline" />
              <span>Regia</span>
            </a>
          }
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content appScrollMemory>
      <div class="pg-container pg-stack">
        <!-- Event Selector (when multiple Commander events exist) -->
        @if (eventsStore.commanderEvents().length > 1) {
          <div class="pg-row">
            <select
              class="pg-select"
              [ngModel]="eventsStore.activeEvent()?.id ?? ''"
              (ngModelChange)="selectEventWithUrl($event)"
            >
              @for (ev of eventsStore.commanderEvents(); track ev.id) {
                <option [value]="ev.id">{{ ev.title }} ({{ ev.locationMeta.city }})</option>
              }
            </select>
          </div>
        }

        @if (actionError()) {
          <div class="pg-card pg-row-between" style="border-color: var(--pg-danger)">
            <span style="color: var(--pg-danger)">{{ actionError() }}</span>
            <button class="pg-btn pg-btn-sm pg-btn-ghost" (click)="actionError.set(null)">OK</button>
          </div>
        }

        <!-- Live Master Announcements -->
        @for (ann of eventsStore.announcements(); track ann.id) {
          <div
            class="pg-card pg-row-between"
            [class.pg-card-accent]="ann.priority === 'alert'"
          >
            <div>
              <span class="pg-badge" [class.pg-badge-accent]="ann.priority === 'alert'">
                {{ ann.priority === 'alert' ? 'AVVISO URGENTE' : 'MASTER' }}
              </span>
              <span style="margin-left: 8px; font-weight: 500">{{ ann.message }}</span>
            </div>
          </div>
        }

        @if (eventsStore.activeEvent(); as ev) {
          <!-- ==================== STICKY MATCH SLIP: IL TUO TAVOLO ==================== -->
          @if (eventsStore.myActiveMatch(); as myMatch) {
            <div class="pg-ticket">
              <div class="pg-ticket-head pg-row-between" style="flex-wrap: wrap">
                <div>
                  <div style="font-size: 11px; font-weight: 700; letter-spacing: 0.08em; opacity: 0.85">
                    IL TUO TAVOLO ATTIVO · TURNO {{ myMatch.roundNumber }}
                  </div>
                  <div class="pg-mono" style="font-size: 30px; font-weight: 700; line-height: 1.05">
                    {{ myMatch.bracketSlot ? myMatch.bracketSlot : 'TAV. ' + myMatch.tableNumber }}
                  </div>
                </div>
                <div
                  style="background: var(--pg-surface); color: var(--pg-text); border: 2px solid var(--pg-border); padding: 6px 12px; text-align: right"
                >
                  <div class="pg-label">CRONOMETRO</div>
                  <div
                    class="pg-mono"
                    style="font-size: 28px; font-weight: 700; line-height: 1"
                    [style.color]="eventsStore.isTimerExpired() ? 'var(--pg-danger)' : 'var(--pg-accent)'"
                  >
                    {{ eventsStore.timerFormatted() }}
                  </div>
                </div>
              </div>

              <div class="pg-ticket-body pg-stack">
                @if (eventsStore.isTimerExpired()) {
                  <div class="pg-alert-expired">00:00 — TEMPO SCADUTO · FINISCE IL TURNO ATTIVO</div>
                }

                <!-- Opponents & Play/Draw -->
                <div class="pg-stack" style="gap: 6px">
                  @for (p of myMatch.players; track p.uid; let idx = $index) {
                    <div class="pg-card-raised pg-row-between" style="padding: 8px 10px">
                      <div class="pg-row" style="gap: 8px; flex-wrap: wrap">
                        <span class="pg-mono pg-badge">{{ idx + 1 }}</span>
                        <strong>{{ p.nickname }}</strong>
                        @if (p.commanderName) {
                          <span class="pg-muted">{{ p.commanderName }}</span>
                        }
                        @if (p.draftSeat) {
                          <span class="pg-badge pg-badge-brass">Seat {{ p.draftSeat }}</span>
                        }
                        @if (myMatch.higherSeedUid === p.uid) {
                          <span class="pg-badge pg-badge-accent">SCEGLIE PLAY/DRAW</span>
                        }
                      </div>
                      <div class="pg-pips">
                        @for (c of p.colorIdentity ?? []; track c) {
                          <span class="pg-pip pg-pip-{{ c }}">{{ c }}</span>
                        }
                      </div>
                    </div>
                  }
                </div>

                <!-- 2-Tap Result Reporting -->
                @if (myMatch.status === 'confirmed') {
                  <div class="pg-badge pg-badge-success">
                    RISULTATO CONFERMATO DAL MASTER
                  </div>
                } @else {
                  @if (myMatch.status === 'reported_pending') {
                    <div class="pg-badge pg-badge-warning">
                      PROPOSTA INVIATA — IN ATTESA CONFERMA MASTER
                    </div>
                  }
                  @if (myMatch.matchType === 'commander_pod') {
                    <div class="pg-stack" style="gap: 6px">
                      <span class="pg-label">Segnala Esito Tavolo (Conferma Master)</span>
                      <div class="pg-row" style="flex-wrap: wrap">
                        @for (p of myMatch.players; track p.uid) {
                          <button
                            class="pg-btn pg-btn-sm"
                            [class.pg-btn-accent]="myMatch.reportedProposal?.winnerUid === p.uid"
                            (click)="reportPodWinner(ev.id, myMatch, p.uid)"
                          >
                            Vince {{ p.nickname }}
                          </button>
                        }
                        <button
                          class="pg-btn pg-btn-sm pg-btn-ghost"
                          [class.pg-btn-accent]="myMatch.reportedProposal?.outcomeType === 'draw'"
                          (click)="reportPodDraw(ev.id, myMatch)"
                        >
                          Pareggio (Tempo Scaduto)
                        </button>
                      </div>
                    </div>
                  } @else {
                    <!-- 1v1 Bo3 Top 8 Draft reporting -->
                    <div class="pg-stack" style="gap: 6px">
                      <span class="pg-label">Segnala Esito Bo3 (Top 8 Draft)</span>
                      <div class="pg-row" style="flex-wrap: wrap">
                        @for (p of myMatch.players; track p.uid) {
                          <button
                            class="pg-btn pg-btn-sm"
                            (click)="reportBo3Winner(ev.id, myMatch, p.uid, 2, 0)"
                          >
                            {{ p.nickname }} 2-0
                          </button>
                          <button
                            class="pg-btn pg-btn-sm pg-btn-ghost"
                            (click)="reportBo3Winner(ev.id, myMatch, p.uid, 2, 1)"
                          >
                            {{ p.nickname }} 2-1
                          </button>
                        }
                      </div>
                    </div>
                  }
                }
              </div>
            </div>
          }

          <!-- ==================== TROPHY MASTHEAD & CALCETTO SIGNUP ==================== -->
          <div class="pg-masthead pg-stack">
            <!-- Riveted Brass Plaque Header -->
            <div class="pg-plaque-box">
              <div class="pg-row" style="gap: 8px; flex-wrap: wrap">
                <strong class="pg-display" style="font-size: 13px; letter-spacing: 0.08em">
                  PESCECANE GRAND PRIX
                </strong>
                <span style="font-size: 11px; font-weight: 700; text-transform: uppercase">
                  · {{ ev.tier.replace('_', ' ') }} · BRACKET 2{{ ev.hasTop8Draft ? ' + TOP 8 DRAFT' : '' }}
                </span>
              </div>
              <div class="pg-year-fraction" aria-label="20/26">
                <span>20</span>
                <span>26</span>
              </div>
            </div>

            <div class="pg-row-between" style="flex-wrap: wrap; align-items: flex-start">
              <div class="pg-row" style="gap: 12px; align-items: center">
                <app-brand-mark [size]="44" [showLabel]="false" />
                <div>
                  <h1 class="pg-poster-title" style="font-size: 26px">{{ ev.title }}</h1>
                  <div class="pg-muted" style="margin-top: 4px; font-weight: 600">
                    {{ ev.locationMeta.city }} · {{ ev.locationMeta.venueName }}
                  </div>
                </div>
              </div>

              <div class="pg-row" style="gap: 8px">
                <div class="pg-stat-box">
                  <div class="pg-mono" style="font-size: 20px; font-weight: 700">
                    {{ ev.registeredCount }}{{ ev.maxCapacity ? '/' + ev.maxCapacity : '' }}
                  </div>
                  <div class="pg-label">ISCRITTI</div>
                </div>
                <div class="pg-stat-box">
                  <div class="pg-mono" style="font-size: 20px; font-weight: 700; color: var(--pg-accent)">
                    {{ ev.checkedInCount }}
                  </div>
                  <div class="pg-label">PRESENTI</div>
                </div>
              </div>
            </div>

            @if (!auth.isSignedIn()) {
              <a
                class="pg-btn pg-btn-accent pg-btn-block"
                [routerLink]="['/tabs/profilo']"
                [queryParams]="{ returnUrl: navHistory.currentUrl() }"
              >
                <ion-icon name="log-in-outline" />
                <span>Accedi per Iscriverti (1 Tap)</span>
              </a>
            } @else {
              @if (eventsStore.myRegistration(); as myReg) {
                <div class="pg-card-raised pg-stack">
                  <div class="pg-row-between" style="flex-wrap: wrap">
                    <div class="pg-row">
                      @switch (myReg.status) {
                        @case ('checked_in') {
                          <span class="pg-badge pg-badge-success">CHECK-IN CONFERMATO</span>
                        }
                        @case ('registered') {
                          <span class="pg-badge pg-badge-accent">SEI ISCRITTO</span>
                        }
                        @case ('waitlisted') {
                          <span class="pg-badge pg-badge-warning">LISTA D'ATTESA #{{ myReg.waitlistOrder }}</span>
                        }
                        @case ('dropped') {
                          <span class="pg-badge pg-badge-danger">RITIRATO (DROP)</span>
                        }
                      }
                      <span class="pg-muted">Quota gestita dal vivo al banco</span>
                    </div>

                    <div class="pg-row" style="gap: 6px">
                      @if (myReg.status === 'registered' || myReg.status === 'waitlisted') {
                        <button class="pg-btn pg-btn-sm pg-btn-danger" (click)="cancelSignup(ev)">
                          Annulla Iscrizione
                        </button>
                      }
                      @if (myReg.status === 'checked_in' && ev.status === 'swiss_active') {
                        <button class="pg-btn pg-btn-sm pg-btn-danger" (click)="dropSelf(ev.id, myReg.uid, ev.currentRoundNumber)">
                          Drop Torneo
                        </button>
                      }
                    </div>
                  </div>

                  <!-- Declared Commander Display & Picker -->
                  <div class="pg-divider"></div>
                  <div class="pg-row-between" style="flex-wrap: wrap">
                    <div>
                      <span class="pg-label">Il Tuo Comandante Dichiarato</span>
                      <div class="pg-row" style="margin-top: 4px">
                        <strong>{{ myReg.commander?.name || 'Nessun Comandante selezionato' }}</strong>
                        @if (myReg.partnerCommander) {
                          <span class="pg-muted">+ {{ myReg.partnerCommander.name }}</span>
                        }
                        <div class="pg-pips">
                          @for (c of myReg.combinedColorIdentity; track c) {
                            <span class="pg-pip pg-pip-{{ c }}">{{ c }}</span>
                          }
                        </div>
                      </div>
                      @if (myReg.commanderLegalityWarning) {
                        <div class="pg-badge pg-badge-danger" style="margin-top: 6px">
                          {{ myReg.commanderLegalityWarning }}
                        </div>
                      }
                    </div>
                    @if (!myReg.commanderLocked) {
                      <button
                        class="pg-btn pg-btn-sm"
                        (click)="setCommanderPickerOpen(!showCommanderPicker())"
                      >
                        {{ myReg.commander ? 'Cambia Comandante' : 'Scegli Comandante' }}
                      </button>
                    } @else {
                      <span class="pg-badge">LOCKED</span>
                    }
                  </div>

                  @if (showCommanderPicker() && !myReg.commanderLocked) {
                    <div class="pg-stack" style="padding-top: 8px">
                      <div class="pg-row">
                        <input
                          class="pg-input"
                          type="text"
                          placeholder="Cerca Comandante su Scryfall (es. Lathril, Yuriko, Atraxa)..."
                          [(ngModel)]="cmdSearchQuery"
                          (keyup.enter)="searchCommanders()"
                        />
                        <button class="pg-btn pg-btn-accent pg-btn-sm" (click)="searchCommanders()">
                          Cerca
                        </button>
                      </div>
                      @for (card of cmdResults(); track card.scryfallId) {
                        <div class="pg-row-between" style="padding: 6px 8px; border: 1px solid var(--pg-border)">
                          <div>
                            <strong>{{ card.name }}</strong>
                            <div class="pg-pips" style="margin-left: 8px">
                              @for (c of card.colorIdentity; track c) {
                                <span class="pg-pip pg-pip-{{ c }}">{{ c }}</span>
                              }
                            </div>
                          </div>
                          <div class="pg-row" style="gap: 4px">
                            <button
                              class="pg-btn pg-btn-accent pg-btn-sm"
                              (click)="selectMainCommander(ev.id, myReg.uid, card, myReg.partnerCommander ?? null)"
                            >
                              Principale
                            </button>
                            <button
                              class="pg-btn pg-btn-sm pg-btn-ghost"
                              (click)="selectPartnerCommander(ev.id, myReg.uid, myReg.commander ?? null, card)"
                            >
                              + Partner
                            </button>
                          </div>
                        </div>
                      }
                    </div>
                  }
                </div>
              } @else {
                <!-- Not registered yet: 1-tap calcetto signup -->
                <div class="pg-stack">
                  <div class="pg-row">
                    <input
                      class="pg-input"
                      type="text"
                      placeholder="Cerca subito il tuo Comandante (opzionale ora)..."
                      [(ngModel)]="cmdSearchQuery"
                      (keyup.enter)="searchCommanders()"
                    />
                    <button class="pg-btn pg-btn-sm" (click)="searchCommanders()">Cerca</button>
                  </div>
                  @if (pendingCommander(); as pending) {
                    <div class="pg-badge pg-badge-accent">
                      Selezionato: {{ pending.name }}
                    </div>
                  }
                  @for (card of cmdResults(); track card.scryfallId) {
                    <div class="pg-row-between" style="padding: 6px 8px; border: 1px solid var(--pg-border)">
                      <strong>{{ card.name }}</strong>
                      <button
                        class="pg-btn pg-btn-sm pg-btn-accent"
                        (click)="pickPendingCommander(card)"
                      >
                        Usa questo
                      </button>
                    </div>
                  }
                  <button
                    class="pg-btn pg-btn-accent pg-btn-block"
                    (click)="signupNow(ev)"
                  >
                    <ion-icon name="checkmark-circle-outline" />
                    <span>CI SONO — ISCRIVITI IN 1 TAP</span>
                  </button>
                </div>
              }
            }
          </div>

          <!-- ==================== NUMBERED POSTER SUB-NAVIGATION ==================== -->
          <div class="pg-seg-bar">
            <button class="pg-seg-btn" [class.active]="subView() === 'tables'" (click)="setSubView('tables')">
              01 Tavoli &amp; Top 8
            </button>
            <button class="pg-seg-btn" [class.active]="subView() === 'standings'" (click)="setSubView('standings')">
              02 Classifica
            </button>
            <button class="pg-seg-btn" [class.active]="subView() === 'players'" (click)="setSubView('players')">
              03 Chi c'è ({{ ev.registeredCount }})
            </button>
            <button class="pg-seg-btn" [class.active]="subView() === 'hub'" (click)="setSubView('hub')">
              04 Banchina
            </button>
          </div>

          <!-- VIEW 1: TAVOLI & TOP 8 -->
          @if (subView() === 'tables') {
            <div class="pg-stack">
              @if (ev.hasTop8Draft && top8DraftSeatingMatch(); as draftTable) {
                <div class="pg-card pg-card-accent pg-stack">
                  <div class="pg-row-between">
                    <h3 class="pg-display">Tavolo Draft Top 8 ({{ ev.top8DraftSubformat || 'Booster Draft' }})</h3>
                    <span class="pg-badge pg-badge-accent">SEATING CASUALE</span>
                  </div>
                  <div class="pg-grid-2">
                    @for (p of draftTable.players; track p.uid) {
                      <div class="pg-row-between" style="padding: 6px 8px; border: 1px solid var(--pg-border)">
                        <div>
                          <span class="pg-mono" style="font-weight: 700; color: var(--pg-accent)">
                            SEAT {{ p.draftSeat }}
                          </span>
                          <strong style="margin-left: 8px">{{ p.nickname }}</strong>
                        </div>
                        <span class="pg-mono pg-muted">Seed #{{ p.swissSeed }}</span>
                      </div>
                    }
                  </div>
                </div>
              }

              @if (top8BracketMatches().length > 0) {
                <div class="pg-card pg-stack">
                  <h3 class="pg-display">Tabellone Eliminazione Diretta Top 8 (Bo3 Cross-Pod)</h3>
                  <div class="pg-grid-2">
                    @for (m of top8BracketMatches(); track m.id) {
                      <div class="pg-card-raised pg-stack" style="gap: 6px">
                        <div class="pg-row-between">
                          <span class="pg-badge pg-badge-accent">{{ m.bracketSlot }}</span>
                          <span class="pg-badge">{{ m.status }}</span>
                        </div>
                        @for (p of m.players; track p.uid) {
                          <div class="pg-row-between">
                            <div>
                              <strong>{{ p.nickname }}</strong>
                              <span class="pg-muted" style="margin-left: 6px">(S{{ p.draftSeat }} · #{{ p.swissSeed }})</span>
                              @if (m.higherSeedUid === p.uid) {
                                <span class="pg-badge" style="margin-left: 4px">Play/Draw</span>
                              }
                            </div>
                            @if (m.confirmedResult?.winnerUid === p.uid) {
                              <span class="pg-badge pg-badge-success">WIN</span>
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
                  <span class="pg-mono pg-muted">Timer: {{ eventsStore.timerFormatted() }}</span>
                </div>
                <div class="pg-grid-2">
                  @for (m of swissMatches(); track m.id) {
                    <div class="pg-card-raised pg-stack" style="gap: 6px">
                      <div class="pg-row-between">
                        <strong class="pg-mono">TAVOLO {{ m.tableNumber }} · R{{ m.roundNumber }}</strong>
                        <span class="pg-badge">{{ m.status }}</span>
                      </div>
                      @for (p of m.players; track p.uid) {
                        <div class="pg-row-between" style="font-size: 13px">
                          <div>
                            <span>{{ p.nickname }}</span>
                            @if (p.commanderName) {
                              <span class="pg-muted"> · {{ p.commanderName }}</span>
                            }
                          </div>
                          @if (m.confirmedResult?.winnerUid === p.uid) {
                            <span class="pg-badge pg-badge-success">+5 PT</span>
                          } @else if (m.confirmedResult?.outcomeType === 'draw') {
                            <span class="pg-badge pg-badge-warning">+1 PT</span>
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

          <!-- VIEW 2: CLASSIFICA -->
          @if (subView() === 'standings') {
            <div class="pg-card pg-stack">
              <div class="pg-row-between">
                <h3 class="pg-display">Classifica Live Commander</h3>
                @if (ev.hasTop8Draft) {
                  <span class="pg-badge pg-badge-accent">CUT TOP 8 DRAFT</span>
                }
              </div>
              @if (eventsStore.standings().hasUnresolvedEighthPlaceTie) {
                <div class="pg-badge pg-badge-warning">
                  Parità residua sull'8° posto: in attesa di spareggio Master.
                </div>
              }
              <div class="pg-table-wrap">
                <table class="pg-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Giocatore</th>
                      <th>Comandante</th>
                      <th>PT</th>
                      <th>OMW%</th>
                      <th>W-D-L</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (row of eventsStore.standings().ranked; track row.uid) {
                      <tr [class.pg-cut-line]="ev.hasTop8Draft && row.rank === 8">
                        <td class="pg-mono" style="font-weight: 700">
                          {{ row.rank }}
                        </td>
                        <td>
                          <strong>{{ row.registration.nickname }}</strong>
                          @for (b of row.registration.specialBadges; track b) {
                            <span class="pg-badge pg-badge-accent" style="margin-left: 4px">{{ b }}</span>
                          }
                        </td>
                        <td class="pg-muted">{{ row.registration.commander?.name || '—' }}</td>
                        <td class="pg-mono" style="font-weight: 700">{{ row.stats.points }}</td>
                        <td class="pg-mono">{{ (row.stats.omwPercent * 100).toFixed(1) }}%</td>
                        <td class="pg-mono">
                          {{ row.stats.wins }}-{{ row.stats.draws }}-{{ row.stats.losses }}
                        </td>
                      </tr>
                    } @empty {
                      <tr>
                        <td colspan="6" class="pg-muted">Classifica disponibile al termine del Turno 1.</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          }

          <!-- VIEW 3: CHI C'È -->
          @if (subView() === 'players') {
            <div class="pg-card pg-stack">
              <h3 class="pg-display">Lista Giocatori ({{ eventsStore.registrations().length }})</h3>
              <div class="pg-table-wrap">
                <table class="pg-table">
                  <thead>
                    <tr>
                      <th>Giocatore</th>
                      <th>Comandante</th>
                      <th>Stato</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (r of eventsStore.registrations(); track r.uid) {
                      <tr>
                        <td><strong>{{ r.nickname }}</strong></td>
                        <td>
                          <div class="pg-row" style="gap: 6px">
                            <span>{{ r.commander?.name || 'Da dichiarare' }}</span>
                            <div class="pg-pips">
                              @for (c of r.combinedColorIdentity; track c) {
                                <span class="pg-pip pg-pip-{{ c }}">{{ c }}</span>
                              }
                            </div>
                          </div>
                        </td>
                        <td>
                          @switch (r.status) {
                            @case ('checked_in') {
                              <span class="pg-badge pg-badge-success">PRESENTE</span>
                            }
                            @case ('registered') {
                              <span class="pg-badge">ISCRITTO</span>
                            }
                            @case ('waitlisted') {
                              <span class="pg-badge pg-badge-warning">WAITLIST #{{ r.waitlistOrder }}</span>
                            }
                            @case ('dropped') {
                              <span class="pg-badge pg-badge-danger">DROP</span>
                            }
                          }
                        </td>
                      </tr>
                    } @empty {
                      <tr>
                        <td colspan="3" class="pg-muted">Nessun iscritto ancora. Sii il primo!</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          }

          <!-- VIEW 4: HUB EVENTO -->
          @if (subView() === 'hub') {
            <div class="pg-grid-2">
              <div class="pg-card pg-stack">
                <span class="pg-label">Orari Evento</span>
                <div style="white-space: pre-line; font-size: 14px">{{ ev.hubInfo.scheduleMarkdown }}</div>
              </div>
              <div class="pg-card pg-stack">
                <span class="pg-label">Location &amp; Mappa</span>
                <strong>{{ ev.locationMeta.venueName }}</strong>
                <div class="pg-muted">{{ ev.locationMeta.address }} · {{ ev.locationMeta.city }}</div>
                @if (ev.locationMeta.mapsUrl) {
                  <a
                    class="pg-btn pg-btn-sm"
                    [href]="ev.locationMeta.mapsUrl"
                    target="_blank"
                    rel="noopener"
                  >
                    <ion-icon name="location-outline" /> Apri in Google Maps
                  </a>
                }
              </div>
              <div class="pg-card pg-stack">
                <span class="pg-label">Cibo &amp; Bevande</span>
                <div style="white-space: pre-line; font-size: 14px">
                  {{ ev.hubInfo.foodDrinksMarkdown || 'Info disponibili in sala.' }}
                </div>
              </div>
              <div class="pg-card pg-stack">
                <span class="pg-label">Premi, Musica &amp; Policy Proxy</span>
                <div style="white-space: pre-line; font-size: 14px">{{ ev.hubInfo.prizesMarkdown }}</div>
                <div class="pg-badge">
                  Proxy:
                  {{
                    ev.proxyPolicy === 'free_color_print'
                      ? 'Libere (Stampe a colori leggibili)'
                      : ev.proxyPolicy === 'capped'
                        ? 'Tetto max ' + (ev.proxyCap ?? 10)
                        : 'Non ammesse (Solo originali WPN)'
                  }}
                </div>
                @if (ev.hubInfo.musicUrl) {
                  <a class="pg-btn pg-btn-sm pg-btn-ghost" [href]="ev.hubInfo.musicUrl" target="_blank" rel="noopener">
                    {{ ev.hubInfo.musicLabel || 'Playlist Evento' }}
                  </a>
                }
              </div>
            </div>
          }
        }
      </div>
    </ion-content>
  `,
})
export class EventoPage {
  readonly auth = inject(AuthStore);
  readonly config = inject(ConfigStore);
  readonly eventsStore = inject(EventsStore);
  readonly navHistory = inject(NavigationHistoryService);
  private readonly scryfall = inject(ScryfallService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  private readonly queryParams = toSignal(this.route.queryParamMap);

  readonly subView = computed<EventoSubView>(() => {
    const v = this.queryParams()?.get('view');
    return v === 'standings' || v === 'players' || v === 'hub' ? v : 'tables';
  });

  readonly showCommanderPicker = computed<boolean>(
    () => this.queryParams()?.get('picker') === '1',
  );

  readonly cmdResults = signal<ScryfallCardSummary[]>([]);
  readonly pendingCommander = signal<CommanderSelection | null>(null);
  readonly actionError = signal<string | null>(null);

  cmdSearchQuery = '';

  constructor() {
    effect(() => {
      const evId = this.queryParams()?.get('event');
      if (evId && evId !== this.eventsStore.selectedEventId()) {
        this.eventsStore.selectEvent(evId);
      }
    });
  }

  setSubView(view: EventoSubView): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { view: view === 'tables' ? null : view },
      queryParamsHandling: 'merge',
    });
  }

  setCommanderPickerOpen(open: boolean): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { picker: open ? '1' : null },
      queryParamsHandling: 'merge',
    });
  }

  selectEventWithUrl(eventId: string): void {
    this.eventsStore.selectEvent(eventId);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { event: eventId || null },
      queryParamsHandling: 'merge',
    });
  }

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

  async searchCommanders(): Promise<void> {
    const res = await this.scryfall.searchCommanders(this.cmdSearchQuery);
    this.cmdResults.set(res);
  }

  private toSelection(c: ScryfallCardSummary): CommanderSelection {
    return {
      name: c.name,
      oracleId: c.oracleId,
      imageUrl: c.imageUrl,
      colorIdentity: c.colorIdentity,
    };
  }

  pickPendingCommander(card: ScryfallCardSummary): void {
    this.pendingCommander.set(this.toSelection(card));
    this.cmdResults.set([]);
  }

  async signupNow(ev: EventDoc): Promise<void> {
    this.actionError.set(null);
    try {
      await this.eventsStore.registerForEvent(ev, this.pendingCommander(), null);
      this.pendingCommander.set(null);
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

  async selectMainCommander(
    eventId: string,
    uid: string,
    card: ScryfallCardSummary,
    existingPartner: CommanderSelection | null,
  ): Promise<void> {
    await this.eventsStore.updateDeclaredCommander(
      eventId,
      uid,
      this.toSelection(card),
      existingPartner,
    );
    this.setCommanderPickerOpen(false);
    this.cmdResults.set([]);
  }

  async selectPartnerCommander(
    eventId: string,
    uid: string,
    existingMain: CommanderSelection | null,
    card: ScryfallCardSummary,
  ): Promise<void> {
    await this.eventsStore.updateDeclaredCommander(
      eventId,
      uid,
      existingMain,
      this.toSelection(card),
    );
    this.setCommanderPickerOpen(false);
    this.cmdResults.set([]);
  }

  async reportPodWinner(eventId: string, match: MatchDoc, winnerUid: string): Promise<void> {
    await this.eventsStore.submitMatchProposal(eventId, match.id, {
      outcomeType: 'winner',
      winnerUid,
    });
  }

  async reportPodDraw(eventId: string, match: MatchDoc): Promise<void> {
    await this.eventsStore.submitMatchProposal(eventId, match.id, {
      outcomeType: 'draw',
      winnerUid: null,
    });
  }

  async reportBo3Winner(
    eventId: string,
    match: MatchDoc,
    winnerUid: string,
    winGames: number,
    loseGames: number,
  ): Promise<void> {
    const otherUid = match.playerUids.find((u) => u !== winnerUid);
    const gamesScore: Record<string, number> = { [winnerUid]: winGames };
    if (otherUid) gamesScore[otherUid] = loseGames;
    await this.eventsStore.submitMatchProposal(eventId, match.id, {
      outcomeType: 'bo3_score',
      winnerUid,
      gamesScore,
    });
  }
}
