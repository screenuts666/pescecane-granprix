import { Component, OnDestroy, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonModal,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { CommanderSelection } from '../core/models/firestore.models';
import { BanlistStore, LegalityCheckResult } from '../core/services/banlist.store';
import { ScryfallCardSummary, ScryfallService } from '../core/services/scryfall.service';

export interface CommanderPickResult {
  commander: CommanderSelection | null;
  partner: CommanderSelection | null;
}

@Component({
  selector: 'app-commander-picker-modal',
  standalone: true,
  imports: [FormsModule, IonModal, IonHeader, IonToolbar, IonTitle, IonButtons, IonContent, IonIcon],
  template: `
    <ion-modal [isOpen]="isOpen()" (didDismiss)="onDismiss()">
      <ng-template>
        <ion-header>
          <ion-toolbar>
            <ion-title>Scegli Comandante</ion-title>
            <ion-buttons slot="end">
              <button type="button" class="pg-btn pg-btn-sm pg-btn-ghost" (click)="close()">
                Chiudi
              </button>
            </ion-buttons>
          </ion-toolbar>
        </ion-header>

        <ion-content>
          <div class="pg-container pg-stack">
            <!-- Current Selection Summary -->
            @if (draftMain() || draftPartner()) {
              <div class="pg-card-soft pg-stack" style="gap: 10px">
                <span class="pg-kicker">Selezione attuale</span>
                @if (draftMain(); as main) {
                  <div class="pg-row-between">
                    <div class="pg-row" style="gap: 10px; min-width: 0">
                      @if (main.imageUrl) {
                        <img class="pg-cmd-thumb-sm" [src]="main.imageUrl" [alt]="main.name" />
                      }
                      <div style="min-width: 0">
                        <div style="font-weight: 600; font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap">
                          {{ main.name }}
                        </div>
                        <div class="pg-pips" style="margin-top: 3px">
                          @for (c of main.colorIdentity; track c) {
                            <span class="pg-pip pg-pip-{{ c }}">{{ c }}</span>
                          }
                        </div>
                      </div>
                    </div>
                    <button type="button" class="pg-btn pg-btn-sm pg-btn-ghost" (click)="draftMain.set(null)">
                      Rimuovi
                    </button>
                  </div>
                }
                @if (draftPartner(); as partner) {
                  <div class="pg-row-between">
                    <div class="pg-row" style="gap: 10px; min-width: 0">
                      @if (partner.imageUrl) {
                        <img class="pg-cmd-thumb-sm" [src]="partner.imageUrl" [alt]="partner.name" />
                      }
                      <div style="min-width: 0">
                        <div style="font-weight: 600; font-size: 14px">+ {{ partner.name }}</div>
                        <span class="pg-muted" style="font-size: 12px">Partner / Background</span>
                      </div>
                    </div>
                    <button type="button" class="pg-btn pg-btn-sm pg-btn-ghost" (click)="draftPartner.set(null)">
                      Rimuovi
                    </button>
                  </div>
                }
                <button type="button" class="pg-btn pg-btn-primary pg-btn-block" (click)="confirmSelection()">
                  <ion-icon name="checkmark-outline" />
                  <span>Usa {{ draftMain()?.name || 'selezione' }}</span>
                </button>
              </div>
            }

            <!-- Mode Toggle (Main vs Partner) -->
            <div class="pg-pill-bar">
              <button
                type="button"
                class="pg-pill-btn"
                [class.active]="slot() === 'main'"
                (click)="slot.set('main')"
              >
                Comandante Principale
              </button>
              <button
                type="button"
                class="pg-pill-btn"
                [class.active]="slot() === 'partner'"
                (click)="slot.set('partner')"
              >
                + Partner / Background
              </button>
            </div>

            <!-- Live Search Input -->
            <div class="pg-field">
              <div style="position: relative">
                <input
                  class="pg-input"
                  type="search"
                  placeholder="Scrivi il nome (es. Lathril, Yuriko, Tymna...)"
                  [ngModel]="query()"
                  (ngModelChange)="onQueryChange($event)"
                />
              </div>
              <span class="pg-muted" style="font-size: 12px">
                Ricerca automatica su Scryfall con controllo istantaneo Bracket 2.
              </span>
            </div>

            @if (loading()) {
              <div class="pg-card-soft pg-muted">Ricerca su Scryfall in corso...</div>
            } @else if (query().trim().length >= 2 && results().length === 0) {
              <div class="pg-card-soft pg-muted">
                Nessun Comandante trovato per "{{ query() }}". Prova con il nome inglese della carta.
              </div>
            }

            <!-- Visual Card Results -->
            <div class="pg-stack" style="gap: 10px">
              @for (item of enrichedResults(); track item.card.scryfallId) {
                <button
                  type="button"
                  class="pg-card pg-picker-card"
                  (click)="pickCard(item.card)"
                >
                  @if (item.card.imageUrl) {
                    <img class="pg-cmd-thumb" [src]="item.card.imageUrl" [alt]="item.card.name" loading="lazy" />
                  }
                  <div class="pg-picker-info">
                    <div class="pg-row-between" style="align-items: flex-start">
                      <strong style="font-size: 15px; text-align: left">{{ item.card.name }}</strong>
                      <div class="pg-pips">
                        @for (c of item.card.colorIdentity; track c) {
                          <span class="pg-pip pg-pip-{{ c }}">{{ c }}</span>
                        }
                      </div>
                    </div>
                    <div class="pg-muted" style="font-size: 12px; text-align: left">{{ item.card.typeLine }}</div>
                    <div style="margin-top: 6px; text-align: left">
                      @if (item.legality.isLegal && !item.card.isGameChanger && !item.card.isBannedCommander) {
                        <span class="pg-badge pg-badge-success">Legale Bracket 2</span>
                      } @else if (item.legality.status === 'game_changer' || item.card.isGameChanger) {
                        <span class="pg-badge pg-badge-warning">Game Changer — Verifica Bracket 2</span>
                      } @else {
                        <span class="pg-badge pg-badge-danger">Vietata nella banlist</span>
                      }
                    </div>
                  </div>
                </button>
              }
            </div>
          </div>
        </ion-content>
      </ng-template>
    </ion-modal>
  `,
  styles: [
    `
      .pg-picker-card {
        display: flex;
        align-items: center;
        gap: 12px;
        width: 100%;
        padding: 12px;
        text-align: left;
        cursor: pointer;
        transition: border-color 140ms ease, transform 100ms ease;
      }
      .pg-picker-card:hover {
        border-color: var(--pg-accent);
      }
      .pg-picker-card:active {
        transform: scale(0.99);
      }
      .pg-picker-info {
        flex: 1;
        min-width: 0;
      }
    `,
  ],
})
export class CommanderPickerModalComponent implements OnDestroy {
  private readonly scryfall = inject(ScryfallService);
  private readonly banlist = inject(BanlistStore);

  readonly isOpen = input<boolean>(false);
  readonly currentCommander = input<CommanderSelection | null>(null);
  readonly currentPartner = input<CommanderSelection | null>(null);

  readonly saved = output<CommanderPickResult>();
  readonly closed = output<void>();

  readonly query = signal('');
  readonly loading = signal(false);
  readonly results = signal<ScryfallCardSummary[]>([]);
  readonly slot = signal<'main' | 'partner'>('main');
  readonly draftMain = signal<CommanderSelection | null>(null);
  readonly draftPartner = signal<CommanderSelection | null>(null);

  private debounceTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect(() => {
      if (this.isOpen()) {
        this.draftMain.set(this.currentCommander());
        this.draftPartner.set(this.currentPartner());
        this.slot.set('main');
      }
    });
  }

  readonly enrichedResults = computed<
    Array<{ card: ScryfallCardSummary; legality: LegalityCheckResult }>
  >(() =>
    this.results().map((card) => ({
      card,
      legality: this.banlist.checkCardLegality(card.name, card.oracleId),
    })),
  );

  onQueryChange(value: string): void {
    this.query.set(value);
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }
    const trimmed = value.trim();
    if (trimmed.length < 2) {
      this.results.set([]);
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.debounceTimer = setTimeout(async () => {
      try {
        const res = await this.scryfall.searchCommanders(trimmed);
        this.results.set(res);
      } finally {
        this.loading.set(false);
      }
    }, 300);
  }

  pickCard(card: ScryfallCardSummary): void {
    const sel: CommanderSelection = {
      name: card.name,
      oracleId: card.oracleId,
      imageUrl: card.imageUrl,
      colorIdentity: card.colorIdentity,
    };
    if (this.slot() === 'main') {
      this.draftMain.set(sel);
      if (!this.draftPartner()) {
        // Immediate 1-tap apply when picking primary commander without partner
        this.saved.emit({ commander: sel, partner: null });
        this.close();
      }
    } else {
      this.draftPartner.set(sel);
    }
  }

  confirmSelection(): void {
    this.saved.emit({
      commander: this.draftMain(),
      partner: this.draftPartner(),
    });
    this.close();
  }

  close(): void {
    this.closed.emit();
  }

  onDismiss(): void {
    this.closed.emit();
  }

  ngOnDestroy(): void {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }
  }
}
