import { Injectable } from '@angular/core';
import { Timestamp, getDoc, getDocs, serverTimestamp, writeBatch } from 'firebase/firestore';
import {
  APP_ENVIRONMENT,
  envCollection,
  envDoc,
  getFirebaseDb,
} from '../firebase.client';
import { RegistrationDoc } from '../models/firestore.models';
import {
  DEFAULT_APP_CONFIG,
  DEFAULT_COMMANDER_RULES,
  DEFAULT_SCORING_CONFIG,
  DEFAULT_THEME_CONFIG,
  DEFAULT_VENUE,
  buildDefaultFeaturedEvent,
  buildDefaultSeason,
  buildInitialBanlistCards,
} from '../seeds/initial-seed.data';

const DEV_SAMPLE_COMMANDERS: Array<{ name: string; colors: string[] }> = [
  { name: 'Lathril, Blade of the Elves', colors: ['B', 'G'] },
  { name: 'Pantlaza, Sun-Favored', colors: ['R', 'G', 'W'] },
  { name: 'Alela, Cunning Conqueror', colors: ['U', 'B'] },
  { name: 'Henzie "Toolbox" Torre', colors: ['B', 'R', 'G'] },
  { name: 'Krenko, Mob Boss', colors: ['R'] },
  { name: 'Giada, Font of Hope', colors: ['W'] },
  { name: 'Muldrotha, the Gravetide', colors: ['U', 'B', 'G'] },
  { name: 'Isshin, Two Heavens as One', colors: ['R', 'W', 'B'] },
  { name: 'Miirym, Sentinel Wyrm', colors: ['G', 'U', 'R'] },
  { name: 'Teysa Karlov', colors: ['W', 'B'] },
];

@Injectable({ providedIn: 'root' })
export class SeedBootstrapService {
  private readonly db = getFirebaseDb();

  async bootstrapFirestoreSeed(uid: string): Promise<string> {
    try {
      const batch = writeBatch(this.db);

      const appSnap = await getDoc(envDoc(this.db, 'config', 'app'));
      if (!appSnap.exists()) {
        batch.set(envDoc(this.db, 'config', 'app'), {
          ...DEFAULT_APP_CONFIG,
          updatedAt: serverTimestamp(),
          updatedBy: uid,
        });
      }

      const themeSnap = await getDoc(envDoc(this.db, 'config', 'theme'));
      const existingTheme = themeSnap.exists()
        ? (themeSnap.data() as { schemaVersion?: number; accentColorHex?: string })
        : null;
      if (
        !themeSnap.exists() ||
        !existingTheme?.schemaVersion ||
        existingTheme.schemaVersion < 3 ||
        existingTheme.accentColorHex === '#E63946'
      ) {
        batch.set(envDoc(this.db, 'config', 'theme'), {
          ...DEFAULT_THEME_CONFIG,
          updatedAt: serverTimestamp(),
          updatedBy: uid,
        });
      }

      const scoringSnap = await getDoc(envDoc(this.db, 'config', 'scoring'));
      if (!scoringSnap.exists()) {
        batch.set(envDoc(this.db, 'config', 'scoring'), {
          ...DEFAULT_SCORING_CONFIG,
          updatedAt: serverTimestamp(),
          updatedBy: uid,
        });
      }

      const rulesSnap = await getDoc(envDoc(this.db, 'config', 'rules_commander'));
      if (!rulesSnap.exists()) {
        batch.set(envDoc(this.db, 'config', 'rules_commander'), {
          ...DEFAULT_COMMANDER_RULES,
          updatedAt: serverTimestamp(),
          updatedBy: uid,
        });
      }

      const venueSnap = await getDoc(envDoc(this.db, 'venues', DEFAULT_VENUE.id));
      if (!venueSnap.exists()) {
        batch.set(envDoc(this.db, 'venues', DEFAULT_VENUE.id), {
          ...DEFAULT_VENUE,
          createdAt: serverTimestamp(),
        });
      }

      const season = buildDefaultSeason();
      const seasonSnap = await getDoc(envDoc(this.db, 'seasons', season.id));
      if (!seasonSnap.exists()) {
        batch.set(envDoc(this.db, 'seasons', season.id), season);
      }

      const event = buildDefaultFeaturedEvent();
      const eventSnap = await getDoc(envDoc(this.db, 'events', event.id));
      if (!eventSnap.exists()) {
        batch.set(envDoc(this.db, 'events', event.id), {
          ...event,
          createdBy: uid,
        });
      }

      await batch.commit();

      const existingBan = await getDocs(envCollection(this.db, 'banlist_cards'));
      let banSeeded = 0;
      if (existingBan.empty) {
        const cards = buildInitialBanlistCards();
        for (let i = 0; i < cards.length; i += 400) {
          const b = writeBatch(this.db);
          for (const c of cards.slice(i, i + 400)) {
            b.set(envDoc(this.db, 'banlist_cards', c.oracleId), {
              ...c,
              updatedBy: uid,
            });
          }
          await b.commit();
        }
        banSeeded = cards.length;
      }

      return `[${APP_ENVIRONMENT.label}] Seed Firestore completato (config, sede, stagione, 2° Pescecane GP${banSeeded > 0 ? `, +${banSeeded} carte banlist/GC` : ''}).`;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(
        `Bootstrap fallito su env="${APP_ENVIRONMENT.firestoreEnv}" (uid=${uid}): ${msg}`
      );
    }
  }

  /**
   * DEV SANDBOX ONLY: creates N checked-in mock players to test 4p/3p pods, OMW%, and Top 8 Draft.
   */
  async seedDevTestPlayers(eventId: string, count = 17): Promise<string> {
    if (!APP_ENVIRONMENT.isDevEnv) {
      throw new Error('Operazione consentita esclusivamente in ambiente DEV.');
    }

    const batch = writeBatch(this.db);
    const now = Timestamp.now();

    for (let i = 1; i <= count; i++) {
      const uid = `dev-player-${String(i).padStart(2, '0')}`;
      const cmd = DEV_SAMPLE_COMMANDERS[(i - 1) % DEV_SAMPLE_COMMANDERS.length];
      const reg: RegistrationDoc = {
        uid,
        displayName: `Tester ${String(i).padStart(2, '0')}`,
        nickname: `Tester ${String(i).padStart(2, '0')}`,
        wizardsCompanionId: `tester${i}@dev.local`,
        status: 'checked_in',
        waitlistOrder: i,
        commander: {
          name: cmd.name,
          oracleId: `dev-ora-${i}`,
          imageUrl: '',
          colorIdentity: cmd.colors,
        },
        partnerCommander: null,
        combinedColorIdentity: cmd.colors,
        commanderLegalityWarning: null,
        draftColorsPlayed: [],
        commanderLocked: false,
        specialBadges: [],
        manualTieBreakRank: null,
        stats: {
          roundsPlayed: 0,
          wins: 0,
          draws: 0,
          losses: 0,
          points: 0,
          omwPercent: 0,
          gwPercent: 0,
          ogwPercent: 0,
          finalRank: null,
          madeTop8: false,
        },
        checkedInAt: now,
      };
      batch.set(envDoc(this.db, 'events', eventId, 'registrations', uid), {
        ...reg,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const existingRegs = await getDocs(envCollection(this.db, 'events', eventId, 'registrations'));
    const totalCount = Math.max(existingRegs.size, count);
    batch.update(envDoc(this.db, 'events', eventId), {
      registeredCount: totalCount,
      checkedInCount: totalCount,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return `Creati ${count} giocatori test con Check-in Confermato su DEV (ideale per testare pod 4p+3p e Top 8).`;
  }

  /**
   * DEV SANDBOX ONLY: wipes registrations/rounds/matches/announcements of an event and resets counters.
   */
  async resetDevEventProgress(eventId: string): Promise<string> {
    if (!APP_ENVIRONMENT.isDevEnv) {
      throw new Error('Operazione consentita esclusivamente in ambiente DEV.');
    }

    const subNames = ['registrations', 'rounds', 'matches', 'announcements'] as const;
    for (const sub of subNames) {
      const snap = await getDocs(envCollection(this.db, 'events', eventId, sub));
      if (!snap.empty) {
        for (let i = 0; i < snap.docs.length; i += 400) {
          const b = writeBatch(this.db);
          for (const d of snap.docs.slice(i, i + 400)) {
            b.delete(d.ref);
          }
          await b.commit();
        }
      }
    }

    const b = writeBatch(this.db);
    b.update(envDoc(this.db, 'events', eventId), {
      status: 'registration_open',
      currentRoundNumber: 0,
      registeredCount: 0,
      waitlistedCount: 0,
      checkedInCount: 0,
      'timer.status': 'idle',
      'timer.targetEndAt': null,
      updatedAt: serverTimestamp(),
    });
    await b.commit();

    return 'Evento DEV ripulito e riportato allo stato iniziale.';
  }
}
