import {inject, Injectable} from '@angular/core';
import {SessionStateService} from './session-state.service';
import {doc, updateDoc} from '@angular/fire/firestore';
import {SessionDataInterface, SessionDeltaInterface} from '../../models/session/battle-session.model';
import {TanksService} from '../tanks/tanks.service';
import {Tank, TankDeltaInterface} from '../../models/tank/tanks-response.model';
import {PlayerStoreService} from '../player/player-store.service';
import {WN8Service} from '../wn8.service';

@Injectable({
  providedIn: 'root'
})
export class SessionUtilsService {

  sessionState = inject(SessionStateService);
  tanksService = inject(TanksService);
  private playerStore = inject(PlayerStoreService);
  private wn8Service = inject(WN8Service);
  private ownAccount: { nickname: string, id: number } | null = null;
  private queue: Promise<void> = Promise.resolve();

  /** Обновления идут строго по очереди, чтобы «Завершить» не пересеклось с автообновлением */
  processSessionUpdate(options: { isFinal: boolean }): Promise<void> {
    this.queue = this.queue.then(() => this.runUpdate(options));
    return this.queue;
  }

  /** Тихая проверка: пересчитывает сессию, только если появились новые бои */
  async refreshIfNewBattles(): Promise<void> {
    if (!this.canRefresh()) return;

    try {
      const battles = await this.playerStore.getBattlesCount(await this.getOwnAccountId());
      const startBattles = this.sessionState.startStats()!.battles;
      const countedBattles = startBattles + (this.sessionState.intermediateStats()?.battles ?? 0);

      // Пока шёл запрос, пользователь мог нажать «Завершить»
      if (battles === null || battles === countedBattles || !this.canRefresh()) return;

      await this.processSessionUpdate({isFinal: false});
    } catch (error) {
      console.warn('Не удалось проверить новые бои:', error);
    }
  }

  private canRefresh(): boolean {
    return this.sessionState.sessionActive() === true
      && !this.sessionState.loadingSignal()
      && !this.playerStore.loadingSignal()
      && !!this.sessionState.startStats()
      && !!this.playerStore.nicknameSignal();
  }

  /** Свой ID: в accountIdSignal может лежать другой игрок из поиска */
  private async getOwnAccountId(): Promise<number> {
    const nickname = this.playerStore.nicknameSignal();
    if (!nickname) throw new Error('Нет никнейма');

    if (this.ownAccount?.nickname !== nickname) {
      const id = await this.playerStore.findAccountId(nickname);
      if (!id) throw new Error('Account ID отсутствует');
      this.ownAccount = {nickname, id};
    }
    return this.ownAccount.id;
  }

  private async runUpdate(options: { isFinal: boolean }): Promise<void> {
    const {isFinal} = options;
    this.sessionState.loadingSignal.set(true);

    try {
      this.sessionState.sessionError.set(null);
      const user = this.sessionState.auth.currentUser;
      if (!user) throw new Error('Пользователь не авторизован');

      const accountId = await this.getOwnAccountId();
      this.playerStore.accountIdSignal.set(accountId);
      // Без getPlayerData: он сначала обнуляет данные игрока
      await this.playerStore.getPlayerDataById(accountId);
      const playerError = this.playerStore.errorSignal();
      if (playerError) throw new Error(playerError);
      await this.tanksService.getTanksData(accountId);

      const playerData = this.playerStore.playerDataSignal();
      if (playerData?.account_id !== accountId) throw new Error('Нет данных об игроке.');

      const updatedStatsValue = playerData.statistics.all;
      const startStatsValue = this.sessionState.startStats();

      const startTanksList = this.sessionState.startsTanksStats() ?? [];
      const updatedTanksList = this.tanksService.tanksList() ?? [];

      if (!startStatsValue) throw new Error('Нет стартовой статистики!');

      const deltaBattles = updatedStatsValue.battles - startStatsValue.battles;
      const deltaWins = updatedStatsValue.wins - startStatsValue.wins;
      const deltaLosses = (updatedStatsValue.losses ?? 0) - (startStatsValue.losses ?? 0);
      const deltaFrags = (updatedStatsValue.frags ?? 0) - (startStatsValue.frags ?? 0);
      const deltaHits = (updatedStatsValue.hits ?? 0) - (startStatsValue.hits ?? 0);
      const deltaShots = (updatedStatsValue.shots ?? 0) - (startStatsValue.shots ?? 0);
      const deltaDamage = updatedStatsValue.damage_dealt - startStatsValue.damage_dealt;

      const winRate = deltaBattles > 0 ? (deltaWins / deltaBattles) * 100 : 0;
      const avgDamage = deltaBattles > 0 ? deltaDamage / deltaBattles : 0;
      const accuracy = deltaShots > 0 ? (deltaHits / deltaShots) * 100 : 0;
      const avgFrags = deltaBattles > 0 ? deltaFrags / deltaBattles : 0;

      const sessionTanks = this.getSessionTankStats(startTanksList, updatedTanksList);
      const tanksDelta = this.mapTankStatsToDelta(sessionTanks, updatedTanksList);
      const wn8 = this.wn8Service.calculateWn8ForAccount(sessionTanks);

      const sessionDelta: SessionDeltaInterface = {
        battles: deltaBattles,
        wins: deltaWins,
        losses: deltaLosses,
        frags: deltaFrags,
        hits: deltaHits,
        shots: deltaShots,
        damageDealt: deltaDamage,
        winRate,
        avgDamage,
        accuracy,
        avgFrags,
        wn8,
        tanksDelta
      };


      const sessionDocRef = doc(this.sessionState.firestore, 'users', user.uid, 'sessions', 'activeSession');

      const updateData: Partial<SessionDataInterface> = {
        updatedStats: updatedStatsValue,
        updatedDelta: sessionDelta,
        updatedTimestamp: Date.now(),
        tanksDelta
      };

      if (isFinal) {
        updateData.endStats = updatedStatsValue;
        updateData.endTimestamp = Date.now();
        updateData.isActive = false;
        updateData.sessionDelta = sessionDelta;
      } else {
        this.sessionState.intermediateStats.set(sessionDelta);
      }

      await updateDoc(sessionDocRef, updateData);
    } catch (error: any) {
      this.handleError(error, 'Ошибка при обновлении/завершении сессии');
    } finally {
      this.sessionState.loadingSignal.set(false);
    }
  }


  getSessionTankStats(startTanksList: Tank[], updatedTankList: Tank[]): Tank[] {
    const startTanksMap = new Map(startTanksList.map(tank => [tank.tank_id, tank]));

    return updatedTankList.map(updatedTank => {
      const startTank = startTanksMap.get(updatedTank.tank_id);

      if (startTank) {
        const deltaBattles = updatedTank.all.battles - startTank.all.battles;

        if (deltaBattles > 0) {
          return {
            ...updatedTank,
            all: {
              ...updatedTank.all,
              battles: deltaBattles,
              wins: updatedTank.all.wins - startTank.all.wins,
              losses: updatedTank.all.losses - startTank.all.losses,
              damage_dealt: updatedTank.all.damage_dealt - startTank.all.damage_dealt,
              frags: updatedTank.all.frags - startTank.all.frags,
              shots: updatedTank.all.shots - startTank.all.shots,
              hits: updatedTank.all.hits - startTank.all.hits,
              spotted: updatedTank.all.spotted - startTank.all.spotted,
              dropped_capture_points: updatedTank.all.dropped_capture_points - startTank.all.dropped_capture_points,
              xp: updatedTank.all.xp - startTank.all.xp,
              damage_received: updatedTank.all.damage_received - startTank.all.damage_received,
              survived_battles: updatedTank.all.survived_battles - startTank.all.survived_battles,
              wn8: undefined
            }
          };
        }
      }
      return null;
    }).filter(delta => delta !== null);
  }

  mapTankStatsToDelta(sessionTanks: Tank[], updatedTankList: Tank[]): TankDeltaInterface[] {
    const tanksData = new Map(updatedTankList.map(tank => [tank.tank_id, tank]));

    return sessionTanks.map(sessionTank => {
      const globalTank = tanksData.get(sessionTank.tank_id);
      const winRate = sessionTank.all.battles > 0 ? (sessionTank.all.wins / sessionTank.all.battles) * 100 : 0;
      const avgDamage = sessionTank.all.battles > 0 ? sessionTank.all.damage_dealt / sessionTank.all.battles : 0;

      return {
        tank_id: sessionTank.tank_id,
        name: sessionTank.name,
        battles: sessionTank.all.battles,
        wins: sessionTank.all.wins,
        damageDealt: sessionTank.all.damage_dealt,
        winRate,
        avgDamage,
        tier: sessionTank.tier,
        type: sessionTank.type,
        nation: sessionTank.nation,
        images: {
          preview: sessionTank.images?.preview,
          normal: sessionTank.images?.normal
        },
        totalBattles: globalTank?.all.battles ?? 0,
        totalWins: globalTank?.all.wins ?? 0,
        totalWinRate: globalTank && globalTank.all.battles > 0 ? (globalTank.all.wins / globalTank.all.battles) * 100 : 0,
        totalAvgDamage: globalTank && globalTank.all.battles > 0 ? globalTank.all.damage_dealt / globalTank.all.battles : 0,
        is_premium: globalTank?.is_premium ?? false,
        is_collectible: globalTank?.is_collectible ?? false,
      };
    });
  }


  handleError(error: any, contextMessage: string): void {
    const userFriendlyMessage = error.message || `${contextMessage}. Попробуйте снова.`;
    this.sessionState.sessionError.set(userFriendlyMessage);
    console.error(`[SessionActionsService] ${contextMessage}:`, error);
  }
}
