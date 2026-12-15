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
import { Timestamp } from 'firebase/firestore';
import { forceHardRefreshPwa } from '../../app';
import { APP_ENVIRONMENT } from '../../core/firebase.client';
import {
  BanCardStatus,
  CommanderRulesConfigDoc,
  EventDoc,
  EventStatus,
  EventTier,
  MatchDoc,
  MatchOutcome,
  ScoringConfigDoc,
  UserRole,
  VenueDoc,
  VisualStyleId,
} from '../../core/models/firestore.models';
import { DEFAULT_SCORING_CONFIG, THEME_PRESETS } from '../../core/seeds/initial-seed.data';
import { AuthStore } from '../../core/services/auth.store';
import { BanlistStore, ScryfallSyncDiffPreview } from '../../core/services/banlist.store';
import { ConfigStore, VISUAL_STYLES } from '../../core/services/config.store';
import { EventsStore } from '../../core/services/events.store';
import { NavigationHistoryService } from '../../core/services/navigation-history.service';
import { ScryfallCardSummary, ScryfallService } from '../../core/services/scryfall.service';
import { SeedBootstrapService } from '../../core/services/seed-bootstrap.service';
import { VenuesUsersService } from '../../core/services/venues-users.service';
import { BackButtonComponent } from '../../shared/back-button.component';
import { BrandMarkComponent } from '../../shared/brand-mark.component';
import { ReportResultModalComponent } from '../../shared/report-result-modal.component';
import { ScrollMemoryDirective } from '../../shared/scroll-memory.directive';

type BackofficeTab = 'regia' | 'evento' | 'regole' | 'dev';
type RegiaStep = 'checkin' | 'rounds' | 'results' | 'top8';
type CheckinFilter = 'all' | 'pending' | 'present';

@Component({
  selector: 'app-backoffice-page',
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
          <app-back-button [fallback]="navHistory.lastAppUrlBeforeBackoffice()" [alwaysShow]="true" />
        </ion-buttons>
        <ion-title>
          <app-brand-mark [size]="24" label="Regia" />
        </ion-title>
        <ion-buttons slot="end" style="gap: 6px">
          <a class="pg-btn pg-btn-sm pg-btn-soft" routerLink="/tv">
            <ion-icon name="tv-outline" />
            <span>TV Sala</span>
          </a>
          <button
            type="button"
            class="pg-btn pg-btn-sm pg-btn-ghost"
            (click)="navHistory.exitBackoffice()"
          >
            Esci
          </button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content appScrollMemory>
      <div class="pg-container pg-stack">
        @if (appEnv.isDevEnv) {
          <div class="pg-card-soft pg-row-between" style="flex-wrap: wrap">
            <div class="pg-row" style="gap: 8px; flex-wrap: wrap">
              <span class="pg-badge pg-badge-warning">Sandbox DEV</span>
              <span class="pg-muted" style="font-size: 12px">Dati isolati su environments/dev</span>
            </div>
            <span class="pg-mono pg-muted" style="font-size: 11px">{{ appEnv.hostingUrl }}</span>
          </div>
        }

        @if (statusMsg()) {
          <div class="pg-card pg-row-between" style="border-color: var(--pg-success)">
            <span style="font-size: 13.5px; font-weight: 500">{{ statusMsg() }}</span>
            <button type="button" class="pg-btn pg-btn-sm pg-btn-ghost" (click)="statusMsg.set(null)">OK</button>
          </div>
        }

        @if (errorMsg()) {
          <div class="pg-card pg-row-between" style="border-color: var(--pg-danger)">
            <span style="color: var(--pg-danger); font-size: 13.5px">{{ errorMsg() }}</span>
            <button type="button" class="pg-btn pg-btn-sm pg-btn-ghost" (click)="errorMsg.set(null)">Chiudi</button>
          </div>
        }

        <!-- Backoffice Primary Sections -->
        <div class="pg-pill-bar">
          <button type="button" class="pg-pill-btn" [class.active]="tab() === 'regia'" (click)="setTab('regia')">
            Regia Torneo
          </button>
          <button type="button" class="pg-pill-btn" [class.active]="tab() === 'evento'" (click)="setTab('evento')">
            Evento &amp; Avvisi
          </button>
          @if (auth.isGlobalMaster()) {
            <button type="button" class="pg-pill-btn" [class.active]="tab() === 'regole'" (click)="setTab('regole')">
              Regole &amp; Banlist
            </button>
          }
          @if (auth.isSupermaster()) {
            <button type="button" class="pg-pill-btn" [class.active]="tab() === 'dev'" (click)="setTab('dev')">
              Pannello &amp; Stili
            </button>
          }
        </div>

        <!-- ==================== TAB 1: GUIDED TOURNAMENT REGIA ==================== -->
        @if (tab() === 'regia') {
          <div class="pg-hero pg-stack">
            <div class="pg-row-between" style="flex-wrap: wrap">
              <div style="flex: 1; min-width: 220px">
                <span class="pg-kicker">Evento attivo in regia</span>
                <select
                  class="pg-select"
                  style="margin-top: 4px"
                  [ngModel]="eventsStore.activeEvent()?.id ?? ''"
                  (ngModelChange)="selectEventWithUrl($event)"
                >
                  @for (ev of manageableEvents(); track ev.id) {
                    <option [value]="ev.id">
                      {{ ev.title }} ({{ ev.formatCategory === 'limited' ? 'Limited' : 'Commander' }})
                    </option>
                  }
                </select>
              </div>

              @if (eventsStore.activeEvent(); as ev) {
                <div class="pg-row" style="gap: 8px; flex-wrap: wrap">
                  <span class="pg-badge pg-badge-accent">{{ ev.checkedInCount }}/{{ ev.registeredCount }} presenti</span>
                  <span class="pg-badge pg-mono">Turno {{ ev.currentRoundNumber }}</span>
                </div>
              }
            </div>

            @if (eventsStore.activeEvent(); as ev) {
              <!-- Compact Synchronized Timer Bar -->
              <div class="pg-card-soft pg-row-between" style="flex-wrap: wrap; gap: 10px">
                <div class="pg-row" style="gap: 12px">
                  <div class="pg-mono" style="font-size: 28px; font-weight: 700; line-height: 1" [style.color]="eventsStore.isTimerExpired() ? 'var(--pg-danger)' : 'var(--pg-accent)'">
                    {{ eventsStore.timerFormatted() }}
                  </div>
                  <div>
                    <div class="pg-label" style="font-size: 11px">Cronometro sala</div>
                    <span class="pg-muted" style="font-size: 12px">
                      {{ ev.timer.status === 'running' ? 'In corso' : ev.timer.status === 'paused' ? 'In pausa' : eventsStore.isTimerExpired() ? 'Tempo scaduto' : 'Fermo' }}
                    </span>
                  </div>
                </div>
                <div class="pg-row" style="flex-wrap: wrap; gap: 6px">
                  <button type="button" class="pg-btn pg-btn-primary pg-btn-sm" (click)="runAction(() => eventsStore.controlTimer(ev!, 'start'))">
                    <ion-icon name="play-outline" /> Start
                  </button>
                  <button type="button" class="pg-btn pg-btn-sm" (click)="runAction(() => eventsStore.controlTimer(ev!, 'pause'))">
                    <ion-icon name="pause-outline" /> Pausa
                  </button>
                  <button type="button" class="pg-btn pg-btn-sm pg-btn-soft" (click)="runAction(() => eventsStore.controlTimer(ev!, 'add5'))">
                    +5m
                  </button>
                  <button type="button" class="pg-btn pg-btn-sm pg-btn-ghost" (click)="runAction(() => eventsStore.controlTimer(ev!, 'sub1'))">
                    -1m
                  </button>
                  <input class="pg-input pg-mono" type="number" style="width: 66px; padding: 6px 8px" [(ngModel)]="customTimerMinutes" />
                  <button type="button" class="pg-btn pg-btn-sm pg-btn-ghost" (click)="runAction(() => eventsStore.controlTimer(ev!, 'reset', customTimerMinutes))">
                    Reset
                  </button>
                </div>
              </div>
            }
          </div>

          @if (eventsStore.activeEvent(); as ev) {
            <!-- 4-Step Guided Regia Stepper -->
            <div class="pg-stepper">
              <button type="button" class="pg-step-item" [class.active]="regiaStep() === 'checkin'" (click)="setRegiaStep('checkin')">
                <span class="pg-step-num">1</span>
                <span>Check-in ({{ ev.checkedInCount }})</span>
              </button>
              <button type="button" class="pg-step-item" [class.active]="regiaStep() === 'rounds'" (click)="setRegiaStep('rounds')">
                <span class="pg-step-num">2</span>
                <span>Turni &amp; Tavoli</span>
              </button>
              <button type="button" class="pg-step-item" [class.active]="regiaStep() === 'results'" (click)="setRegiaStep('results')">
                <span class="pg-step-num">3</span>
                <span>Risultati ({{ pendingResultsCount() }})</span>
              </button>
              <button type="button" class="pg-step-item" [class.active]="regiaStep() === 'top8'" (click)="setRegiaStep('top8')">
                <span class="pg-step-num">4</span>
                <span>{{ ev.hasTop8Draft ? 'Top 8 & Fine' : 'Chiusura' }}</span>
              </button>
            </div>

            <!-- STEP 1: CHECK-IN (Calcetto tap-to-toggle list) -->
            @if (regiaStep() === 'checkin') {
              <div class="pg-card pg-stack">
                <div class="pg-row-between" style="flex-wrap: wrap">
                  <div>
                    <h2 class="pg-display" style="font-size: 18px">Banco Check-in rapido</h2>
                    <p class="pg-muted" style="font-size: 12.5px">
                      Tocca un giocatore per confermare la presenza. Solo i presenti entrano al Turno 1.
                    </p>
                  </div>
                  <div class="pg-row" style="gap: 6px; flex-wrap: wrap">
                    <button type="button" class="pg-btn pg-btn-sm pg-btn-soft" (click)="runAction(() => eventsStore.setEventStatus(ev!.id, 'check_in'), 'Check-in aperto!')">
                      Apri fase Check-in
                    </button>
                    <button type="button" class="pg-btn pg-btn-sm pg-btn-ghost" (click)="runAction(() => eventsStore.setCommanderLockAll(ev!.id, true), 'Comandanti bloccati')">
                      Blocca liste
                    </button>
                    <button type="button" class="pg-btn pg-btn-sm pg-btn-ghost" (click)="exportCompanionList()">
                      <ion-icon name="copy-outline" /> CSV EventLink
                    </button>
                  </div>
                </div>

                <!-- Quick Walk-in -->
                <div class="pg-card-soft pg-row" style="flex-wrap: wrap; gap: 8px">
                  <input
                    class="pg-input"
                    style="flex: 1; min-width: 170px"
                    type="text"
                    placeholder="Nuovo giocatore Walk-in (Nickname)"
                    [(ngModel)]="walkInNickname"
                  />
                  <input
                    class="pg-input"
                    style="flex: 1; min-width: 170px"
                    type="text"
                    placeholder="Comandante (opzionale)"
                    [(ngModel)]="walkInCommander"
                  />
                  <button
                    type="button"
                    class="pg-btn pg-btn-primary pg-btn-sm"
                    [disabled]="!walkInNickname.trim()"
                    (click)="addWalkIn(ev)"
                  >
                    + Aggiungi Presente
                  </button>
                </div>

                <div class="pg-pill-bar">
                  <button type="button" class="pg-pill-btn" [class.active]="checkinFilter() === 'all'" (click)="checkinFilter.set('all')">
                    Tutti ({{ eventsStore.registrations().length }})
                  </button>
                  <button type="button" class="pg-pill-btn" [class.active]="checkinFilter() === 'pending'" (click)="checkinFilter.set('pending')">
                    Da confermare
                  </button>
                  <button type="button" class="pg-pill-btn" [class.active]="checkinFilter() === 'present'" (click)="checkinFilter.set('present')">
                    Presenti ({{ ev.checkedInCount }})
                  </button>
                </div>

                <div class="pg-stack" style="gap: 8px">
                  @for (r of filteredRegistrations(); track r.uid) {
                    <div class="pg-card-soft pg-row-between" style="flex-wrap: wrap; gap: 10px">
                      <div class="pg-row" style="gap: 10px; flex: 1; min-width: 200px">
                        <span class="pg-avatar">{{ r.nickname.charAt(0).toUpperCase() }}</span>
                        <div style="min-width: 0">
                          <div class="pg-row" style="gap: 6px; flex-wrap: wrap">
                            <strong>{{ r.nickname }}</strong>
                            @if (r.wizardsCompanionId) {
                              <span class="pg-muted" style="font-size: 11px">{{ r.wizardsCompanionId }}</span>
                            }
                          </div>
                          <div class="pg-muted" style="font-size: 12px">
                            {{ r.commander?.name || 'Comandante non indicato' }}
                          </div>
                          @if (r.commanderLegalityWarning) {
                            <span class="pg-badge pg-badge-danger" style="margin-top: 4px">{{ r.commanderLegalityWarning }}</span>
                          }
                        </div>
                      </div>

                      <div class="pg-row" style="gap: 6px; flex-wrap: wrap">
                        @if (r.status === 'checked_in') {
                          <input
                            class="pg-input pg-mono"
                            type="number"
                            style="width: 56px; padding: 5px 7px; font-size: 12px"
                            placeholder="TB#"
                            title="Spareggio manuale Master"
                            [ngModel]="r.manualTieBreakRank ?? null"
                            (ngModelChange)="eventsStore.setManualTieBreakRank(ev.id, r.uid, $event)"
                          />
                          <button
                            type="button"
                            class="pg-btn pg-btn-sm pg-btn-ghost"
                            (click)="eventsStore.toggleSpecialBadge(ev.id, r.uid, 'MVP Tavolo')"
                          >
                            +MVP
                          </button>
                        }
                        @if (r.status !== 'checked_in') {
                          <button
                            type="button"
                            class="pg-btn pg-btn-primary pg-btn-sm"
                            (click)="runAction(() => eventsStore.checkInPlayer(ev!.id, r.uid, true))"
                          >
                            <ion-icon name="checkmark-outline" /> Conferma Check-in
                          </button>
                        } @else {
                          <button
                            type="button"
                            class="pg-btn pg-btn-sm pg-btn-soft"
                            (click)="runAction(() => eventsStore.checkInPlayer(ev!.id, r.uid, false))"
                          >
                            Presente ✓
                          </button>
                          <button
                            type="button"
                            class="pg-btn pg-btn-sm pg-btn-danger"
                            (click)="runAction(() => eventsStore.dropFromEvent(ev!.id, r.uid, ev!.currentRoundNumber))"
                          >
                            Drop
                          </button>
                        }
                      </div>
                    </div>
                  } @empty {
                    <div class="pg-muted">Nessun giocatore in questa vista.</div>
                  }
                </div>

                <button type="button" class="pg-btn pg-btn-soft pg-btn-block" (click)="setRegiaStep('rounds')">
                  <span>Vai al passo 2: Turni &amp; Tavoli</span>
                  <ion-icon name="arrow-forward-outline" />
                </button>
              </div>
            }

            <!-- STEP 2: TURNI & TAVOLI -->
            @if (regiaStep() === 'rounds') {
              <div class="pg-card pg-stack">
                <div class="pg-row-between" style="flex-wrap: wrap">
                  <div>
                    <h2 class="pg-display" style="font-size: 18px">Generazione Turni &amp; Modifica Tavoli</h2>
                    <p class="pg-muted" style="font-size: 12.5px">
                      Crea i pod evitando i rematch. Puoi scambiare due giocatori tra i tavoli prima di confermare i risultati.
                    </p>
                  </div>
                  @if (ev.formatCategory === 'commander') {
                    <button type="button" class="pg-btn pg-btn-primary" (click)="generateNextRound(ev)">
                      <ion-icon name="shuffle-outline" />
                      <span>Genera Turno {{ ev.currentRoundNumber + 1 }} (4p/3p)</span>
                    </button>
                  } @else {
                    <button type="button" class="pg-btn pg-btn-primary" (click)="runAction(() => eventsStore.generateLimitedRound(ev!))">
                      <ion-icon name="shuffle-outline" />
                      <span>Genera Turno Limited {{ ev.currentRoundNumber + 1 }}</span>
                    </button>
                  }
                </div>

                @if (swapSource(); as src) {
                  <div class="pg-card-soft pg-row-between" style="border-color: var(--pg-accent)">
                    <span style="font-size: 13px">
                      Scambio selezionato: <strong>{{ src.nickname }}</strong> — tocca l'icona scambio su un altro tavolo.
                    </span>
                    <button type="button" class="pg-btn pg-btn-sm pg-btn-ghost" (click)="swapSource.set(null)">
                      Annulla
                    </button>
                  </div>
                }

                <div class="pg-grid-2">
                  @for (m of currentPhaseMatches(); track m.id) {
                    <div class="pg-card-soft pg-stack" style="gap: 8px">
                      <div class="pg-row-between">
                        <strong class="pg-mono">
                          {{ m.bracketSlot ? m.bracketSlot : 'Tavolo ' + m.tableNumber }} · Turno {{ m.roundNumber }}
                        </strong>
                        <span class="pg-badge">{{ m.status === 'confirmed' ? 'Chiuso' : m.status === 'reported_pending' ? 'Proposta' : 'Aperto' }}</span>
                      </div>
                      @for (p of m.players; track p.uid) {
                        <div class="pg-row-between" style="padding: 6px 8px; border-radius: 8px; background: var(--pg-surface)">
                          <div>
                            <strong style="font-size: 13.5px">{{ p.nickname }}</strong>
                            @if (m.higherSeedUid === p.uid) {
                              <span class="pg-badge pg-badge-accent" style="margin-left: 6px">Play/Draw</span>
                            }
                          </div>
                          @if (m.status !== 'confirmed') {
                            <button
                              type="button"
                              class="pg-btn pg-btn-sm pg-btn-ghost"
                              [class.pg-btn-soft]="swapSource()?.uid === p.uid"
                              (click)="handleSwapClick(ev.id, m, p.uid, p.nickname)"
                            >
                              <ion-icon name="swap-horizontal-outline" /> Scambia
                            </button>
                          }
                        </div>
                      }
                    </div>
                  } @empty {
                    <div class="pg-muted">Nessun tavolo ancora generato per questo evento.</div>
                  }
                </div>
              </div>
            }

            <!-- STEP 3: RISULTATI & OVERRIDE -->
            @if (regiaStep() === 'results') {
              <div class="pg-stack">
                @if (pendingProposalMatches().length > 0) {
                  <div class="pg-card pg-stack" style="border-color: var(--pg-warning)">
                    <h2 class="pg-display" style="font-size: 17px">
                      Proposte dai tavoli in attesa di conferma ({{ pendingProposalMatches().length }})
                    </h2>
                    <div class="pg-grid-2">
                      @for (m of pendingProposalMatches(); track m.id) {
                        <div class="pg-card-soft pg-stack" style="gap: 8px">
                          <div class="pg-row-between">
                            <strong class="pg-mono">{{ m.bracketSlot ? m.bracketSlot : 'Tavolo ' + m.tableNumber }}</strong>
                            <span class="pg-badge pg-badge-warning">Proposta ricevuta</span>
                          </div>
                          <div style="font-size: 14px; font-weight: 600">
                            {{ proposalSummary(m) }}
                          </div>
                          <div class="pg-row" style="gap: 8px">
                            <button
                              type="button"
                              class="pg-btn pg-btn-primary pg-btn-sm"
                              style="flex: 1"
                              (click)="runAction(() => eventsStore.confirmOrOverrideMatchResult(ev!, m, m.reportedProposal!, false), 'Risultato confermato!')"
                            >
                              <ion-icon name="checkmark-outline" /> Conferma
                            </button>
                            <button type="button" class="pg-btn pg-btn-sm pg-btn-ghost" (click)="masterEditMatch.set(m)">
                              Cambia
                            </button>
                          </div>
                        </div>
                      }
                    </div>
                  </div>
                }

                <div class="pg-card pg-stack">
                  <h2 class="pg-display" style="font-size: 18px">Tutti i tavoli del turno</h2>
                  <div class="pg-grid-2">
                    @for (m of currentPhaseMatches(); track m.id) {
                      <div class="pg-card-soft pg-stack" style="gap: 8px">
                        <div class="pg-row-between">
                          <strong class="pg-mono">{{ m.bracketSlot ? m.bracketSlot : 'Tavolo ' + m.tableNumber }}</strong>
                          @if (m.status === 'confirmed') {
                            <span class="pg-badge pg-badge-success">Confermato</span>
                          } @else if (m.status === 'reported_pending') {
                            <span class="pg-badge pg-badge-warning">Da confermare</span>
                          } @else {
                            <span class="pg-badge">In attesa</span>
                          }
                        </div>
                        <div class="pg-muted" style="font-size: 13px">
                          @for (p of m.players; track p.uid; let last = $last) {
                            <span [style.font-weight]="m.confirmedResult?.winnerUid === p.uid ? '700' : '400'">
                              {{ p.nickname }}
                            </span>
                            @if (!last) { <span> · </span> }
                          }
                        </div>
                        <button type="button" class="pg-btn pg-btn-sm pg-btn-soft" (click)="masterEditMatch.set(m)">
                          {{ m.status === 'confirmed' ? 'Modifica risultato (Override)' : 'Segna / Conferma risultato' }}
                        </button>
                      </div>
                    } @empty {
                      <div class="pg-muted">Nessun tavolo attivo in questo turno.</div>
                    }
                  </div>
                </div>
              </div>
            }

            <!-- STEP 4: TOP 8 & CHIUSURA EVENTO -->
            @if (regiaStep() === 'top8') {
              <div class="pg-card pg-stack">
                <h2 class="pg-display" style="font-size: 18px">Fase Finale &amp; Chiusura Torneo</h2>
                <div class="pg-stack" style="gap: 10px">
                  @if (ev.formatCategory === 'commander' && ev.hasTop8Draft) {
                    <div class="pg-card-soft pg-row-between" style="flex-wrap: wrap">
                      <div>
                        <strong>1. Taglia Top 8 ed estrai Seating 1–8</strong>
                        <div class="pg-muted" style="font-size: 12px">Seleziona i primi 8 in classifica e genera i posti casuali al tavolo Draft.</div>
                      </div>
                      <button
                        type="button"
                        class="pg-btn pg-btn-sm pg-btn-soft"
                        (click)="runAction(() => eventsStore.startTop8DraftSeating(ev!), 'Seating Top 8 estratto!')"
                      >
                        Estrai Seating Top 8
                      </button>
                    </div>

                    <div class="pg-card-soft pg-row-between" style="flex-wrap: wrap">
                      <div>
                        <strong>2. Genera Quarti Cross-Pod (1v5, 3v7, 2v6, 4v8)</strong>
                        <div class="pg-muted" style="font-size: 12px">Semifinali e Finale si generano poi automaticamente alla conferma dei match nello Step 3.</div>
                      </div>
                      <button
                        type="button"
                        class="pg-btn pg-btn-sm pg-btn-primary"
                        (click)="runAction(() => eventsStore.startTop8CrossPodBracket(ev!), 'Quarti Cross-Pod generati!')"
                      >
                        Genera Tabellone Quarti
                      </button>
                    </div>
                  }

                  <div class="pg-card-soft pg-row-between" style="flex-wrap: wrap">
                    <div>
                      <strong>Chiudi Evento &amp; Salva Storico Campionato</strong>
                      <div class="pg-muted" style="font-size: 12px">Fissa la classifica finale e registra i punti nel ledger del Campionato Annuale.</div>
                    </div>
                    <button type="button" class="pg-btn pg-btn-sm pg-btn-gold" (click)="finalizeEvent(ev)">
                      <ion-icon name="trophy-outline" /> Chiudi Evento
                    </button>
                  </div>
                </div>
              </div>
            }

            <app-report-result-modal
              [isOpen]="masterEditMatch() !== null"
              [match]="masterEditMatch()"
              [isMasterConfirm]="true"
              (submitted)="onMasterResultSubmitted(ev, $event)"
              (closed)="masterEditMatch.set(null)"
            />
          }
        }

        <!-- ==================== TAB 2: SETUP EVENTO & HUB ==================== -->
        @if (tab() === 'evento') {
          <div class="pg-grid-2">
            <div class="pg-card pg-stack">
              <div class="pg-row-between">
                <h3 class="pg-display">Crea / Modifica Evento</h3>
                <button type="button" class="pg-btn pg-btn-sm pg-btn-soft" (click)="prepareNewEventDraft()">+ Nuovo Evento</button>
              </div>

              <div class="pg-field">
                <label class="pg-label">Titolo Evento</label>
                <input class="pg-input" type="text" [(ngModel)]="eventDraft.title" />
              </div>

              <div class="pg-grid-2">
                <div class="pg-field">
                  <label class="pg-label">Formato</label>
                  <select class="pg-select" [(ngModel)]="eventDraft.formatCategory">
                    <option value="commander">Commander</option>
                    <option value="limited">Limited (Draft Standalone)</option>
                  </select>
                </div>
                <div class="pg-field">
                  <label class="pg-label">Livello Circuito</label>
                  <select class="pg-select" [(ngModel)]="eventDraft.tier">
                    <option value="grand_prix">Pescecane Grand Prix (x3)</option>
                    <option value="store_special">Store Special (x1.5)</option>
                    <option value="weekly">Weekly Negozio (x1)</option>
                  </select>
                </div>
              </div>

              <div class="pg-grid-2">
                <div class="pg-field">
                  <label class="pg-label">Sede / Negozio</label>
                  <select class="pg-select" [(ngModel)]="eventDraft.venueId">
                    @for (v of venuesUsers.venues(); track v.id) {
                      <option [value]="v.id">{{ v.name }} ({{ v.city }})</option>
                    }
                  </select>
                </div>
                <div class="pg-field">
                  <label class="pg-label">Capienza Massima</label>
                  <input class="pg-input" type="number" [(ngModel)]="eventDraft.maxCapacity" />
                </div>
              </div>

              @if (eventDraft.formatCategory === 'commander') {
                <div class="pg-grid-2">
                  <div class="pg-field">
                    <label class="pg-label">Top 8 Draft Finale</label>
                    <select class="pg-select" [(ngModel)]="eventDraft.hasTop8Draft">
                      <option [ngValue]="true">Attiva (Grand Prix)</option>
                      <option [ngValue]="false">Disattivata (Weekly)</option>
                    </select>
                  </div>
                  <div class="pg-field">
                    <label class="pg-label">Formato Top 8 Draft</label>
                    <select class="pg-select" [(ngModel)]="eventDraft.top8DraftSubformat">
                      <option value="booster_draft">Booster Draft</option>
                      <option value="chaos_draft">Chaos Draft</option>
                    </select>
                  </div>
                </div>
              } @else {
                <div class="pg-grid-2">
                  <div class="pg-field">
                    <label class="pg-label">Tipo Draft Standalone</label>
                    <select class="pg-select" [(ngModel)]="eventDraft.limitedSubformat">
                      <option value="booster_draft">Booster Draft</option>
                      <option value="chaos_draft">Chaos Draft</option>
                    </select>
                  </div>
                  <div class="pg-field">
                    <label class="pg-label">Formula Turni Limited</label>
                    <select class="pg-select" [(ngModel)]="eventDraft.limitedStructure">
                      <option value="swiss_bo3">3 Turni Svizzera 1v1 Bo3</option>
                      <option value="single_elim_bo3">Eliminazione Diretta 1v1 Bo3</option>
                    </select>
                  </div>
                </div>
              }

              <div class="pg-grid-2">
                <div class="pg-field">
                  <label class="pg-label">Policy Proxy Evento</label>
                  <select class="pg-select" [(ngModel)]="eventDraft.proxyPolicy">
                    <option value="free_color_print">Proxy Libere (Stampe a colori)</option>
                    <option value="capped">Proxy con Tetto Max</option>
                    <option value="none_wpn">Zero Proxy (Solo originali WPN)</option>
                  </select>
                </div>
                <div class="pg-field">
                  <label class="pg-label">Valido per Campionato</label>
                  <select class="pg-select" [(ngModel)]="eventDraft.countsForChampionship">
                    <option [ngValue]="true">Sì</option>
                    <option [ngValue]="false">No</option>
                  </select>
                </div>
              </div>

              <div class="pg-field">
                <label class="pg-label">Orari Evento</label>
                <textarea class="pg-textarea" rows="3" [(ngModel)]="eventDraft.hubInfo.scheduleMarkdown"></textarea>
              </div>
              <div class="pg-field">
                <label class="pg-label">Cibo &amp; Bevande</label>
                <textarea class="pg-textarea" rows="2" [(ngModel)]="eventDraft.hubInfo.foodDrinksMarkdown"></textarea>
              </div>
              <div class="pg-field">
                <label class="pg-label">Link Musica / Playlist</label>
                <input class="pg-input" type="url" [(ngModel)]="eventDraft.hubInfo.musicUrl" />
              </div>
              <div class="pg-field">
                <label class="pg-label">Premi</label>
                <textarea class="pg-textarea" rows="2" [(ngModel)]="eventDraft.hubInfo.prizesMarkdown"></textarea>
              </div>

              <button type="button" class="pg-btn pg-btn-primary" (click)="saveEventDraft()">
                Salva Evento su Firestore
              </button>
            </div>

            <div class="pg-card pg-stack">
              <h3 class="pg-display">Comunicazioni Live Master</h3>
              <div class="pg-field">
                <label class="pg-label">Messaggio ai giocatori</label>
                <textarea class="pg-textarea" rows="3" [(ngModel)]="announcementText"></textarea>
              </div>
              <div class="pg-row">
                <select class="pg-select" [(ngModel)]="announcementPriority">
                  <option value="info">Avviso Standard</option>
                  <option value="alert">Allerta Urgente</option>
                </select>
                <button
                  type="button"
                  class="pg-btn pg-btn-primary"
                  [disabled]="!announcementText.trim() || !eventsStore.activeEvent()"
                  (click)="sendAnnouncement()"
                >
                  <ion-icon name="megaphone-outline" /> Pubblica
                </button>
              </div>

              <div class="pg-divider"></div>

              @for (ann of eventsStore.announcements(); track ann.id) {
                <div class="pg-card-soft pg-row-between">
                  <div>
                    <span class="pg-badge" [class.pg-badge-danger]="ann.priority === 'alert'">{{ ann.priority }}</span>
                    <div style="margin-top: 4px">{{ ann.message }}</div>
                  </div>
                  <button
                    type="button"
                    class="pg-btn pg-btn-sm pg-btn-danger"
                    (click)="runAction(() => eventsStore.deleteAnnouncement(eventsStore.activeEvent()!.id, ann.id))"
                  >
                    <ion-icon name="trash-outline" />
                  </button>
                </div>
              }
            </div>
          </div>
        }

        <!-- ==================== TAB 3: REGOLE & BANLIST SCRYFALL ==================== -->
        @if (tab() === 'regole' && auth.isGlobalMaster()) {
          <div class="pg-grid-2">
            <div class="pg-card pg-stack">
              <h3 class="pg-display">Sync 1-Click Banlist &amp; Game Changers</h3>
              <p class="pg-muted">
                Aggiorna la banlist ufficiale Commander WotC e i Game Changers da Scryfall mantenendo intatti gli override custom Pescecane.
              </p>

              <button
                type="button"
                class="pg-btn pg-btn-primary"
                [disabled]="banlist.syncing()"
                (click)="previewScryfall()"
              >
                <ion-icon name="refresh-outline" />
                <span>{{ banlist.syncing() ? 'Interrogazione Scryfall...' : 'Controlla Aggiornamenti Scryfall' }}</span>
              </button>

              @if (syncPreview(); as diff) {
                <div class="pg-card-soft pg-stack">
                  <div class="pg-row" style="flex-wrap: wrap">
                    <span class="pg-badge pg-badge-accent">Nuove: {{ diff.added.length }}</span>
                    <span class="pg-badge">Aggiornamenti: {{ diff.updatedCount }}</span>
                    <span class="pg-badge pg-badge-danger">Rimosse: {{ diff.removedUpstream.length }}</span>
                    <span class="pg-badge pg-badge-success">Custom: {{ diff.preservedCustomCount }}</span>
                  </div>
                  <button type="button" class="pg-btn pg-btn-primary" [disabled]="banlist.syncing()" (click)="applyScryfall()">
                    Applica Sync su Firestore ({{ diff.totalIncoming }} carte)
                  </button>
                </div>
              }

              <div class="pg-divider"></div>
              <h4 class="pg-display">Ban / Unban Custom Pescecane</h4>
              <div class="pg-row">
                <input
                  class="pg-input"
                  type="text"
                  placeholder="Cerca carta su Scryfall..."
                  [(ngModel)]="customCardQuery"
                  (keyup.enter)="searchCustomCard()"
                />
                <button type="button" class="pg-btn pg-btn-sm pg-btn-soft" (click)="searchCustomCard()">Cerca</button>
              </div>
              <input
                class="pg-input"
                type="text"
                placeholder="Motivazione visibile ai giocatori"
                [(ngModel)]="customCardReason"
              />
              @for (c of customCardResults(); track c.scryfallId) {
                <div class="pg-card-soft pg-row-between">
                  <div>
                    <strong>{{ c.name }}</strong>
                    <div class="pg-muted" style="font-size: 11px">{{ c.typeLine }}</div>
                  </div>
                  <div class="pg-row" style="gap: 6px">
                    <button type="button" class="pg-btn pg-btn-sm pg-btn-danger" (click)="addCustomBan(c, 'banned_pescecane')">
                      Ban
                    </button>
                    <button type="button" class="pg-btn pg-btn-sm pg-btn-soft" (click)="addCustomBan(c, 'unbanned_pescecane')">
                      Unban
                    </button>
                  </div>
                </div>
              }
            </div>

            <div class="pg-card pg-stack">
              <h3 class="pg-display">Parametri Regolamento Dinamico</h3>
              <div class="pg-grid-2">
                <div class="pg-field">
                  <label class="pg-label">Max Game Changers</label>
                  <input class="pg-input" type="number" [(ngModel)]="rulesDraft.gameChangersMax" />
                </div>
                <div class="pg-field">
                  <label class="pg-label">Max Tutori Non-Terra</label>
                  <input class="pg-input" type="number" [(ngModel)]="rulesDraft.genericNonLandTutorsMax" />
                </div>
                <div class="pg-field">
                  <label class="pg-label">Turno Min Combo 3+ Carte</label>
                  <input class="pg-input" type="number" [(ngModel)]="rulesDraft.threePlusComboMinTurn" />
                </div>
                <div class="pg-field">
                  <label class="pg-label">Soglia Veleno</label>
                  <input class="pg-input" type="number" [(ngModel)]="rulesDraft.poisonThreshold" />
                </div>
              </div>

              <div class="pg-field">
                <label class="pg-label">Nota Changelog Visibile ai Giocatori</label>
                <textarea class="pg-textarea" rows="3" [(ngModel)]="rulesDraft.changelogNote"></textarea>
              </div>

              @for (sec of rulesDraft.sections; track sec.id) {
                <div class="pg-field">
                  <label class="pg-label">{{ sec.title }}</label>
                  <textarea class="pg-textarea" rows="3" [(ngModel)]="sec.bodyMarkdown"></textarea>
                </div>
              }

              <button type="button" class="pg-btn pg-btn-primary" (click)="saveRulesDraft()">
                Salva Regolamento Dinamico
              </button>
            </div>
          </div>
        }

        <!-- ==================== TAB 4: PANNELLO CONTROLLO & 3 STILI ==================== -->
        @if (tab() === 'dev' && auth.isSupermaster()) {
          <div class="pg-grid-2">
            <!-- 3-STYLE VISUAL LAB -->
            <div class="pg-card pg-stack">
              <div class="pg-row-between">
                <h3 class="pg-display">Stili Grafici &amp; Colori (Switch Live)</h3>
                <ion-icon name="color-palette-outline" style="font-size: 20px; color: var(--pg-accent)" />
              </div>
              <p class="pg-muted">
                Prova dal vivo i 3 stili su tutta l'app con un clic, poi salva quello scelto come default globale.
              </p>

              <div class="pg-stack" style="gap: 8px">
                @for (st of visualStyles; track st.id) {
                  <button
                    type="button"
                    class="pg-card-soft pg-row-between"
                    style="width: 100%; cursor: pointer; text-align: left"
                    [style.border-color]="testVisualStyle === st.id ? 'var(--pg-accent)' : 'var(--pg-border-subtle)'"
                    (click)="selectStylePreview(st.id, st.defaultAccentHex)"
                  >
                    <div class="pg-row" style="gap: 10px">
                      <div class="pg-row" style="gap: 4px">
                        <span style="width: 14px; height: 14px; border-radius: 99px; border: 1px solid rgba(0,0,0,.2)" [style.background]="st.swatchBg"></span>
                        <span style="width: 14px; height: 14px; border-radius: 99px; border: 1px solid rgba(0,0,0,.2)" [style.background]="st.swatchAccent"></span>
                      </div>
                      <div>
                        <strong style="font-size: 14px">{{ st.label }}</strong>
                        <div class="pg-muted" style="font-size: 12px">{{ st.subtitle }}</div>
                      </div>
                    </div>
                    @if (testVisualStyle === st.id) {
                      <span class="pg-badge pg-badge-accent">In prova</span>
                    }
                  </button>
                }
              </div>

              <div class="pg-row" style="flex-wrap: wrap; gap: 6px">
                @for (p of presets; track p.id) {
                  <button
                    type="button"
                    class="pg-btn pg-btn-sm"
                    [style.background]="testAccentHex === p.hex ? p.hex : 'var(--pg-surface-raised)'"
                    [style.color]="testAccentHex === p.hex ? p.contrastTextHex : 'var(--pg-text)'"
                    (click)="applyThemePreview(p.hex, p.name)"
                  >
                    {{ p.name }}
                  </button>
                }
              </div>

              <div class="pg-row">
                <input
                  type="color"
                  style="width: 44px; height: 38px; border: 1px solid var(--pg-border); border-radius: 8px; background: none"
                  [ngModel]="testAccentHex"
                  (ngModelChange)="applyThemePreview($event, 'Custom')"
                />
                <input
                  class="pg-input pg-mono"
                  type="text"
                  [(ngModel)]="testAccentHex"
                  (ngModelChange)="applyThemePreview($event, 'Custom')"
                />
              </div>

              <div class="pg-row">
                <button type="button" class="pg-btn pg-btn-primary" style="flex: 1" (click)="saveGlobalTheme()">
                  Salva Stile Globale su Firestore
                </button>
                <button type="button" class="pg-btn pg-btn-ghost" (click)="config.clearLocalPreview()">
                  Ripristina
                </button>
              </div>
            </div>

            <!-- SEED & FEATURE FLAGS -->
            <div class="pg-card pg-stack">
              <h3 class="pg-display">Seed Firestore &amp; Feature Flags</h3>
              <p class="pg-muted">
                Firestore: <strong>{{ config.firestoreReachable() ? 'Connesso' : 'In attesa' }}</strong>
                · Seed attivo: <strong>{{ !config.isUsingFallbackAppConfig() ? 'Sì' : 'Fallback locale' }}</strong>
              </p>

              <button type="button" class="pg-btn pg-btn-primary" (click)="runSeedBootstrap()">
                <ion-icon name="flash-outline" /> Inizializza / Ripristina Seed Base Firestore
              </button>

              @if (appEnv.isDevEnv) {
                @if (eventsStore.activeEvent(); as activeEv) {
                  <div class="pg-card-soft pg-stack">
                    <span class="pg-kicker">Strumenti Test Sandbox (Solo DEV)</span>
                    <div class="pg-row" style="flex-wrap: wrap">
                      <button type="button" class="pg-btn pg-btn-sm pg-btn-soft" (click)="runAction(() => seedDevPlayers(activeEv!.id))">
                        + Simula 17 Giocatori (Check-in)
                      </button>
                      <button type="button" class="pg-btn pg-btn-sm pg-btn-danger" (click)="runAction(() => resetDevEvent(activeEv!.id))">
                        Reset Evento DEV
                      </button>
                    </div>
                  </div>
                }
              }

              <div class="pg-divider"></div>

              <div class="pg-row-between">
                <div>
                  <strong>Campionato Annuale</strong>
                  <div class="pg-muted">Visibile a tutti: {{ flagsDraft.annualChampionshipEnabled ? 'Sì' : 'No (Solo Supermaster)' }}</div>
                </div>
                <button
                  type="button"
                  class="pg-btn pg-btn-sm"
                  [class.pg-btn-primary]="flagsDraft.annualChampionshipEnabled"
                  (click)="toggleFlag('annualChampionshipEnabled')"
                >
                  {{ flagsDraft.annualChampionshipEnabled ? 'Acceso' : 'Spento' }}
                </button>
              </div>

              <div class="pg-row-between">
                <div>
                  <strong>Sezione Limited / Draft</strong>
                  <div class="pg-muted">Tab Limited nella barra inferiore</div>
                </div>
                <button
                  type="button"
                  class="pg-btn pg-btn-sm"
                  [class.pg-btn-primary]="flagsDraft.limitedSectionEnabled"
                  (click)="toggleFlag('limitedSectionEnabled')"
                >
                  {{ flagsDraft.limitedSectionEnabled ? 'Acceso' : 'Spento' }}
                </button>
              </div>

              <div class="pg-row-between">
                <div>
                  <strong>Directory Multi-Negozio</strong>
                  <div class="pg-muted">Abilita filtri sedi partner</div>
                </div>
                <button
                  type="button"
                  class="pg-btn pg-btn-sm"
                  [class.pg-btn-primary]="flagsDraft.multiVenueDirectoryEnabled"
                  (click)="toggleFlag('multiVenueDirectoryEnabled')"
                >
                  {{ flagsDraft.multiVenueDirectoryEnabled ? 'Acceso' : 'Spento' }}
                </button>
              </div>

              <button type="button" class="pg-btn pg-btn-sm pg-btn-ghost" (click)="hardRefreshApp()">
                <ion-icon name="refresh-outline" /> Svuota cache PWA e ricarica
              </button>
            </div>
          </div>

          <!-- SCORING PANEL -->
          <div class="pg-card pg-stack">
            <h3 class="pg-display">Punteggi, Timer &amp; Moltiplicatori Campionato</h3>
            <div class="pg-grid-3">
              <div class="pg-card-soft pg-stack">
                <span class="pg-kicker">Torneo Commander</span>
                <div class="pg-field">
                  <label class="pg-label">Vittoria / Pareggio / Sconfitta</label>
                  <div class="pg-row">
                    <input class="pg-input pg-mono" type="number" [(ngModel)]="scoringDraft.commanderTournament.winPoints" />
                    <input class="pg-input pg-mono" type="number" [(ngModel)]="scoringDraft.commanderTournament.drawPoints" />
                    <input class="pg-input pg-mono" type="number" [(ngModel)]="scoringDraft.commanderTournament.lossPoints" />
                  </div>
                </div>
                <div class="pg-field">
                  <label class="pg-label">Minuti Turno / Soglia 4 Turni</label>
                  <div class="pg-row">
                    <input class="pg-input pg-mono" type="number" [(ngModel)]="scoringDraft.commanderTournament.defaultRoundMinutes" />
                    <input class="pg-input pg-mono" type="number" [(ngModel)]="scoringDraft.commanderTournament.autoScaleRoundsThreshold" />
                  </div>
                </div>
              </div>

              <div class="pg-card-soft pg-stack">
                <span class="pg-kicker">Campionato Commander</span>
                <div class="pg-field">
                  <label class="pg-label">Punti Presenza per Tavolo</label>
                  <input class="pg-input pg-mono" type="number" [(ngModel)]="scoringDraft.championshipCommander.participationPerTablePoints" />
                </div>
                <div class="pg-field">
                  <label class="pg-label">Bonus Win / Draw / Top8 / Winner</label>
                  <div class="pg-row">
                    <input class="pg-input pg-mono" type="number" [(ngModel)]="scoringDraft.championshipCommander.tableWinBonus" />
                    <input class="pg-input pg-mono" type="number" [(ngModel)]="scoringDraft.championshipCommander.tableDrawBonus" />
                    <input class="pg-input pg-mono" type="number" [(ngModel)]="scoringDraft.championshipCommander.top8Bonus" />
                    <input class="pg-input pg-mono" type="number" [(ngModel)]="scoringDraft.championshipCommander.winnerBonus" />
                  </div>
                </div>
                <div class="pg-field">
                  <label class="pg-label">Moltiplicatori Weekly / Special / GP</label>
                  <div class="pg-row">
                    <input class="pg-input pg-mono" type="number" step="0.5" [(ngModel)]="scoringDraft.championshipCommander.tierMultipliers['weekly']" />
                    <input class="pg-input pg-mono" type="number" step="0.5" [(ngModel)]="scoringDraft.championshipCommander.tierMultipliers['store_special']" />
                    <input class="pg-input pg-mono" type="number" step="0.5" [(ngModel)]="scoringDraft.championshipCommander.tierMultipliers['grand_prix']" />
                  </div>
                </div>
              </div>

              <div class="pg-card-soft pg-stack">
                <span class="pg-kicker">Campionato Limited</span>
                <div class="pg-field">
                  <label class="pg-label">Punti Presenza per Match Bo3</label>
                  <input class="pg-input pg-mono" type="number" [(ngModel)]="scoringDraft.championshipLimited.participationPerMatchPoints" />
                </div>
                <div class="pg-field">
                  <label class="pg-label">Bonus Match Win / Pod Winner</label>
                  <div class="pg-row">
                    <input class="pg-input pg-mono" type="number" [(ngModel)]="scoringDraft.championshipLimited.matchWinBonus" />
                    <input class="pg-input pg-mono" type="number" [(ngModel)]="scoringDraft.championshipLimited.podWinnerBonus" />
                  </div>
                </div>
                <div class="pg-field">
                  <label class="pg-label">Best N Weekly per Stagione</label>
                  <input class="pg-input pg-mono" type="number" [(ngModel)]="scoringDraft.championshipCommander.bestNWeeklyPerSeason" />
                </div>
              </div>
            </div>
            <button type="button" class="pg-btn pg-btn-primary" (click)="saveScoring()">
              Salva Configurazione Punteggi
            </button>
          </div>

          <!-- VENUES & ROLES -->
          <div class="pg-grid-2">
            <div class="pg-card pg-stack">
              <h3 class="pg-display">Negozi &amp; Sedi Circuito</h3>
              <div class="pg-grid-2">
                <input class="pg-input" placeholder="Nome Sede / Negozio" [(ngModel)]="venueDraft.name" />
                <select class="pg-select" [(ngModel)]="venueDraft.type">
                  <option value="pescecane_hq">Pescecane HQ</option>
                  <option value="partner_store">Negozio Partner</option>
                  <option value="independent">Circolo Indipendente</option>
                </select>
                <input class="pg-input" placeholder="Nazione (es. IT)" [(ngModel)]="venueDraft.country" />
                <input class="pg-input" placeholder="Città" [(ngModel)]="venueDraft.city" />
                <input class="pg-input" placeholder="Quartiere" [(ngModel)]="venueDraft.district" />
                <input class="pg-input" placeholder="Indirizzo" [(ngModel)]="venueDraft.address" />
              </div>
              <button type="button" class="pg-btn pg-btn-primary pg-btn-sm" (click)="saveNewVenue()">+ Salva Sede</button>
              @for (v of venuesUsers.venues(); track v.id) {
                <div class="pg-row-between" style="border-top: 1px solid var(--pg-border-subtle); padding-top: 8px">
                  <div>
                    <strong>{{ v.name }}</strong>
                    <div class="pg-muted">{{ v.country }} · {{ v.city }} · {{ v.district }}</div>
                  </div>
                  <span class="pg-badge">{{ v.type }}</span>
                </div>
              }
            </div>

            <div class="pg-card pg-stack">
              <h3 class="pg-display">Ruoli Utenti ({{ venuesUsers.users().length }})</h3>
              <div class="pg-table-wrap">
                <table class="pg-table">
                  <thead>
                    <tr>
                      <th>Utente</th>
                      <th>Ruolo</th>
                      <th>Global</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (u of venuesUsers.users(); track u.uid) {
                      <tr>
                        <td>
                          <strong>{{ u.nickname || u.displayName }}</strong>
                          <div class="pg-muted" style="font-size: 11px">{{ u.email }}</div>
                        </td>
                        <td>
                          <select
                            class="pg-select"
                            [ngModel]="u.role"
                            (ngModelChange)="changeUserRole(u.uid, $event, u.isGlobalMaster, u.managedVenueIds)"
                          >
                            <option value="player">player</option>
                            <option value="master">master</option>
                            <option value="supermaster_dev">supermaster_dev</option>
                          </select>
                        </td>
                        <td>
                          <button
                            type="button"
                            class="pg-btn pg-btn-sm"
                            (click)="changeUserRole(u.uid, u.role, !u.isGlobalMaster, u.managedVenueIds)"
                          >
                            {{ u.isGlobalMaster ? 'Sì' : 'No' }}
                          </button>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        }
      </div>
    </ion-content>
  `,
})
export class BackofficePage {
  readonly appEnv = APP_ENVIRONMENT;
  readonly auth = inject(AuthStore);
  readonly config = inject(ConfigStore);
  readonly banlist = inject(BanlistStore);
  readonly eventsStore = inject(EventsStore);
  readonly venuesUsers = inject(VenuesUsersService);
  readonly navHistory = inject(NavigationHistoryService);
  private readonly scryfall = inject(ScryfallService);
  private readonly seeder = inject(SeedBootstrapService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly visualStyles = VISUAL_STYLES;
  private readonly queryParams = toSignal(this.route.queryParamMap);

  readonly tab = computed<BackofficeTab>(() => {
    const t = this.queryParams()?.get('tab');
    if (t === 'evento' || t === 'regole' || t === 'dev') return t;
    return 'regia';
  });

  readonly regiaStep = computed<RegiaStep>(() => {
    const s = this.queryParams()?.get('step');
    if (s === 'rounds' || s === 'results' || s === 'top8') return s;
    return 'checkin';
  });

  readonly checkinFilter = signal<CheckinFilter>('all');
  readonly masterEditMatch = signal<MatchDoc | null>(null);
  readonly statusMsg = signal<string | null>(null);
  readonly errorMsg = signal<string | null>(null);
  readonly presets = THEME_PRESETS;

  readonly syncPreview = signal<ScryfallSyncDiffPreview | null>(null);
  readonly customCardResults = signal<ScryfallCardSummary[]>([]);
  readonly swapSource = signal<{ match: MatchDoc; uid: string; nickname: string } | null>(null);

  customTimerMinutes = 75;
  walkInNickname = '';
  walkInCommander = '';
  announcementText = '';
  announcementPriority: 'info' | 'alert' = 'info';

  customCardQuery = '';
  customCardReason = '';

  testVisualStyle: VisualStyleId = 'club_sport';
  testAccentHex = '#0F4C75';
  testAccentName = 'Oceano Club';

  flagsDraft = {
    annualChampionshipEnabled: false,
    limitedSectionEnabled: true,
    multiVenueDirectoryEnabled: false,
  };

  scoringDraft: ScoringConfigDoc = structuredClone(DEFAULT_SCORING_CONFIG);
  rulesDraft: CommanderRulesConfigDoc = structuredClone(this.config.rulesConfig());
  eventDraft!: EventDoc;

  venueDraft: VenueDoc = {
    id: '',
    name: '',
    slug: '',
    type: 'partner_store',
    country: 'IT',
    city: '',
    district: '',
    address: '',
    mapsUrl: '',
    masterUids: [],
    active: true,
  };

  readonly manageableEvents = computed(() =>
    this.eventsStore.events().filter((e) => this.auth.canManageVenue(e.venueId)),
  );

  readonly filteredRegistrations = computed(() => {
    const f = this.checkinFilter();
    const list = this.eventsStore.registrations();
    if (f === 'present') return list.filter((r) => r.status === 'checked_in');
    if (f === 'pending') return list.filter((r) => r.status !== 'checked_in' && r.status !== 'dropped');
    return list;
  });

  readonly currentPhaseMatches = computed(() => {
    const ev = this.eventsStore.activeEvent();
    const all = this.eventsStore.matches();
    if (!ev) return [];
    if (ev.status === 'top8_active') {
      return all.filter((m) => m.phase.startsWith('top8_'));
    }
    return all.filter((m) => m.roundNumber === ev.currentRoundNumber && m.phase !== 'draft_seating');
  });

  readonly pendingProposalMatches = computed(() =>
    this.currentPhaseMatches().filter((m) => m.status === 'reported_pending' && m.reportedProposal),
  );

  readonly pendingResultsCount = computed(
    () => this.currentPhaseMatches().filter((m) => m.status !== 'confirmed').length,
  );

  constructor() {
    this.prepareNewEventDraft();

    effect(() => {
      const evId = this.queryParams()?.get('event');
      if (evId && evId !== this.eventsStore.selectedEventId()) {
        this.eventsStore.selectEvent(evId);
      }
    });

    effect(() => {
      const appCfg = this.config.appConfig();
      this.flagsDraft = {
        annualChampionshipEnabled: appCfg.annualChampionshipEnabled,
        limitedSectionEnabled: appCfg.limitedSectionEnabled,
        multiVenueDirectoryEnabled: appCfg.multiVenueDirectoryEnabled,
      };
    });

    effect(() => {
      const theme = this.config.themeConfig();
      this.testAccentHex = theme.accentColorHex;
      this.testAccentName = theme.accentPresetName;
      this.testVisualStyle =
        theme.visualStyle ?? (theme.defaultMode === 'dark' ? 'pub_dark' : 'club_sport');
    });

    effect(() => {
      this.scoringDraft = structuredClone(this.config.scoringConfig());
    });

    effect(() => {
      this.rulesDraft = structuredClone(this.config.rulesConfig());
    });

    effect(() => {
      const active = this.eventsStore.activeEvent();
      if (active) {
        this.eventDraft = structuredClone(active);
      }
    });
  }

  setTab(t: BackofficeTab): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab: t === 'regia' ? null : t },
      queryParamsHandling: 'merge',
    });
  }

  setRegiaStep(step: RegiaStep): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { step: step === 'checkin' ? null : step },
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

  proposalSummary(m: MatchDoc): string {
    const prop = m.reportedProposal;
    if (!prop) return '';
    if (prop.outcomeType === 'draw') return 'Pareggio (1 pt a tutti)';
    const winner = m.players.find((p) => p.uid === prop.winnerUid)?.nickname ?? 'Giocatore';
    return `Vince ${winner}`;
  }

  async runAction(fn: () => Promise<unknown>, successMessage?: string): Promise<void> {
    this.errorMsg.set(null);
    try {
      await fn();
      if (successMessage) this.statusMsg.set(successMessage);
    } catch (err: unknown) {
      this.errorMsg.set(err instanceof Error ? err.message : String(err));
    }
  }

  async generateNextRound(ev: EventDoc): Promise<void> {
    this.errorMsg.set(null);
    try {
      const warn = await this.eventsStore.generateNextCommanderRound(ev);
      this.statusMsg.set(
        warn
          ? `Turno ${ev.currentRoundNumber + 1} generato con nota: ${warn}`
          : `Turno ${ev.currentRoundNumber + 1} generato.`,
      );
      this.setRegiaStep('results');
    } catch (err: unknown) {
      this.errorMsg.set(err instanceof Error ? err.message : String(err));
    }
  }

  async handleSwapClick(
    eventId: string,
    match: MatchDoc,
    uid: string,
    nickname: string,
  ): Promise<void> {
    const first = this.swapSource();
    if (!first) {
      this.swapSource.set({ match, uid, nickname });
      return;
    }
    this.swapSource.set(null);
    if (first.match.id === match.id) return;
    await this.runAction(
      () => this.eventsStore.swapPlayersBetweenMatches(eventId, first.match, first.uid, match, uid),
      `Scambiati ${first.nickname} <-> ${nickname}.`,
    );
  }

  async onMasterResultSubmitted(
    ev: EventDoc,
    payload: { match: MatchDoc; outcome: MatchOutcome },
  ): Promise<void> {
    await this.runAction(
      () => this.eventsStore.confirmOrOverrideMatchResult(ev, payload.match, payload.outcome, true),
      'Risultato salvato e classifica aggiornata.',
    );
  }

  async addWalkIn(ev: EventDoc): Promise<void> {
    const nick = this.walkInNickname;
    const cmd = this.walkInCommander;
    this.walkInNickname = '';
    this.walkInCommander = '';
    await this.runAction(
      () => this.eventsStore.addWalkInPlayer(ev, nick, cmd),
      `Walk-in "${nick}" aggiunto con check-in presente.`,
    );
  }

  async exportCompanionList(): Promise<void> {
    const lines = this.eventsStore.registrations().map(
      (r) =>
        `${r.nickname};${r.status};${r.commander?.name ?? ''};${r.wizardsCompanionId ?? ''}`,
    );
    const csv = ['Nickname;Stato;Comandante;EventLink', ...lines].join('\n');
    try {
      await navigator.clipboard.writeText(csv);
      this.statusMsg.set('Lista iscritti + Wizards Companion copiata negli appunti.');
    } catch {
      this.statusMsg.set('Export generato.');
    }
  }

  async finalizeEvent(ev: EventDoc): Promise<void> {
    await this.runAction(async () => {
      const count = await this.eventsStore.finalizeEventAndWriteChampionshipLedger(ev);
      this.statusMsg.set(
        `Evento chiuso. ${count > 0 ? `Salvati ${count} record nel ledger Campionato.` : 'Classifica finale salvata.'}`,
      );
    });
  }

  prepareNewEventDraft(): void {
    const id = `evt-${Date.now()}`;
    const defaultVenue = this.venuesUsers.venues()[0];
    this.eventDraft = {
      id,
      title: 'Nuovo Evento Pescecane',
      slug: id,
      seasonId: this.config.appConfig().activeSeasonId || 'season-2027',
      venueId: defaultVenue?.id ?? 'pescecane-hq',
      locationMeta: {
        country: defaultVenue?.country ?? 'IT',
        city: defaultVenue?.city ?? 'Milano',
        district: defaultVenue?.district ?? 'Centro',
        venueName: defaultVenue?.name ?? 'Pescecane HQ',
        address: defaultVenue?.address ?? '',
        mapsUrl: defaultVenue?.mapsUrl ?? '',
      },
      formatCategory: 'commander',
      limitedSubformat: 'booster_draft',
      limitedStructure: 'swiss_bo3',
      tier: 'weekly',
      status: 'registration_open',
      scheduledAt: Timestamp.now(),
      maxCapacity: 24,
      countsForChampionship: true,
      hasTop8Draft: false,
      top8DraftSubformat: 'booster_draft',
      proxyPolicy: 'free_color_print',
      plannedSwissRounds: 3,
      currentRoundNumber: 0,
      scoringSnapshot: this.config.scoringConfig().commanderTournament,
      timer: {
        status: 'idle',
        durationSeconds: 75 * 60,
        remainingSecondsAtPause: 75 * 60,
        targetEndAt: null,
        updatedBy: this.auth.firebaseUser()?.uid ?? 'master',
      },
      hubInfo: {
        scheduleMarkdown: '21:00 Check-in\n21:15 Start Turno 1',
        foodDrinksMarkdown: '',
        musicUrl: '',
        musicLabel: 'Playlist Sala',
        prizesMarkdown: '',
        venueNotesMarkdown: 'Nessun pagamento in app: gestione dal vivo al banco.',
      },
      registeredCount: 0,
      waitlistedCount: 0,
      checkedInCount: 0,
      createdBy: this.auth.firebaseUser()?.uid ?? 'master',
    };
  }

  async saveEventDraft(): Promise<void> {
    const venue = this.venuesUsers.venues().find((v) => v.id === this.eventDraft.venueId);
    if (venue) {
      this.eventDraft.locationMeta = {
        country: venue.country,
        city: venue.city,
        district: venue.district,
        venueName: venue.name,
        address: venue.address,
        mapsUrl: venue.mapsUrl,
      };
    }
    await this.runAction(
      async () => {
        await this.eventsStore.createOrUpdateEvent(this.eventDraft);
        this.eventsStore.selectEvent(this.eventDraft.id);
      },
      `Evento "${this.eventDraft.title}" salvato.`,
    );
  }

  async sendAnnouncement(): Promise<void> {
    const ev = this.eventsStore.activeEvent();
    if (!ev) return;
    const text = this.announcementText;
    this.announcementText = '';
    await this.runAction(
      () => this.eventsStore.postAnnouncement(ev.id, text, this.announcementPriority, true),
      'Avviso live pubblicato.',
    );
  }

  async previewScryfall(): Promise<void> {
    await this.runAction(async () => {
      const diff = await this.banlist.previewScryfallSync();
      this.syncPreview.set(diff);
      this.statusMsg.set('Anteprima diff Scryfall pronta.');
    });
  }

  async applyScryfall(): Promise<void> {
    const diff = this.syncPreview();
    if (!diff) return;
    await this.runAction(async () => {
      await this.banlist.applyScryfallSync(diff, this.auth.firebaseUser()?.uid ?? 'master');
      this.syncPreview.set(null);
    }, 'Banlist & Game Changers sincronizzati.');
  }

  async searchCustomCard(): Promise<void> {
    const res = await this.scryfall.searchAnyCards(this.customCardQuery);
    this.customCardResults.set(res);
  }

  async addCustomBan(
    card: ScryfallCardSummary,
    status: Extract<BanCardStatus, 'banned_pescecane' | 'unbanned_pescecane'>,
  ): Promise<void> {
    await this.runAction(
      () =>
        this.banlist.upsertCustomOverride(
          card,
          status,
          this.customCardReason,
          this.auth.firebaseUser()?.uid ?? 'master',
        ),
      `${card.name} salvata come ${status}.`,
    );
  }

  async saveRulesDraft(): Promise<void> {
    await this.runAction(
      () => this.config.saveRulesConfig(this.rulesDraft, this.auth.firebaseUser()?.uid ?? 'master'),
      'Regolamento dinamico aggiornato.',
    );
  }

  async runSeedBootstrap(): Promise<void> {
    await this.runAction(async () => {
      const msg = await this.seeder.bootstrapFirestoreSeed(
        this.auth.firebaseUser()?.uid ?? 'supermaster',
      );
      this.statusMsg.set(msg);
    });
  }

  async seedDevPlayers(eventId: string): Promise<void> {
    const msg = await this.seeder.seedDevTestPlayers(eventId, 17);
    this.statusMsg.set(msg);
  }

  async resetDevEvent(eventId: string): Promise<void> {
    const msg = await this.seeder.resetDevEventProgress(eventId);
    this.statusMsg.set(msg);
  }

  async toggleFlag(
    key: 'annualChampionshipEnabled' | 'limitedSectionEnabled' | 'multiVenueDirectoryEnabled',
  ): Promise<void> {
    this.flagsDraft[key] = !this.flagsDraft[key];
    await this.runAction(
      () =>
        this.config.saveAppConfig(this.flagsDraft, this.auth.firebaseUser()?.uid ?? 'supermaster'),
      'Impostazione aggiornata su Firestore.',
    );
  }

  selectStylePreview(styleId: VisualStyleId, defaultHex: string): void {
    this.testVisualStyle = styleId;
    this.testAccentHex = defaultHex;
    this.config.setLocalPreviewStyle(styleId, defaultHex);
  }

  applyThemePreview(hex: string, name: string): void {
    this.testAccentHex = hex;
    this.testAccentName = name;
    this.config.setLocalPreviewStyle(this.testVisualStyle, hex);
  }

  async saveGlobalTheme(): Promise<void> {
    await this.runAction(
      () =>
        this.config.saveThemeConfig(
          this.testAccentHex,
          this.testAccentName,
          this.testVisualStyle,
          this.auth.firebaseUser()?.uid ?? 'supermaster',
        ),
      `Stile "${this.testVisualStyle}" salvato globalmente per tutti.`,
    );
  }

  async saveScoring(): Promise<void> {
    await this.runAction(
      () =>
        this.config.saveScoringConfig(
          this.scoringDraft,
          this.auth.firebaseUser()?.uid ?? 'supermaster',
        ),
      'Formula punteggi e moltiplicatori salvati.',
    );
  }

  async saveNewVenue(): Promise<void> {
    const slug = this.venueDraft.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (!slug) return;
    await this.runAction(async () => {
      await this.venuesUsers.saveVenue({ ...this.venueDraft, id: slug, slug });
      this.venueDraft.name = '';
      this.venueDraft.city = '';
      this.venueDraft.district = '';
      this.venueDraft.address = '';
    }, 'Sede salvata.');
  }

  async changeUserRole(
    uid: string,
    role: UserRole,
    isGlobalMaster: boolean,
    managedVenueIds: string[],
  ): Promise<void> {
    await this.runAction(
      () => this.venuesUsers.updateUserRole(uid, role, isGlobalMaster, managedVenueIds),
      'Ruolo utente aggiornato.',
    );
  }

  async hardRefreshApp(): Promise<void> {
    await forceHardRefreshPwa();
  }
}
