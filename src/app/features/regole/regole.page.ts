import { Component, OnDestroy, computed, inject, signal } from '@angular/core';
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
import { BanCardStatus, BanlistCardDoc } from '../../core/models/firestore.models';
import { BanlistStore } from '../../core/services/banlist.store';
import { ConfigStore } from '../../core/services/config.store';
import { ScryfallCardSummary, ScryfallService } from '../../core/services/scryfall.service';
import { BackButtonComponent } from '../../shared/back-button.component';
import { BrandMarkComponent } from '../../shared/brand-mark.component';
import { ScrollMemoryDirective } from '../../shared/scroll-memory.directive';

type BanFilter = 'all' | BanCardStatus | 'new_only';

interface InstantCheckResult {
  name: string;
  imageUrl: string;
  typeLine: string;
  verdict: 'legal' | 'game_changer' | 'banned';
  headline: string;
  detail: string;
}

@Component({
  selector: 'app-regole-page',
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
          <app-brand-mark [size]="24" label="Regole & Banlist" />
        </ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content appScrollMemory>
      <div class="pg-container pg-stack">
        <!-- ==================== INSTANT SEMAFORO CARD CHECKER ==================== -->
        <div class="pg-hero pg-stack" style="gap: 12px">
          <div class="pg-row-between" style="flex-wrap: wrap">
            <div>
              <span class="pg-kicker">Controllo rapido al tavolo</span>
              <h1 class="pg-display" style="font-size: 20px; margin-top: 2px">
                Posso giocare questa carta?
              </h1>
            </div>
            <span class="pg-badge">
              <ion-icon name="time-outline" />
              <span>{{ lastUpdatedLabel() }}</span>
            </span>
          </div>

          <input
            class="pg-input"
            type="search"
            placeholder="Scrivi il nome della carta (es. Sol Ring, Rhystic Study, Mana Crypt)..."
            [ngModel]="checkerQuery()"
            (ngModelChange)="onCheckerQuery($event)"
          />

          @if (checkingCard()) {
            <div class="pg-card-soft pg-muted">Controllo su banlist e Scryfall in corso...</div>
          } @else if (instantChecks().length > 0) {
            <div class="pg-stack" style="gap: 8px">
              @for (item of instantChecks(); track item.name) {
                <div
                  class="pg-card-soft pg-row"
                  style="gap: 12px; align-items: center"
                  [style.border-left]="
                    item.verdict === 'legal'
                      ? '4px solid var(--pg-success)'
                      : item.verdict === 'game_changer'
                        ? '4px solid var(--pg-warning)'
                        : '4px solid var(--pg-danger)'
                  "
                >
                  @if (item.imageUrl) {
                    <img class="pg-cmd-thumb-sm" [src]="item.imageUrl" [alt]="item.name" />
                  }
                  <div style="flex: 1; min-width: 0">
                    <div class="pg-row-between" style="flex-wrap: wrap">
                      <strong style="font-size: 14px">{{ item.name }}</strong>
                      @if (item.verdict === 'legal') {
                        <span class="pg-badge pg-badge-success">{{ item.headline }}</span>
                      } @else if (item.verdict === 'game_changer') {
                        <span class="pg-badge pg-badge-warning">{{ item.headline }}</span>
                      } @else {
                        <span class="pg-badge pg-badge-danger">{{ item.headline }}</span>
                      }
                    </div>
                    @if (item.typeLine) {
                      <div class="pg-muted" style="font-size: 12px">{{ item.typeLine }}</div>
                    }
                    <div class="pg-muted" style="font-size: 12.5px; margin-top: 2px">{{ item.detail }}</div>
                  </div>
                </div>
              }
            </div>
          } @else if (checkerQuery().trim().length >= 2) {
            <div class="pg-card-soft pg-muted">
              Nessuna carta trovata per "{{ checkerQuery() }}". Prova il nome inglese esatto.
            </div>
          }
        </div>

        @if (rules().changelogNote) {
          <div class="pg-card-soft" style="font-size: 13px">
            <span class="pg-kicker" style="display: block; margin-bottom: 3px">Aggiornamento attivo</span>
            {{ rules().changelogNote }}
          </div>
        }

        <!-- Pill Navigation -->
        <div class="pg-pill-bar">
          <button
            type="button"
            class="pg-pill-btn"
            [class.active]="activeTab() === 'rules'"
            (click)="setActiveTab('rules')"
          >
            Regolamento Bracket {{ rules().bracketTarget }}
          </button>
          <button
            type="button"
            class="pg-pill-btn"
            [class.active]="activeTab() === 'banlist'"
            (click)="setActiveTab('banlist')"
          >
            Lista completa Ban &amp; Game Changers ({{ banlist.cards().length }})
          </button>
        </div>

        @if (activeTab() === 'rules') {
          <!-- Key Limits at a Glance -->
          <div class="pg-grid-3">
            <div class="pg-card">
              <div class="pg-label">Game Changers ammessi</div>
              <div class="pg-mono" style="font-size: 24px; font-weight: 700; color: var(--pg-accent); margin-top: 4px">
                {{ rules().gameChangersMax }}
              </div>
              <div class="pg-muted">Bracket {{ rules().bracketTarget }} puro</div>
            </div>

            <div class="pg-card">
              <div class="pg-label">Tutori generici non-terra</div>
              <div class="pg-mono" style="font-size: 24px; font-weight: 700; margin-top: 4px">
                {{ rules().genericNonLandTutorsMax }}
              </div>
              <div class="pg-muted">Ramp terre sempre ammesso</div>
            </div>

            <div class="pg-card">
              <div class="pg-label">Combo &amp; Turni Extra</div>
              <div class="pg-mono" style="font-size: 20px; font-weight: 700; margin-top: 4px">
                {{ rules().allowTwoCardInfiniteCombos ? '2C OK' : 'No 2-Card' }} · T{{ rules().threePlusComboMinTurn }}+
              </div>
              <div class="pg-muted">
                {{ rules().allowChainingExtraTurns ? 'Turni extra liberi' : 'Vietato concatenare turni extra' }}
              </div>
            </div>
          </div>

          <!-- Clean Collapsible Rule Sections -->
          <div class="pg-stack" style="gap: 10px">
            @for (sec of sortedSections(); track sec.id; let first = $first) {
              <div class="pg-card" style="padding: 0; overflow: hidden">
                <button
                  type="button"
                  class="pg-row-between pg-accordion-trigger"
                  (click)="toggleSection(sec.id, first)"
                >
                  <strong style="font-size: 15px; text-align: left">{{ sec.title }}</strong>
                  <ion-icon
                    [name]="isSectionOpen(sec.id, first) ? 'chevron-up-outline' : 'chevron-down-outline'"
                    style="color: var(--pg-text-muted)"
                  />
                </button>
                @if (isSectionOpen(sec.id, first)) {
                  <div style="padding: 0 16px 16px; white-space: pre-line; font-size: 14px; line-height: 1.6; color: var(--pg-text-muted)">
                    {{ sec.bodyMarkdown }}
                  </div>
                }
              </div>
            }
          </div>
        } @else {
          <!-- Full Banlist Registry -->
          <div class="pg-card pg-stack">
            <div class="pg-row" style="flex-wrap: wrap">
              <span class="pg-badge pg-badge-danger">Ban WotC: {{ banlist.bannedWotcCount() }}</span>
              <span class="pg-badge pg-badge-warning">Game Changers: {{ banlist.gameChangerCount() }}</span>
              <span class="pg-badge pg-badge-accent">Custom Pescecane: {{ banlist.customCount() }}</span>
              @if (banlist.newHighlightCount() > 0) {
                <span class="pg-badge pg-badge-success">Novità: {{ banlist.newHighlightCount() }}</span>
              }
            </div>

            <input
              class="pg-input"
              type="search"
              placeholder="Filtra la lista per nome o nota..."
              [ngModel]="searchTerm()"
              (ngModelChange)="setSearchTerm($event)"
            />

            <div class="pg-pill-bar">
              <button type="button" class="pg-pill-btn" [class.active]="filter() === 'all'" (click)="setFilter('all')">
                Tutte
              </button>
              <button type="button" class="pg-pill-btn" [class.active]="filter() === 'banned_wotc'" (click)="setFilter('banned_wotc')">
                Ban WotC
              </button>
              <button type="button" class="pg-pill-btn" [class.active]="filter() === 'game_changer'" (click)="setFilter('game_changer')">
                Game Changers
              </button>
              <button type="button" class="pg-pill-btn" [class.active]="filter() === 'banned_pescecane'" (click)="setFilter('banned_pescecane')">
                Ban Pescecane
              </button>
              <button type="button" class="pg-pill-btn" [class.active]="filter() === 'unbanned_pescecane'" (click)="setFilter('unbanned_pescecane')">
                Unban
              </button>
              @if (banlist.newHighlightCount() > 0) {
                <button type="button" class="pg-pill-btn" [class.active]="filter() === 'new_only'" (click)="setFilter('new_only')">
                  Nuove
                </button>
              }
            </div>

            @if (selectedCard(); as preview) {
              <div class="pg-card-soft pg-row" style="align-items: flex-start; gap: 14px">
                @if (preview.imageUrl) {
                  <img class="pg-cmd-thumb" style="width: 96px; height: 134px" [src]="preview.imageUrl" [alt]="preview.name" />
                }
                <div class="pg-stack" style="flex: 1; gap: 6px">
                  <div class="pg-row-between">
                    <strong class="pg-display" style="font-size: 16px">{{ preview.name }}</strong>
                    <button type="button" class="pg-btn pg-btn-sm pg-btn-ghost" (click)="selectCard(null)">
                      Chiudi
                    </button>
                  </div>
                  <div class="pg-muted" style="font-size: 12px">{{ preview.typeLine }}</div>
                  <div class="pg-muted">{{ preview.reasonNote }}</div>
                </div>
              </div>
            }

            <div class="pg-stack" style="gap: 8px">
              @for (card of filteredCards(); track card.oracleId) {
                <button
                  type="button"
                  class="pg-card-soft pg-row-between"
                  style="width: 100%; cursor: pointer; text-align: left"
                  (click)="selectCard(card)"
                >
                  <div style="min-width: 0">
                    <div class="pg-row" style="gap: 6px">
                      <strong style="font-size: 14px">{{ card.name }}</strong>
                      @if (card.isNewHighlight) {
                        <span class="pg-badge pg-badge-accent">NEW</span>
                      }
                    </div>
                    <div class="pg-muted" style="font-size: 12px">{{ card.reasonNote }}</div>
                  </div>
                  @switch (card.status) {
                    @case ('banned_wotc') {
                      <span class="pg-badge pg-badge-danger">Ban WotC</span>
                    }
                    @case ('game_changer') {
                      <span class="pg-badge pg-badge-warning">Game Changer</span>
                    }
                    @case ('banned_pescecane') {
                      <span class="pg-badge pg-badge-danger">Ban Pescecane</span>
                    }
                    @case ('unbanned_pescecane') {
                      <span class="pg-badge pg-badge-success">Unban</span>
                    }
                  }
                </button>
              } @empty {
                <div class="pg-muted">Nessuna carta trovata con questo filtro.</div>
              }
            </div>
          </div>
        }
      </div>
    </ion-content>
  `,
  styles: [
    `
      .pg-accordion-trigger {
        width: 100%;
        padding: 14px 16px;
        background: transparent;
        border: none;
        color: var(--pg-text);
        cursor: pointer;
      }
    `,
  ],
})
export class RegolePage implements OnDestroy {
  readonly config = inject(ConfigStore);
  readonly banlist = inject(BanlistStore);
  private readonly scryfall = inject(ScryfallService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  private readonly queryParams = toSignal(this.route.queryParamMap);
  private checkerDebounce: ReturnType<typeof setTimeout> | null = null;

  readonly checkerQuery = signal('');
  readonly checkingCard = signal(false);
  readonly scryfallHits = signal<ScryfallCardSummary[]>([]);
  readonly toggledSections = signal<Record<string, boolean>>({});

  readonly activeTab = computed<'rules' | 'banlist'>(() =>
    this.queryParams()?.get('tab') === 'banlist' ? 'banlist' : 'rules',
  );
  readonly searchTerm = computed<string>(() => this.queryParams()?.get('q') ?? '');
  readonly filter = computed<BanFilter>(() => {
    const f = this.queryParams()?.get('filter');
    if (
      f === 'banned_wotc' ||
      f === 'game_changer' ||
      f === 'banned_pescecane' ||
      f === 'unbanned_pescecane' ||
      f === 'new_only'
    ) {
      return f;
    }
    return 'all';
  });
  readonly selectedCard = computed<BanlistCardDoc | null>(() => {
    const cardId = this.queryParams()?.get('card');
    if (!cardId) return null;
    return this.banlist.cards().find((c) => c.oracleId === cardId) ?? null;
  });

  readonly rules = this.config.rulesConfig;

  readonly sortedSections = computed(() =>
    [...this.rules().sections].sort((a, b) => a.order - b.order),
  );

  readonly lastUpdatedLabel = computed(() => {
    const ts = this.rules().updatedAt;
    if (!ts) return '14/12/2026';
    return ts.toDate().toLocaleDateString('it-IT', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  });

  readonly filteredCards = computed(() => {
    const q = this.searchTerm().trim().toLowerCase();
    const f = this.filter();
    return this.banlist.cards().filter((c) => {
      if (f === 'new_only' && !c.isNewHighlight) return false;
      if (f !== 'all' && f !== 'new_only' && c.status !== f) return false;
      if (q && !c.name.toLowerCase().includes(q) && !c.reasonNote.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  });

  readonly instantChecks = computed<InstantCheckResult[]>(() => {
    const q = this.checkerQuery().trim().toLowerCase();
    if (q.length < 2) return [];

    const results: InstantCheckResult[] = [];
    const seen = new Set<string>();

    // Prefer Scryfall live hits combined with local Pescecane banlist rules
    for (const c of this.scryfallHits()) {
      seen.add(c.name.toLowerCase());
      const local = this.banlist.checkCardLegality(c.name, c.oracleId);
      if (!local.isLegal) {
        results.push({
          name: c.name,
          imageUrl: c.imageUrl,
          typeLine: c.typeLine,
          verdict: local.status === 'game_changer' ? 'game_changer' : 'banned',
          headline: local.status === 'game_changer' ? 'Game Changer (Vietata)' : 'Bannata',
          detail: local.message ?? 'Non ammessa nel torneo.',
        });
      } else if (c.isBannedCommander && local.status !== 'unbanned_pescecane') {
        results.push({
          name: c.name,
          imageUrl: c.imageUrl,
          typeLine: c.typeLine,
          verdict: 'banned',
          headline: 'Bannata Commander',
          detail: 'Carta bannata nella banlist ufficiale Commander.',
        });
      } else if (c.isGameChanger && local.status !== 'unbanned_pescecane') {
        results.push({
          name: c.name,
          imageUrl: c.imageUrl,
          typeLine: c.typeLine,
          verdict: 'game_changer',
          headline: 'Game Changer (Vietata)',
          detail: '0 Game Changers ammessi in Bracket 2 puro.',
        });
      } else {
        results.push({
          name: c.name,
          imageUrl: c.imageUrl,
          typeLine: c.typeLine,
          verdict: 'legal',
          headline: local.status === 'unbanned_pescecane' ? 'Ammessa (Unban)' : 'Legale Bracket 2',
          detail: 'Verifica comunque che non violi le house rules (no tutori non-terra, no MLD/hard-stax).',
        });
      }
    }

    // Include local banlist matches not already in Scryfall hits
    for (const local of this.banlist.cards()) {
      if (results.length >= 6) break;
      if (seen.has(local.name.toLowerCase())) continue;
      if (!local.name.toLowerCase().includes(q)) continue;
      const isGc = local.status === 'game_changer';
      const isUnban = local.status === 'unbanned_pescecane';
      results.push({
        name: local.name,
        imageUrl: local.imageUrl,
        typeLine: local.typeLine,
        verdict: isUnban ? 'legal' : isGc ? 'game_changer' : 'banned',
        headline: isUnban ? 'Ammessa (Unban)' : isGc ? 'Game Changer (Vietata)' : 'Bannata',
        detail: local.reasonNote,
      });
    }

    return results.slice(0, 5);
  });

  onCheckerQuery(value: string): void {
    this.checkerQuery.set(value);
    if (this.checkerDebounce) {
      clearTimeout(this.checkerDebounce);
    }
    const trimmed = value.trim();
    if (trimmed.length < 2) {
      this.scryfallHits.set([]);
      this.checkingCard.set(false);
      return;
    }
    this.checkingCard.set(true);
    this.checkerDebounce = setTimeout(async () => {
      try {
        const res = await this.scryfall.searchAnyCards(trimmed);
        this.scryfallHits.set(res.slice(0, 5));
      } finally {
        this.checkingCard.set(false);
      }
    }, 300);
  }

  isSectionOpen(id: string, isFirst: boolean): boolean {
    const map = this.toggledSections();
    if (id in map) return map[id];
    return isFirst;
  }

  toggleSection(id: string, isFirst: boolean): void {
    const current = this.isSectionOpen(id, isFirst);
    this.toggledSections.update((prev) => ({ ...prev, [id]: !current }));
  }

  setActiveTab(tab: 'rules' | 'banlist'): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab: tab === 'rules' ? null : tab },
      queryParamsHandling: 'merge',
    });
  }

  setFilter(f: BanFilter): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { filter: f === 'all' ? null : f },
      queryParamsHandling: 'merge',
    });
  }

  setSearchTerm(q: string): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { q: q.trim() ? q : null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  selectCard(card: BanlistCardDoc | null): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { card: card ? card.oracleId : null },
      queryParamsHandling: 'merge',
    });
  }

  ngOnDestroy(): void {
    if (this.checkerDebounce) {
      clearTimeout(this.checkerDebounce);
    }
  }
}
