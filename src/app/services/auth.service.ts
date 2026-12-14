import {inject, Injectable, signal} from '@angular/core';
import {Auth, createUserWithEmailAndPassword, onAuthStateChanged, signInWithEmailAndPassword, User} from '@angular/fire/auth';
import {doc, Firestore, getDoc, setDoc} from '@angular/fire/firestore';
import {Router} from '@angular/router';
import {PlayerStoreService} from './player/player-store.service';

@Injectable({providedIn: 'root'})
export class AuthService {

  userSignal = signal<User | null>(null);
  nicknameSignal = signal<string | null>(null);
  errorSignal = signal<string | null>(null);
  isAuthLoaded = signal(false);
  private auth = inject(Auth);
  private firestore = inject(Firestore);
  private playerStore = inject(PlayerStoreService);
  private router = inject(Router);

  constructor() {
    onAuthStateChanged(this.auth, async (user) => {
      this.userSignal.set(user);
      this.isAuthLoaded.set(true);
      if (user) {
        const userDocRef = doc(this.firestore, `users/${user.uid}`);
        const userDocSnap = await getDoc(userDocRef);
        if (userDocSnap.exists()) {
          const data = userDocSnap.data();
          const nickname = data['nickname'] || null;
          this.nicknameSignal.set(nickname);
          this.playerStore.nicknameSignal.set(nickname);

          if (nickname) {
            await this.playerStore.getPlayerData(nickname);
          }
        }
      } else {
        this.nicknameSignal.set(null);
        this.playerStore.nicknameSignal.set(null);
        this.playerStore.accountIdSignal.set(null);
        this.playerStore.playerDataSignal.set(null);
      }
    });
  }

  isLoggedIn(): boolean {
    return !!this.userSignal();
  }

  async login(email: string, password: string) {
    try {
      const userCredential = await signInWithEmailAndPassword(this.auth, email, password);
      this.userSignal.set(userCredential.user);
      this.errorSignal.set(null);
    } catch (error: any) {
      const errorMessage = this.getErrorMessage(error.code);
      this.errorSignal.set(errorMessage);
      console.log('Ошибка входа', error.code);
      throw error;
    }
  }

  async register(email: string, password: string, nickname: string) {
    try {
      // Регистрация пользователя в Firebase Authentication
      const userCredential = await createUserWithEmailAndPassword(this.auth, email, password);
      const {uid} = userCredential.user;

      // Создание документа в коллекции users
      const userDocRef = doc(this.firestore, `users/${uid}`);
      await setDoc(userDocRef, {email, nickname, uid});

      this.errorSignal.set(null);
      console.log('Пользователь успешно зарегистрирован и добавлен в Firestore:', {email, nickname, uid});
    } catch (error: any) {
      this.errorSignal.set(this.getErrorMessage(error.code));
      console.error('Ошибка при регистрации:', error);
      throw error; // Пробрасываем ошибку для обработки в компоненте
    }
  }

  async logout() {
    try {
      await this.auth.signOut();
      this.userSignal.set(null); // Сбрасываем состояние
      this.router.navigate(['/home']);
      console.log('Вы вышли из системы');
    } catch (error) {
      console.error('Ошибка при выходе:', error);
    }
  }

  getErrorMessage(errorCode: string): string {
    const errorKeys: Record<string, string> = {
      'auth/invalid-credential': 'INVALID_CREDENTIAL',
      'auth/user-not-found': 'INVALID_CREDENTIAL',
      'auth/wrong-password': 'INVALID_CREDENTIAL',
      'auth/invalid-email': 'INVALID_EMAIL',
      'auth/user-disabled': 'USER_DISABLED',
      'auth/too-many-requests': 'TOO_MANY_REQUESTS',
      'auth/email-already-in-use': 'EMAIL_IN_USE',
      'auth/weak-password': 'WEAK_PASSWORD',
      'auth/network-request-failed': 'NETWORK',
    };
    return `AUTH.ERRORS.${errorKeys[errorCode] || 'UNKNOWN'}`;
  }
}
