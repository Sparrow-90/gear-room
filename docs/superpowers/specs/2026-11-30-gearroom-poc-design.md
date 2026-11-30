# Gear Room — Etap 1: PoC lokalny

## Kontekst
PRD v0.1 (`Gear_Room_PRD_v0.1.docx`) opisuje Gear Room: współdzielony magazyn sprzętu produkcyjnego pokazany jako izometryczne pomieszczenie 3D, z pobieraniem i zwrotem sprzętu. Zgodnie z PRD (09 / Delivery, etap 1) zaczynamy od PoC bez backendu. Ma on sprawdzić, czy scena 3D pomaga znaleźć sprzęt, porównać ją z widokiem listy i ustalić język wizualny. Folder jest pusty: jest w nim tylko PRD i `Image_Inspiration/`, nie ma kodu ani gita.

Decyzje użytkownika: **PoC lokalny**, styl **„jasny techwear”**. Kierunek „HIZ” to jasnoszare tło, czarna typografia, pomarańczowy akcent, estetyka etykiet, ID, kodów kreskowych i ramek siatki. Scena 3D to jasna makieta pokoju w przekroju (jak render salonu z moodboardu). Z obrazów ścianek perforowanych i szafy z obiektywami bierzemy układ sprzętu na półkach.

## Podejście
Stack zgodny z PRD: **React + TypeScript + Vite, React Three Fiber + Drei, Zustand** (stan lokalny), **Vitest** do testów reguł. Modele budujemy z prostych brył Three.js. PRD mówi wprost: „GLB dopiero, gdy poprawia czytelność”. Odrzucone opcje: modele GLB (koszt, licencje, waga), izometria 2.5D w CSS/SVG (PRD wymaga prawdziwej sceny z obrotem i zoomem).

Model danych i nazwy akcji w store odpowiadają encjom i RPC z PRD (`assets`, `fixtures/slots`, `loans`, `issues`, `activity_events`; `checkoutAsset`, `returnAsset`, `reportIssue`, `resolveIssue`). Dzięki temu w etapie 3 logikę przeniesiemy do Supabase bez przepisywania UI.

## Zakres PoC
**W zakresie:**
- Pokój w przekroju (podłoga i 2 ściany), kamera ortograficzna w izometrii, ograniczony obrót, zoom i przesuwanie, przycisk „widok domyślny”.
- 1 regał (3 poziomy, sloty o stabilnych ID) i 3 urządzenia: kamera, obiektyw, mikrofon (proste bryły w skali regału).
- Wybór regału lub urządzenia otwiera kartę. Pusty slot pokazuje kontur i opis, czyje urządzenie tam powinno być.
- Stany: AVAILABLE / CHECKED_OUT (model znika, zostaje kontur) / NEEDS_ATTENTION (pomarańczowy znacznik i etykieta tekstowa).
- Akcje: pobranie (z potwierdzeniem), zwrot (stan: bez uwag / wymaga uwagi), zgłoszenie usterki, zamknięcie zgłoszenia (tylko admin). Reguły z PRD §06: tylko jedno aktywne wypożyczenie, otwarte zgłoszenie blokuje pobranie, nie można przywrócić dostępności przy aktywnym wypożyczeniu.
- Wyszukiwanie po nazwie lub ID: kamera skupia się na miejscu i podświetla obiekt.
- Widok listy z tymi samymi akcjami. Automatyczny fallback, gdy WebGL jest niedostępny.
- Dziennik aktywności (lokalny), przełącznik roli Admin/Członek i użytkownika (symulacja dwóch osób).
- Responsywność: desktop to scena i panel boczny, mobile (od 360 px) to scena i dolny panel.
- Stan zapisywany w localStorage, z przyciskiem „reset demo”.

**Poza zakresem (kolejne etapy):** auth i workspace, Supabase, Realtime, skan QR, Room Builder, zdjęcia, rezerwacje, zestawy.

## Kierunek wizualny (techwear)
- Tokeny: tło `#D3D5D0`, panel `#E4E5E1`, tekst `#0E0E0E`, akcent `#E8743B` (akcje, NEEDS_ATTENTION), linie 1 px czarne.
- Typografia: nagłówek szeroki i ciężki (np. Archivo Black lub Archivo Expanded), dane i ID w monospace (JetBrains Mono), przez `@fontsource`.
- Karta urządzenia jako etykieta magazynowa: ID w ramce, kod kreskowy SVG (dekoracyjny, z asset_code), siatka pól (STATUS / SLOT / HOLDER / SINCE).
- Pasek górny w stylu ramek siatki (Explore / Lista / Aktywność). Ruch oszczędny, z obsługą `prefers-reduced-motion`.
- Scena: jasna szara makieta, miękkie cienie, wyraźny obrys zaznaczenia w kolorze akcentu.

## Struktura plików (proponowana)
```
gearroom/
  src/
    domain/      types.ts, rules.ts (czyste funkcje przejść stanu), seed.ts
    store/       useGearStore.ts (Zustand + persist; akcje ~ RPC z PRD)
    scene/       Scene.tsx, Room.tsx, Shelf.tsx, models/{Camera,Lens,Mic}.tsx,
                 SlotMarker.tsx, CameraRig.tsx (izometria, focus, reset)
    ui/          AppShell.tsx, TopBar.tsx, AssetCard.tsx, Barcode.tsx,
                 ListView.tsx, ActivityLog.tsx, SearchBox.tsx, BottomSheet.tsx
    styles/      tokens.css, globals.css
  tests/         rules.test.ts, store.test.ts
docs/superpowers/specs/2026-11-30-gearroom-poc-design.md
```

## Kolejność prac
1. `git init`, zapis tego designu w `docs/superpowers/specs/`, potem skill writing-plans dla szczegółowego planu zadań.
2. Scaffold Vite + TS, zależności, tokeny i fonty.
3. Domena i reguły (TDD): `rules.ts` i testy wszystkich przejść i blokad.
4. Store, seed (1 regał, 3 urządzenia) i persist.
5. Shell UI, widok listy i karta-etykieta: pełny przepływ bez 3D.
6. Scena: pokój, regał, modele, markery stanów, wybór, focus z wyszukiwania, reset kamery.
7. Mobile: dolny panel i uproszczone sterowanie. Fallback bez WebGL.
8. Dopracowanie wizualne i sprawdzenie w przeglądarce.

## Weryfikacja
- `npm test`: reguły (podwójne pobranie zostaje odrzucone, usterka blokuje pobranie, zwrot „wymaga uwagi” daje NEEDS_ATTENTION, resolve przy aktywnym wypożyczeniu zostaje odrzucony).
- `npm run build` bez błędów TS.
- `npm run dev` i Chrome (claude-in-chrome): desktop oraz 375 px. Pobranie w 3D powoduje, że model znika i zostaje kontur. Zwrot z usterką daje pomarańczowy znacznik. Wyszukiwanie skupia kamerę. Lista wykonuje te same akcje. Fallback działa przy wyłączonym WebGL. Stan przetrwa przeładowanie strony.
