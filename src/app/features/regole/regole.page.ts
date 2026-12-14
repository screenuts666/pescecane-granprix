import { Component } from '@angular/core';
import { IonContent, IonHeader, IonTitle, IonToolbar } from '@ionic/angular';

@Component({
  selector: 'app-regole-page',
  standalone: true,
  imports: [IonHeader, IonToolbar, IonTitle, IonContent],
  template: `
    <ion-header>
      <ion-toolbar><ion-title>REGOLE &amp; BANLIST</ion-title></ion-toolbar>
    </ion-header>
    <ion-content><div class="pg-container">Caricamento regolamento...</div></ion-content>
  `,
})
export class RegolePage {}
