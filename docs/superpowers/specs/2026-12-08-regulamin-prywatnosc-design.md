# Regulamin i Polityka prywatności — design i plan (krótki)

**Data:** 2026-12-08 · **Status:** do akceptu · **Teksty i wygląd (zaakceptowane):** https://claude.ai/artifact/3aTx4HUnMHS3Q3NwKNLmRM (źródło: makieta `prawne.html`, treść 1:1)

## Po co
Obowiązki przed udostępnieniem aplikacji osobom z zewnątrz: regulamin (ustawa o świadczeniu usług drogą elektroniczną, art. 8) i obowiązek informacyjny RODO (art. 13). Usuwanie konta (RODO art. 17) już działa (PR #31).

## Decyzje użytkownika
- Administrator: **Mateusz Wróbel**; kontakt: **gearroom.powiadomienia@gmail.com**.
- Wariant **A**: strony w aplikacji pod `/regulamin` i `/polityka-prywatnosci`, w stylu aplikacji, dostępne bez logowania.
- Rejestracja: wymagane pole „Akceptuję Regulamin.” (link); pod nim zdanie informacyjne z linkiem do Polityki — bez pola zgody.
- Linki: stopka ekranu logowania/rejestracji, menu pod avatarem.
- Istniejące konta nie są zmuszane do akceptacji.
- Treść: jak w makiecie; data obowiązywania 9 grudnia 2026, wiek od 16 lat, 14 dni uprzedzenia o zakończeniu.

## Podejścia
- **A. Strony w aplikacji (wybrane)** — spójny wygląd, teksty w repo obok kodu.
- B. Statyczne pliki HTML — osobne style do utrzymania.

## Plan
### Task 1 — strony `/regulamin` i `/polityka-prywatnosci`
- Komponent `LegalPage` (+ treści w `src/ui/legal/`), wybór strony po `location.pathname` w `main.tsx` przed bramką logowania (strona działa zalogowanym i niezalogowanym), link „← Wróć do Gear Room”, nagłówek z logo, `document.title`.
- `gearroom/vercel.json`: `rewrites` dla obu ścieżek → `/index.html` (nagłówki i CSP bez zmian).
- Testy: renderowanie obu stron (nagłówki, administrator, kontakt), wybór po ścieżce.
### Task 2 — rejestracja i linki
- `AuthScreen` (tryb rejestracji): pole „Akceptuję Regulamin.” (wymagane; „Załóż konto” nieaktywne bez zaznaczenia), zdanie informacyjne z linkiem do Polityki; stopka z oboma linkami na ekranach logowania/rejestracji/resetu; `OnboardingScreen` — te same linki w stopce.
- `AccountMenu`: pozycje „Regulamin” i „Polityka prywatności” (linki, nad kreską przed „Usuń konto”).
- Testy jednostkowe.
### Task 3 — E2E, dokumentacja, sprawdzenie
- `e2e/auth.e2e.mjs` (i inne rejestrujące konta) zaznaczają pole; nowy krok: wejście na `/regulamin` i `/polityka-prywatnosci` bez logowania.
- README: linki do obu stron; `docs/PROGRESS.md`: sekcja.
- Zrzuty stron i formularza rejestracji (desktop + telefon), porównanie z makietą.
