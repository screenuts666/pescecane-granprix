import { Injectable, computed, signal } from '@angular/core';
import {
  GoogleAuthProvider,
  User,
  createUserWithEmailAndPassword,
  getRedirectResult,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  Unsubscribe,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  SUPERMASTER_BOOTSTRAP_EMAIL,
  envDoc,
  getFirebaseAuth,
  getFirebaseDb,
} from '../firebase.client';
import { UserDoc, UserRole } from '../models/firestore.models';

@Injectable({ providedIn: 'root' })
export class AuthStore {
  private readonly auth = getFirebaseAuth();
  private readonly db = getFirebaseDb();
  private userDocUnsub: Unsubscribe | null = null;
  private initResolvers: Array<() => void> = [];

  readonly firebaseUser = signal<User | null>(null);
  readonly userDoc = signal<UserDoc | null>(null);
  readonly initialized = signal<boolean>(false);
  readonly authError = signal<string | null>(null);
  readonly busy = signal<boolean>(false);

  readonly isSignedIn = computed<boolean>(() => this.firebaseUser() !== null);

  readonly effectiveRole = computed<UserRole>(() => {
    const fbUser = this.firebaseUser();
    const docData = this.userDoc();
    if (fbUser?.email?.toLowerCase() === SUPERMASTER_BOOTSTRAP_EMAIL) {
      return 'supermaster_dev';
    }
    return docData?.role ?? 'player';
  });

  readonly isSupermaster = computed<boolean>(
    () => this.isSignedIn() && this.effectiveRole() === 'supermaster_dev',
  );

  readonly isGlobalMaster = computed<boolean>(() => {
    if (this.isSupermaster()) return true;
    const d = this.userDoc();
    return this.isSignedIn() && d?.role === 'master' && d.isGlobalMaster === true;
  });

  readonly isAnyMaster = computed<boolean>(() => {
    if (this.isSupermaster()) return true;
    return this.isSignedIn() && this.userDoc()?.role === 'master';
  });

  readonly displayNickname = computed<string>(() => {
    const d = this.userDoc();
    const fb = this.firebaseUser();
    return d?.nickname || d?.displayName || fb?.displayName || fb?.email?.split('@')[0] || 'Giocatore';
  });

  constructor() {
    if (typeof window !== 'undefined') {
      void getRedirectResult(this.auth).catch((err: unknown) => {
        const msg = this.formatError(err);
        if (msg) {
          this.authError.set(msg);
        }
      });
    }

    onAuthStateChanged(this.auth, async (user) => {
      this.firebaseUser.set(user);
      this.cleanupUserDocListener();

      if (!user) {
        this.userDoc.set(null);
        this.markInitialized();
        return;
      }

      await this.ensureUserDocument(user);
      this.subscribeToUserDoc(user.uid);
      this.markInitialized();
    });
  }

  private markInitialized(): void {
    this.initialized.set(true);
    for (const resolve of this.initResolvers) {
      resolve();
    }
    this.initResolvers = [];
  }

  whenInitialized(): Promise<void> {
    if (this.initialized()) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.initResolvers.push(resolve);
    });
  }

  canManageVenue(venueId: string | undefined | null): boolean {
    if (!this.isSignedIn()) return false;
    if (this.isGlobalMaster()) return true;
    if (!venueId) return false;
    const d = this.userDoc();
    return d?.role === 'master' && (d.managedVenueIds ?? []).includes(venueId);
  }

  async loginWithGoogle(): Promise<void> {
    this.authError.set(null);
    this.busy.set(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(this.auth, provider);
    } catch (err: unknown) {
      const code = this.extractAuthCode(err);
      if (code === 'auth/popup-blocked') {
        try {
          const provider = new GoogleAuthProvider();
          provider.setCustomParameters({ prompt: 'select_account' });
          await signInWithRedirect(this.auth, provider);
          return;
        } catch (redirectErr: unknown) {
          this.authError.set(this.formatError(redirectErr));
        }
      } else {
        this.authError.set(this.formatError(err));
      }
    } finally {
      this.busy.set(false);
    }
  }

  async loginWithEmail(email: string, password: string): Promise<void> {
    this.authError.set(null);
    this.busy.set(true);
    try {
      await signInWithEmailAndPassword(this.auth, email.trim(), password);
    } catch (err: unknown) {
      this.authError.set(this.formatError(err));
    } finally {
      this.busy.set(false);
    }
  }

  async registerWithEmail(email: string, password: string, nickname: string): Promise<void> {
    this.authError.set(null);
    this.busy.set(true);
    try {
      const cleanNick = nickname.trim() || email.split('@')[0];
      const cred = await createUserWithEmailAndPassword(this.auth, email.trim(), password);
      await updateProfile(cred.user, { displayName: cleanNick });
      await this.ensureUserDocument(cred.user, cleanNick);
    } catch (err: unknown) {
      this.authError.set(this.formatError(err));
    } finally {
      this.busy.set(false);
    }
  }

  async logout(): Promise<void> {
    this.authError.set(null);
    await signOut(this.auth);
  }

  async updateOwnProfile(payload: {
    nickname: string;
    wizardsCompanionId: string;
  }): Promise<void> {
    const user = this.firebaseUser();
    if (!user) return;
    const ref = envDoc(this.db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await this.ensureUserDocument(user, payload.nickname);
    }
    await updateDoc(ref, {
      nickname: payload.nickname.trim(),
      wizardsCompanionId: payload.wizardsCompanionId.trim(),
      updatedAt: serverTimestamp(),
    });
  }

  private async ensureUserDocument(user: User, customNickname?: string): Promise<void> {
    try {
      const ref = envDoc(this.db, 'users', user.uid);
      const snap = await getDoc(ref);
      const isBootstrap =
        user.email?.toLowerCase() === SUPERMASTER_BOOTSTRAP_EMAIL;

      if (!snap.exists()) {
        const defaultName =
          customNickname?.trim() ||
          user.displayName ||
          user.email?.split('@')[0] ||
          'Giocatore';
        const newDoc: UserDoc = {
          uid: user.uid,
          email: user.email ?? '',
          displayName: user.displayName || defaultName,
          nickname: defaultName,
          photoURL: user.photoURL ?? null,
          role: isBootstrap ? 'supermaster_dev' : 'player',
          isGlobalMaster: isBootstrap,
          managedVenueIds: [],
          wizardsCompanionId: '',
          favoriteCommanders: [],
        };
        await setDoc(ref, {
          ...newDoc,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else if (isBootstrap && snap.data()['role'] !== 'supermaster_dev') {
        await updateDoc(ref, {
          role: 'supermaster_dev',
          isGlobalMaster: true,
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // Firestore might not be provisioned yet; fallback relies on Firebase Auth token
    }
  }

  private subscribeToUserDoc(uid: string): void {
    this.userDocUnsub = onSnapshot(
      envDoc(this.db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          this.userDoc.set(snap.data() as UserDoc);
        }
      },
      () => {
        // Ignore snapshot errors before Firestore provisioning
      },
    );
  }

  private cleanupUserDocListener(): void {
    if (this.userDocUnsub) {
      this.userDocUnsub();
      this.userDocUnsub = null;
    }
  }

  private extractAuthCode(err: unknown): string | null {
    if (err && typeof err === 'object' && 'code' in err) {
      return String((err as { code: unknown }).code);
    }
    return null;
  }

  private formatError(err: unknown): string {
    const code = this.extractAuthCode(err);
    switch (code) {
      case 'auth/popup-closed-by-user':
      case 'auth/cancelled-popup-request':
        return 'Accesso Google annullato prima del completamento.';
      case 'auth/unauthorized-domain':
        return 'Dominio non autorizzato in Firebase Auth: verifica gli Authorized Domains del progetto.';
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return 'Email o password non validi.';
      case 'auth/email-already-in-use':
        return 'Esiste già un account registrato con questa email.';
      case 'auth/weak-password':
        return 'Password troppo debole (minimo 6 caratteri).';
      case 'auth/network-request-failed':
        return 'Errore di rete durante la connessione a Firebase Auth.';
      default:
        break;
    }
    if (err && typeof err === 'object' && 'message' in err) {
      return String((err as { message: unknown }).message);
    }
    return 'Errore di autenticazione imprevisto.';
  }
}
