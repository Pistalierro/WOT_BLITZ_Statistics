import {inject, Injectable} from '@angular/core';
import {MatSnackBar} from '@angular/material/snack-bar';
import {SwUpdate, VersionReadyEvent} from '@angular/service-worker';
import {TranslateService} from '@ngx-translate/core';
import {filter, fromEvent, switchMap} from 'rxjs';

@Injectable({providedIn: 'root'})
export class PwaUpdateService {
  private swUpdate = inject(SwUpdate);
  private snackBar = inject(MatSnackBar);
  private translate = inject(TranslateService);

  init(): void {
    this.swUpdate.versionUpdates.pipe(
      filter((event): event is VersionReadyEvent => event.type === 'VERSION_READY'),
      switchMap(() => this.translate.get(['PWA.UPDATE_AVAILABLE', 'PWA.RELOAD'])),
      switchMap(texts => this.snackBar.open(texts['PWA.UPDATE_AVAILABLE'], texts['PWA.RELOAD']).onAction())
    ).subscribe(() => document.location.reload());

    this.checkOnReturn();
  }

  private checkOnReturn(): void {
    if (!this.swUpdate.isEnabled) return;

    fromEvent(document, 'visibilitychange').pipe(
      filter(() => document.visibilityState === 'visible')
    ).subscribe(() => {
      this.swUpdate.checkForUpdate()
        .catch(err => console.warn('Не удалось проверить обновление:', err));
    });
  }
}
