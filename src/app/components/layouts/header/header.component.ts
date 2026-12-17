import {Component, computed, inject, ViewChild} from '@angular/core';
import {MATERIAL_MODULES} from '../../../shared/helpers/material-providers';
import {NavigationCancel, NavigationEnd, NavigationError, NavigationStart, Router, RouterLink, RouterLinkActive, RouterOutlet} from '@angular/router';
import {toSignal} from '@angular/core/rxjs-interop';
import {distinctUntilChanged, filter, map, merge, of, switchMap, timer} from 'rxjs';
import {MatSidenav} from '@angular/material/sidenav';
import {NgForOf, NgIf} from '@angular/common';
import {MatDialog} from '@angular/material/dialog';
import {AuthComponent} from '../../features/auth/auth.component';
import {AuthService} from '../../../services/auth.service';
import {TranslatePipe, TranslateService} from '@ngx-translate/core';
import {LANGUAGES} from '../../../mock/languages';
import {FooterComponent} from '../footer/footer.component';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [...MATERIAL_MODULES, RouterLink, RouterOutlet, NgIf, RouterLinkActive, TranslatePipe, NgForOf, FooterComponent],
  templateUrl: './header.component.html',
  styleUrl: './header.component.scss'
})
export class HeaderComponent {
  readonly dialog = inject(MatDialog);
  readonly authService = inject(AuthService);
  @ViewChild('sidenav') sidenav!: MatSidenav;
  isSidenavOpen: boolean = false;
  nickname$ = this.authService.nicknameSignal;
  languages = LANGUAGES;
  private translate = inject(TranslateService);
  private router = inject(Router);

  /** Полоска только если переход затянулся: быстрые переходы не должны мигать */
  isNavigating = toSignal(
    this.router.events.pipe(
      filter(e => e instanceof NavigationStart || e instanceof NavigationEnd
        || e instanceof NavigationCancel || e instanceof NavigationError),
      map(e => e instanceof NavigationStart),
      switchMap(started => started ? timer(200).pipe(map(() => true)) : of(false)),
      distinctUntilChanged()
    ),
    {initialValue: false}
  );

  /** Пока открыто окно входа, переход ждёт человека, а не загрузку: полоска не нужна */
  private isDialogOpen = toSignal(
    merge(
      this.dialog.afterOpened.pipe(map(() => true)),
      this.dialog.afterAllClosed.pipe(map(() => false))
    ),
    {initialValue: false}
  );
  showNavLoading = computed(() => this.isNavigating() && !this.isDialogOpen());
  currentLanguage = this.translate.currentLang || 'en';

  toggleSidenav(): void {
    void this.sidenav.toggle();
    this.isSidenavOpen = !this.isSidenavOpen;
  }

  closeSidenav(): void {
    void this.sidenav.close();
    this.isSidenavOpen = false;
  }

  onSidenavClose(): void {
    console.log('Сайд-меню закрыто');
  }

  openDialog() {
    const isMobile = window.innerWidth <= 600;
    const containerWidth = document.querySelector('.container')?.clientWidth || window.innerWidth;
    const appRoot = document.querySelector('app-root');

    if (appRoot) {
      appRoot.setAttribute('inert', 'true'); // ❗ Блокируем фон
    }

    const dialogRef = this.dialog.open(AuthComponent, {
      width: isMobile ? `${containerWidth}px` : '40%',
      height: 'auto',
      maxWidth: isMobile ? 'none' : '500px',
      panelClass: isMobile ? ['full-screen-dialog', 'custom-dialog'] : 'custom-dialog',
      disableClose: false,
      backdropClass: 'custom-backdrop',
    });

    dialogRef.afterClosed().subscribe(() => {
      if (appRoot) {
        appRoot.removeAttribute('inert');
      }
    });
  }

  logout(): void {
    this.authService.logout().then();
  }

  switchLanguage(lang: string): void {
    this.translate.use(lang);
    this.currentLanguage = lang;
    localStorage.setItem('lang', lang); // Сохраняем язык в localStorage
  }
}
