# ScrollReaderApp

![ScrollReader Logo](public\icons\ScrollReader144.png)

Anwendung zum Lesen von Bibelversen mittels scrollen wie bei YouTube Shorts.

## Kapitelauswahl

Bibelbuch und Kapitel können gewählt werden. Danach werden sie in einem Cookie gespeichert.
Dort gehts dann weiter für den Nutzer, wenn er die Seite wieder öffnet.

## End-to-end tests

Run the browser tests with `npm run e2e`. They use a local Angular dev server and mocked Bible API
responses, so no external API access is required. Install the Playwright browser once with
`npx playwright install chromium` if it is not already available.
