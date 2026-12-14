import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  IonContent,
  IonHeader,
  IonIcon,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { BanCardStatus, BanlistCardDoc } from '../../core/models/firestore.models';
import { BanlistStore } from '../../core/services/banlist.store';
import { ConfigStore } from '../../core/services/config.store';
import { BrandMarkComponent } from '../../shared/brand-mark.component';

type BanFilter = 'all' | BanCardStatus | 'new_only';

@Component({
  selector: 'app-regole-page',
  standalone: true,
  imports: [
    FormsModule,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonIcon,
    BrandMarkComponent,
  ],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>
          <app-brand-mark [size]="20" />
        </ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <div class="pg-container pg-stack">
        <!-- Header & Timestamp -->
        <div class="pg-card pg-card-accent pg-stack">
          <div class="pg-row-between" style="flex-wrap: wrap">
            <div>
              <div class="pg-label">Regolamento Dinamico · Bracket {{ rules().bracketTarget }}</div>
              <h1 class="pg-display" style="font-size: 22px">REGOLE &amp; BANLIST</h1>
            </div>
            <div class="pg-badge">
              <ion-icon name="time-outline" />
              <span>Aggiornato: {{ lastUpdatedLabel() }}</span>
            </div>
          </div>

          @if (rules().changelogNote) {
            <div class="pg-card-raised" style="padding: 10px 12px; font-size: 13px">
              <span class="pg-label" style="display: block; margin-bottom: 4px">Nota Aggiornamento</span>
              {{ rules().changelogNote }}
            </div>
          }

          <div class="pg-seg-bar">
            <button
              class="pg-seg-btn"
              [class.active]="activeTab() === 'rules'"
              (click)="activeTab.set('rules')"
            >
              Regolamento &amp; Bracket 2
            </button>
            <button
              class="pg-seg-btn"
              [class.active]="activeTab() === 'banlist'"
              (click)="activeTab.set('banlist')"
            >
              Banlist &amp; Game Changers ({{ banlist.cards().length }})
            </button>
          </div>
        </div>

        @if (activeTab() === 'rules') {
          <!-- Parametri Bracket 2 Puro -->
          <div class="pg-grid-3">
            <div class="pg-card">
              <div class="pg-label">Game Changers Ammessi</div>
              <div class="pg-mono" style="font-size: 24px; font-weight: 700; color: var(--pg-accent)">
                {{ rules().gameChangersMax }}
              </div>
              <div class="pg-muted">Bracket {{ rules().bracketTarget }} puro</div>
            </div>

            <div class="pg-card">
              <div class="pg-label">Tutori Generici Non-Terra</div>
              <div class="pg-mono" style="font-size: 24px; font-weight: 700">
                {{ rules().genericNonLandTutorsMax }}
              </div>
              <div class="pg-muted">Ramp terre regolarmente ammesso</div>
            </div>

            <div class="pg-card">
              <div class="pg-label">Combo 3+ Carte / Turno Min</div>
              <div class="pg-mono" style="font-size: 24px; font-weight: 700">
                {{ rules().allowTwoCardInfiniteCombos ? '2C OK' : 'NO 2C' }} · T{{ rules().threePlusComboMinTurn }}+
              </div>
              <div class="pg-muted">
                {{ rules().allowChainingExtraTurns ? 'Turni extra liberi' : 'Vietato concatenare turni extra' }}
              </div>
            </div>

            <div class="pg-card">
              <div class="pg-label">MLD &amp; Hard Stax</div>
              <div class="pg-mono" style="font-size: 18px; font-weight: 700">
                {{ !rules().allowMassLandDenial && !rules().allowHardStax ? 'VIETATI' : 'PARZIALE' }}
              </div>
              <div class="pg-muted">Armageddon, Blood Moon, Winter Orb, Stasis esclusi</div>
            </div>

            <div class="pg-card">
              <div class="pg-label">Scoop &amp; Patte Intenzionali</div>
              <div class="pg-mono" style="font-size: 16px; font-weight: 700">
                {{ rules().scoopPolicy === 'sorcery_speed_only' ? 'SOLO SORCERY SPEED' : 'LIBERO' }}
              </div>
              <div class="pg-muted">
                {{ rules().allowIntentionalDraws ? 'ID ammesse' : 'Patte intenzionali vietate (No ID)' }}
              </div>
            </div>

            <div class="pg-card">
              <div class="pg-label">Vita / Cmdr / Veleno</div>
              <div class="pg-mono" style="font-size: 20px; font-weight: 700">
                {{ rules().startingLife }} / {{ rules().commanderDamageThreshold }} / {{ rules().poisonThreshold }}
              </div>
              <div class="pg-muted">London Mulligan (1° gratuito)</div>
            </div>
          </div>

          <!-- Sezioni Testuali Dinamiche -->
          @for (sec of sortedSections(); track sec.id) {
            <div class="pg-card pg-stack">
              <h3 class="pg-display" style="font-size: 16px">{{ sec.title }}</h3>
              <div style="white-space: pre-line; font-size: 14px; line-height: 1.55">
                {{ sec.bodyMarkdown }}
              </div>
            </div>
          }
        } @else {
          <!-- Registro Banlist & Game Changers -->
          <div class="pg-card pg-stack">
            <div class="pg-row-between" style="flex-wrap: wrap">
              <div class="pg-row" style="flex-wrap: wrap">
                <span class="pg-badge pg-badge-danger">Ban WotC: {{ banlist.bannedWotcCount() }}</span>
                <span class="pg-badge pg-badge-warning">Game Changers: {{ banlist.gameChangerCount() }}</span>
                <span class="pg-badge pg-badge-accent">Custom Pescecane: {{ banlist.customCount() }}</span>
                @if (banlist.newHighlightCount() > 0) {
                  <span class="pg-badge pg-badge-success">Novità NEW: {{ banlist.newHighlightCount() }}</span>
                }
              </div>
            </div>

            <div class="pg-field">
              <input
                class="pg-input"
                type="search"
                placeholder="Cerca una carta (es. Rhystic Study, Mana Crypt, Demonic Tutor)..."
                [ngModel]="searchTerm()"
                (ngModelChange)="searchTerm.set($event)"
              />
            </div>

            <div class="pg-seg-bar">
              <button class="pg-seg-btn" [class.active]="filter() === 'all'" (click)="filter.set('all')">
                Tutte
              </button>
              <button
                class="pg-seg-btn"
                [class.active]="filter() === 'banned_wotc'"
                (click)="filter.set('banned_wotc')"
              >
                Ban WotC
              </button>
              <button
                class="pg-seg-btn"
                [class.active]="filter() === 'game_changer'"
                (click)="filter.set('game_changer')"
              >
                Game Changers
              </button>
              <button
                class="pg-seg-btn"
                [class.active]="filter() === 'banned_pescecane'"
                (click)="filter.set('banned_pescecane')"
              >
                Ban Pescecane
              </button>
              <button
                class="pg-seg-btn"
                [class.active]="filter() === 'unbanned_pescecane'"
                (click)="filter.set('unbanned_pescecane')"
              >
                Unban
              </button>
              @if (banlist.newHighlightCount() > 0) {
                <button
                  class="pg-seg-btn"
                  [class.active]="filter() === 'new_only'"
                  (click)="filter.set('new_only')"
                >
                  NEW
                </button>
              }
            </div>

            @if (selectedCard(); as preview) {
              <div class="pg-card-raised pg-row" style="align-items: flex-start">
                @if (preview.imageUrl) {
                  <img
                    [src]="preview.imageUrl"
                    [alt]="preview.name"
                    style="width: 110px; border: 1px solid var(--pg-border-strong)"
                  />
                }
                <div class="pg-stack" style="flex: 1; gap: 6px">
                  <div class="pg-row-between">
                    <strong class="pg-display">{{ preview.name }}</strong>
                    <button class="pg-btn pg-btn-sm pg-btn-ghost" (click)="selectedCard.set(null)">
                      Chiudi
                    </button>
                  </div>
                  <div class="pg-mono" style="font-size: 12px">{{ preview.typeLine }}</div>
                  <div class="pg-muted">{{ preview.reasonNote }}</div>
                </div>
              </div>
            }

            <div class="pg-table-wrap">
              <table class="pg-table">
                <thead>
                  <tr>
                    <th>Carta</th>
                    <th>Stato</th>
                    <th>Nota</th>
                  </tr>
                </thead>
                <tbody>
                  @for (card of filteredCards(); track card.oracleId) {
                    <tr (click)="selectedCard.set(card)" style="cursor: pointer">
                      <td>
                        <div class="pg-row" style="gap: 6px">
                          <strong>{{ card.name }}</strong>
                          @if (card.isNewHighlight) {
                            <span class="pg-badge pg-badge-accent">NEW</span>
                          }
                        </div>
                      </td>
                      <td>
                        @switch (card.status) {
                          @case ('banned_wotc') {
                            <span class="pg-badge pg-badge-danger">BANNED WOTC</span>
                          }
                          @case ('game_changer') {
                            <span class="pg-badge pg-badge-warning">GAME CHANGER</span>
                          }
                          @case ('banned_pescecane') {
                            <span class="pg-badge pg-badge-accent">BAN PESCECANE</span>
                          }
                          @case ('unbanned_pescecane') {
                            <span class="pg-badge pg-badge-success">UNBAN PESCECANE</span>
                          }
                        }
                      </td>
                      <td class="pg-muted">{{ card.reasonNote }}</td>
                    </tr>
                  } @empty {
                    <tr>
                      <td colspan="3" class="pg-muted">Nessuna carta trovata con questo filtro.</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
        }
      </div>
    </ion-content>
  `,
})
export class RegolePage {
  private readonly config = inject(ConfigStore);
  readonly banlist = inject(BanlistStore);

  readonly activeTab = signal<'rules' | 'banlist'>('rules');
  readonly searchTerm = signal<string>('');
  readonly filter = signal<BanFilter>('all');
  readonly selectedCard = signal<BanlistCardDoc | null>(null);

  readonly rules = this.config.rulesConfig;

  readonly sortedSections = computed(() =>
    [...this.rules().sections].sort((a, b) => a.order - b.order),
  );

  readonly lastUpdatedLabel = computed(() => {
    const ts = this.rules().updatedAt;
    if (!ts) return '14/12/2026 (Seed)';
    return ts.toDate().toLocaleString('it-IT', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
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
}
