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
          <app-back-button [alwaysShow]="true" />
        </ion-buttons>
        <div class="tv-brand-slot">
          <app-brand-mark [size]="24" [label]="event()?.title ?? 'Maxischermo Sala'" />
        </div>
        <ion-buttons slot="end">
          <ion-button (click)="timerSound.toggleMute()">
            <ion-icon slot="start" [name]="timerSound.muted() ? 'volume-mute-outline' : 'volume-high-outline'" />
            {{ timerSound.muted() ? 'Muto' : 'Audio ON' }}
          </ion-button>
          <ion-button (click)="config.toggleLocalThemeMode()">
            <ion-icon slot="start" name="contrast-outline" />
            {{ config.activeMode() === 'dark' ? 'Chiaro' : 'Sala Scuro' }}
          </ion-button>
          <ion-button (click)="toggleFullscreen()">
            <ion-icon slot="start" name="expand-outline" />
            {{ isFullscreen() ? 'Esci' : 'Schermo intero' }}
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <div class="tv-shell">
        @if (event(); as ev) {
          <section class="pg-hero tv-timer-hero" [class.tv-expired]="eventsStore.isTimerExpired()">
            <div class="tv-hero-left">
              <div class="pg-row" style="gap: 8px; margin-bottom: 6px">
                <span class="pg-badge pg-badge-accent">{{ phaseLabel() }}</span>
                <span class="pg-badge">{{ statusLabel() }}</span>
              </div>
              <h1 class="pg-display tv-event-title">{{ ev.title }}</h1>
              <div class="tv-meta-row pg-muted">
                <span>Iscritti: <strong class="pg-mono">{{ activePlayersCount() }}</strong></span>
                <span>Turno: <strong class="pg-mono">{{ ev.currentRoundNumber || 0 }} / {{ ev.plannedSwissRounds }}</strong></span>
                <span>{{ ev.locationMeta.venueName }}</span>
              </div>
            </div>

            <div class="tv-hero-clock">
              <div class="tv-clock-caption">
                @if (eventsStore.isTimerExpired()) {
                  Tempo scaduto — Ultimo giro al tavolo
                } @else if (ev.timer.status === 'running') {
                  Timer turno in corso
                } @else if (ev.timer.status === 'paused') {
                  Timer in pausa
                } @else {
                  In attesa avvio turno
                }
              </div>
              <div class="tv-clock-digits pg-mono">{{ eventsStore.timerFormatted() }}</div>
            </div>
          </section>

          @if (topAnnouncements().length > 0) {
            <section class="tv-announcements">
              @for (ann of topAnnouncements(); track ann.id) {
                <div class="pg-card tv-ann-item" [style.border-color]="ann.priority === 'alert' ? 'var(--pg-danger)' : 'var(--pg-border)'">
                  <span class="pg-badge" [class.pg-badge-danger]="ann.priority === 'alert'" [class.pg-badge-accent]="ann.priority !== 'alert'">
                    {{ ann.priority === 'alert' ? 'Avviso' : 'Regia' }}
                  </span>
                  <span class="tv-ann-text">{{ ann.message }}</span>
                  <span class="pg-muted" style="font-size: 12px">— {{ ann.authorName }}</span>
                </div>
              }
            </section>
          }

          <div class="tv-grid">
            <section class="pg-card tv-tables-panel">
              <div class="tv-panel-head">
                <h2 class="pg-display">Tavoli Turno {{ ev.currentRoundNumber || 1 }}</h2>
                <span class="pg-badge">{{ currentRoundMatches().length }} tavoli</span>
              </div>

              @if (currentRoundMatches().length === 0) {
                <div class="tv-empty pg-muted">
                  Nessun tavolo generato per il turno attuale.
                </div>
              } @else {
                <div class="tv-tables-grid">
                  @for (m of currentRoundMatches(); track m.id) {
                    <article class="pg-card-soft tv-table-card" [class.tv-table-confirmed]="m.status === 'confirmed'">
                      <div class="tv-table-top">
                        <span class="pg-mono tv-table-num">
                          {{ m.bracketSlot ? m.bracketSlot : 'Tavolo ' + m.tableNumber }}
                        </span>
                        <span
                          class="pg-badge"
                          [class.pg-badge-warning]="m.status === 'reported_pending'"
                          [class.pg-badge-success]="m.status === 'confirmed'"
                        >
                          {{ m.status === 'confirmed' ? 'Chiuso' : m.status === 'reported_pending' ? 'Da confermare' : 'In corso' }}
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
                        <div class="tv-result-foot">
                          @if (res.outcomeType === 'draw') {
                            Pareggio
                          } @else {
                            Vince: {{ winnerName(m.players, res.winnerUid) }}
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
                <h2 class="pg-display">{{ ev.hasTop8Draft ? 'Corsa Top 8 Draft' : 'Classifica Live' }}</h2>
                <span class="pg-badge pg-badge-accent">Live</span>
              </div>

              @if (standings().length === 0) {
                <div class="tv-empty pg-muted">Classifica disponibile al termine del Turno 1.</div>
              } @else {
                <div class="tv-standings-list">
                  @for (row of standings().slice(0, 12); track row.uid) {
                    <div class="pg-card-soft tv-rank-row" [class.tv-top8-cut]="ev.hasTop8Draft && row.rank <= 8">
                      <span class="pg-mono tv-rank-pos">#{{ row.rank }}</span>
                      <div class="tv-rank-player">
                        <strong>{{ row.registration.nickname }}</strong>
                        @if (row.registration.commander?.name) {
                          <span class="tv-rank-cmd">{{ row.registration.commander?.name }}</span>
                        }
                      </div>
                      <span class="pg-mono tv-rank-pts">{{ row.stats.points }} pt</span>
                      <span class="pg-mono tv-rank-omw">{{ (row.stats.omwPercent * 100) | number: '1.0-0' }}%</span>
                    </div>
                  }
                </div>
              }
            </section>
          </div>
        } @else {
          <div class="pg-card tv-empty pg-muted">Nessun evento attivo configurato.</div>
        }
      </div>
    </ion-content>
  `,
  styles: [
    `
      .tv-brand-slot {
        display: flex;
        align-items: center;
        padding-left: 8px;
      }
      .tv-shell {
        max-width: 1460px;
        margin: 0 auto;
        padding: 18px;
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
        padding: 22px 26px;
      }
      .tv-timer-hero.tv-expired {
        border-color: var(--pg-danger);
        background: var(--pg-danger-soft);
      }
      .tv-event-title {
        font-size: clamp(1.4rem, 2.8vw, 2.2rem);
      }
      .tv-meta-row {
        display: flex;
        flex-wrap: wrap;
        gap: 16px;
        margin-top: 8px;
        font-size: 0.9rem;
      }
      .tv-hero-clock {
        text-align: right;
        margin-left: auto;
      }
      .tv-clock-caption {
        font-size: 0.85rem;
        font-weight: 600;
        color: var(--pg-text-muted);
      }
      .tv-expired .tv-clock-caption,
      .tv-expired .tv-clock-digits {
        color: var(--pg-danger);
      }
      .tv-clock-digits {
        font-size: clamp(3.2rem, 8vw, 6rem);
        font-weight: 700;
        line-height: 0.96;
        color: var(--pg-accent);
      }
      [data-style='pub_dark'] .tv-clock-digits {
        color: var(--pg-text);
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
        padding: 12px 16px;
      }
      .tv-ann-text {
        font-weight: 600;
        flex: 1;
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
        padding: 18px;
      }
      .tv-panel-head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 14px;
        padding-bottom: 10px;
        border-bottom: 1px solid var(--pg-border);
      }
      .tv-panel-head h2 {
        font-size: 1.05rem;
      }
      .tv-tables-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
        gap: 12px;
      }
      .tv-table-card {
        padding: 12px;
      }
      .tv-table-confirmed {
        opacity: 0.85;
      }
      .tv-table-top {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 8px;
      }
      .tv-table-num {
        font-weight: 700;
        font-size: 0.92rem;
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
        padding: 5px 8px;
        border-radius: 8px;
        border-left: 3px solid var(--pg-border);
      }
      .tv-players-list li.tv-winner {
        border-left-color: var(--pg-gold);
        background: var(--pg-gold-soft);
      }
      .tv-player-name {
        font-weight: 600;
        font-size: 0.95rem;
      }
      .tv-commander-sub {
        font-size: 0.76rem;
        color: var(--pg-text-muted);
      }
      .tv-result-foot {
        margin-top: 8px;
        padding-top: 6px;
        border-top: 1px solid var(--pg-border-subtle);
        font-size: 0.78rem;
        font-weight: 700;
        color: var(--pg-gold-ink);
      }
      .tv-standings-list {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .tv-rank-row {
        display: grid;
        grid-template-columns: 44px 1fr auto auto;
        align-items: center;
        gap: 8px;
        padding: 9px 12px;
      }
      .tv-rank-row.tv-top8-cut {
        border-left: 4px solid var(--pg-gold);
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
        font-size: 0.75rem;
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
    () =>
      this.eventsStore.registrations().filter((r) => r.status !== 'waitlisted' && r.status !== 'dropped')
        .length,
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
    if (!ev) return 'Grand Prix';
    if (ev.status === 'top8_active' || ev.status === 'top8_draft_seating') {
      return 'Fase Top 8 Draft';
    }
    return ev.formatCategory === 'limited' ? 'Limited Draft' : 'Commander Bracket 2';
  });

  readonly statusLabel = computed(() => {
    const st = this.event()?.status;
    switch (st) {
      case 'swiss_active':
        return 'Svizzera Live';
      case 'top8_draft_seating':
        return 'Top 8 Seating';
      case 'top8_active':
        return 'Top 8 Eliminazione';
      case 'check_in':
        return 'Check-in';
      case 'completed':
        return 'Concluso';
      case 'registration_open':
        return 'Iscrizioni aperte';
      default:
        return 'In preparazione';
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
