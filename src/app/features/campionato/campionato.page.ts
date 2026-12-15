import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import {
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { Timestamp } from 'firebase/firestore';
import { computeChampionshipLeaderboard } from '../../core/engines/championship.engine';
import { APP_ENVIRONMENT } from '../../core/firebase.client';
import { ChampionshipLedgerDoc } from '../../core/models/firestore.models';
import { AuthStore } from '../../core/services/auth.store';
import { ConfigStore } from '../../core/services/config.store';
import { VenuesUsersService } from '../../core/services/venues-users.service';
import { BackButtonComponent } from '../../shared/back-button.component';
import { BrandMarkComponent } from '../../shared/brand-mark.component';
import { ScrollMemoryDirective } from '../../shared/scroll-memory.directive';

@Component({
  selector: 'app-campionato-page',
  standalone: true,
  imports: [
    FormsModule,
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
          <app-brand-mark [size]="24" label="Campionato" />
        </ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content appScrollMemory>
      <div class="pg-container pg-stack">
        @if (!config.appConfig().annualChampionshipEnabled && auth.isSupermaster()) {
          <div class="pg-card-soft pg-row-between" style="flex-wrap: wrap">
            <div>
              <span class="pg-badge pg-badge-accent">Anteprima Supermaster</span>
              <div class="pg-muted" style="margin-top: 4px">
                Sezione nascosta ai giocatori finché non attivi il flag nel Pannello di Controllo.
              </div>
            </div>
            @if (isDevEnv) {
              <button type="button" class="pg-btn pg-btn-sm pg-btn-soft" (click)="seedDemoLedger()">
                Genera Dati Demo
              </button>
            }
          </div>
        }

        <div class="pg-hero pg-stack">
          <div class="pg-row-between" style="flex-wrap: wrap">
            <div>
              <span class="pg-kicker">Circuito territoriale</span>
              <h1 class="pg-display" style="font-size: 22px; margin-top: 2px">Campionato Annuale</h1>
            </div>
            <div class="pg-row" style="gap: 8px">
              <span class="pg-badge pg-mono">{{ leaderboard().totalEventsCount }} eventi</span>
              <button
                type="button"
                class="pg-btn pg-btn-sm pg-btn-ghost"
                (click)="showFilters.set(!showFilters())"
              >
                <span>Filtri</span>
                <ion-icon [name]="showFilters() ? 'chevron-up-outline' : 'chevron-down-outline'" />
              </button>
            </div>
          </div>

          <div class="pg-pill-bar">
            <button
              type="button"
              class="pg-pill-btn"
              [class.active]="formatTrack() === 'commander'"
              (click)="setTrack('commander')"
            >
              Classifica Commander
            </button>
            <button
              type="button"
              class="pg-pill-btn"
              [class.active]="formatTrack() === 'limited'"
              (click)="setTrack('limited')"
            >
              Classifica Limited
            </button>
          </div>

          @if (showFilters()) {
            <div class="pg-grid-3">
              <div class="pg-field">
                <label class="pg-label">Stagione</label>
                <select
                  class="pg-select"
                  [ngModel]="selectedSeason()"
                  (ngModelChange)="updateFilters({ season: $event })"
                >
                  @for (s of venuesUsers.seasons(); track s.id) {
                    <option [value]="s.id">{{ s.name }}</option>
                  }
                </select>
              </div>

              <div class="pg-field">
                <label class="pg-label">Nazione / Città</label>
                <div class="pg-row">
                  <select
                    class="pg-select"
                    [ngModel]="selectedCountry()"
                    (ngModelChange)="updateFilters({ country: $event, city: null, district: null })"
                  >
                    <option value="">Tutte</option>
                    @for (c of distinctCountries(); track c) {
                      <option [value]="c">{{ c }}</option>
                    }
                  </select>
                  <select
                    class="pg-select"
                    [ngModel]="selectedCity()"
                    (ngModelChange)="updateFilters({ city: $event, district: null })"
                  >
                    <option value="">Tutte le Città</option>
                    @for (c of distinctCities(); track c) {
                      <option [value]="c">{{ c }}</option>
                    }
                  </select>
                </div>
              </div>

              <div class="pg-field">
                <label class="pg-label">Quartiere / Negozio</label>
                <div class="pg-row">
                  <select
                    class="pg-select"
                    [ngModel]="selectedDistrict()"
                    (ngModelChange)="updateFilters({ district: $event })"
                  >
                    <option value="">Tutti</option>
                    @for (d of distinctDistricts(); track d) {
                      <option [value]="d">{{ d }}</option>
                    }
                  </select>
                  <select
                    class="pg-select"
                    [ngModel]="selectedVenueId()"
                    (ngModelChange)="updateFilters({ venue: $event })"
                  >
                    <option value="">Tutti i Negozi</option>
                    @for (v of venuesUsers.venues(); track v.id) {
                      <option [value]="v.id">{{ v.name }}</option>
                    }
                  </select>
                </div>
              </div>
            </div>
          }
        </div>

        <!-- Leaderboard -->
        <div class="pg-card pg-stack">
          <div class="pg-table-wrap">
            <table class="pg-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Giocatore</th>
                  <th>Punti</th>
                  <th>Presenza</th>
                  <th>Eventi</th>
                  <th>W-D-L</th>
                  <th>Top 8</th>
                  <th>{{ formatTrack() === 'commander' ? 'Comandante' : 'Badge' }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of leaderboard().rows; track row.uid) {
                  <tr>
                    <td class="pg-mono" style="font-weight: 700">
                      @if (row.rank <= 3) {
                        <span class="pg-badge pg-badge-gold">{{ row.rank }}°</span>
                      } @else {
                        {{ row.rank }}
                      }
                    </td>
                    <td>
                      <strong>{{ row.nickname }}</strong>
                      @for (b of row.specialBadges; track b) {
                        <span class="pg-badge pg-badge-accent" style="margin-left: 4px">{{ b }}</span>
                      }
                    </td>
                    <td class="pg-mono" style="font-weight: 700; color: var(--pg-accent)">
                      {{ row.totalPoints }}
                    </td>
                    <td class="pg-mono pg-muted">{{ row.participationPointsTotal }}</td>
                    <td class="pg-mono">{{ row.eventsPlayed }}</td>
                    <td class="pg-mono">{{ row.wins }}-{{ row.draws }}-{{ row.losses }}</td>
                    <td class="pg-mono">{{ row.top8Count }}</td>
                    <td>
                      @if (formatTrack() === 'commander') {
                        <div class="pg-row" style="gap: 6px">
                          <span>{{ row.mainCommander || '—' }}</span>
                          <div class="pg-pips">
                            @for (c of row.mainColorIdentity ?? []; track c) {
                              <span class="pg-pip pg-pip-{{ c }}">{{ c }}</span>
                            }
                          </div>
                        </div>
                      } @else {
                        <span class="pg-muted">{{ row.specialBadges.join(', ') || '—' }}</span>
                      }
                    </td>
                  </tr>
                } @empty {
                  <tr>
                    <td colspan="8" class="pg-muted">
                      Nessun risultato registrato per questi filtri. I punti si salvano alla chiusura di ogni torneo.
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>

        <!-- Meta & Colors -->
        <div class="pg-grid-2">
          <div class="pg-card pg-stack">
            <h3 class="pg-display">Distribuzione Colori</h3>
            <div class="pg-row" style="flex-wrap: wrap; gap: 8px">
              @for (c of ['W', 'U', 'B', 'R', 'G', 'C']; track c) {
                <div class="pg-card-soft pg-row" style="padding: 8px 12px">
                  <span class="pg-pip pg-pip-{{ c }}">{{ c }}</span>
                  <span class="pg-mono" style="font-weight: 700">{{ leaderboard().colorCounts[c] }}</span>
                </div>
              }
            </div>
          </div>

          @if (formatTrack() === 'commander') {
            <div class="pg-card pg-stack">
              <h3 class="pg-display">Comandanti più giocati</h3>
              @for (m of leaderboard().metaCommanders.slice(0, 6); track m.label) {
                <div class="pg-row-between" style="border-bottom: 1px solid var(--pg-border-subtle); padding-bottom: 6px">
                  <span style="font-weight: 500">{{ m.label }}</span>
                  <span class="pg-mono pg-muted">{{ m.count }} pres. · {{ m.wins }} win</span>
                </div>
              } @empty {
                <div class="pg-muted">In attesa di dati Comandanti.</div>
              }
            </div>
          }
        </div>
      </div>
    </ion-content>
  `,
})
export class CampionatoPage {
  readonly isDevEnv = APP_ENVIRONMENT.isDevEnv;
  readonly auth = inject(AuthStore);
  readonly config = inject(ConfigStore);
  readonly venuesUsers = inject(VenuesUsersService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly showFilters = signal(false);
  private readonly queryParams = toSignal(this.route.queryParamMap);

  readonly formatTrack = computed<'commander' | 'limited'>(() =>
    this.queryParams()?.get('track') === 'limited' ? 'limited' : 'commander',
  );
  readonly selectedSeason = computed<string>(
    () =>
      this.queryParams()?.get('season') ||
      this.config.appConfig().activeSeasonId ||
      'season-2027',
  );
  readonly selectedCountry = computed<string>(() => this.queryParams()?.get('country') ?? '');
  readonly selectedCity = computed<string>(() => this.queryParams()?.get('city') ?? '');
  readonly selectedDistrict = computed<string>(() => this.queryParams()?.get('district') ?? '');
  readonly selectedVenueId = computed<string>(() => this.queryParams()?.get('venue') ?? '');

  setTrack(track: 'commander' | 'limited'): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { track: track === 'commander' ? null : track },
      queryParamsHandling: 'merge',
    });
  }

  updateFilters(patch: Record<string, string | null>): void {
    const clean: Record<string, string | null> = {};
    for (const [k, v] of Object.entries(patch)) {
      clean[k] = v ? v : null;
    }
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: clean,
      queryParamsHandling: 'merge',
    });
  }

  readonly distinctCountries = computed(() =>
    Array.from(new Set(this.venuesUsers.venues().map((v) => v.country).filter(Boolean))),
  );

  readonly distinctCities = computed(() =>
    Array.from(
      new Set(
        this.venuesUsers
          .venues()
          .filter((v) => !this.selectedCountry() || v.country === this.selectedCountry())
          .map((v) => v.city)
          .filter(Boolean),
      ),
    ),
  );

  readonly distinctDistricts = computed(() =>
    Array.from(
      new Set(
        this.venuesUsers
          .venues()
          .filter((v) => !this.selectedCity() || v.city === this.selectedCity())
          .map((v) => v.district)
          .filter(Boolean),
      ),
    ),
  );

  readonly leaderboard = computed(() => {
    const track = this.formatTrack();
    const scoring = this.config.scoringConfig();
    const bestN =
      track === 'commander'
        ? scoring.championshipCommander.bestNWeeklyPerSeason
        : scoring.championshipLimited.bestNWeeklyPerSeason;

    return computeChampionshipLeaderboard(
      this.venuesUsers.ledgerEntries(),
      {
        seasonId: this.selectedSeason(),
        formatTrack: track,
        country: this.selectedCountry() || undefined,
        city: this.selectedCity() || undefined,
        district: this.selectedDistrict() || undefined,
        venueId: this.selectedVenueId() || undefined,
      },
      bestN,
    );
  });

  async seedDemoLedger(): Promise<void> {
    const now = Timestamp.now();
    const demo: ChampionshipLedgerDoc[] = [
      {
        id: 'season-2027_commander_demo-gp_u1',
        seasonId: 'season-2027',
        formatTrack: 'commander',
        eventId: 'demo-gp',
        eventTitle: '1° Pescecane GP Demo',
        eventDate: now,
        tier: 'grand_prix',
        venueId: 'pescecane-hq',
        country: 'IT',
        city: 'Milano',
        district: 'Centro',
        uid: 'demo-u1',
        nickname: 'Marco B.',
        commanderName: 'Lathril, Blade of the Elves',
        colorIdentity: ['B', 'G'],
        tablesOrMatchesPlayed: 4,
        wins: 2,
        draws: 1,
        losses: 1,
        finalRank: 2,
        madeTop8: true,
        wonEvent: false,
        rawParticipationPoints: 8,
        rawResultPoints: 11,
        rawPlacementBonus: 4,
        tierMultiplier: 3,
        totalChampionshipPoints: 69,
        specialBadges: ['MVP Tavolo'],
        createdAt: now,
      },
      {
        id: 'season-2027_commander_demo-wk_u2',
        seasonId: 'season-2027',
        formatTrack: 'commander',
        eventId: 'demo-wk',
        eventTitle: 'Weekly Prova',
        eventDate: now,
        tier: 'weekly',
        venueId: 'pescecane-hq',
        country: 'IT',
        city: 'Milano',
        district: 'Centro',
        uid: 'demo-u2',
        nickname: 'Luca V.',
        commanderName: "Yuriko, the Tiger's Shadow",
        colorIdentity: ['U', 'B'],
        tablesOrMatchesPlayed: 3,
        wins: 0,
        draws: 0,
        losses: 3,
        finalRank: 11,
        madeTop8: false,
        wonEvent: false,
        rawParticipationPoints: 6,
        rawResultPoints: 0,
        rawPlacementBonus: 0,
        tierMultiplier: 1,
        totalChampionshipPoints: 6,
        specialBadges: [],
        createdAt: now,
      },
      {
        id: 'season-2027_limited_demo-draft_u1',
        seasonId: 'season-2027',
        formatTrack: 'limited',
        eventId: 'demo-draft',
        eventTitle: 'Chaos Draft Demo',
        eventDate: now,
        tier: 'weekly',
        venueId: 'pescecane-hq',
        country: 'IT',
        city: 'Milano',
        district: 'Centro',
        uid: 'demo-u1',
        nickname: 'Marco B.',
        draftColors: ['U', 'R'],
        tablesOrMatchesPlayed: 3,
        wins: 3,
        draws: 0,
        losses: 0,
        finalRank: 1,
        madeTop8: true,
        wonEvent: true,
        rawParticipationPoints: 6,
        rawResultPoints: 9,
        rawPlacementBonus: 4,
        tierMultiplier: 1,
        totalChampionshipPoints: 19,
        specialBadges: ['3-0 Draft'],
        createdAt: now,
      },
    ];
    await this.venuesUsers.writeChampionshipLedgerEntries(demo);
  }
}
