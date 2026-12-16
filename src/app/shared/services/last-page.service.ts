import {inject, Injectable} from '@angular/core';
import {NavigationEnd, Router} from '@angular/router';
import {filter, fromEvent} from 'rxjs';

interface LastPage {
  url: string;
  savedAt: number;
}

const STORAGE_KEY = 'lastPage';
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

@Injectable({providedIn: 'root'})
export class LastPageService {
  private router = inject(Router);

  init(): void {
    // Читаем до первой навигации, иначе /home перезапишет адрес
    const savedUrl = this.read();
    let isFirstNavigation = true;

    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd)
    ).subscribe(({urlAfterRedirects}) => {
      const isLaunch = isFirstNavigation;
      isFirstNavigation = false;

      if (isLaunch && this.isStandalone() && urlAfterRedirects === '/home' && savedUrl && savedUrl !== '/home') {
        this.router.navigateByUrl(savedUrl)
          .catch(err => console.warn('Не удалось открыть последнюю страницу:', err));
        return;
      }

      this.save(urlAfterRedirects);
    });

    // Сутки отсчитываем от сворачивания, а не от последнего перехода
    fromEvent(document, 'visibilitychange').pipe(
      filter(() => document.visibilityState === 'hidden' && this.router.navigated)
    ).subscribe(() => this.save(this.router.url));
  }

  private isStandalone(): boolean {
    // navigator.standalone есть только в Safari на iOS
    return window.matchMedia('(display-mode: standalone)').matches
      || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  }

  private save(url: string): void {
    // В обычной вкладке не сохраняем, чтобы не затирать адрес приложения.
    // Проверяем каждый раз: после установки Chrome переносит вкладку в окно приложения без перезагрузки
    if (!this.isStandalone()) return;

    const page: LastPage = {url, savedAt: Date.now()};
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(page));
    } catch (err) {
      console.warn('Не удалось сохранить последнюю страницу:', err);
    }
  }

  /** Возвращает адрес, только если запись цела и ей меньше суток */
  private read(): string | null {
    try {
      const page: LastPage | null = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
      if (typeof page?.url !== 'string' || !page.url.startsWith('/')) return null;
      return Date.now() - page.savedAt < MAX_AGE_MS ? page.url : null;
    } catch {
      return null;
    }
  }
}
