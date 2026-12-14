import { Component } from '@angular/core';
import { IonContent, IonHeader, IonTitle, IonToolbar } from '@ionic/angular';

@Component({
  selector: 'app-evento-page',
  standalone: true,
  imports: [IonHeader, IonToolbar, IonTitle, IonContent],
  template: `
    <ion-header>
      <ion-toolbar><ion-title>EVENTO LIVE</ion-title></ion-toolbar>
    </ion-header>
    <ion-content><div class="pg-container">Caricamento modulo evento...</div></ion-content>
  `,
})
export class EventoPage {}
