# Kreator przestrzeni (Room Builder) i katalog sprzętu — design

## Cel i powód
PoC ma dziś na sztywno jeden regał i trzy urządzenia z danych startowych. Żeby przejść do etapu 3 (Supabase), aplikacja musi sama tworzyć swoje dane. Administrator ma zbudować układ magazynu (szafy, regały, stoły, walizki) i wprowadzić sprzęt firmy z własną nazwą i rodzajem. To funkcje PRD F03 (Room Builder) i F04 (Katalog sprzętu). Na tym etapie liczy się mechanika, a wygląd zostaje przy obecnym stylu „jasny techwear”.

## Cele
- Tryb budowy w 3D: dodawanie, przesuwanie (przeciąganie), obracanie co 90°, nazywanie i usuwanie modułów na siatce. Zmiany są robocze do „Zapisz”, a „Anuluj” je odrzuca.
- Katalog: dodawanie, edycja i wycofanie sprzętu. Podaje się nazwę, rodzaj z listy (każdy z modelem 3D), opcjonalny numer seryjny i miejsce.
- Reguły jako czyste funkcje domenowe (jak `checkout` / `returnAsset`), gotowe do przeniesienia do bazy jako RPC w etapie 3.

## Poza zakresem / anty-cele
- Kody QR, prototyp w Figma Make, zdjęcia sprzętu, wiele pokoi, rezerwacje, backend.
- Zmiana rozmiaru pokoju: stały 8 × 6 m. Ustawianie wymiarów przyjdzie z zakładaniem przestrzeni w etapie 3.
- Tryb budowy na telefonie: na ekranie ≤760 px przycisk jest niedostępny i widać komunikat „Tryb budowy jest dostępny na komputerze”.
- Anty-cel: tryb budowy nie może zepsuć zapisanych danych. Niepoprawnego układu nie da się zapisać, a „Anuluj” nie zmienia niczego w store.
- Anty-cel: nie wolno zgubić powiązania sprzętu z miejscem. Identyfikatory miejsc istniejących modułów są stabilne przy przesuwaniu i obracaniu.

## Ograniczenia
- Stack bez zmian (React + TS + Vite, R3F + Drei, Zustand). Bez nowych zależności.
- Tylko administrator (`role === 'admin'`) widzi tryb budowy i akcje katalogu. Członek widzi wynik.
- Tekst interfejsu po polsku. Style z tokenów. Breakpoint `MOBILE_QUERY`.
- UI nigdy nie pokazuje sukcesu przed `ok: true`. Każda operacja ma `operationId` i jest idempotentna, jak dotychczasowe reguły.
- Scena działa w trybie `frameloop="demand"`, więc każda zmiana kamery lub draftu musi wywołać `invalidate()`.
- Zapisany stan demo (localStorage, persist `version: 1`) musi przejść migrację do nowego formatu bez utraty danych.

## Podejścia
1. **Tryb budowy w 3D z raycastem na płaszczyznę podłogi** — wybrane (decyzja użytkownika). Przeciąganie w istniejącej scenie R3F: punkt na płaszczyźnie y=0 jest przyciągany do siatki 0,5 m. Walidacja układu to czysta funkcja domenowa.
2. Formularz bez przeciągania (strzałki i pola liczbowe): prostszy i dobry na telefon, ale użytkownik chciał „grę w przestrzeni”.
3. Osobny edytor 2D z góry: dodatkowy widok do utrzymania, rozbija spójność z eksploracją 3D.

## Projekt

### Model danych (zmiany)
- `FixtureType = 'shelf' | 'cabinet' | 'table' | 'case'`. Ze stałego katalogu typów `FIXTURE_TYPES` wynikają:
  | typ | etykieta PL | ślad (szer × głęb, m) | wysokość | poziomy × miejsca |
  |---|---|---|---|---|
  | shelf | Regał | 2 × 0,5 | 2,1 | 3 × 3 |
  | cabinet | Szafa | 1 × 0,5 | 2,0 | 4 × 2 |
  | table | Stół | 1,5 × 1 | 0,75 | 1 × 3 |
  | case | Walizka | 1 × 0,5 | 0,35 | 1 × 2 |
- `Fixture`: `{ id, type, prefix, label, x, z, rotation }`. `x`, `z` to środek śladu w metrach. Krawędzie śladu leżą na siatce 0,5 m (przy obrocie 90/270 szerokość zamienia się z głębokością). `levels` i `slotsPerLevel` są wyprowadzane z typu, nie zapisywane.
- `Slot.id` = `${prefix}-${level}-${index}`, a etykieta `${prefix}·${level}·${index}` (patrz decyzja 4). Sloty są generowane z typu przy zapisie układu, a istniejące moduły zachowują swoje id.
- `Category` rozszerzona do: `camera | lens | microphone | light | tripod | battery | recorder | accessory` (PL: Kamera, Obiektyw, Mikrofon, Lampa, Statyw, Akumulator, Rejestrator, Akcesoria). Nowe rodzaje dostają proste modele z brył.
- `GearState` dostaje `layoutVersion: number` i `nextFixturePrefix: string`.
- `EventAction` dostaje `LAYOUT_SAVED | ASSET_CREATED | ASSET_UPDATED | ASSET_ARCHIVED`.
- Migracja persist v1 → v2: istniejący regał `F-A` dostaje `type: 'shelf'`, a pozycję przyciągniętą do siatki (z = −2,75, przy tylnej ścianie). Sloty i sprzęt zostają bez zmian. `layoutVersion: 1`.

### Reguły domenowe (nowe)
- `validateLayout(fixtures, room, state): LayoutIssue[]`, gdzie problem to `OVERLAP` (pary id), `OUT_OF_ROOM`, `EMPTY_NAME`, `DUPLICATE_NAME` albo `REMOVED_WITH_ASSETS` (moduł usunięty, a w jego slotach jest sprzęt nie-ARCHIVED). Kolizja to przecięcie prostokątów śladów. Stykanie się krawędzi to nie kolizja.
- `saveLayout(state, fixtures, expectedVersion, ctx)`: tylko admin; `expectedVersion !== state.layoutVersion` daje `LAYOUT_CONFLICT`; problemy walidacji dają `INVALID_LAYOUT`. Przy sukcesie: nowe moduły dostają sloty, usunięte tracą sloty, `layoutVersion + 1`, zdarzenie `LAYOUT_SAVED`.
- `createAsset(state, { name, category, serial?, homeSlotId }, ctx)`: tylko admin. Nazwa po trim jest niepusta (`EMPTY_NAME`). Slot musi istnieć (`UNKNOWN_SLOT`) i być wolny, czyli żaden sprzęt nie-ARCHIVED nie ma go jako domowego (`SLOT_OCCUPIED`). Kod `GR-` + kolejny numer 4-cyfrowy (max istniejących + 1). Status `AVAILABLE`, `lastSlotId = homeSlotId`. Zdarzenie `ASSET_CREATED`.
- `updateAsset(state, assetId, patch, ctx)`: tylko admin. Patch może zmienić nazwę, rodzaj, numer seryjny i slot domowy. Zmiana slotu domowego wymaga wolnego celu. Jeśli sprzęt nie jest pobrany, `lastSlotId` zmienia się razem ze slotem domowym. ARCHIVED nie da się edytować. Zdarzenie `ASSET_UPDATED`.
- `archiveAsset(state, assetId, ctx)`: tylko admin. `CHECKED_OUT` daje `ACTIVE_LOAN`. Status zmienia się na `ARCHIVED`, a slot się zwalnia. Zdarzenie `ASSET_ARCHIVED`.
- Wszystkie reguły: idempotencja po `operationId`, niemutujące.

### Tryb budowy (UI)
- Przycisk „TRYB BUDOWY” w górnym pasku: tylko admin, tylko desktop, tylko w widoku EXPLORE. Wejście kopiuje zapisane moduły do draftu (`buildDraft` w store, nie persystowany).
- Pasek biblioteki nad sceną: Regał / Szafa / Stół / Walizka. Klik wstawia moduł w pierwsze wolne poprawne miejsce (skan siatki). Jeśli takiego nie ma, pojawia się komunikat.
- Wybór modułu kliknięciem. Przeciąganie wybranego modułu po podłodze (pointer capture, raycast na y=0, przyciąganie do siatki). Na czas przeciągania OrbitControls są wyłączone.
- Panel boczny modułu: nazwa (pole), obrót 90° (przycisk i klawisz R), usuń (przycisk). Usunięcie modułu z przypisanym sprzętem jest zablokowane. Komunikat podaje liczbę i nazwy sprzętu do przeniesienia.
- Siatka 0,5 m na podłodze. Moduły z problemem walidacji są podświetlone na czerwono (`#C0392B` albo token błędu). Lista problemów jest po polsku w panelu.
- Sprzęt jest w trybie budowy ukryty (rysujemy same moduły), żeby nie mylić przy przesuwaniu.
- Dolny pasek: „Anuluj” (odrzuca draft i wychodzi) oraz „Zapisz układ”. Zapis jest nieaktywny przy problemach walidacji. Konflikt wersji daje komunikat „Układ zmienił się w międzyczasie — odśwież” i draft zostaje.
- Wyjście z widoku EXPLORE lub zmiana roli przy niezapisanych zmianach pyta o potwierdzenie (wbudowany `<dialog>`, nie `confirm()`).

### Katalog (UI)
- „+ DODAJ SPRZĘT” (admin): w widoku listy nad tabelą oraz w panelu pustego miejsca („Dodaj sprzęt tutaj” z wybranym slotem).
- Pop-up „NOWY SPRZĘT” / „EDYCJA SPRZĘTU” w stylu ActionDialog (ta sama powłoka `<dialog>`), z polami Nazwa, Rodzaj (select), Nr seryjny (opc.), Miejsce (select wolnych slotów pogrupowanych po modułach). Przy edycji lista zawiera też obecny slot.
- Karta sprzętu (admin): „Edytuj” oraz „Wycofaj z użytku”. Wycofanie potwierdza się w pop-upie. Przycisk nie jest dostępny dla sprzętu pobranego.
- Sprzęt ARCHIVED znika ze sceny i domyślnie z listy. Lista dostaje przełącznik „Pokaż wycofane”.

## Decyzje doprecyzowane po przeglądzie wykonawcy (decyzje Claude'a, do sprawdzenia przez użytkownika)
1. **Zajętość miejsca** liczy się z `homeSlotId` **i** `lastSlotId` każdego sprzętu nie-ARCHIVED. Dotyczy to wolnych miejsc w katalogu i blokady usunięcia modułu (`REMOVED_WITH_ASSETS`). Scena dalej rysuje sprzęt w slocie domowym, a wyświetlanie `lastSlotId` zostaje odłożone do etapu 3.
2. **Wycofanie sprzętu** ustawia `homeSlotId = null` i `lastSlotId = null`. Dawne miejsce zostaje w payloadzie zdarzenia `ASSET_ARCHIVED`. `Asset.homeSlotId` staje się `string | null` (`null` tylko dla ARCHIVED). Selektory i lista obsługują brak miejsca (pokazują „—”). Usunięcie modułu nigdy więc nie osieroca sprzętu.
3. **Wycofanie sprzętu z otwartą usterką** (NEEDS_ATTENTION) jest dozwolone. Otwarte zgłoszenie zostaje automatycznie zamknięte (`RESOLVED`, z adnotacją w payloadzie). `reportIssue`, `resolveIssue`, `checkout` i `updateAsset` odrzucają ARCHIVED (`NOT_AVAILABLE`), więc nic nie przywraca wycofanego sprzętu.
4. **Litery modułów są stabilne:** `Fixture.prefix` jest zapisywany. Licznik `nextFixturePrefix` w `GearState` daje kolejne litery A…Z, potem AA, AB… Litery usuniętych modułów nie są używane ponownie, więc etykiety slotów nigdy się nie zmieniają. Istniejący regał dostaje `prefix: 'A'`, a licznik startuje od B. Nowe moduły mają id `F-${prefix}`, a sloty `${prefix}-${level}-${index}`. To ten sam schemat co istniejące `A-1-1`, więc migracja niczego nie przemianowuje.
5. **Konflikt wersji układu** (`LAYOUT_CONFLICT`) istnieje w regule domenowej i ma test jednostkowy, z myślą o etapie 3 (wielu użytkowników). W PoC nie ma synchronizacji między kartami, więc w praktyce nie wystąpi. UI pokazuje tylko komunikat „Układ zmienił się w międzyczasie. Wyjdź z trybu budowy i wejdź ponownie”, bez odświeżania strony.

## Co zostaje wykonawcy
Dokładne proporcje modeli 3D nowych rodzajów i modułów, podział komponentów, sposób przekazania `resetView`/`invalidate` do trybu budowy, kształt `buildDraft` w store, algorytm skanu wolnego miejsca.
