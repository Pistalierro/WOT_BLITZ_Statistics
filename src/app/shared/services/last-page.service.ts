import {inject, Injectable} from '@angular/core';
import {NavigationEnd, Router, UrlTree} from '@angular/router';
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

  /** Читаем до первой навигации, иначе /home перезапишет адрес */
  private launchUrl: string | null = this.isStandalone() ? this.read() : null;

  /**
   * Куда вести при запуске приложения: на сохранённую страницу, минуя главную.
   * Отдаётся один раз, чтобы поздний переход на «/» не увёл человека назад.
   */
  takeLaunchUrl(): UrlTree | null {
    const url = this.launchUrl;
    this.launchUrl = null;
    return url && url !== '/home' ? this.router.parseUrl(url) : null;
  }

  init(): void {
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd)
    ).subscribe(({urlAfterRedirects}) => this.save(urlAfterRedirects));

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
