import { Injectable, computed, inject, signal } from '@angular/core';
import {
  Timestamp,
  deleteDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { envCollection, envDoc, getFirebaseDb } from '../firebase.client';
import { BanCardStatus, BanlistCardDoc } from '../models/firestore.models';
import { buildInitialBanlistCards, slugifyCardKey } from '../seeds/initial-seed.data';
import { ScryfallCardSummary, ScryfallService } from './scryfall.service';

export interface ScryfallSyncDiffPreview {
  added: Array<{ card: ScryfallCardSummary; status: 'banned_wotc' | 'game_changer' }>;
  updatedCount: number;
  removedUpstream: BanlistCardDoc[];
  seedIdsToReplace: string[];
  preservedCustomCount: number;
  totalIncoming: number;
}

export interface LegalityCheckResult {
  isLegal: boolean;
  status: BanCardStatus | 'legal';
  message: string | null;
}

@Injectable({ providedIn: 'root' })
export class BanlistStore {
  private readonly db = getFirebaseDb();
  private readonly scryfall = inject(ScryfallService);

  readonly cards = signal<BanlistCardDoc[]>(buildInitialBanlistCards());
  readonly usingSeedFallback = signal<boolean>(true);
  readonly syncing = signal<boolean>(false);

  readonly bannedWotcCount = computed(
    () => this.cards().filter((c) => c.status === 'banned_wotc').length,
  );
  readonly gameChangerCount = computed(
    () => this.cards().filter((c) => c.status === 'game_changer').length,
  );
  readonly customCount = computed(
    () =>
      this.cards().filter(
        (c) => c.status === 'banned_pescecane' || c.status === 'unbanned_pescecane',
      ).length,
  );
  readonly newHighlightCount = computed(
    () => this.cards().filter((c) => c.isNewHighlight).length,
  );

  constructor() {
    onSnapshot(
      envCollection(this.db, 'banlist_cards'),
      (snap) => {
        if (snap.empty) {
          this.cards.set(buildInitialBanlistCards());
          this.usingSeedFallback.set(true);
        } else {
          const list = snap.docs
            .map((d) => d.data() as BanlistCardDoc)
            .sort((a, b) => a.name.localeCompare(b.name));
          this.cards.set(list);
          this.usingSeedFallback.set(false);
        }
      },
      () => {
        this.cards.set(buildInitialBanlistCards());
        this.usingSeedFallback.set(true);
      },
    );
  }

  checkCardLegality(name: string, oracleId?: string): LegalityCheckResult {
    const norm = name.trim().toLowerCase();
    const match = this.cards().find(
      (c) =>
        (oracleId && c.oracleId === oracleId) ||
        c.name.toLowerCase() === norm ||
        c.name.toLowerCase().startsWith(`${norm} //`),
    );
    if (!match) {
      return { isLegal: true, status: 'legal', message: null };
    }
    if (match.status === 'unbanned_pescecane') {
      return { isLegal: true, status: 'unbanned_pescecane', message: null };
    }
    if (match.status === 'banned_wotc') {
      return {
        isLegal: false,
        status: 'banned_wotc',
        message: `${match.name} è bannata nella banlist ufficiale Commander.`,
      };
    }
    if (match.status === 'game_changer') {
      return {
        isLegal: false,
        status: 'game_changer',
        message: `${match.name} è un Game Changer (non ammesso in Bracket 2 puro).`,
      };
    }
    return {
      isLegal: false,
      status: 'banned_pescecane',
      message: `${match.name} è bannata dal regolamento custom Pescecane.`,
    };
  }

  async previewScryfallSync(): Promise<ScryfallSyncDiffPreview> {
    this.syncing.set(true);
    try {
      const { bannedCommander, gameChangers } =
        await this.scryfall.fetchOfficialBanAndGameChangers();

      const currentCards = this.usingSeedFallback() ? [] : this.cards();
      const byOracle = new Map<string, BanlistCardDoc>();
      const byName = new Map<string, BanlistCardDoc>();
      for (const c of currentCards) {
        byOracle.set(c.oracleId, c);
        byName.set(c.name.toLowerCase(), c);
      }

      const incomingMap = new Map<
        string,
        { card: ScryfallCardSummary; status: 'banned_wotc' | 'game_changer' }
      >();

      for (const gc of gameChangers) {
        incomingMap.set(gc.oracleId, { card: gc, status: 'game_changer' });
      }
      for (const ban of bannedCommander) {
        // Banned takes precedence if both flags appear
        incomingMap.set(ban.oracleId, { card: ban, status: 'banned_wotc' });
      }

      const added: ScryfallSyncDiffPreview['added'] = [];
      let updatedCount = 0;
      const seedIdsToReplace: string[] = [];

      for (const [oracleId, item] of incomingMap.entries()) {
        const existingByOracle = byOracle.get(oracleId);
        const existingByName = byName.get(item.card.name.toLowerCase());

        if (existingByOracle?.source === 'custom_override') {
          continue; // Always preserve custom Pescecane override
        }

        if (!existingByOracle) {
          if (existingByName && existingByName.oracleId.startsWith('seed-')) {
            seedIdsToReplace.push(existingByName.oracleId);
            updatedCount++;
          } else {
            added.push(item);
          }
        } else if (existingByOracle.status !== item.status || !existingByOracle.imageUrl) {
          updatedCount++;
        }
      }

      const removedUpstream: BanlistCardDoc[] = [];
      let preservedCustomCount = 0;
      for (const existing of currentCards) {
        if (existing.source === 'custom_override') {
          preservedCustomCount++;
          continue;
        }
        if (existing.oracleId.startsWith('seed-')) continue;
        if (!incomingMap.has(existing.oracleId)) {
          removedUpstream.push(existing);
        }
      }

      return {
        added,
        updatedCount,
        removedUpstream,
        seedIdsToReplace,
        preservedCustomCount,
        totalIncoming: incomingMap.size,
      };
    } finally {
      this.syncing.set(false);
    }
  }

  async applyScryfallSync(
    preview: ScryfallSyncDiffPreview,
    updatedByUid: string,
  ): Promise<void> {
    this.syncing.set(true);
    try {
      const { bannedCommander, gameChangers } =
        await this.scryfall.fetchOfficialBanAndGameChangers();

      const existingMap = new Map<string, BanlistCardDoc>();
      for (const c of this.cards()) {
        existingMap.set(c.oracleId, c);
      }

      const addedOracleIds = new Set(preview.added.map((a) => a.card.oracleId));
      const ops: Array<{ type: 'set' | 'delete'; oracleId: string; data?: BanlistCardDoc }> = [];
      const now = Timestamp.now();
      const highlightUntil = Timestamp.fromDate(new Date(Date.now() + 14 * 24 * 3600 * 1000));

      for (const seedId of preview.seedIdsToReplace) {
        ops.push({ type: 'delete', oracleId: seedId });
      }
      for (const rem of preview.removedUpstream) {
        ops.push({ type: 'delete', oracleId: rem.oracleId });
      }

      const mergeList = [
        ...gameChangers.map((card) => ({ card, status: 'game_changer' as const })),
        ...bannedCommander.map((card) => ({ card, status: 'banned_wotc' as const })),
      ];

      const dedup = new Map<
        string,
        { card: ScryfallCardSummary; status: 'banned_wotc' | 'game_changer' }
      >();
      for (const item of mergeList) {
        dedup.set(item.card.oracleId, item);
      }

      for (const [oracleId, { card, status }] of dedup.entries()) {
        const existing = existingMap.get(oracleId);
        if (existing?.source === 'custom_override') continue;

        const isNew = addedOracleIds.has(oracleId);
        ops.push({
          type: 'set',
          oracleId,
          data: {
            oracleId,
            scryfallId: card.scryfallId,
            name: card.name,
            imageUrl: card.imageUrl,
            manaCost: card.manaCost,
            typeLine: card.typeLine,
            status,
            source: 'scryfall_sync',
            isNewHighlight: isNew || (existing?.isNewHighlight ?? false),
            highlightUntil: isNew ? highlightUntil : existing?.highlightUntil ?? null,
            reasonNote:
              status === 'banned_wotc'
                ? 'Banlist ufficiale Commander WotC'
                : 'Lista ufficiale Game Changers (0 in Bracket 2)',
            addedAt: existing?.addedAt ?? now,
            updatedAt: now,
            updatedBy: updatedByUid,
          },
        });
      }

      // Firestore batch limit is 500 ops
      for (let i = 0; i < ops.length; i += 400) {
        const chunk = ops.slice(i, i + 400);
        const batch = writeBatch(this.db);
        for (const op of chunk) {
          const ref = envDoc(this.db, 'banlist_cards', op.oracleId);
          if (op.type === 'delete') {
            batch.delete(ref);
          } else if (op.data) {
            batch.set(ref, op.data);
          }
        }
        await batch.commit();
      }
    } finally {
      this.syncing.set(false);
    }
  }

  async upsertCustomOverride(
    card: ScryfallCardSummary,
    status: 'banned_pescecane' | 'unbanned_pescecane',
    reasonNote: string,
    updatedByUid: string,
  ): Promise<void> {
    const id = card.oracleId || `custom-${slugifyCardKey(card.name)}`;
    const now = Timestamp.now();
    const docData: BanlistCardDoc = {
      oracleId: id,
      scryfallId: card.scryfallId,
      name: card.name,
      imageUrl: card.imageUrl,
      manaCost: card.manaCost,
      typeLine: card.typeLine,
      status,
      source: 'custom_override',
      isNewHighlight: true,
      highlightUntil: Timestamp.fromDate(new Date(Date.now() + 14 * 24 * 3600 * 1000)),
      reasonNote: reasonNote.trim() || 'Override Regolamento Pescecane',
      addedAt: now,
      updatedAt: now,
      updatedBy: updatedByUid,
    };
    await setDoc(envDoc(this.db, 'banlist_cards', id), {
      ...docData,
      updatedAt: serverTimestamp(),
    });
  }

  async removeCard(oracleId: string): Promise<void> {
    await deleteDoc(envDoc(this.db, 'banlist_cards', oracleId));
  }
}
