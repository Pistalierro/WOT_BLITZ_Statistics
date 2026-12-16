import {Component, inject, OnInit} from '@angular/core';
import {HeaderComponent} from './components/layouts/header/header.component';
import {VisitTrackerService} from './shared/services/visit-tracker.service';
import {PwaUpdateService} from './shared/services/pwa-update.service';
import {LastPageService} from './shared/services/last-page.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [HeaderComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss'
})
export class AppComponent implements OnInit {

  private visitTracker = inject(VisitTrackerService);
  private pwaUpdate = inject(PwaUpdateService);
  private lastPage = inject(LastPageService);

  ngOnInit() {
    this.pwaUpdate.init();
    this.lastPage.init();
    void this.visitTracker.logVisit();
  }

}
