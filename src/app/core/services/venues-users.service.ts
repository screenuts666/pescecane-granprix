import { Injectable, inject, signal } from '@angular/core';
import {
  deleteDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { envCollection, envDoc, getFirebaseDb } from '../firebase.client';
import {
  ChampionshipLedgerDoc,
  SeasonDoc,
  UserDoc,
  UserRole,
  VenueDoc,
} from '../models/firestore.models';
import { DEFAULT_VENUE, buildDefaultSeason } from '../seeds/initial-seed.data';
import { AuthStore } from './auth.store';
import { ConfigStore } from './config.store';

@Injectable({ providedIn: 'root' })
export class VenuesUsersService {
  private readonly db = getFirebaseDb();
  private readonly auth = inject(AuthStore);
  private readonly config = inject(ConfigStore);

  readonly venues = signal<VenueDoc[]>([DEFAULT_VENUE]);
  readonly users = signal<UserDoc[]>([]);
  readonly seasons = signal<SeasonDoc[]>([buildDefaultSeason()]);
  readonly ledgerEntries = signal<ChampionshipLedgerDoc[]>([]);

  constructor() {
    onSnapshot(
      envCollection(this.db, 'venues'),
      (snap) => {
        if (!snap.empty) {
          this.venues.set(
            snap.docs
              .map((d) => d.data() as VenueDoc)
              .sort((a, b) => a.name.localeCompare(b.name)),
          );
        } else {
          this.venues.set([DEFAULT_VENUE]);
        }
      },
      () => this.venues.set([DEFAULT_VENUE]),
    );

    onSnapshot(
      envCollection(this.db, 'users'),
      (snap) => {
        this.users.set(
          snap.docs
            .map((d) => d.data() as UserDoc)
            .sort((a, b) => (a.nickname || a.email).localeCompare(b.nickname || b.email)),
        );
      },
      () => this.users.set([]),
    );

    onSnapshot(
      envCollection(this.db, 'seasons'),
      (snap) => {
        if (!snap.empty) {
          this.seasons.set(
            snap.docs.map((d) => d.data() as SeasonDoc).sort((a, b) => b.year - a.year),
          );
        }
      },
      () => this.seasons.set([buildDefaultSeason()]),
    );

    onSnapshot(
      envCollection(this.db, 'championship_ledger'),
      (snap) => {
        this.ledgerEntries.set(snap.docs.map((d) => d.data() as ChampionshipLedgerDoc));
      },
      () => this.ledgerEntries.set([]),
    );
  }

  async saveVenue(venue: VenueDoc): Promise<void> {
    await setDoc(envDoc(this.db, 'venues', venue.id), {
      ...venue,
      createdAt: venue.createdAt ?? serverTimestamp(),
    });
  }

  async deleteVenue(venueId: string): Promise<void> {
    await deleteDoc(envDoc(this.db, 'venues', venueId));
  }

  async updateUserRole(
    uid: string,
    role: UserRole,
    isGlobalMaster: boolean,
    managedVenueIds: string[],
  ): Promise<void> {
    await updateDoc(envDoc(this.db, 'users', uid), {
      role,
      isGlobalMaster: role === 'supermaster_dev' ? true : isGlobalMaster,
      managedVenueIds: role === 'master' ? managedVenueIds : [],
      updatedAt: serverTimestamp(),
    });
  }

  async writeChampionshipLedgerEntries(entries: ChampionshipLedgerDoc[]): Promise<void> {
    if (entries.length === 0) return;
    for (let i = 0; i < entries.length; i += 400) {
      const batch = writeBatch(this.db);
      for (const entry of entries.slice(i, i + 400)) {
        batch.set(envDoc(this.db, 'championship_ledger', entry.id), entry);
      }
      await batch.commit();
    }
  }

  canReadChampionshipPreview(): boolean {
    return (
      this.config.appConfig().annualChampionshipEnabled || this.auth.isSupermaster()
    );
  }
}
