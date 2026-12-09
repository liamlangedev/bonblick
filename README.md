<p align="center"><img src="site/media/social.png" alt="Bonblick · Zeig mal deinen Bon. Bonscanner fürs BK-Feedback" width="860"></p>

# Bonblick

Fotografiere deinen Burger-King-Kassenbon. Bonblick erkennt den hellen Beleg, schneidet ihn für die OCR zu und liest die Besuchsdaten. Das Foto und der erkannte Volltext bleiben auf deinem Gerät. Unter „Hilfe“ kannst du den Musterbon ausprobieren.

**[Bonblick öffnen ↗](https://liamlangedev.github.io/bonblick/)** · [Browser-Helfer installieren](https://liamlangedev.github.io/bonblick/bonblick.user.js) · [BK-Feedback](https://www.bk-feedback-de.com/)

## Vom Bon zur Umfrage

1. **Browser-Helfer einrichten.** Installiere einen Userscript-Manager in einem unterstützten Browser. Öffne den Link „Browser-Helfer installieren“, bestätige die Installation und lade Bonblick neu. Für Firefox gibt es Violentmonkey auch auf Android. Unter Chrome können die Erweiterungseinstellungen eine eigene Freigabe für Nutzerskripte verlangen.
2. **Bon aufnehmen.** Fotografiere den flach liegenden Beleg oder wähle ein vorhandenes Bild. Bonblick liest zuerst den Bonkopf und bei Bedarf weitere Bereiche, etwa den Kartenbeleg. Beim ersten Scan lädt der Browser das deutsche Sprachmodell von derselben Pages-Site. Ist der Bon nicht ausreichend lesbar, bittet Bonblick um ein besseres Foto.
3. **Feedback geben.** Sobald Restaurantnummer, Besuchsdatum und Uhrzeit erkannt wurden, öffnet Bonblick mit installiertem Helfer direkt die deutschsprachige BK-Umfrage. Der Helfer füllt die erkannten Daten aus und wählt das passende Stundenfenster. Wenn du auf der Startseite „Standard: Bestellterminal“ aktivierst, merkt sich der Browser die Auswahl und verwendet sie nur, wenn der Scanner keinen Bestellweg erkennt. Ohne diese Einstellung bleibt ein nicht erkannter Bestellweg leer. Die Besuchsdaten lassen sich bei Bedarf im BK-Formular korrigieren. Mit der standardmäßig aktiven Option „Direkt zu den Feedbackfragen“ und Formularhilfe ab 1.0.3 geht Bonblick bei vollständigen Angaben einmalig über „Weiter“ zur nächsten Seite. Deine Antworten zum Besuch gibst du selbst an.
4. **Code mitnehmen.** BK zeigt den Abschlusscode nach einer erfolgreichen Teilnahme an. Erkennt der Helfer einen beschrifteten Code, bietet er einen Rücklink zu Bonblick an. Andernfalls kannst du den Code auf der Abschlussseite markieren. In Bonblick lässt er sich mit einem Tipp kopieren.

Die Kamera- und Galerieauswahl richtet sich nach dem Gerät. In Browsern ohne Userscript-Unterstützung kannst du die OCR verwenden und die Werte aus der Ergebnisansicht von Hand übertragen. Der Musterbon dient zum Ausprobieren, die Übergabe an BK ist dafür deaktiviert.

## Datenfluss

Bonblick ist eine statische Website. Tesseract.js liest das Foto in einem Web Worker. Schriftdateien, Sprachmodell und WebAssembly kommen vom selben Origin. Das Foto wird weder hochgeladen noch in einem Verlauf gespeichert. GitHub Pages erhält beim Abruf die üblichen Webanfragen.

Erst beim Öffnen der Umfrage übergibt Bonblick die erkannten Felder an den installierten Helfer. Wenn du die Einrichtung nach einem Scan öffnest, bleiben nur diese Felder bis zur Wiederaufnahme (maximal zehn Minuten) im aktuellen Tab verfügbar. Sie stehen im URL-Fragment und werden beim HTTP-Aufruf der Startseite nicht mitgesendet. Der Helfer entfernt das Fragment und füllt die sichtbaren Eingabefelder aus. Beim Weiterklicken im Formular erhält der Umfrageanbieter die Werte. Für die Code-Rückgabe merkt sich der Helfer im Tab für maximal eine Stunde, dass die Umfrage über Bonblick geöffnet wurde.

## Lokal starten

Mit Node.js 22 oder neuer und Python 3 im Projektordner ausführen.

```sh
npm ci
npm test
npm run build
npm start
```

Die App läuft unter `http://127.0.0.1:4173`. Die Installationserkennung des Userscripts ist auf die veröffentlichte Pages-Adresse beschränkt. Für den mobilen Browsertest nach dem Build `npx playwright install chromium --only-shell` und `npx playwright test` ausführen.

## Im Repository

| Pfad | Inhalt |
| --- | --- |
| `site/` | Oberfläche, lokaler OCR-Ablauf und Erkennung der Besuchsdaten |
| `site/bonblick.user.js` | Übergabe an das BK-Formular und Rückgabe eines angezeigten Codes |
| `site/media/` | Eigenes Logo, Vorschaugrafik und künstlicher Musterbon |
| `test/`, `e2e/` | Parser- und Formularprüfungen sowie mobiler Browsertest mit echter OCR |
| `.github/workflows/pages.yml` | Prüft Änderungen und veröffentlicht `main` auf GitHub Pages |

Bonblick ist ein unabhängiges Projekt. Burger King und Medallia betreiben die Umfrage und bestimmen die Teilnahmebedingungen sowie die Ausgabe des Abschlusscodes. Die Lizenztexte der mitgelieferten OCR- und Schriftdateien stehen im Build-Verzeichnis `licenses/`.
