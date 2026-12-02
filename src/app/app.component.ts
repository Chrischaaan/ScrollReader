import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

/** Hauptkomponente von ScrollReader. */
@Component({
  selector: 'sr-root',
  imports: [RouterOutlet],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss',
})
export class App {}
