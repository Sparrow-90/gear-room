# Menu konta, Pomoc i samouczek dla nowych osób

Data: 2026-12-13 · Gałąź: `feat/welcome-help` · Projekt (trzy części, budowane w kolejności 3 → 2 → 1)
Makieta zatwierdzona dla menu i panelu Pomocy: https://claude.ai/artifact/CEHGfvnBxeordbMf1fPwEN (grafiki w powitaniu i na kartach są w niej robocze).

## Cel i powód

Osoba, która właśnie dołączyła do Gear Room, ma od razu wiedzieć, **jak pobrać i zwrócić sprzęt** oraz, jeśli jest adminem, **jak dodać nowy sprzęt w widoku 3D**. Osoba, która woli zwiedzać sama, ma mieć stałe miejsce, do którego może wrócić: **Pomoc** w menu pod avatarem. Przy okazji menu konta dostaje czytelniejszą hierarchię.

## Cele

1. Menu konta z hierarchią: główne pozycje (Edytuj profil, Pomoc, Wyloguj), dokumenty jako pozycje podrzędne, Usuń konto osobno na dole.
2. Panel Pomocy w aplikacji: opis aplikacji, przycisk uruchamiający samouczek, rozwijane „pierwsze kroki”.
3. Jednorazowe okno powitalne przy pierwszym wejściu do magazynu z wyborem: samouczek albo przejście do magazynu.
4. Samouczek jako seria kart ze **zrzutami prawdziwego interfejsu** (dane demo), zakończona jednym podświetleniem na prawdziwym ekranie.

## Poza zakresem (non-goals)

- Interaktywne prowadzenie krok po kroku po prawdziwym interfejsie (odrzucone, wariant A samouczka).
- Osobna strona `/pomoc` z linkiem (może przyjść później).
- Animacje lub wideo w kartach (mogą zastąpić pojedynczą kartę w przyszłości).
- Wyszukiwarka w Pomocy, wersje językowe inne niż polska.

## Anty-cele (porażka, nawet jeśli działa)

- Samouczek, który przy uczeniu wykonuje prawdziwe pobranie lub zmianę w magazynie. Inni widzą zmiany na żywo, więc **samouczek niczego nie zmienia w danych**.
- Uczestnik uczony rzeczy, których nie może zrobić (dodawanie sprzętu i tryb budowy są tylko dla admina).
- Powitanie pokazujące się drugi raz tej samej osobie (np. na innym urządzeniu) albo blokujące wejście do aplikacji.
- Zrzuty ekranu z prawdziwych kont lub z danymi prawdziwych osób.
- Formy rodzajowe w tekstach („Rozejrzę się sam”, „pobrałeś”). Aplikacja nie zna płci użytkownika.

## Ograniczenia z istniejącej aplikacji

- Po rejestracji użytkownik przechodzi `OnboardingScreen` (zakłada organizację albo dołącza). Powitanie pokazuje się dopiero w fazie `member`, po wczytaniu magazynu (`AuthGate` renderuje dzieci).
- Role: `admin` i `member` (w UI „uczestnik”). Przycisk `Dodaj sprzęt tutaj` (wolne miejsce w `SidePanel`) i `Tryb budowy` (`SceneControls`) widzi tylko admin. **Tryb budowy działa tylko na komputerze** (na telefonie `BuildToolbar` pokazuje „Tryb budowy jest dostępny na komputerze”).
- Widok 3D może być niedostępny (`scene={null}`, wtedy brak zakładki EXPLORE). Samouczek i Pomoc nie mogą zakładać, że EXPLORE istnieje.
- Etykiety w UI: zakładki `EXPLORE`, `LISTA`, `AKTYWNOŚĆ`, `ZESPÓŁ`; przyciski `Pobierz`, `Zwróć`, `Tryb budowy`, `Zapisz układ (n)`, `Dodaj sprzęt tutaj`. Teksty Pomocy i kart używają dokładnie tych nazw.
- `profiles` klient zmienia wyłącznie przez RPC (brak bezpośredniego UPDATE). RLS i testy pgTAP obowiązują dla każdej zmiany schematu.
- Każdy nowy `lazy()` musi przeżyć 404 starego chunka po wdrożeniu (wzorzec `src/scene/optionalLazy.ts`).
- Słownictwo: „uczestnik”, zdarzenia rzeczownikami. Pomarańczowy akcent tylko dla głównych przycisków i „wymaga uwagi”.
- Menu konta to wzorzec menu-button: `role="menu"`, nawigacja ↑/↓/Home/End, Escape i Tab zamykają (`AccountMenu.tsx`). Nowy układ zachowuje to zachowanie.
- Modale korzystają z `useModalDialog` (fokus, Escape). WCAG AA dla kontrastu i obsługi klawiaturą.

## Podejścia

**Forma samouczka.** Rozważone: (A) interaktywne prowadzenie po prawdziwym interfejsie, (B) same karty w okienku, (C) karty i na końcu jedno podświetlenie na prawdziwym ekranie. **Wybrane C (decyzja użytkownika).** Daje prawie tyle, co A, bez ryzyka przypadkowych pobrań i bez kruchości na telefonie i w scenie 3D. B uczy słabiej, bo nie łączy kart z prawdziwym ekranem.

**Miejsce Pomocy.** Rozważone: (A) panel w aplikacji (szuflada z prawej, na telefonie pełny ekran), (B) osobna strona `/pomoc` w nowej karcie. **Wybrane A (decyzja użytkownika):** Pomoc prowadzi do działania, przycisk „Uruchom samouczek” działa od razu, a czytając, widać magazyn obok. B daje link do wysłania, ale uruchamianie samouczka z innej karty jest niezręczne.

**Grafiki w kartach.** Rozważone: (A) prawdziwe zrzuty ekranu z danych demo, robione automatycznie skryptem, (B) krótkie zapętlone wideo, (C) wektorowe ilustracje przerysowane z UI. **Wybrane A (decyzja użytkownika):** wierne i tanie, a skrypt pozwala odświeżyć zrzuty po zmianie wyglądu. B jest cięższe i trudniejsze w utrzymaniu, C wymaga ręcznych poprawek przy każdej zmianie i nigdy nie odda wiernie sceny 3D.

## Decyzje użytkownika

1. Kolejność budowy: menu (3) → Pomoc (2) → powitanie i samouczek (1).
2. Menu zgodnie z makietą: nagłówek (avatar, imię, rola · organizacja); Edytuj profil, Pomoc, Wyloguj z ikonami; separator; Regulamin · Polityka prywatności w jednej linii, mniejsze i szare, nadal otwierane w nowej karcie; cieńszy separator; Usuń konto mniejsze, w kolorze ostrzeżenia, na dole. Szerokość 240 px (z `max-width` na telefon).
3. Panel Pomocy zgodnie z makietą: szuflada z prawej (na telefonie pełny ekran), nagłówek „POMOC” i zamknięcie ×; opis aplikacji; ramka „Samouczek · Pięć krótkich kart, około minuty” z przyciskiem `Uruchom`; grupy rozwijanych pytań „Codzienna praca” (Jak pobrać sprzęt, Jak zwrócić sprzęt, Jak poruszać się po widoku 3D, Kto ma jaki sprzęt) i „Urządzanie magazynu” (Jak dodać nowy sprzęt, Tryb budowy: półki i regały, Jak zaprosić ludzi). Druga grupa jest widoczna tylko dla admina.
4. Powitanie: tytuł „Witaj w Gear Room”, nad nim nazwa organizacji, opis „To wspólny magazyn sprzętu Twojej ekipy, odwzorowany w 3D.” i trzy punkty (jak w makiecie). Przyciski: `Pokaż samouczek · 1 min` (główny) i `Przejdź do magazynu` (drugorzędny, zamiast „Rozejrzę się sam”). Dopisek: „Samouczek i opisy znajdziesz też później: avatar → Pomoc.” Obrazek u góry to prawdziwy zrzut widoku magazynu, nie rysunek.
5. Karty samouczka: 1 Pobierz sprzęt, 2 Zwróć sprzęt, 3 Urządź magazyn (admin), 4 Dodaj sprzęt (admin), 5 Zacznij tutaj. Uczestnik dostaje karty 1, 2 i 5, numerowane „1 / 3” itd. Każda karta ma zrzut prawdziwego interfejsu i 1–2 zdania z nazwami przycisków jak w aplikacji.
6. Zrzuty wyłącznie z magazynu demo, robione skryptem (jak skrypty e2e), z możliwością odświeżenia jedną komendą.

## Projekt

### Część 3: menu konta

- `AccountMenu` dostaje nagłówek (niebędący pozycją menu, poza nawigacją strzałkami), nowe `onHelp()` i nowy układ. Pozycja „Pomoc” zamyka menu i otwiera panel Pomocy.
- Kolejność pozycji przy ↑/↓: Edytuj profil, Pomoc, Wyloguj, Regulamin, Polityka prywatności, Usuń konto. Wszystkie pozostają `role="menuitem"`, więc są dostępne z klawiatury.
- Ikony: proste SVG 16 px w kolorze tekstu, `aria-hidden`.
- Dla dokumentów `font-size: 12px`, `color: var(--muted)`, podkreślenie; kontrast `--muted` na `--panel` 5.7:1 (AA).

### Część 2: panel Pomocy

- Nowy komponent `HelpPanel` (szuflada; na szerokości telefonu pełny ekran), otwierany ze stanu w sklepie UI (np. `helpOpen`), zamykany ×, Escape i kliknięciem poza panelem. Fokus wraca do przycisku avatara.
- Treść w jednym module z tekstami (np. `helpContent.ts`): sekcje z polami `title`, `adminOnly`, `steps[]`. Ten sam moduł jest źródłem tekstów kart samouczka, żeby się nie rozjeżdżały.
- Rozwijane pytania jako natywne `<details>/<summary>` albo przyciski z `aria-expanded`. Domyślnie wszystkie zwinięte poza pierwszym.
- Treść odpowiedzi (do dopracowania przy budowie, w stylu makiety, z prawdziwymi nazwami przycisków):
  - Jak pobrać sprzęt: kliknij sprzęt na półce w `EXPLORE` albo wiersz w `LISTA` → w karcie `Pobierz` → opcjonalna notatka → potwierdź.
  - Jak zwrócić sprzęt: otwórz swój pobrany sprzęt (np. z listy) → `Zwróć` → wraca na swoje miejsce.
  - Widok 3D: obracanie, przybliżanie (przyciski sceny i mysz/gest), kliknięcie półki lub sprzętu.
  - Kto ma jaki sprzęt: zakładka `ZESPÓŁ`.
  - Dodawanie sprzętu (admin): kliknij wolne miejsce na półce → `Dodaj sprzęt tutaj` → nazwa i kategoria.
  - Tryb budowy (admin, tylko komputer): `EXPLORE` → `Tryb budowy` → dodaj/przesuń moduły → `Zapisz układ`.
  - Zapraszanie (admin): zakładka `ZESPÓŁ` → zaproszenie e-mailem lub link/kod.
- Gdy widok 3D jest niedostępny, odpowiedzi o 3D i trybie budowy mówią to wprost zamiast prowadzić do nieistniejącej zakładki.
- Ładowany leniwie przez wzorzec odporny na 404 albo zwyczajnie w głównym pakiecie (decyzja buildera, patrz niżej).

### Część 1: powitanie i samouczek

**Kiedy się pokazuje.** W fazie `member`, po wczytaniu magazynu, jeśli profil nie ma zapisanego powitania. Nie pokazuje się w trybie demo (`phase === 'demo'`). Zamknięcie dowolną drogą (samouczek do końca, `Pomiń`, `Przejdź do magazynu`, Escape) zapisuje powitanie jako obejrzane.

**Zapis w bazie** (decyzje projektanta po recenzji, do sprawdzenia przez użytkownika):
- Flaga jest **przy członkostwie, nie przy profilu**: `memberships.welcomed_at timestamptz null`. Kto dołączy do innej organizacji (albo założy własną i zostanie adminem), zobaczy powitanie i karty dla swojej nowej roli. Awans uczestnika na admina w tej samej organizacji nie pokazuje powitania ponownie, bo karty admina są w Pomocy.
- **Współpracownicy nie widzą tej flagi.** Kolumna nie trafia do zapytań zespołu (`loadWorkspace` czyta `memberships → profiles`). Odczyt i zapis odbywają się wyłącznie przez RPC dla własnego członkostwa: `my_welcome_state()` (zwraca `welcomed_at` członkostwa `auth.uid()`) i `mark_welcomed()` (ustawia `now()`, idempotentne, security definer). Jeśli RLS/granty `memberships` pozwalają czytać wszystkie kolumny członkom organizacji, kolumnę trzeba wykluczyć z grantu SELECT dla `authenticated` (grant kolumnowy) albo udokumentować, że to jest nieszkodliwe. Builder sprawdza obecny stan i wybiera; preferowane: brak dostępu przez SELECT.
- Odczyt `my_welcome_state()` następuje w trakcie startu magazynu (`startOnline`), równolegle z ładowaniem danych. Powitanie pokazuje się dopiero, gdy odpowiedź przyjdzie, więc nie ma mignięcia. Błąd odczytu oznacza brak powitania (bezpieczniej nie pokazać niż pokazywać w kółko).
- Backfill: `welcomed_at = now()` **tylko dla istniejących członkostw**. Osoby z profilem bez organizacji (w trakcie onboardingu) zobaczą powitanie po dołączeniu.
- Testy pgTAP: kolumna, oba RPC działają tylko na własnym członkostwie, inni członkowie nie odczytają flagi, brak bezpośredniego UPDATE, backfill tylko dla członkostw.
- Jeśli zapis się nie uda (sieć), powitanie i tak się zamyka. Zapisujemy też flagę w `sessionStorage`, żeby nie wróciło w tej samej sesji.

**Okno powitalne.** Modal (`useModalDialog`) wg makiety i decyzji 4. Na telefonie pełna szerokość z marginesem 16 px, obrazek niższy.

**Karty.** Ten sam modal przechodzi w tryb kart: obrazek (zrzut), „n / N”, tytuł, tekst; przyciski `Wstecz`, `Dalej` (na ostatniej karcie `Zakończ`), zawsze widoczne `Pomiń`; klawisze ← →; kropki postępu. Zestaw kart zależy od roli i szerokości ekranu:
- admin, komputer: 1, 2, 3, 4, 5;
- admin, telefon: 1, 2, 3 (z tekstem „Tryb budowy działa na komputerze”), 4, 5;
- uczestnik: 1, 2, 5.
Bez EXPLORE karta 3 znika, a teksty kart 1 i 4 mówią o `LISTA`; dodawanie sprzętu bez 3D idzie przez przycisk `+ DODAJ SPRZĘT` w `LISTA` (wybór wolnego miejsca w formularzu).

**Podświetlenie „Zacznij tutaj” (karta 5).** Po `Zakończ` modal się zamyka, a jeden element DOM dostaje podświetlenie: ramkę w kolorze akcentu, przyciemnione tło i dymek z tekstem oraz przyciskiem `Rozumiem`. Zamyka się po kliknięciu `Rozumiem`, Escape albo kliknięciu w podświetlony element (kliknięcie przechodzi do elementu). Cel:
- admin na komputerze, z EXPLORE: przycisk `Tryb budowy` („Zacznij od ułożenia półek jak w Twoim magazynie”);
- w pozostałych przypadkach: zakładka `LISTA` („Tu znajdziesz cały sprzęt. Kliknij wiersz, żeby go pobrać”).

Samouczek nie przełącza zakładek. Cel wybiera się wg tego, co jest na ekranie w chwili `Zakończ`: `Tryb budowy` tylko wtedy, gdy admin jest na komputerze w `EXPLORE` i przycisk jest w DOM (nie w trakcie budowy); w każdym innym przypadku zakładka `LISTA`, która jest w górnym pasku we wszystkich widokach. Gdy mimo to celu nie ma w DOM, podświetlenie się nie pokazuje. Celem są tylko elementy DOM, nie obiekty w scenie 3D. To różnica wobec makiety, gdzie podświetlona była półka, i jest moją decyzją: rzutowanie obiektów 3D na ekran byłoby kruche przy obracaniu i zmianie rozmiaru.

**Uruchomienie z Pomocy.** `Uruchom` zamyka panel Pomocy i otwiera od razu karty (bez ekranu powitalnego). Nie zmienia `welcomed_at`.

### Zrzuty ekranu

- Skrypt `npm run shots:tutorial` (w stylu `e2e/*.mjs`, ta sama przeglądarka bezgłowa) uruchamia aplikację w trybie demo, ustawia stan (zaznaczony sprzęt i otwarta karta, pobrany sprzęt z `Zwróć`, tryb budowy, wolne miejsce z `Dodaj sprzęt tutaj`, widok magazynu do powitania) i zapisuje przycięte zrzuty do `public/tutorial/` jako WebP, w wariantach `desktop` i `mobile`.
- Zrzuty są commitowane do repo (statyczne pliki, cel: do ~60 kB każdy). Karta wybiera wariant wg szerokości ekranu (`<picture>`/`srcset`), z `alt` opisującym, co widać.
- Pomarańczowe obramowanie wskazujące przycisk na zrzucie jest dorysowywane przez skrypt (np. nakładka CSS wstrzyknięta przed zrzutem), a nie ręcznie.
- Tylko dane demo, nigdy prawdziwe konto ani lokalny Supabase z danymi osób.

### Teksty

Wszystkie teksty bez form rodzajowych, z nazwami przycisków jak w aplikacji, „uczestnik” zamiast „członek”.

## Testy

- Jednostkowe (Vitest + Testing Library): kolejność i role pozycji menu oraz nawigacja klawiaturą; panel Pomocy (otwieranie, zamykanie, Escape, sekcje admina ukryte dla uczestnika, wariant bez 3D); wybór zestawu kart wg roli/szerokości/EXPLORE; powitanie pokazuje się tylko bez `welcomed_at`, nie w demo; zamknięcie wywołuje `mark_welcomed`; podświetlenie wybiera właściwy cel i nie pokazuje się bez celu.
- pgTAP: migracja i RPC (jak wyżej).
- E2E: nowe konto → onboarding → powitanie → samouczek do końca → podświetlenie → po przeładowaniu powitania brak; ponowne uruchomienie z Pomocy.

## Do decyzji buildera

- Nazwy komponentów, plików i pola w sklepie UI.
- `<details>` czy własne rozwijanie (byle dostępne i zgodne z wyglądem makiety).
- Czy panel Pomocy i samouczek ładować leniwie (wtedy obowiązkowo wzorzec odporny na 404 chunka) czy w głównym pakiecie.
- Animacje wejścia/wyjścia panelu i kart zgodnie z istniejącymi tokenami ruchu (`motion.css`) i `prefers-reduced-motion`.
- Dokładne kadry zrzutów i stan demo do każdego z nich.
- Dokładne brzmienie odpowiedzi w Pomocy w ramach powyższych treści.
