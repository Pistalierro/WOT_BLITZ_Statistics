import {inject} from '@angular/core';
import {Routes} from '@angular/router';
import {LastPageService} from './shared/services/last-page.service';
import {HomeComponent} from './components/features/home/home.component';
import {authGuard} from './guards/auth.guard';
import {clanResolver} from './resolvers/clan.resolver';
import {tankResolver} from './resolvers/tank.resolver';

export const routes: Routes = [
  // Установленное приложение сразу открывается на странице прошлого раза, без показа главной
  {path: '', redirectTo: () => inject(LastPageService).takeLaunchUrl() ?? '/home', pathMatch: 'full'},
  {path: 'home', component: HomeComponent},
  {
    path: 'players',
    loadComponent: () => import('./components/features/player/player-host/player-host.component')
      .then(m => m.PlayerHostComponent),
    children: [
      {path: '', redirectTo: 'stat/stats-tier', pathMatch: 'full'},
      {
        path: 'stat',
        loadComponent: () => import('./components/features/player/player-stats/player-stats-host/player-stats-host.component')
          .then(m => m.PlayerStatsHostComponent),
        children: [
          {path: '', redirectTo: 'stats-tier', pathMatch: 'full'},
          {
            path: 'stats-tier',
            loadComponent: () => import('./components/features/player/player-stats/player-stats-by-tier/player-stats-by-tier.component')
              .then(m => m.PlayerStatsByTierComponent)
          },
          {
            path: 'stats-type',
            loadComponent: () => import('./components/features/player/player-stats/player-stats-by-type/player-stats-by-type.component')
              .then(m => m.PlayerStatsByTypeComponent)
          },
          {
            path: 'stats-winRate',
            loadComponent: () => import('./components/features/player/player-stats/player-stats-by-win-rate/player-stats-by-win-rate.component')
              .then(m => m.PlayerStatsByWinRateComponent)
          },
          {
            path: 'stats-damage',
            loadComponent: () => import('./components/features/player/player-stats/player-stats-by-damage/player-stats-by-damage.component')
              .then(m => m.PlayerStatsByDamageComponent)
          }
        ]
      },
      {
        path: 'tanks',
        loadComponent: () => import('./components/features/player/player-tanks-host/player-tanks-list/player-tanks-list.component')
          .then(m => m.PlayerTanksListComponent),
      },
      {
        path: 'achievements',
        loadComponent: () => import('./components/features/player/player-achievements/player-achievements.component')
          .then(m => m.PlayerAchievementsComponent)
      }
    ]
  },
  {
    path: 'session',
    loadComponent: () => import('./components/features/session/session.component')
      .then(m => m.SessionComponent),
    canActivate: [authGuard],
  },
  {
    path: 'contacts',
    loadComponent: () => import('./components/features/about/about.component')
      .then(m => m.AboutComponent),
  },
  {
    path: 'tanks/:id',
    loadComponent: () => import('./components/features/player/player-tanks-host/player-tank-details/player-tank-details.component')
      .then(m => m.PlayerTankDetailsComponent),
    resolve: {tank: tankResolver}
  },
  {
    path: 'clans',
    loadComponent: () => import('./components/features/clans/clan-list/clan-list.component')
      .then(m => m.ClanListComponent),
  },
  {
    path: 'clans/:id',
    loadComponent: () => import('./components/features/clans/clan-details/clan-details.component')
      .then(m => m.ClanDetailsComponent),
    resolve: {clan: clanResolver}
  }
];
