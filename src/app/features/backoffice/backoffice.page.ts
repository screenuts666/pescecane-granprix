import { Component } from '@angular/core';
import { IonContent, IonHeader, IonTitle, IonToolbar } from '@ionic/angular';

@Component({
  selector: 'app-backoffice-page',
  standalone: true,
  imports: [IonHeader, IonToolbar, IonTitle, IonContent],
  template: `
    <ion-header>
      <ion-toolbar><ion-title>BACKOFFICE</ion-title></ion-toolbar>
    </ion-header>
    <ion-content><div class="pg-container">Caricamento Backoffice...</div></ion-content>
  `,
})
export class BackofficePage {}
