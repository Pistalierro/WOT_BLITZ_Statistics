import {Component, computed, effect, inject, OnDestroy, OnInit, ViewChild} from '@angular/core';
import {takeUntilDestroyed, toObservable} from '@angular/core/rxjs-interop';
import {exhaustMap, filter, fromEvent, interval, merge, take} from 'rxjs';
import {SessionUtilsService} from '../../../services/session/session-utils.service';
import {PlayerStoreService} from '../../../services/player/player-store.service';
import {DatePipe, DecimalPipe, JsonPipe, NgClass, NgForOf, NgIf, NgStyle} from '@angular/common';
import {SessionStateService} from '../../../services/session/session-state.service';
import {SessionMonitoringService} from '../../../services/session/session-monitoring.service';
import {SessionActionsService} from '../../../services/session/session-actions.service';
import {TankDeltaInterface} from '../../../models/tank/tanks-response.model';
import {MatSort} from '@angular/material/sort';
import {getFlagUrl, tankTypes, toRoman} from '../../../shared/helpers/tank-utils';
import {ANIMATIONS} from '../../../shared/helpers/animations';
import {MATERIAL_MODULES} from '../../../shared/helpers/material-providers';
import {OdometerDirective} from '../../../shared/directives/odometer.directive';
import {sanitizeUrl} from '../../../shared/helpers/utils';
import {TranslatePipe, TranslateService} from '@ngx-translate/core';
import {UtilsService} from '../../../shared/utils.service';


const REFRESH_INTERVAL_MS = 30_000;

@Component({
  selector: 'app-session',
  standalone: true,
  imports: [
    ...MATERIAL_MODULES,
    NgIf,
    DatePipe,
    DecimalPipe,
    OdometerDirective,
    NgForOf,
    NgClass,
    NgStyle,
    TranslatePipe,
    JsonPipe,
  ],
  templateUrl: './session.component.html',
  styleUrl: './session.component.scss',
  animations: [ANIMATIONS.slideIn, ANIMATIONS.fadeIn],
})
export class SessionComponent implements OnInit, OnDestroy {
  sessionState = inject(SessionStateService);
  sessionActions = inject(SessionActionsService);
  sessionActive = this.sessionState.sessionActive;
  sessionError = this.sessionState.sessionError;
  tanksDelta: TankDeltaInterface[] = [];

  @ViewChild(MatSort) sort!: MatSort;
  /** По tank_id, чтобы обновление не переворачивало карточки обратно */
  flippedTanks = new Set<number>();
  utilsService = inject(UtilsService);
  protected readonly tankTypes = tankTypes;
  protected readonly toRoman = toRoman;
  protected readonly getFlagUrl = getFlagUrl;
  protected readonly sanitizeUrl = sanitizeUrl;
  private sessionMonitoring = inject(SessionMonitoringService);
  private sessionUtils = inject(SessionUtilsService);
  private playerStore = inject(PlayerStoreService);
  private translate = inject(TranslateService);

  constructor() {
    effect(() => {
      const sessionTanksList = this.sessionState.intermediateStats()?.tanksDelta;
      if (sessionTanksList) {
        this.tanksDelta = sessionTanksList;
      }
    });

    this.startAutoRefresh();
  }

  get intermediateTanksDelta(): TankDeltaInterface[] {
    return this.sessionState.intermediateStats()?.tanksDelta ?? [];
  }

  ngOnInit(): void {
    this.sessionMonitoring.restoreSession()
      .then(() => this.sessionMonitoring.monitorSession());
  }

  ngOnDestroy(): void {
    this.sessionMonitoring.stopMonitoringSession();
  }

  async startSession(): Promise<void> {
    await this.sessionActions.startSession();
  }

  async endSession(): Promise<void> {
    // Кнопка на виду, а завершённую сессию не вернуть
    if (!confirm(this.translate.instant('SESSION.END_CONFIRM'))) return;

    await this.sessionActions.endSession();
  }

  private startAutoRefresh(): void {
    // После открытия страницы сессия и данные игрока загружаются не сразу
    const ready = computed(() => this.sessionActive()
      && !!this.sessionState.startStats()
      && !!this.playerStore.nicknameSignal()
      && !this.playerStore.loadingSignal());

    const isVisible = () => document.visibilityState === 'visible';

    merge(
      // take(1): иначе неудачное обновление запускало бы само себя по кругу
      toObservable(ready).pipe(filter(Boolean), take(1)),
      fromEvent(document, 'visibilitychange').pipe(filter(isVisible)),
      interval(REFRESH_INTERVAL_MS).pipe(filter(isVisible))
    ).pipe(
      // Пока идёт проверка, новые сигналы пропускаем
      exhaustMap(() => this.sessionUtils.refreshIfNewBattles()),
      takeUntilDestroyed()
    ).subscribe();
  }

  toggleFlip(tankId: number): void {
    if (!this.flippedTanks.delete(tankId)) this.flippedTanks.add(tankId);
  }

  /** Та же карточка остаётся на месте, и одометр крутит от прежнего значения */
  trackByTankId(_: number, tank: TankDeltaInterface): number {
    return tank.tank_id;
  }
}
