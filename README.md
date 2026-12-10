# Modular Kalender

Ein Wochenkalender aus Bausteinen. Du legst Vorlagen wie „Gym 2 h“ oder „Studium 4 h“ an, ziehst sie in die Woche oder tippst sie an und wählst eine Uhrzeit. Zeiten davor und danach (zum Beispiel Hin- und Rückfahrt) werden automatisch mit eingetragen. Alles landet direkt in deinem Google Kalender.

## Was drin ist

**Planen**
- **Bausteine** mit Name, Dauer, Google-Farbe, Ort, Erinnerung und beliebig vielen Zeiten davor und danach
- **Tages-, Wochen- und Monatsansicht**, am PC mit Ziehen und Ablegen, am Handy mit Antippen und Wischen. Beim Wischen folgt der Kalender dem Finger: In Tag und Woche schiebt sich der nächste Tag schon beim Ziehen herein, du siehst also zwei halbe Tage nebeneinander. Im Monat gleitet der nächste Monat nach dem Loslassen herein. In der Monatsansicht stehen nur die Termine selbst, Fahrten blendet Modular dort aus. Ein Klick auf die Tageszahl öffnet den Tag.
- **Schnell eintragen:** Klick oder Tipp auf eine freie Zeit (oder einen Tag im Monat). Die Bausteine stecken dort im aufklappbaren Menü „Bausteine“ mit Suche: tippen, Enter, fertig. Darunter trägst du einen eigenen Termin ein.
- **Am Handy ohne Bausteinleiste:** Der Kalender nutzt den ganzen Bildschirm. Eingetragen wird per Tipp auf eine freie Zeit oder per Eintippen, die Bausteine verwaltest du im Menü.
- **Termine sperren:** Das Schloss oben sperrt das Verschieben und Längerziehen per Finger oder Maus, damit am Handy nichts aus Versehen verrutscht. Antippen öffnet Termine weiter, Eintragen geht auch. Die Sperre gilt nur für das Gerät, auf dem du sie einschaltest.
- **Eigener Termin mit Fahrt:** Auch ohne Baustein lassen sich Hin- und Rückfahrt dazu eintragen. Modular merkt sich die Minuten am Termin.
- **Fahrzeit schätzen:** Start und Ziel eingeben, dann bekommst du die Reisezeit mit Bus und Bahn, Auto, Rad oder zu Fuß, aufgerundet auf 5 Minuten. In Claude schätzt Claude aus Erfahrung. In der eigenen Web-App sucht Modular die Orte bei OpenStreetMap und rechnet mit der Straßenroute: Auto, Rad und zu Fuß sind recht genau, Bus und Bahn nur grob aus der Entfernung. Geht im Eintragen-Dialog, im Termin und im Baustein. Der Start wird für das nächste Mal gemerkt.
- **Wiederholen:** Täglich, wöchentlich (mit Wochentagen, zum Beispiel Mo und Mi), alle 2 Wochen, monatlich oder jährlich, ohne Ende, bis zu einem Datum oder eine Anzahl Mal. Das wird eine echte Serie in Google Kalender, auch Hin- und Rückfahrt.
- **Ganztags:** Einzelne Termine und Bausteine lassen sich ganztags und über mehrere Tage eintragen, zum Beispiel Urlaub. Ein Baustein kann ganztägig sein, dann trägt er sich ohne Uhrzeit ein.
- **Kopieren:** Einen eingetragenen Baustein mit einem Klick auf einen anderen Tag übernehmen
- **Bausteine suchen, duplizieren und sortieren:** Suchfeld über den Bausteinen, Reihenfolge direkt in der Leiste am Griff ziehen (oder mit den Pfeiltasten), Varianten wie „Studium kurz“ per Duplizieren
- **Bisherige Termine bearbeiten:** Auch Termine, die nicht aus Modular kommen, lassen sich verschieben, umbenennen, löschen, ganztags machen und mit Hin- und Rückfahrt versehen. Einladungen anderer bleiben unangetastet.
- **Gruppen:** Termin und Fahrten hängen zusammen. Verschiebst du einen Teil, wandert die ganze Gruppe mit. Löschen entfernt alles zusammen.
- **Länger oder kürzer ziehen:** Die Rückfahrt rutscht automatisch mit.
- **Einzelne Fahrt entfernen**, wenn du an einem Tag schon vor Ort bist
- **Andere Termine** aus deinen Google-Kalendern erscheinen grau, damit du siehst, wo noch Platz ist
- **Überschneidungen** liegen wie in Google ineinander: der spätere Termin oben, leicht eingerückt. Das rote Ausrufezeichen bleibt.
- **Info zum Termin:** Jeder Termin hat ein optionales Info-Feld für Raum, Zugangscode oder Link. Es steht in Google in der Beschreibung über dem Modular-Teil. Links darin sind im Termin klickbar. Im Kalender zeigt ein kleines Zeichen, dass es eine Info gibt. Bei langen Terminen steht die erste Zeile mit drin.
- **Farbe pro Termin:** Jeder Termin bekommt beim Eintragen eine eigene Farbe und lässt sich im Termin jederzeit umfärben, auch für alle Termine einer Serie. Auch normale Google-Termine kannst du einfärben, sie erscheinen dann in dieser Farbe. Mit Google-Login gibt es zusätzlich den runden Knopf „Kalenderfarbe“, der die eigene Farbe wieder entfernt. Über Claude geht das Entfernen nicht, dort wählst du einfach eine andere Farbe.
- **Kalenderfarbe:** Termine ohne eigene Farbe zeigt Google in der Farbe des Kalenders. Die stellst du in den Einstellungen unter „Kalenderfarbe“ so ein wie in Google (zum Beispiel Zitrone). Über Claude kommt sie nicht automatisch mit, mit Google-Login schon.
- **Schneller Wochenwechsel:** Modular lädt die Ansicht plus je eine Woche davor und danach und merkt sich geladene Wochen. Die nächste Woche steht deshalb sofort da, frische Daten kommen im Hintergrund.
- **Rückgängig** für jede Aktion, auch für ganze Wochen (außer Änderungen an allen Terminen einer Serie)
- **Erinnerung** kommt vor dem ersten Teil, also vor der Hinfahrt und nicht erst vor der Vorlesung

**Smarte Fahrten**
- Liegen zwei Bausteine am selben Ort dicht hintereinander, trägt Modular nur eine Hin- und eine Rückfahrt ein. Vorlesung bis 12 und die nächste ab 14 Uhr ergeben also keine Heimfahrt dazwischen.
- „Selber Ort“ heißt: gleicher Ort im Baustein (zum Beispiel „HdM“ bei Studium und Lernen) oder derselbe Baustein.
- Ob sich die Heimfahrt lohnt, stellst du in den Einstellungen ein: Standard ist mindestens 1 h zu Hause.
- Verschiebst oder löschst du einen der Termine später, kommen die Fahrten automatisch zurück.
- Bei Serien legt Modular die Fahrten Woche für Woche zusammen, sobald eine Woche geladen wird.

**Serien**
- Ein Vorkommen antippen: Oben steht die Regel („Jeden Mo und Mi“). Änderungen gelten wahlweise nur für diesen Termin oder für alle Termine der Serie.
- Für alle Termine gehen Uhrzeit, Dauer, Titel und Ort. Den Tag änderst du für einzelne Termine, das Ende einer Serie in Google Kalender.
- Löschen fragt: nur diesen Termin oder die ganze Serie
- Ziehen im Kalender verschiebt immer nur das eine Vorkommen

**Wochenvorlagen**
- Eine geplante Woche mit einem Klick als Vorlage speichern oder eine Vorlage von Hand bauen
- In jede Woche einfügen, mit Vorschau: Was schon drin ist oder in der Vergangenheit liegt, wird übersprungen. Überschneidungen werden angezeigt.

**Ziele mit Vorschlägen**
- Zum Beispiel „Gym 3 Mal pro Woche“ oder „Lernen 10 Stunden pro Woche“, mit erlaubten Tagen, Zeitfenster und Wunsch-Tageszeit
- Fortschritt steht direkt am Baustein (2/3)
- „Freie Zeiten vorschlagen“ sucht passende Lücken inklusive Fahrtzeit, verteilt sie über die Woche und bevorzugt Zeiten, die eine Fahrt sparen. Vorschläge erscheinen gestrichelt im Kalender und lassen sich einzeln oder alle übernehmen.

**Statistik**
- Stunden pro Baustein, Fahrtzeit mit Anteil, andere Termine und freie Zeit zwischen 7 und 23 Uhr
- Vergleich mit der Vorwoche, belegte Zeit pro Tag, Stand der Ziele, alles auch als Tabelle

**Texteingabe**
- „Morgen Uni 10 bis 14, danach Gym“ eintippen, prüfen, eintragen
- Auch mehrere Tage auf einmal: „Mo bis Fr Arbeit 9 bis 13“ oder „Mo, Mi und Fr Gym 18 Uhr“. Eine Liste meint eine Woche: diese, wenn der erste Tag noch kommt, sonst die nächste.
- Serien: „Jeden Montag Gym 18 Uhr“, „montags und donnerstags Gym bis zum 31.3.“, „alle 2 Wochen Dienstag Kochkurs 19 Uhr“, „täglich“, „monatlich“, „jährlich“
- Ganztags: „Morgen ganztags Klausurphase“ oder „Urlaub 24.12. bis 31.12.“
- Uhrzeiten wie „halb 9“ oder „viertel nach 10“ und Angaben wie „in 3 Tagen“ versteht Modular ebenfalls
- In Claude versteht Claude den Satz (nutzt dein Claude-Kontingent, lässt sich in den Einstellungen abschalten). Sonst versteht Modular einfache Sätze selbst: Tage wie heute, morgen, Freitag, nächsten Mittwoch, Datumsangaben, Uhrzeiten, Dauern, „danach“ und Wörter wie Uni, Training oder Bib.
- „Danach“ beginnt erst nach der Rückfahrt des vorherigen Bausteins
- Spracheingabe per Mikrofon, wo der Browser es erlaubt

## Weg 1: In Claude (ohne Setup)

Modular läuft als Artifact in Claude und nutzt deine Google-Kalender-Verbindung aus Claude. Beim ersten Öffnen fragt Claude, ob die Seite Google Kalender verwenden darf. Einmal erlauben, fertig.

- Funktioniert am PC (claude.ai oder Claude Desktop-App) und am Handy (Claude App oder Browser)
- Der Google-Kalender „Kalenderwochen“ ist standardmäßig ausgeblendet, weil Modular die KW selbst anzeigt. In den Einstellungen lässt er sich einschalten.
- Bausteine, Ziele, Wochenvorlagen und Einstellungen werden in deinem Claude-Konto gespeichert und sind überall gleich
- In der Claude Desktop-App findest du unter Einstellungen den Knopf „Als Desktop-App installieren“
- Einen eigenen Kalender „Modular“ legst du einmal in Google Kalender an und wählst ihn dann in den Einstellungen als Ziel aus

## Weg 2: Als eigene Web-App mit Google-Login (optional)

Damit wird Modular eine echte App auf dem Handy-Homescreen, unabhängig von Claude.

### 1. Auf GitHub Pages stellen

1. Neues Repository anlegen und alle Dateien aus diesem Ordner hochladen
2. Im Repository unter **Settings > Pages** den Branch `main` mit Ordner `/ (root)` auswählen
3. Nach ein bis zwei Minuten läuft die Seite unter `https://DEINNAME.github.io/REPONAME/`

### 2. Google-Zugang einrichten

1. In der [Google Cloud Console](https://console.cloud.google.com/) ein neues Projekt anlegen
2. Unter **APIs und Dienste > Bibliothek** die **Google Calendar API** und die **Google Drive API** aktivieren
3. Unter **Google Auth Platform** (früher „OAuth-Zustimmungsbildschirm“):
   - App-Name eintragen, Zielgruppe **Extern**, Status **Test**
   - Bei Testnutzern deine eigene Gmail-Adresse eintragen
   - Bei Datenzugriff die Bereiche `.../auth/calendar` und `.../auth/drive.appdata` hinzufügen
4. Unter **Clients** einen neuen Client vom Typ **Webanwendung** anlegen
   - Bei **Autorisierte JavaScript-Quellen** `https://DEINNAME.github.io` eintragen (ohne Pfad am Ende)
5. Die angezeigte Client-ID kopieren

### 3. Client-ID eintragen

In `config.js` die Client-ID einsetzen und die Datei wieder hochladen:

```js
window.MODULAR_CONFIG = {
  googleClientId: '1234567890-abcdefg.apps.googleusercontent.com'
};
```

### 4. Aufs Handy

Seite in Chrome öffnen, oben rechts im Menü **App installieren** oder **Zum Startbildschirm hinzufügen** wählen.

### Gut zu wissen

- Beim ersten Login zeigt Google „Diese App wurde nicht von Google überprüft“. Das ist bei privaten Apps im Testmodus normal: **Erweitert > Weiter zu Modular**.
- Die Google-Anmeldung hält eine Stunde. Danach einmal auf „Mit Google anmelden“ tippen.
- Bausteine, Ziele und Wochenvorlagen liegen in einem versteckten App-Ordner in deinem Google Drive und sind damit auf allen Geräten gleich.
- Die Texteingabe nutzt in dieser Version den eingebauten Satz-Verstand ohne Claude. Die Fahrzeit rechnet Modular hier mit OpenStreetMap (Nominatim für die Orte, OSRM für die Route). Gefundene Orte merkt sich der Browser, damit die freien Dienste nicht unnötig oft gefragt werden.
- In dieser Version kann Modular den Kalender „Modular“ selbst anlegen (Einstellungen).

## Lokal ausprobieren

```bash
python3 -m http.server 8000
```

Dann `http://localhost:8000` öffnen. Ohne Client-ID startet der Demo-Modus, bei dem alles nur im Browser gespeichert wird. Mit Client-ID muss `http://localhost:8000` zusätzlich als JavaScript-Quelle beim Google-Client eingetragen sein.

## Wie Modular Gruppen erkennt

Jeder Termin, den Modular anlegt, bekommt am Ende der Beschreibung eine Zeile wie

```
#modular g=k3x9a2bq r=main t=studium
```

`g` ist die Gruppe, `r` die Rolle (`before`, `main`, `after`), `t` der Baustein und `j` die Seite, auf der die Fahrt mit einem Nachbarn zusammengelegt wurde (`b` davor, `a` danach). `b` und `a` am Termin merken sich die Fahrtminuten, wenn es keinen Baustein gibt oder sie davon abweichen. Bei Serien sagt `o`, wie viele Minuten ein Teil vor oder nach dem Beginn des Termins liegt, damit jedes Vorkommen seine eigenen Fahrten findet. Lösch diese Zeile nicht, sonst behandelt Modular den Termin wie einen fremden.

## Dateien

| Datei | Inhalt |
| --- | --- |
| `index.html` | Seitengerüst |
| `style.css` | Aussehen für PC, Handy, hell und dunkel |
| `js/core.js` | Reine Logik: Gruppen, Fahrten-Planer, Statistik, Vorschläge, Satz-Verstand (mit Tests in Node prüfbar) |
| `js/app.js` | Kalender, Schreiben mit Rückgängig, Bausteine, Termine, Einstellungen |
| `js/features.js` | Ziele, Wochenvorlagen, Statistik, Texteingabe |
| `js/backends.js` | Verbindung zu Google (über Claude oder direkt), Demo und Speicher |
| `config.js` | Google-Client-ID für Weg 2 |
| `manifest.json`, `sw.js`, `icons/` | Installation als App und Offline-Hülle |
| `lib/` | FullCalendar 6.1.22 (MIT-Lizenz) |

## Ideen für später

- Exakte Fahrtzeiten über Google Maps statt Claudes Schätzung (braucht einen eigenen Maps-Schlüssel und läuft daher nur in der eigenständigen Version)
- Ende einer Serie in Modular ändern (die Google-Verbindung in Claude kann Serienregeln bisher nur beim Anlegen setzen)
- Falls Modular als App für andere erscheint: beim ersten Start ein Knopf, der alle Termine ab der Startwoche in Modular-Termine umwandelt
