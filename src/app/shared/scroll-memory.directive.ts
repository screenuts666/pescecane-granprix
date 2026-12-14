import { DestroyRef, Directive, effect, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { IonContent } from '@ionic/angular';
import { NavigationHistoryService } from '../core/services/navigation-history.service';

@Directive({
  selector: 'ion-content[appScrollMemory]',
  standalone: true,
})
export class ScrollMemoryDirective {
  private readonly content = inject(IonContent);
  private readonly navHistory = inject(NavigationHistoryService);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    this.content.scrollEvents = true;

    this.content.ionScrollEnd
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(async () => {
        try {
          const el = await this.content.getScrollElement();
          this.navHistory.saveScroll(this.navHistory.currentUrl(), el.scrollTop);
        } catch {
          // ignore if scroll element not ready
        }
      });

    effect(() => {
      const url = this.navHistory.currentUrl();
      const shouldRestore = this.navHistory.lastTriggerWasPopState();
      const savedTop = this.navHistory.getScroll(url);
      if (shouldRestore && savedTop > 0) {
        setTimeout(() => {
          void this.content.scrollToPoint(0, savedTop, 0);
        }, 45);
      }
    });
  }
}
