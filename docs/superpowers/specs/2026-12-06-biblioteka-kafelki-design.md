# Biblioteka mebli jako kafelki z miniaturami: projekt (krótki)

**Status:** zaakceptowany przez użytkownika 2026-12-06. **Gałąź:** `feat/build-library-tiles`.
**Wzór:** szkic użytkownika — rząd kafelków z obrazkami mebli na dole sceny zamiast przycisków z nazwami w pasku nad sceną.

## Cel
W trybie budowy meble dodaje się z rzędu kafelków na dole sceny: miniatura mebla + podpis. Pasek „TRYB BUDOWY” zostaje z komunikatami, bez przycisków mebli.

## Podejścia
- **A (wybrane):** miniatury prawdziwych brył 3D, wygenerowane raz skryptem (te same kolory i kąt co scena), zapisane jako PNG w aplikacji.
- B: ikony liniowe — lżejsze, ale mniej podobne do mebli w 3D.

## Projekt
- Skrypt (np. `npm run thumbs`) renderuje każdy z 7 typów (`FIXTURE_TYPES`) osobno, przezroczyste tło, stała kamera izometryczna jak w scenie, i zapisuje `public/fixtures/<type>.png` (≈ 2× rozdzielczości kafelka). Wygenerowane pliki commitowane.
- Kafelki: jeden rząd, nakładka na dole sceny nad przyciskami kamery; miniatura ≈ 72×72 px, podpis pod spodem (`FIXTURE_TYPES[t].label`); styl aplikacji (jasny panel, czarna ramka, hover/focus jak przyciski).
- Klik = `addDraftFixture(type)` jak dziś (pierwsze wolne miejsce; komunikat „Brak wolnego miejsca w pokoju” jak dotąd w pasku). Przyciski z `aria-label` „Dodaj <nazwa małą literą>”, grupa „Dodaj moduł”.
- Telefon: bez kafelków (tryb budowy niedostępny, jak dziś).
- Bez zmian w bazie.

## Akcept
Zrzuty trybu budowy z nową biblioteką (i stan „brak miejsca”).
