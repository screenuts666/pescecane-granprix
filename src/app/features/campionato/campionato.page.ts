import { Component } from '@angular/core';
import { IonContent, IonHeader, IonTitle, IonToolbar } from '@ionic/angular';

@Component({
  selector: 'app-campionato-page',
  standalone: true,
  imports: [IonHeader, IonToolbar, IonTitle, IonContent],
  template: `
    <ion-header>
      <ion-toolbar><ion-title>CAMPIONATO ANNUALE</ion-title></ion-toolbar>
    </ion-header>
    <ion-content><div class="pg-container">Caricamento Campionato...</div></ion-content>
  `,
})
export class CampionatoPage {}
