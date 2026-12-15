import { Component, effect, input, output, signal } from '@angular/core';
import {
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonModal,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { MatchDoc, MatchOutcome } from '../core/models/firestore.models';

interface PendingProposal {
  label: string;
  sublabel: string;
  outcome: MatchOutcome;
}

@Component({
  selector: 'app-report-result-modal',
  standalone: true,
  imports: [IonModal, IonHeader, IonToolbar, IonTitle, IonButtons, IonContent, IonIcon],
  template: `
    <ion-modal [isOpen]="isOpen()" (didDismiss)="onDismiss()">
      <ng-template>
        <ion-header>
          <ion-toolbar>
            <ion-title>
              {{ match()?.bracketSlot ? match()!.bracketSlot : 'Tavolo ' + (match()?.tableNumber ?? '') }}
            </ion-title>
            <ion-buttons slot="end">
              <button type="button" class="pg-btn pg-btn-sm pg-btn-ghost" (click)="close()">
                Chiudi
              </button>
            </ion-buttons>
          </ion-toolbar>
        </ion-header>

        <ion-content>
          @if (match(); as m) {
            <div class="pg-container pg-stack">
              @if (!pending()) {
                <div>
                  <span class="pg-kicker">Passaggio 1 di 2</span>
                  <h2 class="pg-display" style="font-size: 20px; margin-top: 2px">
                    Com'è finita la partita?
                  </h2>
                  <p class="pg-muted" style="margin-top: 4px">
                    Seleziona l'esito del tavolo. Nella schermata successiva potrai ricontrollare prima di inviare.
                  </p>
                </div>

                @if (m.matchType === 'commander_pod') {
                  <div class="pg-stack" style="gap: 10px">
                    @for (p of m.players; track p.uid) {
                      <button
                        type="button"
                        class="pg-card pg-choice-row"
                        (click)="choosePodWinner(p.uid, p.nickname, p.commanderName)"
                      >
                        <div class="pg-row" style="gap: 12px">
                          <span class="pg-avatar">{{ initialOf(p.nickname) }}</span>
                          <div style="text-align: left">
                            <div style="font-weight: 700; font-size: 15px">Vince {{ p.nickname }}</div>
                            @if (p.commanderName) {
                              <div class="pg-muted" style="font-size: 12px">{{ p.commanderName }}</div>
                            }
                          </div>
                        </div>
                        <ion-icon name="chevron-forward-outline" style="color: var(--pg-text-dim)" />
                      </button>
                    }

                    <button type="button" class="pg-card-soft pg-choice-row" (click)="chooseDraw()">
                      <div class="pg-row" style="gap: 12px">
                        <span class="pg-avatar" style="background: var(--pg-warning-soft); color: var(--pg-warning)">=</span>
                        <div style="text-align: left">
                          <div style="font-weight: 700; font-size: 15px">Pareggio (Tempo scaduto)</div>
                          <div class="pg-muted" style="font-size: 12px">1 punto a ciascun giocatore al tavolo</div>
                        </div>
                      </div>
                      <ion-icon name="chevron-forward-outline" style="color: var(--pg-text-dim)" />
                    </button>
                  </div>
                } @else {
                  <!-- 1v1 Bo3 (Top 8 Draft or Limited Standalone) -->
                  <div class="pg-stack" style="gap: 12px">
                    @for (p of m.players; track p.uid) {
                      <div class="pg-card pg-stack" style="gap: 10px">
                        <div class="pg-row" style="gap: 10px">
                          <span class="pg-avatar">{{ initialOf(p.nickname) }}</span>
                          <strong>{{ p.nickname }}</strong>
                        </div>
                        <div class="pg-grid-2" style="gap: 8px">
                          <button
                            type="button"
                            class="pg-btn pg-btn-soft"
                            (click)="chooseBo3Winner(m, p.uid, p.nickname, 2, 0)"
                          >
                            Vince 2 – 0
                          </button>
                          <button
                            type="button"
                            class="pg-btn pg-btn-ghost"
                            (click)="chooseBo3Winner(m, p.uid, p.nickname, 2, 1)"
                          >
                            Vince 2 – 1
                          </button>
                        </div>
                      </div>
                    }
                  </div>
                }
              } @else {
                <!-- Step 2: Confirmation Guard -->
                <div class="pg-card-accent pg-stack" style="gap: 14px">
                  <div>
                    <span class="pg-kicker">Passaggio 2 di 2 · Conferma</span>
                    <h2 class="pg-display" style="font-size: 22px; margin-top: 4px">
                      {{ pending()!.label }}
                    </h2>
                    <p class="pg-muted" style="margin-top: 4px">{{ pending()!.sublabel }}</p>
                  </div>

                  <div class="pg-card-soft pg-muted" style="font-size: 13px">
                    {{
                      isMasterConfirm()
                        ? 'Stai confermando direttamente il risultato ufficiale in classifica.'
                        : 'La proposta verrà inviata alla Regia Master per la convalida finale.'
                    }}
                  </div>

                  <div class="pg-stack" style="gap: 8px">
                    <button
                      type="button"
                      class="pg-btn pg-btn-primary pg-btn-block"
                      [disabled]="submitting()"
                      (click)="submitConfirmed()"
                    >
                      <ion-icon name="checkmark-circle-outline" />
                      <span>
                        {{ submitting() ? 'Invio in corso...' : isMasterConfirm() ? 'Conferma Risultato Ufficiale' : 'Invia al Master' }}
                      </span>
                    </button>
                    <button
                      type="button"
                      class="pg-btn pg-btn-ghost pg-btn-block"
                      [disabled]="submitting()"
                      (click)="pending.set(null)"
                    >
                      Cambia scelta
                    </button>
                  </div>
                </div>
              }
            </div>
          }
        </ion-content>
      </ng-template>
    </ion-modal>
  `,
  styles: [
    `
      .pg-choice-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        width: 100%;
        padding: 13px 15px;
        cursor: pointer;
        transition: border-color 140ms ease, transform 100ms ease;
      }
      .pg-choice-row:hover {
        border-color: var(--pg-accent);
      }
      .pg-choice-row:active {
        transform: scale(0.99);
      }
    `,
  ],
})
export class ReportResultModalComponent {
  readonly isOpen = input<boolean>(false);
  readonly match = input<MatchDoc | null>(null);
  readonly isMasterConfirm = input<boolean>(false);

  readonly submitted = output<{ match: MatchDoc; outcome: MatchOutcome }>();
  readonly closed = output<void>();

  readonly pending = signal<PendingProposal | null>(null);
  readonly submitting = signal<boolean>(false);

  constructor() {
    effect(() => {
      if (this.isOpen()) {
        this.pending.set(null);
        this.submitting.set(false);
      }
    });
  }

  initialOf(name: string): string {
    return (name || '?').trim().charAt(0).toUpperCase();
  }

  choosePodWinner(uid: string, nickname: string, commander?: string): void {
    this.pending.set({
      label: `Vince ${nickname}`,
      sublabel: commander ? `Comandante: ${commander}` : 'Vittoria al tavolo Commander',
      outcome: { outcomeType: 'winner', winnerUid: uid },
    });
  }

  chooseDraw(): void {
    this.pending.set({
      label: 'Pareggio al tavolo',
      sublabel: 'Tempo scaduto senza vincitore (+1 punto a tutti)',
      outcome: { outcomeType: 'draw', winnerUid: null },
    });
  }

  chooseBo3Winner(m: MatchDoc, winnerUid: string, nickname: string, w: number, l: number): void {
    const otherUid = m.playerUids.find((u) => u !== winnerUid);
    const gamesScore: Record<string, number> = { [winnerUid]: w };
    if (otherUid) gamesScore[otherUid] = l;
    this.pending.set({
      label: `Vince ${nickname} (${w} – ${l})`,
      sublabel: 'Match 1v1 al meglio delle 3 partite',
      outcome: { outcomeType: 'bo3_score', winnerUid, gamesScore },
    });
  }

  submitConfirmed(): void {
    const m = this.match();
    const prop = this.pending();
    if (!m || !prop) return;
    this.submitting.set(true);
    this.submitted.emit({ match: m, outcome: prop.outcome });
    this.close();
  }

  close(): void {
    this.closed.emit();
  }

  onDismiss(): void {
    this.closed.emit();
  }
}
