import { Injectable } from '@angular/core';
import { doc, getDoc, getDocs, collection, serverTimestamp, writeBatch } from 'firebase/firestore';
import { getFirebaseDb } from '../firebase.client';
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

@Injectable({ providedIn: 'root' })
export class SeedBootstrapService {
  private readonly db = getFirebaseDb();

  async bootstrapFirestoreSeed(uid: string): Promise<string> {
    const batch = writeBatch(this.db);

    const appSnap = await getDoc(doc(this.db, 'config', 'app'));
    if (!appSnap.exists()) {
      batch.set(doc(this.db, 'config', 'app'), {
        ...DEFAULT_APP_CONFIG,
        updatedAt: serverTimestamp(),
        updatedBy: uid,
      });
    }

    const themeSnap = await getDoc(doc(this.db, 'config', 'theme'));
    if (!themeSnap.exists()) {
      batch.set(doc(this.db, 'config', 'theme'), {
        ...DEFAULT_THEME_CONFIG,
        updatedAt: serverTimestamp(),
        updatedBy: uid,
      });
    }

    const scoringSnap = await getDoc(doc(this.db, 'config', 'scoring'));
    if (!scoringSnap.exists()) {
      batch.set(doc(this.db, 'config', 'scoring'), {
        ...DEFAULT_SCORING_CONFIG,
        updatedAt: serverTimestamp(),
        updatedBy: uid,
      });
    }

    const rulesSnap = await getDoc(doc(this.db, 'config', 'rules_commander'));
    if (!rulesSnap.exists()) {
      batch.set(doc(this.db, 'config', 'rules_commander'), {
        ...DEFAULT_COMMANDER_RULES,
        updatedAt: serverTimestamp(),
        updatedBy: uid,
      });
    }

    const venueSnap = await getDoc(doc(this.db, 'venues', DEFAULT_VENUE.id));
    if (!venueSnap.exists()) {
      batch.set(doc(this.db, 'venues', DEFAULT_VENUE.id), {
        ...DEFAULT_VENUE,
        createdAt: serverTimestamp(),
      });
    }

    const season = buildDefaultSeason();
    const seasonSnap = await getDoc(doc(this.db, 'seasons', season.id));
    if (!seasonSnap.exists()) {
      batch.set(doc(this.db, 'seasons', season.id), season);
    }

    const event = buildDefaultFeaturedEvent();
    const eventSnap = await getDoc(doc(this.db, 'events', event.id));
    if (!eventSnap.exists()) {
      batch.set(doc(this.db, 'events', event.id), {
        ...event,
        createdBy: uid,
      });
    }

    await batch.commit();

    // Banlist cards (102 items) if collection is empty
    const existingBan = await getDocs(collection(this.db, 'banlist_cards'));
    let banSeeded = 0;
    if (existingBan.empty) {
      const cards = buildInitialBanlistCards();
      for (let i = 0; i < cards.length; i += 400) {
        const b = writeBatch(this.db);
        for (const c of cards.slice(i, i + 400)) {
          b.set(doc(this.db, 'banlist_cards', c.oracleId), {
            ...c,
            updatedBy: uid,
          });
        }
        await b.commit();
      }
      banSeeded = cards.length;
    }

    return `Seed Firestore completato (config, sede, stagione, 2° Pescecane GP${banSeeded > 0 ? `, +${banSeeded} carte banlist/GC` : ''}).`;
  }
}
