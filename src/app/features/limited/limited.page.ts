import { Component } from '@angular/core';
import { IonContent, IonHeader, IonTitle, IonToolbar } from '@ionic/angular';

@Component({
  selector: 'app-limited-page',
  standalone: true,
  imports: [IonHeader, IonToolbar, IonTitle, IonContent],
  template: `
    <ion-header>
      <ion-toolbar><ion-title>LIMITED / DRAFT</ion-title></ion-toolbar>
    </ion-header>
    <ion-content><div class="pg-container">Caricamento modulo Limited...</div></ion-content>
  `,
})
export class LimitedPage {}
