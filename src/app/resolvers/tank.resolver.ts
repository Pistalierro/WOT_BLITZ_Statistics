import {inject} from '@angular/core';
import {ResolveFn, Router} from '@angular/router';
import {TanksService} from '../services/tanks/tanks.service';
import {TankProfile} from '../models/tank/tank-full-info.model';
import {catchError, from, of, switchMap} from 'rxjs';

export const tankResolver: ResolveFn<TankProfile | null> = (route) => {
  const tanksService = inject(TanksService);
  const router = inject(Router);
  const tankId = Number(route.paramMap.get('id'));

  return from(tanksService.getTanksProps(tankId)).pipe(
    switchMap((tank) => {
      if (tank) {
        return of(tank); // Если танк найден — передаем в компонент
      }

      const selectedTank = tanksService.selectedTankData();
      if (selectedTank) {
        console.warn(`⚠️ Профиль танка ${tankId} отсутствует в WG vehicleprofile. Открываем страницу без блока характеристик.`);
        return of(null);
      }

      console.warn(`❌ Танка с ID ${tankId} нет в списке игрока. Редирект на /players/tanks`);
      router.navigate(['/players/tanks']);
      return of(null);
    }),
    catchError(() => {
      console.error(`❌ Ошибка загрузки танка ${tankId}. Редирект на /players/tanks`);
      router.navigate(['/players/tanks']); // Ошибка — тоже редирект
      return of(null);
    })
  );
};
