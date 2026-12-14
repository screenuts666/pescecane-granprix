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
  ScoringConfigDoc,
  UserRole,
  VenueDoc,
} from '../../core/models/firestore.models';
import { DEFAULT_SCORING_CONFIG, THEME_PRESETS } from '../../core/seeds/initial-seed.data';
import { AuthStore } from '../../core/services/auth.store';
import { BanlistStore, ScryfallSyncDiffPreview } from '../../core/services/banlist.store';
import { ConfigStore } from '../../core/services/config.store';
import { EventsStore } from '../../core/services/events.store';
import { NavigationHistoryService } from '../../core/services/navigation-history.service';
import { ScryfallCardSummary, ScryfallService } from '../../core/services/scryfall.service';
import { SeedBootstrapService } from '../../core/services/seed-bootstrap.service';
import { VenuesUsersService } from '../../core/services/venues-users.service';
import { BackButtonComponent } from '../../shared/back-button.component';
import { BrandMarkComponent } from '../../shared/brand-mark.component';
import { ScrollMemoryDirective } from '../../shared/scroll-memory.directive';

type BackofficeTab = 'regia' | 'evento' | 'regole' | 'dev';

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
    ScrollMemoryDirective,
  ],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <app-back-button [fallback]="navHistory.lastAppUrlBeforeBackoffice()" [alwaysShow]="true" />
        </ion-buttons>
        <ion-title>
          <div class="pg-row">
            <app-brand-mark [size]="20" [showLabel]="false" />
            <span class="pg-display">BACKOFFICE &amp; REGIA</span>
            <span class="pg-badge pg-badge-accent">{{ auth.effectiveRole() }}</span>
          </div>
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
          <button
            type="button"
            class="pg-btn pg-btn-sm pg-btn-ghost"
            (click)="navHistory.exitBackoffice()"
          >
            Torna a {{ navHistory.describeUrl(navHistory.lastAppUrlBeforeBackoffice()) }}
          </button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content appScrollMemory>
      <div class="pg-container pg-stack">
        @if (appEnv.isDevEnv) {
          <div class="pg-card pg-row-between" style="border-color: var(--pg-warning)">
            <div>
              <span class="pg-badge pg-badge-warning">AMBIENTE DEV / SANDBOX</span>
              <span class="pg-muted" style="margin-left: 8px">
                Database isolato (environments/dev) — Nessun impatto su PROD.
              </span>
            </div>
            <span class="pg-mono" style="font-size: 11px">{{ appEnv.hostingUrl }}</span>
          </div>
        } @else {
          <div class="pg-row-between" style="padding: 2px 4px">
            <span class="pg-badge pg-badge-success">AMBIENTE PROD · PULITO</span>
            <span class="pg-mono pg-muted" style="font-size: 11px">environments/prod</span>
          </div>
        }

        @if (statusMsg()) {
          <div class="pg-card-accent pg-row-between">
            <span>{{ statusMsg() }}</span>
            <button class="pg-btn pg-btn-sm pg-btn-ghost" (click)="statusMsg.set(null)">OK</button>
          </div>
        }

        @if (errorMsg()) {
          <div class="pg-card pg-row-between" style="border-color: var(--pg-danger)">
            <span style="color: var(--pg-danger)">{{ errorMsg() }}</span>
            <button class="pg-btn pg-btn-sm pg-btn-ghost" (click)="errorMsg.set(null)">Chiudi</button>
          </div>
        }

        <!-- Backoffice Main Tabs -->
        <div class="pg-seg-bar">
          <button class="pg-seg-btn" [class.active]="tab() === 'regia'" (click)="setTab('regia')">
            Regia Torneo Live
          </button>
          <button class="pg-seg-btn" [class.active]="tab() === 'evento'" (click)="setTab('evento')">
            Setup Evento &amp; Hub
          </button>
          @if (auth.isGlobalMaster()) {
            <button class="pg-seg-btn" [class.active]="tab() === 'regole'" (click)="setTab('regole')">
              Regole &amp; Banlist
            </button>
          }
          @if (auth.isSupermaster()) {
            <button class="pg-seg-btn" [class.active]="tab() === 'dev'" (click)="setTab('dev')">
              Dev Console &amp; Theme Lab
            </button>
          }
        </div>

        <!-- ==================== TAB 1: REGIA TORNEO LIVE ==================== -->
        @if (tab() === 'regia') {
          <div class="pg-card pg-stack">
            <div class="pg-row-between" style="flex-wrap: wrap">
              <div class="pg-field" style="min-width: 260px; flex: 1">
                <label class="pg-label">Evento Selezionato</label>
                <select
                  class="pg-select"
                  [ngModel]="eventsStore.activeEvent()?.id ?? ''"
                  (ngModelChange)="selectEventWithUrl($event)"
                >
                  @for (ev of manageableEvents(); track ev.id) {
                    <option [value]="ev.id">
                      {{ ev.title }} [{{ ev.formatCategory.toUpperCase() }} · {{ ev.tier }}]
                    </option>
                  }
                </select>
              </div>

              @if (eventsStore.activeEvent(); as ev) {
                <div class="pg-row" style="flex-wrap: wrap">
                  <span class="pg-badge">{{ ev.status }}</span>
                  <span class="pg-badge pg-mono">
                    Check-in: {{ ev.checkedInCount }} / {{ ev.registeredCount }}
                  </span>
                  <span class="pg-badge pg-mono">Turno: {{ ev.currentRoundNumber }}</span>
                </div>
              }
            </div>
          </div>

          @if (eventsStore.activeEvent(); as ev) {
            <!-- Timer Console & Pairing Actions -->
            <div class="pg-grid-2">
              <div class="pg-card pg-card-accent pg-stack">
                <div class="pg-row-between">
                  <span class="pg-label">Timer Sincronizzato</span>
                  <span class="pg-badge">{{ ev.timer.status }}</span>
                </div>
                <div class="pg-mono" style="font-size: 40px; font-weight: 700; line-height: 1">
                  {{ eventsStore.timerFormatted() }}
                </div>
                @if (eventsStore.isTimerExpired()) {
                  <div class="pg-alert-expired">00:00 — TEMPO SCADUTO · FINISCE IL TURNO ATTIVO</div>
                }
                <div class="pg-row" style="flex-wrap: wrap">
                  <button
                    class="pg-btn pg-btn-accent pg-btn-sm"
                    (click)="runAction(() => eventsStore.controlTimer(ev!, 'start'))"
                  >
                    <ion-icon name="play-outline" /> Start
                  </button>
                  <button
                    class="pg-btn pg-btn-sm"
                    (click)="runAction(() => eventsStore.controlTimer(ev!, 'pause'))"
                  >
                    <ion-icon name="pause-outline" /> Pausa
                  </button>
                  <button
                    class="pg-btn pg-btn-sm"
                    (click)="runAction(() => eventsStore.controlTimer(ev!, 'add5'))"
                  >
                    +5m
                  </button>
                  <button
                    class="pg-btn pg-btn-sm"
                    (click)="runAction(() => eventsStore.controlTimer(ev!, 'sub1'))"
                  >
                    -1m
                  </button>
                  <button
                    class="pg-btn pg-btn-sm pg-btn-ghost"
                    (click)="runAction(() => eventsStore.controlTimer(ev!, 'reset', customTimerMinutes))"
                  >
                    Reset
                  </button>
                  <input
                    class="pg-input"
                    type="number"
                    style="width: 72px; padding: 6px 8px"
                    [(ngModel)]="customTimerMinutes"
                    placeholder="min"
                  />
                  <a class="pg-btn pg-btn-sm pg-btn-brass" routerLink="/tv">
                    <ion-icon name="tv-outline" /> Apri TV Sala
                  </a>
                </div>
              </div>

              <div class="pg-card pg-stack">
                <span class="pg-label">Comandi Fasi Torneo</span>
                <div class="pg-row" style="flex-wrap: wrap">
                  <button
                    class="pg-btn pg-btn-sm"
                    (click)="runAction(() => eventsStore.setEventStatus(ev!.id, 'check_in'))"
                  >
                    Apri Check-in
                  </button>
                  @if (ev.formatCategory === 'commander') {
                    <button
                      class="pg-btn pg-btn-accent pg-btn-sm"
                      (click)="generateNextRound(ev)"
                    >
                      <ion-icon name="shuffle-outline" />
                      Genera Turno {{ ev.currentRoundNumber + 1 }} (4p/3p)
                    </button>
                  } @else {
                    <button
                      class="pg-btn pg-btn-accent pg-btn-sm"
                      (click)="runAction(() => eventsStore.generateLimitedRound(ev!))"
                    >
                      <ion-icon name="shuffle-outline" />
                      Genera Turno Limited {{ ev.currentRoundNumber + 1 }}
                    </button>
                  }
                </div>

                @if (ev.formatCategory === 'commander' && ev.hasTop8Draft) {
                  <div class="pg-divider"></div>
                  <span class="pg-label">Regia Top 8 {{ ev.top8DraftSubformat || 'booster_draft' }}</span>
                  <div class="pg-row" style="flex-wrap: wrap">
                    <button
                      class="pg-btn pg-btn-sm"
                      (click)="runAction(() => eventsStore.startTop8DraftSeating(ev!), 'Seating Top 8 estratto!')"
                    >
                      1. Taglia Top 8 &amp; Seating 1-8
                    </button>
                    <button
                      class="pg-btn pg-btn-accent pg-btn-sm"
                      (click)="runAction(() => eventsStore.startTop8CrossPodBracket(ev!), 'Quarti Cross-Pod generati!')"
                    >
                      2. Genera Quarti (1v5, 3v7, 2v6, 4v8)
                    </button>
                  </div>
                }

                <div class="pg-divider"></div>
                <button
                  class="pg-btn pg-btn-sm pg-btn-ghost"
                  (click)="finalizeEvent(ev)"
                >
                  <ion-icon name="trophy-outline" />
                  Chiudi Evento &amp; Salva Storico Campionato
                </button>
              </div>
            </div>

            <!-- Banco Check-in (Zero Soldi) -->
            <div class="pg-card pg-stack">
              <div class="pg-row-between" style="flex-wrap: wrap">
                <div>
                  <span class="pg-label">Banco Check-in (Zero tracciamento soldi in app)</span>
                  <h3 class="pg-display">Iscritti &amp; Lista d'Attesa ({{ eventsStore.registrations().length }})</h3>
                </div>
                <div class="pg-row" style="flex-wrap: wrap">
                  <button
                    class="pg-btn pg-btn-sm"
                    (click)="runAction(() => eventsStore.setCommanderLockAll(ev!.id, true), 'Comandanti bloccati')"
                  >
                    Blocca Comandanti
                  </button>
                  <button
                    class="pg-btn pg-btn-sm pg-btn-ghost"
                    (click)="exportCompanionList()"
                  >
                    <ion-icon name="copy-outline" /> Copia Lista + EventLink
                  </button>
                </div>
              </div>

              <!-- Walk-in rapido -->
              <div class="pg-row" style="flex-wrap: wrap">
                <input
                  class="pg-input"
                  style="flex: 1; min-width: 180px"
                  type="text"
                  placeholder="Aggiungi Walk-in al banco (Nickname)"
                  [(ngModel)]="walkInNickname"
                />
                <input
                  class="pg-input"
                  style="flex: 1; min-width: 180px"
                  type="text"
                  placeholder="Comandante (opzionale)"
                  [(ngModel)]="walkInCommander"
                />
                <button
                  class="pg-btn pg-btn-accent pg-btn-sm"
                  [disabled]="!walkInNickname.trim()"
                  (click)="addWalkIn(ev)"
                >
                  + Walk-in Presente
                </button>
              </div>

              <div class="pg-table-wrap">
                <table class="pg-table">
                  <thead>
                    <tr>
                      <th>Giocatore</th>
                      <th>Stato</th>
                      <th>Comandante</th>
                      <th>Tie-Break / Badge</th>
                      <th>Azione Banco</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (r of eventsStore.registrations(); track r.uid) {
                      <tr>
                        <td>
                          <strong>{{ r.nickname }}</strong>
                          @if (r.wizardsCompanionId) {
                            <div class="pg-mono" style="font-size: 11px; color: var(--pg-text-muted)">
                              EL: {{ r.wizardsCompanionId }}
                            </div>
                          }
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
                        <td>
                          <span>{{ r.commander?.name || '—' }}</span>
                          @if (r.commanderLegalityWarning) {
                            <div class="pg-badge pg-badge-danger" style="margin-top: 4px">
                              {{ r.commanderLegalityWarning }}
                            </div>
                          }
                        </td>
                        <td>
                          <div class="pg-row" style="gap: 4px; flex-wrap: wrap">
                            <input
                              class="pg-input pg-mono"
                              type="number"
                              style="width: 56px; padding: 3px 6px; font-size: 12px"
                              placeholder="TB#"
                              [ngModel]="r.manualTieBreakRank ?? null"
                              (ngModelChange)="eventsStore.setManualTieBreakRank(ev.id, r.uid, $event)"
                            />
                            <button
                              class="pg-btn pg-btn-sm pg-btn-ghost"
                              (click)="eventsStore.toggleSpecialBadge(ev.id, r.uid, 'MVP Tavolo')"
                            >
                              +MVP
                            </button>
                          </div>
                        </td>
                        <td>
                          <div class="pg-row" style="gap: 6px">
                            @if (r.status !== 'checked_in') {
                              <button
                                class="pg-btn pg-btn-accent pg-btn-sm"
                                (click)="runAction(() => eventsStore.checkInPlayer(ev!.id, r.uid, true))"
                              >
                                Check-in
                              </button>
                            } @else {
                              <button
                                class="pg-btn pg-btn-sm pg-btn-ghost"
                                (click)="runAction(() => eventsStore.checkInPlayer(ev!.id, r.uid, false))"
                              >
                                Annulla
                              </button>
                            }
                            @if (r.status === 'checked_in') {
                              <button
                                class="pg-btn pg-btn-sm pg-btn-danger"
                                (click)="runAction(() => eventsStore.dropFromEvent(ev!.id, r.uid, ev!.currentRoundNumber))"
                              >
                                Drop
                              </button>
                            }
                          </div>
                        </td>
                      </tr>
                    } @empty {
                      <tr>
                        <td colspan="5" class="pg-muted">Nessun iscritto finora.</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>

            <!-- Tavoli Attivi: Conferma Risultati & Scambio Giocatori -->
            <div class="pg-card pg-stack">
              <div class="pg-row-between">
                <div>
                  <span class="pg-label">Risultati &amp; Override Manuale Pod</span>
                  <h3 class="pg-display">Tavoli Turno Corrente &amp; Top 8</h3>
                </div>
                @if (swapSource()) {
                  <span class="pg-badge pg-badge-accent">
                    Selezionato per scambio: {{ swapSource()!.nickname }} (clicca altro giocatore)
                  </span>
                }
              </div>

              <div class="pg-grid-2">
                @for (m of currentPhaseMatches(); track m.id) {
                  <div class="pg-card-raised pg-stack">
                    <div class="pg-row-between">
                      <span class="pg-mono" style="font-weight: 700">
                        {{ m.bracketSlot ? m.bracketSlot : 'TAVOLO ' + m.tableNumber }} (R{{ m.roundNumber }})
                      </span>
                      @if (m.status === 'confirmed') {
                        <span class="pg-badge pg-badge-success">CONFERMATO</span>
                      } @else if (m.status === 'reported_pending') {
                        <span class="pg-badge pg-badge-warning">PROPOSTA DAL TAVOLO</span>
                      } @else {
                        <span class="pg-badge">IN CORSO</span>
                      }
                    </div>

                    <!-- Players in pod (clickable for manual swap) -->
                    <div class="pg-stack" style="gap: 6px">
                      @for (p of m.players; track p.uid) {
                        <div class="pg-row-between" style="padding: 4px 6px; border: 1px solid var(--pg-border)">
                          <div>
                            <strong>{{ p.nickname }}</strong>
                            @if (m.higherSeedUid === p.uid) {
                              <span class="pg-badge pg-badge-accent" style="margin-left: 6px">Play/Draw</span>
                            }
                            @if (p.draftSeat) {
                              <span class="pg-mono pg-muted" style="margin-left: 6px">Seat {{ p.draftSeat }}</span>
                            }
                          </div>
                          <div class="pg-row" style="gap: 4px">
                            @if (m.status !== 'confirmed') {
                              <button
                                class="pg-btn pg-btn-sm pg-btn-ghost"
                                (click)="handleSwapClick(ev.id, m, p.uid, p.nickname)"
                              >
                                <ion-icon name="swap-horizontal-outline" />
                              </button>
                            }
                            <button
                              class="pg-btn pg-btn-sm"
                              [class.pg-btn-accent]="m.reportedProposal?.winnerUid === p.uid || m.confirmedResult?.winnerUid === p.uid"
                              (click)="confirmWinner(ev, m, p.uid)"
                            >
                              Vince
                            </button>
                          </div>
                        </div>
                      }
                    </div>

                    <!-- Proposta del tavolo & Patta -->
                    <div class="pg-row-between" style="flex-wrap: wrap">
                      @if (m.reportedProposal; as prop) {
                        <button
                          class="pg-btn pg-btn-accent pg-btn-sm"
                          (click)="runAction(() => eventsStore.confirmOrOverrideMatchResult(ev!, m, prop!, false), 'Proposta confermata')"
                        >
                          Conferma Proposta ({{ prop.outcomeType === 'draw' ? 'PATTA' : 'VINCITORE' }})
                        </button>
                      }
                      <button
                        class="pg-btn pg-btn-sm pg-btn-ghost"
                        (click)="confirmDraw(ev, m)"
                      >
                        Segna Patta (1pt)
                      </button>
                    </div>
                  </div>
                } @empty {
                  <div class="pg-muted">Nessun tavolo generato ancora per questo evento.</div>
                }
              </div>
            </div>
          }
        }

        <!-- ==================== TAB 2: SETUP EVENTO & HUB ==================== -->
        @if (tab() === 'evento') {
          <div class="pg-grid-2">
            <div class="pg-card pg-stack">
              <div class="pg-row-between">
                <h3 class="pg-display">Crea / Modifica Evento</h3>
                <button class="pg-btn pg-btn-sm" (click)="prepareNewEventDraft()">+ Nuovo Evento</button>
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
                  <label class="pg-label">Capienza Massima (vuoto = illimitata)</label>
                  <input class="pg-input" type="number" [(ngModel)]="eventDraft.maxCapacity" />
                </div>
              </div>

              @if (eventDraft.formatCategory === 'commander') {
                <div class="pg-grid-2">
                  <div class="pg-field">
                    <label class="pg-label">Top 8 Draft Finale</label>
                    <select class="pg-select" [(ngModel)]="eventDraft.hasTop8Draft">
                      <option [ngValue]="true">ATTIVA (Grand Prix)</option>
                      <option [ngValue]="false">DISATTIVATA (Weekly)</option>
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
                  <label class="pg-label">Valido per Campionato Annuale</label>
                  <select class="pg-select" [(ngModel)]="eventDraft.countsForChampionship">
                    <option [ngValue]="true">Sì</option>
                    <option [ngValue]="false">No</option>
                  </select>
                </div>
              </div>

              <div class="pg-field">
                <label class="pg-label">Orari Evento (Hub)</label>
                <textarea class="pg-textarea" rows="3" [(ngModel)]="eventDraft.hubInfo.scheduleMarkdown"></textarea>
              </div>
              <div class="pg-field">
                <label class="pg-label">Cibo &amp; Bevande (Hub)</label>
                <textarea class="pg-textarea" rows="2" [(ngModel)]="eventDraft.hubInfo.foodDrinksMarkdown"></textarea>
              </div>
              <div class="pg-field">
                <label class="pg-label">Link Musica / Playlist</label>
                <input class="pg-input" type="url" [(ngModel)]="eventDraft.hubInfo.musicUrl" />
              </div>
              <div class="pg-field">
                <label class="pg-label">Premi (Hub)</label>
                <textarea class="pg-textarea" rows="2" [(ngModel)]="eventDraft.hubInfo.prizesMarkdown"></textarea>
              </div>

              <button class="pg-btn pg-btn-accent" (click)="saveEventDraft()">
                Salva Evento su Firestore
              </button>
            </div>

            <!-- Comunicazioni Live Master -->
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
                  class="pg-btn pg-btn-accent"
                  [disabled]="!announcementText.trim() || !eventsStore.activeEvent()"
                  (click)="sendAnnouncement()"
                >
                  <ion-icon name="megaphone-outline" /> Pubblica
                </button>
              </div>

              <div class="pg-divider"></div>

              @for (ann of eventsStore.announcements(); track ann.id) {
                <div class="pg-card-raised pg-row-between">
                  <div>
                    <span class="pg-badge" [class.pg-badge-accent]="ann.priority === 'alert'">
                      {{ ann.priority }}
                    </span>
                    <div style="margin-top: 4px">{{ ann.message }}</div>
                  </div>
                  <button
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
            <!-- Sync 1-Click Scryfall & Custom Override -->
            <div class="pg-card pg-card-accent pg-stack">
              <h3 class="pg-display">Sync 1-Click Banlist &amp; Game Changers (Scryfall)</h3>
              <p class="pg-muted">
                Scarica la banlist ufficiale Commander WotC e la lista Game Changers aggiornate
                oggi (preservando eventuali Ban/Unban custom Pescecane) ed evidenzia le novità con badge NEW.
              </p>

              <button
                class="pg-btn pg-btn-accent"
                [disabled]="banlist.syncing()"
                (click)="previewScryfall()"
              >
                <ion-icon name="refresh-outline" />
                <span>{{ banlist.syncing() ? 'Interrogazione Scryfall...' : 'Controlla Aggiornamenti Scryfall' }}</span>
              </button>

              @if (syncPreview(); as diff) {
                <div class="pg-card-raised pg-stack">
                  <div class="pg-row" style="flex-wrap: wrap">
                    <span class="pg-badge pg-badge-accent">Nuove: {{ diff.added.length }}</span>
                    <span class="pg-badge">Aggiornamenti / Seed->Oracle: {{ diff.updatedCount }}</span>
                    <span class="pg-badge pg-badge-danger">Rimosse da WotC: {{ diff.removedUpstream.length }}</span>
                    <span class="pg-badge pg-badge-success">Custom Preservate: {{ diff.preservedCustomCount }}</span>
                  </div>
                  <button
                    class="pg-btn pg-btn-accent"
                    [disabled]="banlist.syncing()"
                    (click)="applyScryfall()"
                  >
                    Applica Sync su Firestore ({{ diff.totalIncoming }} carte)
                  </button>
                </div>
              }

              <div class="pg-divider"></div>
              <h4 class="pg-display">Aggiungi Ban / Unban Custom Pescecane</h4>
              <div class="pg-row">
                <input
                  class="pg-input"
                  type="text"
                  placeholder="Cerca carta su Scryfall..."
                  [(ngModel)]="customCardQuery"
                  (keyup.enter)="searchCustomCard()"
                />
                <button class="pg-btn pg-btn-sm" (click)="searchCustomCard()">Cerca</button>
              </div>
              <input
                class="pg-input"
                type="text"
                placeholder="Motivazione / nota regolamento..."
                [(ngModel)]="customCardReason"
              />
              @for (c of customCardResults(); track c.scryfallId) {
                <div class="pg-card-raised pg-row-between">
                  <div>
                    <strong>{{ c.name }}</strong>
                    <div class="pg-muted" style="font-size: 11px">{{ c.typeLine }}</div>
                  </div>
                  <div class="pg-row" style="gap: 6px">
                    <button class="pg-btn pg-btn-sm pg-btn-danger" (click)="addCustomBan(c, 'banned_pescecane')">
                      Ban Pescecane
                    </button>
                    <button class="pg-btn pg-btn-sm" (click)="addCustomBan(c, 'unbanned_pescecane')">
                      Unban
                    </button>
                  </div>
                </div>
              }
            </div>

            <!-- Editor Regole Bracket 2 -->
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

              <button class="pg-btn pg-btn-accent" (click)="saveRulesDraft()">
                Salva Regolamento Dinamico su Firestore
              </button>
            </div>
          </div>
        }

        <!-- ==================== TAB 4: DEV CONSOLE & THEME LAB ==================== -->
        @if (tab() === 'dev' && auth.isSupermaster()) {
          <div class="pg-grid-2">
            <!-- Bootstrap & Feature Flags -->
            <div class="pg-card pg-card-accent pg-stack">
              <h3 class="pg-display">Dev Console · Seed &amp; Feature Flags</h3>
              <p class="pg-muted">
                Stato Firestore:
                <strong>{{ config.firestoreReachable() ? 'Connesso' : 'Offline / In attesa DB' }}</strong>
                · Fallback seed attivo:
                <strong>{{ config.isUsingFallbackAppConfig() ? 'Sì' : 'No' }}</strong>
              </p>
              <button class="pg-btn pg-btn-accent" (click)="runSeedBootstrap()">
                <ion-icon name="flash-outline" /> Inizializza / Ripristina Seed Base Firestore
              </button>
              <button class="pg-btn pg-btn-sm pg-btn-ghost" (click)="hardRefreshApp()">
                <ion-icon name="refresh-outline" /> Forza Update Cache App (Svuota SW)
              </button>

              @if (appEnv.isDevEnv) {
                @if (eventsStore.activeEvent(); as activeEv) {
                  <div class="pg-card-raised pg-stack" style="border-color: var(--pg-warning)">
                    <span class="pg-label" style="color: var(--pg-warning)">Strumenti Test Sandbox (Solo DEV)</span>
                    <div class="pg-row" style="flex-wrap: wrap">
                      <button
                        class="pg-btn pg-btn-sm"
                        (click)="runAction(() => seedDevPlayers(activeEv!.id))"
                      >
                        + Simula 17 Giocatori (Check-in)
                      </button>
                      <button
                        class="pg-btn pg-btn-sm pg-btn-danger"
                        (click)="runAction(() => resetDevEvent(activeEv!.id))"
                      >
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
                  <div class="pg-muted">Attualmente visibile a tutti: {{ flagsDraft.annualChampionshipEnabled ? 'SÌ' : 'NO (Solo Supermaster)' }}</div>
                </div>
                <button
                  class="pg-btn pg-btn-sm"
                  [class.pg-btn-accent]="flagsDraft.annualChampionshipEnabled"
                  (click)="toggleFlag('annualChampionshipEnabled')"
                >
                  {{ flagsDraft.annualChampionshipEnabled ? 'ACCESO' : 'SPENTO' }}
                </button>
              </div>

              <div class="pg-row-between">
                <div>
                  <strong>Sezione Limited / Draft</strong>
                  <div class="pg-muted">Tab Limited visibile in barra inferiore</div>
                </div>
                <button
                  class="pg-btn pg-btn-sm"
                  [class.pg-btn-accent]="flagsDraft.limitedSectionEnabled"
                  (click)="toggleFlag('limitedSectionEnabled')"
                >
                  {{ flagsDraft.limitedSectionEnabled ? 'ACCESO' : 'SPENTO' }}
                </button>
              </div>

              <div class="pg-row-between">
                <div>
                  <strong>Directory Multi-Negozio / Circuito</strong>
                  <div class="pg-muted">Abilita filtri negozi e sedi partner</div>
                </div>
                <button
                  class="pg-btn pg-btn-sm"
                  [class.pg-btn-accent]="flagsDraft.multiVenueDirectoryEnabled"
                  (click)="toggleFlag('multiVenueDirectoryEnabled')"
                >
                  {{ flagsDraft.multiVenueDirectoryEnabled ? 'ACCESO' : 'SPENTO' }}
                </button>
              </div>
            </div>

            <!-- THEME & ACCENT LAB (Live Board Preview Tester) -->
            <div class="pg-card pg-stack">
              <div class="pg-row-between">
                <h3 class="pg-display">Theme &amp; Accent Lab (Test Live sulla Board)</h3>
                <ion-icon name="color-palette-outline" style="font-size: 20px; color: var(--pg-accent)" />
              </div>
              <p class="pg-muted">
                Seleziona un preset o un HEX personalizzato per testarlo dal vivo su tutta l'app prima di salvarlo per tutti.
              </p>

              <div class="pg-row" style="flex-wrap: wrap">
                @for (p of presets; track p.id) {
                  <button
                    class="pg-btn pg-btn-sm"
                    [style.border-color]="p.hex"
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
                  style="width: 48px; height: 38px; border: 1px solid var(--pg-border); background: none"
                  [ngModel]="testAccentHex"
                  (ngModelChange)="applyThemePreview($event, 'Custom')"
                />
                <input
                  class="pg-input pg-mono"
                  type="text"
                  [(ngModel)]="testAccentHex"
                  (ngModelChange)="applyThemePreview($event, 'Custom')"
                />
                <select
                  class="pg-select"
                  [(ngModel)]="testDefaultMode"
                  (ngModelChange)="applyThemePreview(testAccentHex, testAccentName)"
                >
                  <option value="light">Acciaio Squalo (Chiaro Metallico)</option>
                  <option value="dark">Abisso Marino (Blu Profondo)</option>
                </select>
              </div>

              <!-- Live Test Board Preview -->
              <div class="pg-card-accent pg-stack" style="gap: 8px">
                <div class="pg-row-between">
                  <span class="pg-label">Anteprima Live Board · {{ testAccentName }}</span>
                  <span class="pg-badge pg-badge-accent">TAVOLO 03</span>
                </div>
                <div class="pg-row-between">
                  <span class="pg-mono" style="font-size: 26px; font-weight: 700">42:18</span>
                  <button class="pg-btn pg-btn-accent pg-btn-sm">Segnala Risultato</button>
                </div>
              </div>

              <div class="pg-row">
                <button class="pg-btn pg-btn-accent" style="flex: 1" (click)="saveGlobalTheme()">
                  Salva Accento Globale su Firestore
                </button>
                <button class="pg-btn pg-btn-ghost" (click)="config.clearLocalPreview()">
                  Ripristina
                </button>
              </div>
            </div>
          </div>

          <!-- Plancia Punteggi & Moltiplicatori -->
          <div class="pg-card pg-stack">
            <h3 class="pg-display">Plancia Dev Punteggi, Timer &amp; Moltiplicatori Campionato</h3>
            <div class="pg-grid-3">
              <div class="pg-card-raised pg-stack">
                <span class="pg-label">Torneo Commander</span>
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

              <div class="pg-card-raised pg-stack">
                <span class="pg-label">Campionato Commander (Separato)</span>
                <div class="pg-field">
                  <label class="pg-label">Punti Presenza per Tavolo (anche perdendo)</label>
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

              <div class="pg-card-raised pg-stack">
                <span class="pg-label">Campionato Limited (Separato)</span>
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
            <button class="pg-btn pg-btn-accent" (click)="saveScoring()">
              Salva Configurazione Punteggi su Firestore
            </button>
          </div>

          <!-- Venues & User Roles -->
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
              <button class="pg-btn pg-btn-accent pg-btn-sm" (click)="saveNewVenue()">+ Salva Sede</button>
              @for (v of venuesUsers.venues(); track v.id) {
                <div class="pg-row-between" style="border-top: 1px solid var(--pg-border); padding-top: 6px">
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

  private readonly queryParams = toSignal(this.route.queryParamMap);

  readonly tab = computed<BackofficeTab>(() => {
    const t = this.queryParams()?.get('tab');
    if (t === 'evento' || t === 'regole' || t === 'dev') return t;
    return 'regia';
  });

  setTab(t: BackofficeTab): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab: t === 'regia' ? null : t },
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

  testAccentHex = '#0B3954';
  testAccentName = 'Petrolio Pelagico';
  testDefaultMode: 'dark' | 'light' = 'light';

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

  readonly currentPhaseMatches = computed(() => {
    const ev = this.eventsStore.activeEvent();
    const all = this.eventsStore.matches();
    if (!ev) return [];
    if (ev.status === 'top8_active') {
      return all.filter((m) => m.phase.startsWith('top8_'));
    }
    return all.filter((m) => m.roundNumber === ev.currentRoundNumber && m.phase !== 'draft_seating');
  });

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
      this.testDefaultMode = theme.defaultMode;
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
          : `Turno ${ev.currentRoundNumber + 1} generato (pod 4p/3p anti-rematch).`,
      );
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

  async confirmWinner(ev: EventDoc, m: MatchDoc, winnerUid: string): Promise<void> {
    await this.runAction(
      () =>
        this.eventsStore.confirmOrOverrideMatchResult(
          ev,
          m,
          {
            outcomeType: m.matchType === 'duel_bo3' ? 'bo3_score' : 'winner',
            winnerUid,
            gamesScore: m.matchType === 'duel_bo3' ? { [winnerUid]: 2 } : undefined,
          },
          true,
        ),
      'Risultato confermato.',
    );
  }

  async confirmDraw(ev: EventDoc, m: MatchDoc): Promise<void> {
    await this.runAction(
      () =>
        this.eventsStore.confirmOrOverrideMatchResult(
          ev,
          m,
          { outcomeType: 'draw', winnerUid: null },
          true,
        ),
      'Pareggio registrato.',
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
      this.statusMsg.set('Lista iscritti + Wizards Companion copiata negli appunti (CSV).');
    } catch {
      this.statusMsg.set('Export generato.');
    }
  }

  async finalizeEvent(ev: EventDoc): Promise<void> {
    await this.runAction(async () => {
      const count = await this.eventsStore.finalizeEventAndWriteChampionshipLedger(ev);
      this.statusMsg.set(
        `Evento chiuso. ${count > 0 ? `Salvati ${count} record nel ledger Campionato.` : 'Nessun record Campionato richiesto.'}`,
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
    }, 'Banlist & Game Changers sincronizzati con Scryfall.');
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
      'Feature Flag aggiornato su Firestore.',
    );
  }

  applyThemePreview(hex: string, name: string): void {
    this.testAccentHex = hex;
    this.testAccentName = name;
    this.config.setLocalPreviewTheme(hex, this.testDefaultMode);
  }

  async saveGlobalTheme(): Promise<void> {
    await this.runAction(
      () =>
        this.config.saveThemeConfig(
          this.testAccentHex,
          this.testAccentName,
          this.testDefaultMode,
          this.auth.firebaseUser()?.uid ?? 'supermaster',
        ),
      `Tema e accento "${this.testAccentName}" salvati globalmente.`,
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
