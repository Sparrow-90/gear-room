# Gear Room — dopieszczenie wyglądu do poziomu „premium”

## Kontekst
Mateusz chce, żeby po wejściu do aplikacji było czuć, że zrobili ją najlepsi projektanci. Decyzje z rozmowy:
- **Kierunek:** dopieszczamy obecny styl (jasny techwear: szarości, pomarańczowy akcent, czarne linie, mono, metki z kodami kreskowymi). Nie robimy redesignu.
- **Zakres:** wszystkie cztery obszary: scena 3D, panel boczny i karta, lista/aktywność/zespół, detale i odczucie.

Diagnoza na podstawie aktualnych zrzutów (`docs/screenshots/*.png`, 7.12) i kodu. Ruch (P6) jest już zrobiony (`src/styles/motion.css`), więc tu go nie ruszamy.

## Diagnoza (Przed / Po / Dlaczego)

| Przed | Po | Dlaczego |
| --- | --- | --- |
| Scena: `<Canvas flat>` i `ambientLight 1.6` (`src/scene/Scene.tsx:261-272`), czyli brak tone mappingu i płaskie światło. Wygląda jak eksport z CAD-a. | Tone mapping (AgX/ACES), słabsze ambient + `hemisphereLight`, lokalne `Environment` z drei `Lightformer` (bez HDR z CDN, przez CSP), delikatna okluzja otoczenia (N8AO) z wyłączeniem na słabych urządzeniach (`PerformanceMonitor`) | Głębia i materiał robią najwięcej dla wrażenia „premium”. To pierwsze, co widać. |
| Etykiety modułów raz „REGAŁ A”, raz „Walizka C”, „Stół D” | Jedna konwencja: wersaliki mono, jak na metkach | Spójność. Teraz wygląda to na przypadek. |
| Plakietka „Wymaga uwagi” nachodzi na etykietę „Tablica B” | Plakietka odsunięta albo etykieta modułu chowa się pod nią | Kolizja wygląda na błąd |
| Pasek kamery: glify ⟲ ⟳ + - | Ikony SVG o jednej grubości kreski i podpowiedzi (tooltipy) | Glify z fontu są nierówne i niejasne |
| Panel boczny bez wyboru: jedno szare zdanie na 30% ekranu | „Stan magazynu”: liczniki (dostępne / pobrane / wymaga uwagi), kto ma sprzęt, 5 ostatnich zdarzeń. Kliknięcie prowadzi do sprzętu. | Pusty stan to zaproszenie do działania, a nie martwe miejsce |
| Karta: etykiety HOLDER / SINCE / SLOT obok polskich (`src/ui/AssetCard.tsx:107-110`) | STATUS / MIEJSCE / TRZYMA / OD, czas względny („od 2 dni”), miniatura 3D kategorii w nagłówku | Mieszanie języków wygląda niechlujnie. Miniatura daje sygnaturę. |
| Statusy jako pastelowa zieleń i błękit, gryzą się z paletą | Jeden system statusów w tokenach: chip w kolorze palety z kropką, kontrast WCAG AA (ten sam w karcie, liście, zespole) | Spójny język kolorów |
| Lista: kolumna „Kategoria” powtarza nagłówek grupy, brak miniatur | Miniatura kategorii w wierszu, bez zbędnej kolumny, przyklejone nagłówki grup, czytelny hover i zaznaczenie | Mniej szumu, szybsze skanowanie wzrokiem |
| Aktywność: „7.12.2026, 22:40 · Albert · Pobranie · GR-0008” × N | Zdania (neutralnie): „Albert · pobranie · **Sony FX3**”, grupy „Dziś / Wczoraj / data”, czas względny, kod jako drobny dopisek | Kod GR-0008 nic nie mówi człowiekowi |
| Zespół: treść kończy się na 964 px, pod 3 wierszami pusto | Szerokość wyrównana do kolumny, w wierszu podgląd trzymanego sprzętu (miniatury) | Lepsze wykorzystanie miejsca |
| Akcje (pobierz / zwróć) bez potwierdzenia | Toast „Zwrócono Sony FX3” (z „Cofnij”, jeśli domena na to pozwala) | Informacja zwrotna po akcji |
| Wyszukiwarka wygląda jak napis | Wyraźne pole + ⌘K (paleta: sprzęt, osoby, widoki) | Szybkość dla zaawansowanych |
| Brak szkieletów ładowania | Szkielety w liście, karcie i aktywności zamiast pustki lub skoku treści | Lepiej odczuwana wydajność |

Celowo zostaje: przerywane „duchy” pobranego sprzętu (`src/scene/SlotMarker.tsx`), bo niosą informację. Najwyżej dopracujemy grubość i kolor kreski.

**Akcept makiety (2026-12-09):** zatwierdzone wszystko oprócz kadrowania widoku na treść, więc domyślny widok kamery zostaje bez zmian.

**Decyzje z Fali 2 (2026-12-09):**
- Zdarzenia neutralnie, rzeczownikami: „Albert · pobranie · Rode NTG5”. Bez form rodzajowych („pobrał”), bo aplikacja nie zna płci. Dotyczy też Aktywności w Fali 3.
- Pomarańczowy znaczy tylko „wymaga uwagi” wśród statusów i liczników. „Pobrany” i liczniki trzymanego sprzętu są czarne, także w dymku w scenie i w Zespole. Główne przyciski akcji i aktywna zakładka zostają pomarańczowe, bo to akcent marki w innej roli (decyzja z 2026-12-12).

## Sposób pracy
- Każda fala ma osobną gałąź i osobny PR. Commit po każdym kroku, push, PR i scalenie tylko na prośbę.
- Wykonanie: subagenci (implementer + recenzent na zadanie), pasek postępu w `.claude/progress.txt`.
- **Wygląd najpierw jako makieta-artifact do akceptu**, zanim powstanie kod (zasada projektu).

## Fale

**Fala 0: makiety do akceptu.** Jeden artifact HTML: nowy panel „Stan magazynu”, karta-metka, wiersz listy z miniaturą, aktywność w zdaniach, system statusów, pasek kamery z ikonami. Do tego zrzut sceny przed i po nowym oświetleniu z tymczasowej sceny testowej (jak przy walizce, nie commitowanej). Czekam na akcept.

**Fala 1: scena 3D** (`src/scene/Scene.tsx`, `Room.tsx`, `CameraRig.tsx`, `SceneControls.tsx`, etykiety w `Fixture3D.tsx` / `labelCharacters.ts`)
1. Światło i tone mapping: usunąć `flat`, AgX, hemisphere + key light, lokalne `Environment` z `Lightformer`. Strojenie kolorów `COLORS` w `layout.ts`, żeby zachować paletę po tone mappingu.
2. N8AO (nowa zależność `@react-three/postprocessing` lub `n8ao`, sprawdzić rozmiar bundla) z `PerformanceMonitor`, który wyłącza ją na słabym sprzęcie.
3. Jedna konwencja etykiet (wersaliki) i odsunięcie plakietki „Wymaga uwagi”.
4. Ikony SVG w `SceneControls`.
5. Regeneracja miniatur `npm run thumbs` (inne światło).

**Fala 2: panel i karta** (`SidePanel.tsx`, `AssetCard.tsx`, `StatusBadge.tsx`, `tokens.css`)
1. Tokeny statusów (nowy system, kontrast w komentarzach jak dotąd).
2. Panel „Stan magazynu” z danych ze store (`useGearStore`), z ponownym użyciem `eventLabels.ts`, `formatTime.ts`, `actorName.ts`.
3. Karta: polskie etykiety, czas względny (rozszerzyć `formatTime.ts`), miniatura kategorii. Miniatury kategorii generować jak miniatury modułów: rozszerzyć `scripts/thumbs.mjs` i `src/gallery/Thumb.tsx` o `?thumb=category:<x>` i zapisywać do `public/gear/<category>.png`.

**Fala 2b: obecność osób (online / offline)** (decyzja z 2026-12-09, osobna gałąź i PR po scaleniu Fali 2)
Dziś kropka przy awatarze i „na żywo” w panelu to tylko stan połączenia tej przeglądarki. Mateusz chce widzieć, kto z zespołu jest teraz w aplikacji. Słowa: **online / offline**, a nie „dostępny”, bo to status sprzętu.
1. **Bezpieczeństwo:** Presence na publicznym kanale nie jest chronione przez RLS (każdy z kluczem anon i UUID studia mógłby czytać obecność albo ją podszyć). Dlatego osobny **prywatny** kanał `presence:{workspaceId}` (`config: { private: true }`) + migracja z polityką RLS na `realtime.messages`: SELECT i INSERT tylko dla członków tego workspace (wzór z istniejących polityk członkostwa). Track wysyła wyłącznie `user_id`. Imię i awatar klient bierze z już wczytanych danych, nie z payloadu.
2. `src/data/presence.ts` (subskrypcja + backoff jak w `realtime.ts`, z testami), w store `onlineUserIds`. W trybie demo brak obecności.
3. `Avatar` dostaje opcjonalną kropkę: zielona = online, pusta szara = offline, nazwa dostępna „online/offline”. Miejsca: panel „Kto ma sprzęt”, wiersze Zespołu, karta osoby. W górnym pasku kropka przy własnym awatarze dalej pokazuje stan połączenia, ale z podpisem online / offline / łączenie. W nagłówku panelu znika „· na żywo”. Przy braku połączenia pojawia się wyraźne ostrzeżenie.
4. Migracja trafi do chmury przy wdrożeniu. Opisane w PR, z krokami w `docs/UTRZYMANIE.md`.
5. Testy: jednostkowe (presence, store, Avatar) + e2e dwóch kont (drugie konto widzi pierwsze jako online, po wylogowaniu jako offline; osoba z innego studia nie może dołączyć do kanału).

**Fala 3: lista, aktywność, zespół** (`ListView.tsx`, `ActivityLog.tsx`, `TeamView.tsx`, `team/TeamCards.css`)
1. Lista: miniatura, bez kolumny „Kategoria”, przyklejone nagłówki, hover i zaznaczenie.
2. Aktywność: zdania z nazwą sprzętu, grupy dni, czas względny.
3. Zespół: szerokość, miniatury trzymanego sprzętu w wierszu.

**Fala 4: detale i odczucie**
1. Toasty po akcjach (nowy lekki komponent, transitions zamiast keyframes, ruch z `motion.css`). „Cofnij” tylko jeśli store ma odwracalną akcję. Jeśli nie, sam toast.
2. ⌘K: paleta na bazie `SearchBox.tsx` (sprzęt, osoby, widoki).
3. Szkielety ładowania (lista, karta, aktywność).
4. Przegląd fokusu klawiatury i `:active` na wszystkich przyciskach.

## Weryfikacja (każda fala)
- `npx tsc --noEmit`, `npx vitest run`, `npm run lint`. Nowe i zmienione testy dla logiki (formatowanie czasu względnego, grupowanie dni, liczniki panelu).
- e2e z `e2e/*.e2e.mjs` na lokalnym Supabase (`npm run db:start`, `npx supabase db reset`).
- Zrzuty przed i po: `scripts/readme-shots.mjs`, porównanie w tabeli Przed / Po / Dlaczego. Na koniec odświeżyć `docs/screenshots`.
- Scena: FPS na zwykłym laptopie i w trybie słabego GPU (swiftshader), rozmiar bundla przed i po.
- WCAG AA dla nowych kolorów i `prefers-reduced-motion`.
- Podgląd Vercela z PR przed scaleniem.
