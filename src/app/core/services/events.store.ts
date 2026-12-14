import { Injectable, computed, effect, inject, signal } from '@angular/core';
import {
  Timestamp,
  Unsubscribe,
  deleteDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { buildChampionshipLedgerForEvent } from '../engines/championship.engine';
import { generateCommanderSwissPods } from '../engines/commander-pairing.engine';
import { generateLimitedSwissPairings } from '../engines/limited-swiss.engine';
import {
  RankedRegistration,
  calculateCommanderStandings,
  calculateLimitedStandings,
} from '../engines/standings.engine';
import {
  buildNextBracketRoundMatches,
  generateCrossPodQuarterfinals,
  generateDraftSeating,
} from '../engines/top8-draft.engine';
import { envCollection, envDoc, getFirebaseDb } from '../firebase.client';
import {
  AnnouncementDoc,
  CommanderSelection,
  CommanderTournamentScoring,
  EventDoc,
  EventStatus,
  LimitedTournamentScoring,
  MatchDoc,
  MatchOutcome,
  RegistrationDoc,
  RoundDoc,
  RoundPhase,
} from '../models/firestore.models';
import { buildDefaultFeaturedEvent } from '../seeds/initial-seed.data';
import { AuthStore } from './auth.store';
import { BanlistStore } from './banlist.store';
import { ConfigStore } from './config.store';
import { TimerSoundService } from './timer-sound.service';
import { VenuesUsersService } from './venues-users.service';

@Injectable({ providedIn: 'root' })
export class EventsStore {
  private readonly db = getFirebaseDb();
  private readonly auth = inject(AuthStore);
  private readonly config = inject(ConfigStore);
  private readonly banlist = inject(BanlistStore);
  private readonly venuesUsers = inject(VenuesUsersService);
  private readonly timerSound = inject(TimerSoundService);

  private subUnsubs: Unsubscribe[] = [];
  private prevTimerRemaining: number | null = null;
  private prevTimerEventRound: string | null = null;

  readonly events = signal<EventDoc[]>([buildDefaultFeaturedEvent()]);
  readonly usingSeedEventFallback = signal<boolean>(true);
  readonly selectedEventId = signal<string | null>(null);

  readonly registrations = signal<RegistrationDoc[]>([]);
  readonly rounds = signal<RoundDoc[]>([]);
  readonly matches = signal<MatchDoc[]>([]);
  readonly announcements = signal<AnnouncementDoc[]>([]);

  readonly nowMs = signal<number>(Date.now());
  readonly lastActionError = signal<string | null>(null);

  readonly commanderEvents = computed(() =>
    this.events().filter((e) => e.formatCategory === 'commander' && e.status !== 'cancelled'),
  );

  readonly limitedEvents = computed(() =>
    this.events().filter((e) => e.formatCategory === 'limited' && e.status !== 'cancelled'),
  );

  readonly activeEvent = computed<EventDoc | null>(() => {
    const all = this.events();
    if (all.length === 0) return null;
    const explicit = this.selectedEventId();
    if (explicit) {
      const found = all.find((e) => e.id === explicit);
      if (found) return found;
    }
    const featuredId = this.config.appConfig().activeFeaturedEventId;
    if (featuredId) {
      const featured = all.find((e) => e.id === featuredId);
      if (featured) return featured;
    }
    return this.commanderEvents()[0] ?? all[0];
  });

  readonly activeLimitedEvent = computed<EventDoc | null>(() => {
    const explicit = this.selectedEventId();
    const limited = this.limitedEvents();
    if (explicit) {
      const match = limited.find((e) => e.id === explicit);
      if (match) return match;
    }
    return limited.find((e) => e.status !== 'completed') ?? limited[0] ?? null;
  });

  readonly myRegistration = computed<RegistrationDoc | null>(() => {
    const uid = this.auth.firebaseUser()?.uid;
    if (!uid) return null;
    return this.registrations().find((r) => r.uid === uid) ?? null;
  });

  readonly standings = computed(() => {
    const ev = this.activeEvent();
    const regs = this.registrations().filter((r) => r.status !== 'waitlisted');
    const ms = this.matches();
    if (!ev) {
      return { ranked: [] as RankedRegistration[], hasUnresolvedEighthPlaceTie: false };
    }
    if (ev.formatCategory === 'limited') {
      return calculateLimitedStandings(
        regs,
        ms,
        (ev.scoringSnapshot as LimitedTournamentScoring) ??
          this.config.scoringConfig().limitedTournament,
      );
    }
    return calculateCommanderStandings(
      regs,
      ms,
      (ev.scoringSnapshot as CommanderTournamentScoring) ??
        this.config.scoringConfig().commanderTournament,
      ev.hasTop8Draft,
    );
  });

  readonly timerRemainingSeconds = computed<number>(() => {
    const ev = this.activeEvent();
    if (!ev) return 0;
    const t = ev.timer;
    if (t.status === 'running' && t.targetEndAt) {
      const diff = Math.ceil((t.targetEndAt.toMillis() - this.nowMs()) / 1000);
      return Math.max(0, diff);
    }
    if (t.status === 'expired_active_turn') return 0;
    return Math.max(0, t.remainingSecondsAtPause ?? t.durationSeconds);
  });

  readonly timerFormatted = computed<string>(() => {
    const secs = this.timerRemainingSeconds();
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  });

  readonly isTimerExpired = computed<boolean>(() => {
    const ev = this.activeEvent();
    if (!ev) return false;
    return (
      ev.timer.status === 'expired_active_turn' ||
      (ev.timer.status === 'running' && this.timerRemainingSeconds() <= 0)
    );
  });

  readonly myActiveMatch = computed<MatchDoc | null>(() => {
    const uid = this.auth.firebaseUser()?.uid;
    const ev = this.activeEvent();
    if (!uid || !ev) return null;
    const active = this.matches().filter((m) => m.playerUids.includes(uid));
    if (active.length === 0) return null;
    const openFirst = active.find((m) => m.status !== 'confirmed');
    if (openFirst) return openFirst;
    return active.sort((a, b) => b.roundNumber - a.roundNumber)[0];
  });

  constructor() {
    if (typeof window !== 'undefined') {
      setInterval(() => this.nowMs.set(Date.now()), 1000);
    }

    onSnapshot(
      query(envCollection(this.db, 'events'), orderBy('scheduledAt', 'desc')),
      (snap) => {
        if (snap.empty) {
          this.events.set([buildDefaultFeaturedEvent()]);
          this.usingSeedEventFallback.set(true);
        } else {
          this.events.set(snap.docs.map((d) => d.data() as EventDoc));
          this.usingSeedEventFallback.set(false);
        }
      },
      () => {
        this.events.set([buildDefaultFeaturedEvent()]);
        this.usingSeedEventFallback.set(true);
      },
    );

    effect(() => {
      const ev = this.activeEvent();
      const usingFallback = this.usingSeedEventFallback();
      this.cleanupSubListeners();
      if (!ev || usingFallback) {
        this.registrations.set([]);
        this.rounds.set([]);
        this.matches.set([]);
        this.announcements.set([]);
        return;
      }
      this.subscribeToEventSubs(ev.id);
    });

    effect(() => {
      const ev = this.activeEvent();
      if (!ev) return;
      const key = `${ev.id}#${ev.currentRoundNumber}`;
      const rem = this.timerRemainingSeconds();
      if (this.prevTimerEventRound !== key) {
        this.prevTimerEventRound = key;
        this.prevTimerRemaining = rem;
        return;
      }
      if (
        this.prevTimerRemaining !== null &&
        this.prevTimerRemaining > 0 &&
        rem === 0 &&
        ev.timer.status === 'running'
      ) {
        this.timerSound.playRoundEndGongOnce(key);
      }
      this.prevTimerRemaining = rem;
    });
  }

  selectEvent(eventId: string | null): void {
    this.selectedEventId.set(eventId);
  }

  private cleanupSubListeners(): void {
    for (const u of this.subUnsubs) u();
    this.subUnsubs = [];
  }

  private subscribeToEventSubs(eventId: string): void {
    this.subUnsubs.push(
      onSnapshot(envCollection(this.db, 'events', eventId, 'registrations'), (snap) => {
        this.registrations.set(
          snap.docs
            .map((d) => d.data() as RegistrationDoc)
            .sort((a, b) => a.waitlistOrder - b.waitlistOrder || a.nickname.localeCompare(b.nickname)),
        );
      }),
      onSnapshot(
        query(envCollection(this.db, 'events', eventId, 'rounds'), orderBy('roundNumber', 'asc')),
        (snap) => {
          this.rounds.set(snap.docs.map((d) => d.data() as RoundDoc));
        },
      ),
      onSnapshot(envCollection(this.db, 'events', eventId, 'matches'), (snap) => {
        this.matches.set(
          snap.docs
            .map((d) => d.data() as MatchDoc)
            .sort((a, b) => a.roundNumber - b.roundNumber || a.tableNumber - b.tableNumber),
        );
      }),
      onSnapshot(
        query(envCollection(this.db, 'events', eventId, 'announcements'), orderBy('createdAt', 'desc')),
        (snap) => {
          this.announcements.set(snap.docs.map((d) => d.data() as AnnouncementDoc));
        },
      ),
    );
  }

  private async syncEventCounters(eventId: string, regsOverride?: RegistrationDoc[]): Promise<void> {
    const regs = regsOverride ?? this.registrations();
    const registeredCount = regs.filter(
      (r) => r.status === 'registered' || r.status === 'checked_in',
    ).length;
    const waitlistedCount = regs.filter((r) => r.status === 'waitlisted').length;
    const checkedInCount = regs.filter((r) => r.status === 'checked_in').length;
    await updateDoc(envDoc(this.db, 'events', eventId), {
      registeredCount,
      waitlistedCount,
      checkedInCount,
      updatedAt: serverTimestamp(),
    });
  }

  async registerForEvent(
    event: EventDoc,
    commander?: CommanderSelection | null,
    partnerCommander?: CommanderSelection | null,
  ): Promise<void> {
    const user = this.auth.firebaseUser();
    if (!user) throw new Error('Devi accedere prima di iscriverti.');
    const regs = this.registrations();
    const activeCount = regs.filter(
      (r) => r.status === 'registered' || r.status === 'checked_in',
    ).length;
    const isWaitlist = event.maxCapacity != null && activeCount >= event.maxCapacity;
    const maxOrder = regs.reduce((m, r) => Math.max(m, r.waitlistOrder ?? 0), 0);

    const combinedColorIdentity = Array.from(
      new Set([...(commander?.colorIdentity ?? []), ...(partnerCommander?.colorIdentity ?? [])]),
    );

    const legalityMsgs: string[] = [];
    if (commander) {
      const check = this.banlist.checkCardLegality(commander.name, commander.oracleId);
      if (!check.isLegal && check.message) legalityMsgs.push(check.message);
    }
    if (partnerCommander) {
      const checkP = this.banlist.checkCardLegality(partnerCommander.name, partnerCommander.oracleId);
      if (!checkP.isLegal && checkP.message) legalityMsgs.push(checkP.message);
    }

    const reg: RegistrationDoc = {
      uid: user.uid,
      displayName: user.displayName || this.auth.displayNickname(),
      nickname: this.auth.displayNickname(),
      wizardsCompanionId: this.auth.userDoc()?.wizardsCompanionId ?? '',
      status: isWaitlist ? 'waitlisted' : 'registered',
      waitlistOrder: maxOrder + 1,
      commander: commander ?? null,
      partnerCommander: partnerCommander ?? null,
      combinedColorIdentity,
      commanderLegalityWarning: legalityMsgs.length > 0 ? legalityMsgs.join(' ') : null,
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
      checkedInAt: null,
    };

    await setDoc(envDoc(this.db, 'events', event.id, 'registrations', user.uid), {
      ...reg,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await this.syncEventCounters(event.id, [...regs.filter((r) => r.uid !== user.uid), reg]);
  }

  async cancelRegistration(event: EventDoc): Promise<void> {
    const user = this.auth.firebaseUser();
    if (!user) return;
    const regs = this.registrations();
    const mine = regs.find((r) => r.uid === user.uid);
    if (!mine) return;

    await deleteDoc(envDoc(this.db, 'events', event.id, 'registrations', user.uid));

    // Auto-promote first in waitlist if spot freed
    const remaining = regs.filter((r) => r.uid !== user.uid);
    if (mine.status === 'registered') {
      const firstWaitlisted = remaining
        .filter((r) => r.status === 'waitlisted')
        .sort((a, b) => a.waitlistOrder - b.waitlistOrder)[0];
      if (firstWaitlisted) {
        await updateDoc(envDoc(this.db, 'events', event.id, 'registrations', firstWaitlisted.uid), {
          status: 'registered',
          updatedAt: serverTimestamp(),
        });
        firstWaitlisted.status = 'registered';
      }
    }
    await this.syncEventCounters(event.id, remaining);
  }

  async dropFromEvent(eventId: string, uid: string, roundNumber: number): Promise<void> {
    await updateDoc(envDoc(this.db, 'events', eventId, 'registrations', uid), {
      status: 'dropped',
      droppedAtRound: roundNumber,
      updatedAt: serverTimestamp(),
    });
  }

  async updateDeclaredCommander(
    eventId: string,
    uid: string,
    commander: CommanderSelection | null,
    partnerCommander: CommanderSelection | null,
  ): Promise<void> {
    const combinedColorIdentity = Array.from(
      new Set([...(commander?.colorIdentity ?? []), ...(partnerCommander?.colorIdentity ?? [])]),
    );
    const msgs: string[] = [];
    if (commander) {
      const c = this.banlist.checkCardLegality(commander.name, commander.oracleId);
      if (!c.isLegal && c.message) msgs.push(c.message);
    }
    if (partnerCommander) {
      const c2 = this.banlist.checkCardLegality(partnerCommander.name, partnerCommander.oracleId);
      if (!c2.isLegal && c2.message) msgs.push(c2.message);
    }
    await updateDoc(envDoc(this.db, 'events', eventId, 'registrations', uid), {
      commander: commander ?? null,
      partnerCommander: partnerCommander ?? null,
      combinedColorIdentity,
      commanderLegalityWarning: msgs.length > 0 ? msgs.join(' ') : null,
      updatedAt: serverTimestamp(),
    });
  }

  async updateDraftColors(eventId: string, uid: string, colors: string[]): Promise<void> {
    await updateDoc(envDoc(this.db, 'events', eventId, 'registrations', uid), {
      draftColorsPlayed: colors,
      updatedAt: serverTimestamp(),
    });
  }

  async checkInPlayer(eventId: string, uid: string, checkedIn: boolean): Promise<void> {
    const reg = this.registrations().find((r) => r.uid === uid);
    const nextStatus = checkedIn ? 'checked_in' : 'registered';
    await updateDoc(envDoc(this.db, 'events', eventId, 'registrations', uid), {
      status: nextStatus,
      checkedInAt: checkedIn ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
    });
    const updatedRegs = this.registrations().map((r) =>
      r.uid === uid ? { ...r, status: nextStatus as RegistrationDoc['status'] } : r,
    );
    if (reg) {
      await this.syncEventCounters(eventId, updatedRegs);
    }
  }

  async addWalkInPlayer(
    event: EventDoc,
    nickname: string,
    commanderName?: string,
  ): Promise<void> {
    const uid = `walkin-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const maxOrder = this.registrations().reduce((m, r) => Math.max(m, r.waitlistOrder ?? 0), 0);
    const reg: RegistrationDoc = {
      uid,
      displayName: nickname.trim(),
      nickname: nickname.trim(),
      status: 'checked_in',
      waitlistOrder: maxOrder + 1,
      commander: commanderName?.trim()
        ? {
            name: commanderName.trim(),
            oracleId: '',
            imageUrl: '',
            colorIdentity: [],
          }
        : null,
      partnerCommander: null,
      combinedColorIdentity: [],
      commanderLegalityWarning: commanderName?.trim()
        ? this.banlist.checkCardLegality(commanderName.trim()).message
        : null,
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
      checkedInAt: Timestamp.now(),
    };
    await setDoc(envDoc(this.db, 'events', event.id, 'registrations', uid), {
      ...reg,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await this.syncEventCounters(event.id, [...this.registrations(), reg]);
  }

  async setCommanderLockAll(eventId: string, locked: boolean): Promise<void> {
    const batch = writeBatch(this.db);
    for (const r of this.registrations()) {
      batch.update(envDoc(this.db, 'events', eventId, 'registrations', r.uid), {
        commanderLocked: locked,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  }

  async createOrUpdateEvent(event: EventDoc): Promise<void> {
    await setDoc(envDoc(this.db, 'events', event.id), {
      ...event,
      updatedAt: serverTimestamp(),
    });
  }

  async setEventStatus(eventId: string, status: EventStatus): Promise<void> {
    await updateDoc(envDoc(this.db, 'events', eventId), {
      status,
      updatedAt: serverTimestamp(),
    });
  }

  async controlTimer(
    event: EventDoc,
    action: 'start' | 'pause' | 'reset' | 'add5' | 'sub1' | 'expire',
    customMinutes?: number,
  ): Promise<void> {
    const uid = this.auth.firebaseUser()?.uid ?? 'master';
    const current = event.timer;
    const baseDuration =
      customMinutes && customMinutes > 0 ? customMinutes * 60 : current.durationSeconds;

    let nextTimer = { ...current, updatedBy: uid };

    if (action === 'reset') {
      nextTimer = {
        status: 'idle',
        durationSeconds: baseDuration,
        remainingSecondsAtPause: baseDuration,
        targetEndAt: null,
        updatedBy: uid,
      };
    } else if (action === 'start') {
      const rem =
        current.status === 'idle'
          ? baseDuration
          : current.remainingSecondsAtPause > 0
            ? current.remainingSecondsAtPause
            : baseDuration;
      nextTimer = {
        status: 'running',
        durationSeconds: baseDuration,
        remainingSecondsAtPause: rem,
        targetEndAt: Timestamp.fromMillis(Date.now() + rem * 1000),
        updatedBy: uid,
      };
    } else if (action === 'pause') {
      const rem = this.timerRemainingSeconds();
      nextTimer = {
        ...current,
        status: 'paused',
        remainingSecondsAtPause: rem,
        targetEndAt: null,
        updatedBy: uid,
      };
    } else if (action === 'add5' || action === 'sub1') {
      const delta = action === 'add5' ? 300 : -60;
      const rem = Math.max(0, this.timerRemainingSeconds() + delta);
      nextTimer = {
        ...current,
        remainingSecondsAtPause: rem,
        targetEndAt:
          current.status === 'running' ? Timestamp.fromMillis(Date.now() + rem * 1000) : null,
        updatedBy: uid,
      };
    } else if (action === 'expire') {
      nextTimer = {
        ...current,
        status: 'expired_active_turn',
        remainingSecondsAtPause: 0,
        targetEndAt: null,
        updatedBy: uid,
      };
    }

    await updateDoc(envDoc(this.db, 'events', event.id), {
      timer: nextTimer,
      updatedAt: serverTimestamp(),
    });
  }

  async generateNextCommanderRound(event: EventDoc): Promise<string | null> {
    const nextRoundNum = event.currentRoundNumber + 1;
    const result = generateCommanderSwissPods(this.registrations(), this.matches());
    if (result.pods.length === 0) {
      return result.warning ?? 'Impossibile generare i tavoli.';
    }

    const roundId = `round-${nextRoundNum}`;
    const batch = writeBatch(this.db);

    // Lock commanders and freeze scoring snapshot on Round 1
    if (nextRoundNum === 1) {
      for (const r of this.registrations()) {
        batch.update(envDoc(this.db, 'events', event.id, 'registrations', r.uid), {
          commanderLocked: true,
        });
      }
      batch.update(envDoc(this.db, 'events', event.id), {
        scoringSnapshot: this.config.scoringConfig().commanderTournament,
        status: 'swiss_active',
        currentRoundNumber: nextRoundNum,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(envDoc(this.db, 'events', event.id), {
        status: 'swiss_active',
        currentRoundNumber: nextRoundNum,
        updatedAt: serverTimestamp(),
      });
    }

    const roundDoc: RoundDoc = {
      id: roundId,
      roundNumber: nextRoundNum,
      phase: 'commander_swiss',
      status: 'active',
      startedAt: Timestamp.now(),
      completedAt: null,
    };
    batch.set(envDoc(this.db, 'events', event.id, 'rounds', roundId), roundDoc);

    for (const pod of result.pods) {
      const matchId = `${roundId}-t${pod.tableNumber}`;
      const matchDoc: MatchDoc = {
        id: matchId,
        roundId,
        roundNumber: nextRoundNum,
        phase: 'commander_swiss',
        tableNumber: pod.tableNumber,
        matchType: 'commander_pod',
        playerUids: pod.players.map((p) => p.uid),
        players: pod.players,
        reportedProposal: null,
        confirmedResult: null,
        status: 'open',
      };
      batch.set(envDoc(this.db, 'events', event.id, 'matches', matchId), matchDoc);
    }

    await batch.commit();
    return result.warning;
  }

  async swapPlayersBetweenMatches(
    eventId: string,
    matchA: MatchDoc,
    uidA: string,
    matchB: MatchDoc,
    uidB: string,
  ): Promise<void> {
    if (matchA.id === matchB.id) return;
    const slotA = matchA.players.find((p) => p.uid === uidA);
    const slotB = matchB.players.find((p) => p.uid === uidB);
    if (!slotA || !slotB) return;

    const newPlayersA = matchA.players.map((p) => (p.uid === uidA ? slotB : p));
    const newPlayersB = matchB.players.map((p) => (p.uid === uidB ? slotA : p));

    const batch = writeBatch(this.db);
    batch.update(envDoc(this.db, 'events', eventId, 'matches', matchA.id), {
      players: newPlayersA,
      playerUids: newPlayersA.map((p) => p.uid),
    });
    batch.update(envDoc(this.db, 'events', eventId, 'matches', matchB.id), {
      players: newPlayersB,
      playerUids: newPlayersB.map((p) => p.uid),
    });
    await batch.commit();
  }

  async submitMatchProposal(
    eventId: string,
    matchId: string,
    outcome: MatchOutcome,
  ): Promise<void> {
    const uid = this.auth.firebaseUser()?.uid;
    if (!uid) return;
    await updateDoc(envDoc(this.db, 'events', eventId, 'matches', matchId), {
      status: 'reported_pending',
      reportedProposal: {
        ...outcome,
        submittedByUid: uid,
        submittedAt: Timestamp.now(),
      },
    });
  }

  async confirmOrOverrideMatchResult(
    event: EventDoc,
    match: MatchDoc,
    outcome: MatchOutcome,
    isOverride: boolean,
  ): Promise<void> {
    const uid = this.auth.firebaseUser()?.uid ?? 'master';
    const pointsAwarded: Record<string, number> = {};

    if (match.matchType === 'commander_pod') {
      const cfg =
        (event.scoringSnapshot as CommanderTournamentScoring) ??
        this.config.scoringConfig().commanderTournament;
      for (const pUid of match.playerUids) {
        if (outcome.outcomeType === 'draw') {
          pointsAwarded[pUid] = cfg.drawPoints;
        } else {
          pointsAwarded[pUid] = outcome.winnerUid === pUid ? cfg.winPoints : cfg.lossPoints;
        }
      }
    } else {
      const cfg =
        (event.scoringSnapshot as LimitedTournamentScoring) ??
        this.config.scoringConfig().limitedTournament;
      for (const pUid of match.playerUids) {
        if (outcome.outcomeType === 'draw') {
          pointsAwarded[pUid] = cfg.matchDrawPoints;
        } else {
          pointsAwarded[pUid] =
            outcome.winnerUid === pUid ? cfg.matchWinPoints : cfg.matchLossPoints;
        }
      }
    }

    const confirmedResult: MatchDoc['confirmedResult'] = {
      ...outcome,
      confirmedByUid: uid,
      confirmedAt: Timestamp.now(),
      isOverride,
      pointsAwarded,
    };

    await updateDoc(envDoc(this.db, 'events', event.id, 'matches', match.id), {
      status: 'confirmed',
      confirmedResult,
    });

    // Recompute standings locally with the newly confirmed match
    const updatedMatches = this.matches().map((m) =>
      m.id === match.id ? { ...m, status: 'confirmed' as const, confirmedResult } : m,
    );

    const isSwissPhase =
      match.phase === 'commander_swiss' || match.phase === 'limited_swiss';

    if (isSwissPhase) {
      const regs = this.registrations().filter((r) => r.status !== 'waitlisted');
      const result =
        event.formatCategory === 'limited'
          ? calculateLimitedStandings(
              regs,
              updatedMatches,
              (event.scoringSnapshot as LimitedTournamentScoring) ??
                this.config.scoringConfig().limitedTournament,
            )
          : calculateCommanderStandings(
              regs,
              updatedMatches,
              (event.scoringSnapshot as CommanderTournamentScoring) ??
                this.config.scoringConfig().commanderTournament,
              event.hasTop8Draft,
            );

      const batch = writeBatch(this.db);
      for (const ranked of result.ranked) {
        batch.update(envDoc(this.db, 'events', event.id, 'registrations', ranked.uid), {
          stats: ranked.stats,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } else if (
      match.phase === 'top8_quarterfinals' ||
      match.phase === 'top8_semifinals'
    ) {
      await this.maybeAdvanceTop8Bracket(event.id, match.phase, updatedMatches);
    }
  }

  private async maybeAdvanceTop8Bracket(
    eventId: string,
    completedPhase: 'top8_quarterfinals' | 'top8_semifinals',
    allMatches: MatchDoc[],
  ): Promise<void> {
    const phaseMatches = allMatches.filter((m) => m.phase === completedPhase);
    if (phaseMatches.length === 0 || phaseMatches.some((m) => m.status !== 'confirmed')) {
      return;
    }

    const nextPhase: RoundPhase =
      completedPhase === 'top8_quarterfinals' ? 'top8_semifinals' : 'top8_final';
    const alreadyExists = allMatches.some((m) => m.phase === nextPhase);
    if (alreadyExists) return;

    const nextTemplates = buildNextBracketRoundMatches(allMatches, nextPhase);
    if (nextTemplates.length === 0) return;

    const roundId = nextPhase;
    const roundNumber = nextPhase === 'top8_semifinals' ? 2 : 3;
    const batch = writeBatch(this.db);
    batch.set(envDoc(this.db, 'events', eventId, 'rounds', roundId), {
      id: roundId,
      roundNumber,
      phase: nextPhase,
      status: 'active',
      startedAt: Timestamp.now(),
      completedAt: null,
    });

    for (const t of nextTemplates) {
      const mId = `${roundId}-${t.bracketSlot}`;
      const mDoc: MatchDoc = {
        id: mId,
        roundId,
        roundNumber: t.roundNumber,
        phase: t.phase,
        tableNumber: t.tableNumber,
        matchType: 'duel_bo3',
        playerUids: t.players.map((p) => p.uid),
        players: t.players,
        higherSeedUid: t.higherSeedUid,
        bracketSlot: t.bracketSlot,
        nextMatchSlot: t.nextMatchSlot,
        reportedProposal: null,
        confirmedResult: null,
        status: 'open',
      };
      batch.set(envDoc(this.db, 'events', eventId, 'matches', mId), mDoc);
    }

    await batch.commit();
  }

  async setManualTieBreakRank(
    eventId: string,
    uid: string,
    rank: number | null,
  ): Promise<void> {
    await updateDoc(envDoc(this.db, 'events', eventId, 'registrations', uid), {
      manualTieBreakRank: rank,
      updatedAt: serverTimestamp(),
    });
  }

  async toggleSpecialBadge(eventId: string, uid: string, badge: string): Promise<void> {
    const reg = this.registrations().find((r) => r.uid === uid);
    if (!reg) return;
    const current = new Set(reg.specialBadges ?? []);
    if (current.has(badge)) {
      current.delete(badge);
    } else {
      current.add(badge);
    }
    await updateDoc(envDoc(this.db, 'events', eventId, 'registrations', uid), {
      specialBadges: [...current],
      updatedAt: serverTimestamp(),
    });
  }

  async startTop8DraftSeating(event: EventDoc): Promise<void> {
    const top8 = this.standings().ranked.slice(0, 8);
    if (top8.length < 8) {
      throw new Error('Servono almeno 8 giocatori classificati per avviare il Draft Top 8.');
    }

    const seated = generateDraftSeating(
      top8.map((r) => ({
        uid: r.uid,
        nickname: r.registration.nickname || r.registration.displayName,
        swissSeed: r.rank,
        commanderName: r.registration.commander?.name,
        colorIdentity: r.registration.combinedColorIdentity,
      })),
    );

    const draftMinutes = this.config.scoringConfig().limitedTournament.defaultDraftMinutes;
    const batch = writeBatch(this.db);
    batch.update(envDoc(this.db, 'events', event.id), {
      status: 'top8_draft_seating',
      timer: {
        status: 'idle',
        durationSeconds: draftMinutes * 60,
        remainingSecondsAtPause: draftMinutes * 60,
        targetEndAt: null,
        updatedBy: this.auth.firebaseUser()?.uid ?? 'master',
      },
      updatedAt: serverTimestamp(),
    });

    batch.set(envDoc(this.db, 'events', event.id, 'rounds', 'draft-seating'), {
      id: 'draft-seating',
      roundNumber: 0,
      phase: 'draft_seating',
      status: 'active',
      startedAt: Timestamp.now(),
      completedAt: null,
    });

    batch.set(envDoc(this.db, 'events', event.id, 'matches', 'top8-draft-table'), {
      id: 'top8-draft-table',
      roundId: 'draft-seating',
      roundNumber: 0,
      phase: 'draft_seating',
      tableNumber: 1,
      matchType: 'duel_bo3',
      playerUids: seated.map((p) => p.uid),
      players: seated.map((p) => ({
        uid: p.uid,
        nickname: p.nickname,
        swissSeed: p.swissSeed,
        draftSeat: p.draftSeat,
        commanderName: p.commanderName,
        colorIdentity: p.colorIdentity,
      })),
      status: 'confirmed',
    });

    await batch.commit();
  }

  async startTop8CrossPodBracket(event: EventDoc): Promise<void> {
    const seatingMatch = this.matches().find((m) => m.id === 'top8-draft-table');
    if (!seatingMatch) {
      throw new Error('Esegui prima il taglio e seating del Tavolo Draft Top 8.');
    }
    const seated = seatingMatch.players.map((p) => ({
      uid: p.uid,
      nickname: p.nickname,
      swissSeed: p.swissSeed ?? 99,
      draftSeat: p.draftSeat ?? 1,
      commanderName: p.commanderName,
      colorIdentity: p.colorIdentity,
    }));
    const qfs = generateCrossPodQuarterfinals(seated);
    const roundMinutes = this.config.scoringConfig().limitedTournament.defaultRoundMinutes;

    const batch = writeBatch(this.db);
    batch.update(envDoc(this.db, 'events', event.id), {
      status: 'top8_active',
      timer: {
        status: 'idle',
        durationSeconds: roundMinutes * 60,
        remainingSecondsAtPause: roundMinutes * 60,
        targetEndAt: null,
        updatedBy: this.auth.firebaseUser()?.uid ?? 'master',
      },
      updatedAt: serverTimestamp(),
    });

    batch.set(envDoc(this.db, 'events', event.id, 'rounds', 'top8_quarterfinals'), {
      id: 'top8_quarterfinals',
      roundNumber: 1,
      phase: 'top8_quarterfinals',
      status: 'active',
      startedAt: Timestamp.now(),
      completedAt: null,
    });

    for (const qf of qfs) {
      const mId = `top8_quarterfinals-${qf.bracketSlot}`;
      batch.set(envDoc(this.db, 'events', event.id, 'matches', mId), {
        id: mId,
        roundId: 'top8_quarterfinals',
        roundNumber: qf.roundNumber,
        phase: qf.phase,
        tableNumber: qf.tableNumber,
        matchType: 'duel_bo3',
        playerUids: qf.players.map((p) => p.uid),
        players: qf.players,
        higherSeedUid: qf.higherSeedUid,
        bracketSlot: qf.bracketSlot,
        nextMatchSlot: qf.nextMatchSlot,
        reportedProposal: null,
        confirmedResult: null,
        status: 'open',
      });
    }

    await batch.commit();
  }

  async generateLimitedRound(event: EventDoc): Promise<void> {
    const nextRound = event.currentRoundNumber + 1;
    const pairings = generateLimitedSwissPairings(this.registrations(), this.matches());
    const roundId = `limited-r${nextRound}`;
    const roundMinutes = this.config.scoringConfig().limitedTournament.defaultRoundMinutes;

    const batch = writeBatch(this.db);
    if (nextRound === 1) {
      batch.update(envDoc(this.db, 'events', event.id), {
        status: 'swiss_active',
        currentRoundNumber: nextRound,
        scoringSnapshot: this.config.scoringConfig().limitedTournament,
        timer: {
          status: 'idle',
          durationSeconds: roundMinutes * 60,
          remainingSecondsAtPause: roundMinutes * 60,
          targetEndAt: null,
          updatedBy: this.auth.firebaseUser()?.uid ?? 'master',
        },
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(envDoc(this.db, 'events', event.id), {
        currentRoundNumber: nextRound,
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(envDoc(this.db, 'events', event.id, 'rounds', roundId), {
      id: roundId,
      roundNumber: nextRound,
      phase: 'limited_swiss',
      status: 'active',
      startedAt: Timestamp.now(),
      completedAt: null,
    });

    for (const p of pairings) {
      const mId = `${roundId}-t${p.tableNumber}`;
      const pUid = p.players[0].uid;
      const winPts = this.config.scoringConfig().limitedTournament.matchWinPoints;
      batch.set(envDoc(this.db, 'events', event.id, 'matches', mId), {
        id: mId,
        roundId,
        roundNumber: nextRound,
        phase: 'limited_swiss',
        tableNumber: p.tableNumber,
        matchType: 'duel_bo3',
        playerUids: p.players.map((x) => x.uid),
        players: p.players,
        reportedProposal: null,
        confirmedResult: p.isBye
          ? {
              confirmedByUid: 'system_bye',
              confirmedAt: Timestamp.now(),
              isOverride: false,
              outcomeType: 'bo3_score',
              winnerUid: pUid,
              gamesScore: { [pUid]: 2 },
              pointsAwarded: { [pUid]: winPts },
            }
          : null,
        status: p.isBye ? 'confirmed' : 'open',
      });
    }

    await batch.commit();
  }

  async finalizeEventAndWriteChampionshipLedger(event: EventDoc): Promise<number> {
    const finalMatch = this.matches().find((m) => m.bracketSlot === 'FINAL' && m.status === 'confirmed');
    const championUid = finalMatch?.confirmedResult?.winnerUid ?? null;
    const finalistUids = finalMatch ? finalMatch.playerUids : [];

    await updateDoc(envDoc(this.db, 'events', event.id), {
      status: 'completed',
      updatedAt: serverTimestamp(),
    });

    if (!event.countsForChampionship) return 0;

    const entries = buildChampionshipLedgerForEvent(
      event,
      this.standings().ranked,
      this.config.scoringConfig(),
      championUid,
      finalistUids,
    );
    await this.venuesUsers.writeChampionshipLedgerEntries(entries);
    return entries.length;
  }

  async postAnnouncement(
    eventId: string,
    message: string,
    priority: 'info' | 'alert',
    pinned: boolean,
  ): Promise<void> {
    const id = `ann-${Date.now()}`;
    await setDoc(envDoc(this.db, 'events', eventId, 'announcements', id), {
      id,
      message: message.trim(),
      priority,
      pinned,
      authorName: this.auth.displayNickname(),
      createdAt: serverTimestamp(),
    });
  }

  async deleteAnnouncement(eventId: string, id: string): Promise<void> {
    await deleteDoc(envDoc(this.db, 'events', eventId, 'announcements', id));
  }
}
