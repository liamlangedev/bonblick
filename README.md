<p align="center"><img src="site/media/social.png" alt="Bonblick · Bon rein, Code raus" width="860"></p>

# Bonblick

**[Bonblick öffnen ↗](https://liamlangedev.github.io/bonblick/)** · [Formularhilfe installieren](https://liamlangedev.github.io/bonblick/bonblick.user.js)

Werkzeug: BK-Kassenbon fotografieren, Besuchsdaten und das gespeicherte Antwortprofil werden in die Gästebefragung eingetragen, die Pflichtseiten automatisch weitergeklickt und der Validierungscode zurückgeholt. Foto und Texterkennung bleiben auf dem Gerät.

## Ablauf

1. **Formularhilfe installieren** (einmal): unter „Hilfe“ den Anweisungen folgen, mit Tampermonkey oder Violentmonkey. Danach Bonblick neu laden.
2. **Profil einstellen** (einmal, danach nur noch bei Änderungen): „Profil bearbeiten“ öffnet Sterne, Weiterempfehlung, Klasse-Produkt, Bestellweg und Kommentar. Alles landet in `localStorage` und wird bei jeder Umfrage mitgeschickt.
3. **Bon scannen.** Bonblick liest Filiale, Datum und Uhrzeit, öffnet die Umfrage und die Formularhilfe füllt die erste Seite aus und klickt „Weiter“.
4. **Weitere Seiten.** Die Formularhilfe trägt das Profil ein: Sternebewertungen nach Frage, eine Auswahl bei Einzel- und Mehrfachfragen, Produkt aus dem Profil, Kommentar wenn hinterlegt. Fehlt eine Pflichtantwort, stoppt sie mit einem Hinweis statt zu raten.
5. **Code.** Nach dem Abschluss liest die Formularhilfe den Validierungscode, kopiert ihn und springt zurück zu Bonblick, wo er groß angezeigt wird.

„Zufällig“ erzeugt ein Zufallsprofil für alle Pflichtfragen. Das ist zum Testen der Automatik gedacht. Die Bewertungen, die BK für den Gratis-Code auswertet, sollten deine echten Angaben sein.

## Wie es technisch läuft

- **OCR:** Tesseract.js im Web Worker. Vorher wird der helle Beleg per Flutfüllung im verkleinerten Bild gesucht, die Region mit lokaler Helligkeitsnormierung aufbereitet und vergrößert. Gelesen wird zuerst der Bonkopf (Filiale, Datum, Zeit), bei Bedarf Kartenbeleg und Volltext.
- **Übergabe:** Die geprüften Besuchsdaten und das Profil stehen im URL-Fragment der Umfrage, werden also nicht im HTTP-Request übertragen. Die Formularhilfe entfernt das Fragment und legt eine Sitzung in `localStorage` der Umfrage-Domain ab (90 Minuten), damit sie auf den Folgeseiten weiterfüllen kann.
- **Weiterklicken:** Die Formularhilfe klickt nur den bekannten Survey-Button (`#buttonNext`/`forward_main-pager`), prüft vorher sichtbare Pflichtfelder und wiederholt nichts, wenn BK auf der Seite bleibt.
- **Code:** Ein MutationObserver sucht beschriftete Codes (`Validierungscode`, `Gutscheincode`, …) und verlangt mindestens eine Ziffer.

## Veröffentlichung

Jeder Push auf `main` prüft, baut und veröffentlicht `dist/` über GitHub Pages. Die Seite läuft unter `https://liamlangedev.github.io/bonblick/`.

## Lokal starten

```sh
npm ci
npm run build
npm start
```

`npm start` dient `dist/` auf allen Netzwerkschnittstellen und gibt die lokale sowie die LAN-Adresse aus. Auf dem Handy im selben WLAN die LAN-Adresse öffnen. Der Userscript erkennt Seiten mit Port 4173 ebenfalls. Für die Umfrage selbst bleibt die Installation der Formularhilfe nötig, weil sie auf `survey3.medallia.eu` laufen muss.

## Tests

```sh
npm test                      # Parser, Papiererkennung, Profil, Formularhilfe (jsdom)
npx playwright install chromium
npx playwright test          # mobiler Browsertest mit echter OCR
npm run build                # baut dist/ inklusive Sprachmodell, WASM, Schriften
node scripts/check-live.mjs  # prüft das Ausfüllen der echten Bonseite ohne Absenden
```

## Dateien

| Pfad                            | Inhalt                                                              |
| ------------------------------- | ------------------------------------------------------------------- |
| `site/app.js`                   | Oberfläche, Profil, Scan-Ablauf, Code-Anzeige                       |
| `site/scan.js`, `site/paper.js` | Beleg finden, aufbereiten, OCR-Regionen                             |
| `site/receipt.js`               | Besuchsdaten aus dem erkannten Text                                 |
| `site/profile.js`               | Profilmodell, Prüfung, URL-Kodierung, Zufallsprofil                 |
| `site/bonblick.user.js`         | Formularhilfe: Ausfüllen, Weiterklicken, Code holen                 |
| `scripts/serve.mjs`             | LAN-Server für `dist/`                                              |
| `.github/workflows/pages.yml`   | Prüfen, bauen, Pages veröffentlichen (falls für das Repo verfügbar) |

Burger King und Medallia betreiben die Umfrage und legen Teilnahmebedingungen und Codeausgabe fest. Dieses Projekt ist privat und keine offizielle BK-Seite. Lizenztexte der mitgelieferten OCR- und Schriftdateien liegen im Build unter `licenses/`.
