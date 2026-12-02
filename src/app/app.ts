import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

/** Hauptkomponente von ScrollReader. */
@Component({
  selector: 'sr-root',
  imports: [RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {}
