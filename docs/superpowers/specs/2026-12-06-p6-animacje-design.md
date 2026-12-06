# P6 — animacje (Motion): projekt

**Status:** kierunek zaakceptowany przez użytkownika 2026-12-06; makieta ruchu `docs/mockups/2026-12-06-p6-ruch.html` zaakceptowana (wersja 2: wolniejsze kafelki) — jej tokeny i zachowania są wzorcem wdrożenia. Zaimplementowany 2026-12-06 (gotowe, gałąź `feat/p6-motion`).
**Gałąź:** `feat/p6-motion`. **Notatka 5:** subtelne animacje z biblioteki Motion.
**Życzenie użytkownika:** efekt „pro”, wyraźne easingi; kafelki trybu budowy pojawiają się asynchronicznie, „wysypując się”; nakładki pojawiają się w ciekawy sposób; wszystkie zaproponowane obszary są ważne.

## Język ruchu (wspólne tokeny)
- Easing: wejście `cubic-bezier(0.23, 1, 0.32, 1)`; ruch na ekranie `cubic-bezier(0.77, 0, 0.175, 1)`; sprężyna z odbiciem ≤ 0,15 dla ruchu przerywalnego. Bez `ease-in` dla UI.
- Czasy: naciśnięcie 120–160 ms, dymki ~150 ms, okna/panele 200–280 ms, wyjście krótsze od wejścia; obrót widoku ~450 ms.
- Wejście nigdy od `scale(0)`: skala ≥ 0,96 + opacity (+ krótki blur ≤ 4 px znikający w trakcie).
- Naciśnięcie: `scale(0.97)` na przyciskach i kafelkach; hover tylko przy `(hover: hover) and (pointer: fine)`.
- Tylko `transform`, `opacity`, `filter` (blur), `clip-path`; bez `transition: all`.
- Bez animacji akcji z klawiatury (strzałki, R, Escape w trybie budowy; skróty).
- `prefers-reduced-motion: reduce`: tylko łagodne przenikania, bez ruchu/skali.

## Obszary
1. Kafelki trybu budowy: stagger z nieregularnymi opóźnieniami 70·85·60·80·65·75 ms, każdy kafelek 360 ms (całość ~0,8 s — użytkownik poprosił o wolniejsze wysypywanie), wjazd z dołu 16 px z obrotem ±2° prostującym się; nie blokuje kliknięć.
2. Nakładki: okna dialogowe (rozmycie → ostrość + skala 0,96 → 1, tło przyciemnia się płynnie; zamknięcie szybsze), dymki (od punktu zakotwiczenia; kolejny dymek natychmiast), panel boczny (odsłonięcie zawartości).
3. Karta sprzętu: wsunięcie przy wyborze; zmiana statusu przez krótkie rozmycie zamiast twardej podmiany.
4. Listy i Aktywność: nowe wpisy (także na żywo) wjeżdżają; lista rozsuwa się płynnie.
5. Zakładki nawigacji: wskaźnik zaznaczenia przesuwa się; treść lekko się przenika.
6. Scena 3D: płynny obrót widoku ⟲ ⟳; nowy mebel „wskakuje”; przeciągany mebel dojeżdża do kratki.

## Technika
- Wdrożone bez biblioteki Motion: CSS + Web Animations API (pomocnik `play()`), FLIP dla list, w scenie R3F `useFrame` z krzywymi z tokenów i `invalidate()` (frameloop="demand"). Zainstalowana na początku zależność `motion` okazała się zbędna i została usunięta za zgodą użytkownika (2026-12-06).
- Tokeny ruchu w jednym miejscu (CSS custom properties + moduł TS).

## Akcept i weryfikacja
- Interaktywna makieta ruchu (docs/mockups) do akceptu przed wdrożeniem w aplikacji.
- Po wdrożeniu: użytkownik sprawdza na żywo; `npm test && npm run lint && npm run build`; komplet E2E (animacje nie mogą psuć testów — w E2E/teście jednostkowym czasy można wyłączyć przez reduced motion).
