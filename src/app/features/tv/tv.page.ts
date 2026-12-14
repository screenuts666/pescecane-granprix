import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonToolbar,
} from '@ionic/angular';
import { ConfigStore } from '../../core/services/config.store';
import { EventsStore } from '../../core/services/events.store';
import { TimerSoundService } from '../../core/services/timer-sound.service';
import { BackButtonComponent } from '../../shared/back-button.component';
import { BrandMarkComponent } from '../../shared/brand-mark.component';

@Component({
  selector: 'app-tv-page',
  standalone: true,
  imports: [
    CommonModule,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonButton,
    IonIcon,
    IonContent,
    BackButtonComponent,
    BrandMarkComponent,
  ],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <app-back-button />
        </ion-buttons>
        <div class="tv-brand-slot">
          <app-brand-mark [size]="26" />
          <div class="tv-brand-title">
            <span class="pg-mono tv-kicker">TV SALA LIVE</span>
            <strong class="pg-display">{{ event()?.title ?? 'PESCECANE GRAND PRIX' }}</strong>
          </div>
        </div>
        <ion-buttons slot="end">
          <ion-button (click)="timerSound.toggleMute()" [attr.aria-label]="timerSound.muted() ? 'Attiva audio gong' : 'Silenzia audio gong'">
            <ion-icon slot="start" [name]="timerSound.muted() ? 'volume-mute-outline' : 'volume-high-outline'" />
            {{ timerSound.muted() ? 'MUTO' : 'GONG ON' }}
          </ion-button>
          <ion-button (click)="config.toggleLocalThemeMode()">
            <ion-icon slot="start" name="contrast-outline" />
            {{ config.activeMode() === 'dark' ? 'Acciaio' : 'Abisso' }}
          </ion-button>
          <ion-button (click)="toggleFullscreen()">
            <ion-icon slot="start" name="expand-outline" />
            {{ isFullscreen() ? 'Esci' : 'Schermo Intero' }}
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <div class="tv-shell">
        @if (event(); as ev) {
          <section class="pg-card pg-card-accent tv-timer-hero" [class.tv-expired]="eventsStore.isTimerExpired()">
            <div class="tv-hero-left">
              <div class="pg-plaque-box" style="margin-bottom: 10px">
                <div class="pg-row" style="gap: 8px; flex-wrap: wrap">
                  <strong class="pg-display" style="font-size: 13px; letter-spacing: 0.08em">
                    PESCECANE GRAND PRIX
                  </strong>
                  <span style="font-size: 11px; font-weight: 700; text-transform: uppercase">
                    · {{ phaseLabel() }}
                  </span>
                </div>
                <div class="pg-year-fraction" aria-label="20/26">
                  <span>20</span>
                  <span>26</span>
                </div>
              </div>
              <h1 class="pg-poster-title tv-event-title">{{ ev.title }}</h1>
              <div class="tv-meta-row pg-mono">
                <span>ISCRITTI: {{ activePlayersCount() }}</span>
                <span>TURNO: {{ ev.currentRoundNumber || 0 }} / {{ ev.plannedSwissRounds }}</span>
                <span>STATO: {{ statusLabel() }}</span>
              </div>
            </div>

            <div class="tv-hero-clock">
              <div class="pg-mono tv-clock-caption">
                @if (eventsStore.isTimerExpired()) {
                  TEMPO SCADUTO — ULTIMO GIRO AL TAVOLO
                } @else if (ev.timer.status === 'running') {
                  TIMER TURNO IN CORSO
                } @else if (ev.timer.status === 'paused') {
                  TIMER IN PAUSA
                } @else {
                  TIMER IN ATTESA AVVIO
                }
              </div>
              <div class="tv-clock-digits pg-mono">{{ eventsStore.timerFormatted() }}</div>
            </div>
          </section>

          @if (topAnnouncements().length > 0) {
            <section class="tv-announcements">
              @for (ann of topAnnouncements(); track ann.id) {
                <div class="pg-card tv-ann-item" [class.tv-ann-alert]="ann.priority === 'alert'">
                  <span class="pg-badge pg-badge-accent">{{ ann.priority === 'alert' ? 'AVVISO' : 'REGIA' }}</span>
                  <span class="tv-ann-text">{{ ann.message }}</span>
                  <span class="pg-mono tv-ann-author">— {{ ann.authorName }}</span>
                </div>
              }
            </section>
          }

          <div class="tv-grid">
            <section class="pg-card tv-tables-panel">
              <div class="tv-panel-head">
                <h2 class="pg-display">TAVOLI TURNO {{ ev.currentRoundNumber || 1 }}</h2>
                <span class="pg-badge">{{ currentRoundMatches().length }} TAVOLI</span>
              </div>

              @if (currentRoundMatches().length === 0) {
                <div class="tv-empty pg-mono">
                  Nessun tavolo generato per il turno attuale. In attesa della Regia.
                </div>
              } @else {
                <div class="tv-tables-grid">
                  @for (m of currentRoundMatches(); track m.id) {
                    <article class="tv-table-card" [class.tv-table-confirmed]="m.status === 'confirmed'">
                      <div class="tv-table-top">
                        <span class="pg-mono tv-table-num">
                          {{ m.bracketSlot ? m.bracketSlot : 'TAVOLO ' + m.tableNumber }}
                        </span>
                        <span class="pg-badge" [class.pg-badge-accent]="m.status === 'reported_pending'">
                          {{ m.status === 'confirmed' ? 'CHIUSO' : m.status === 'reported_pending' ? 'DA CONFERMARE' : 'IN CORSO' }}
                        </span>
                      </div>
                      <ul class="tv-players-list">
                        @for (p of m.players; track p.uid) {
                          <li [class.tv-winner]="m.confirmedResult?.winnerUid === p.uid">
                            <span class="tv-player-name">{{ p.nickname }}</span>
                            @if (p.commanderName) {
                              <span class="tv-commander-sub">{{ p.commanderName }}</span>
                            }
                          </li>
                        }
                      </ul>
                      @if (m.confirmedResult; as res) {
                        <div class="tv-result-foot pg-mono">
                          @if (res.outcomeType === 'draw') {
                            PAREGGIO
                          } @else {
                            VINCITORE: {{ winnerName(m.players, res.winnerUid) }}
                          }
                        </div>
                      }
                    </article>
                  }
                </div>
              }
            </section>

            <section class="pg-card tv-standings-panel">
              <div class="tv-panel-head">
                <h2 class="pg-display">{{ ev.hasTop8Draft ? 'CORSA TOP 8 DRAFT' : 'CLASSIFICA LIVE' }}</h2>
                <span class="pg-badge pg-badge-accent">LIVE</span>
              </div>

              @if (standings().length === 0) {
                <div class="tv-empty pg-mono">Classifica disponibile al termine del Turno 1.</div>
              } @else {
                <div class="tv-standings-list">
                  @for (row of standings().slice(0, 12); track row.uid) {
                    <div class="tv-rank-row" [class.tv-top8-cut]="ev.hasTop8Draft && row.rank <= 8">
                      <span class="pg-mono tv-rank-pos">#{{ row.rank }}</span>
                      <div class="tv-rank-player">
                        <strong>{{ row.registration.nickname }}</strong>
                        @if (row.registration.commander?.name) {
                          <span class="tv-rank-cmd">{{ row.registration.commander?.name }}</span>
                        }
                      </div>
                      <span class="pg-mono tv-rank-pts">{{ row.stats.points }} PT</span>
                      <span class="pg-mono tv-rank-omw">{{ (row.stats.omwPercent * 100) | number: '1.0-0' }}%</span>
                    </div>
                  }
                </div>
              }
            </section>
          </div>
        } @else {
          <div class="pg-card tv-empty pg-mono">Nessun evento attivo configurato.</div>
        }
      </div>
    </ion-content>
  `,
  styles: [
    `
      .tv-brand-slot {
        display: flex;
        align-items: center;
        gap: 10px;
        padding-left: 8px;
      }
      .tv-brand-title {
        display: flex;
        flex-direction: column;
        line-height: 1.05;
      }
      .tv-kicker {
        font-size: 0.65rem;
        letter-spacing: 0.14em;
        color: var(--pg-brass);
        font-weight: 700;
      }
      .tv-shell {
        max-width: 1480px;
        margin: 0 auto;
        padding: 16px;
        display: flex;
        flex-direction: column;
        gap: 16px;
      }
      .tv-timer-hero {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        align-items: center;
        gap: 20px;
        padding: 20px 24px;
      }
      .tv-timer-hero.tv-expired {
        border-color: var(--pg-danger);
        background: rgba(185, 28, 28, 0.14);
      }
      .tv-plaque-row {
        display: flex;
        align-items: center;
        gap: 14px;
      }
      .tv-phase-label {
        font-size: 0.78rem;
        letter-spacing: 0.12em;
        color: var(--pg-brass);
        font-weight: 700;
      }
      .tv-event-title {
        margin: 2px 0 0;
        font-size: clamp(1.35rem, 2.8vw, 2.2rem);
      }
      .tv-meta-row {
        display: flex;
        flex-wrap: wrap;
        gap: 14px;
        margin-top: 10px;
        font-size: 0.85rem;
        font-weight: 700;
        color: var(--pg-text-muted);
      }
      .tv-hero-clock {
        text-align: right;
        margin-left: auto;
      }
      .tv-clock-caption {
        font-size: 0.78rem;
        font-weight: 700;
        letter-spacing: 0.1em;
        color: var(--pg-brass);
      }
      .tv-expired .tv-clock-caption,
      .tv-expired .tv-clock-digits {
        color: var(--pg-danger);
      }
      .tv-clock-digits {
        font-size: clamp(3.2rem, 8vw, 6.2rem);
        font-weight: 700;
        line-height: 0.95;
        letter-spacing: 0.04em;
      }
      .tv-announcements {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .tv-ann-item {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 10px;
        padding: 10px 14px;
      }
      .tv-ann-alert {
        border-color: var(--pg-danger);
      }
      .tv-ann-text {
        font-weight: 600;
        flex: 1;
      }
      .tv-ann-author {
        font-size: 0.78rem;
        color: var(--pg-text-muted);
      }
      .tv-grid {
        display: grid;
        grid-template-columns: 1.55fr 1fr;
        gap: 16px;
        align-items: start;
      }
      @media (max-width: 960px) {
        .tv-grid {
          grid-template-columns: 1fr;
        }
        .tv-hero-clock {
          text-align: left;
          margin-left: 0;
        }
      }
      .tv-tables-panel,
      .tv-standings-panel {
        padding: 16px;
      }
      .tv-panel-head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 12px;
        padding-bottom: 8px;
        border-bottom: 2px solid var(--pg-border);
      }
      .tv-panel-head h2 {
        margin: 0;
        font-size: 1.05rem;
        letter-spacing: 0.04em;
      }
      .tv-tables-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
        gap: 12px;
      }
      .tv-table-card {
        border: 2px solid var(--pg-border);
        background: var(--pg-surface-elevated);
        padding: 10px 12px;
        box-shadow: 3px 3px 0 var(--pg-shadow-color);
      }
      .tv-table-confirmed {
        opacity: 0.88;
      }
      .tv-table-top {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 8px;
      }
      .tv-table-num {
        font-weight: 700;
        font-size: 0.9rem;
      }
      .tv-players-list {
        list-style: none;
        padding: 0;
        margin: 0;
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .tv-players-list li {
        display: flex;
        flex-direction: column;
        padding: 4px 6px;
        border-left: 3px solid var(--pg-border);
      }
      .tv-players-list li.tv-winner {
        border-left-color: var(--pg-brass);
        background: rgba(200, 150, 42, 0.14);
      }
      .tv-player-name {
        font-weight: 700;
        font-size: 0.95rem;
      }
      .tv-commander-sub {
        font-size: 0.74rem;
        color: var(--pg-text-muted);
      }
      .tv-result-foot {
        margin-top: 8px;
        padding-top: 6px;
        border-top: 1px solid var(--pg-border);
        font-size: 0.75rem;
        font-weight: 700;
        color: var(--pg-brass);
      }
      .tv-standings-list {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .tv-rank-row {
        display: grid;
        grid-template-columns: 44px 1fr auto auto;
        align-items: center;
        gap: 8px;
        padding: 8px 10px;
        border: 2px solid var(--pg-border);
        background: var(--pg-surface-elevated);
      }
      .tv-rank-row.tv-top8-cut {
        border-left: 5px solid var(--pg-brass);
      }
      .tv-rank-pos {
        font-weight: 700;
        font-size: 0.95rem;
      }
      .tv-rank-player {
        display: flex;
        flex-direction: column;
        min-width: 0;
      }
      .tv-rank-player strong {
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .tv-rank-cmd {
        font-size: 0.74rem;
        color: var(--pg-text-muted);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .tv-rank-pts {
        font-weight: 700;
        font-size: 0.92rem;
      }
      .tv-rank-omw {
        font-size: 0.78rem;
        color: var(--pg-text-muted);
      }
      .tv-empty {
        padding: 20px;
        text-align: center;
        color: var(--pg-text-muted);
      }
    `,
  ],
})
export class TvPage {
  readonly eventsStore = inject(EventsStore);
  readonly config = inject(ConfigStore);
  readonly timerSound = inject(TimerSoundService);

  readonly isFullscreen = signal<boolean>(false);
  readonly event = this.eventsStore.activeEvent;

  readonly activePlayersCount = computed(
    () => this.eventsStore.registrations().filter((r) => r.status !== 'waitlisted' && r.status !== 'dropped').length,
  );

  readonly standings = computed(() => this.eventsStore.standings().ranked);

  readonly topAnnouncements = computed(() => {
    const all = this.eventsStore.announcements();
    const pinned = all.filter((a) => a.pinned);
    return (pinned.length > 0 ? pinned : all).slice(0, 3);
  });

  readonly currentRoundMatches = computed(() => {
    const ev = this.event();
    if (!ev) return [];
    const roundNum = ev.currentRoundNumber || 1;
    const ms = this.eventsStore.matches();
    const filtered = ms.filter((m) => m.roundNumber === roundNum);
    return (filtered.length > 0 ? filtered : ms)
      .slice()
      .sort((a, b) => a.tableNumber - b.tableNumber);
  });

  readonly phaseLabel = computed(() => {
    const ev = this.event();
    if (!ev) return 'GRAND PRIX';
    if (ev.status === 'top8_active') {
      return 'FASE TOP 8 DRAFT';
    }
    return ev.formatCategory === 'limited' ? 'LIMITED DRAFT' : 'COMMANDER BRACKET 2';
  });

  readonly statusLabel = computed(() => {
    const st = this.event()?.status;
    switch (st) {
      case 'swiss_active':
        return 'SVIZZERA LIVE';
      case 'top8_active':
        return 'TOP 8 DRAFT';
      case 'check_in':
        return 'CHECK-IN';
      case 'completed':
        return 'CONCLUSO';
      case 'registration_open':
        return 'ISCRIZIONI APERTE';
      default:
        return st ?? 'BOZZA';
    }
  });

  winnerName(players: { uid: string; nickname: string }[], winnerUid?: string | null): string {
    if (!winnerUid) return '-';
    return players.find((p) => p.uid === winnerUid)?.nickname ?? winnerUid;
  }

  async toggleFullscreen(): Promise<void> {
    if (typeof document === 'undefined') return;
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen().catch(() => undefined);
      this.isFullscreen.set(true);
    } else {
      await document.exitFullscreen().catch(() => undefined);
      this.isFullscreen.set(false);
    }
  }
}
