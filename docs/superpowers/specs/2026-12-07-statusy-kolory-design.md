# Kolorowe statusy w interfejsie — design (krótki)

**Data:** 2026-12-07 · **Status:** do akceptu · **Makieta:** https://claude.ai/artifact/L9QZsaWV8iSFkyynkf669N (wariant B)

## Po co
Statusy w ramkach wyglądają identycznie i zlewają się w kolumnę. Kolor ma pozwolić odczytać stan sprzętu na pierwszy rzut oka.

## Zakres
- Tylko statusy w interfejsie: wspólny komponent `StatusBadge` (lista, karta sprzętu, wyszukiwarka, okno pobierania, panel boczny).
- Nie-cel: scena 3D (duch pobranego sprzętu, etykieta „Wymaga uwagi”) — bez zmian.
- Anty-cel: kolor jako jedyny nośnik informacji (tekst statusu zostaje); pomarańcz statusu mylony z przyciskami.

## Podejścia
- A: kropka + kolor tekstu — spokojny, słabiej widoczny z daleka.
- **B: wypełniona plakietka bez ramki (wybrane przez użytkownika)** — najszybciej czytelna.
- C: kolor tylko dla wyjątków — „Dostępny” bez koloru.

## Ustalenia (wariant B)
- Bez ramki, `padding: 2px 8px`, pogrubienie jak dziś.
- Tła (nowe tokeny w `src/styles/tokens.css`):
  - Dostępny `--status-available: #a9d9b0`, tekst `--ink`
  - Pobrany `--status-checked-out: #b3cbee`, tekst `--ink`
  - Wymaga uwagi `--status-attention: #c0392b`, tekst `#fff` (5,4:1)
  - Wycofany `--status-archived: #c4c6c1`, tekst `--muted`, zwykła waga
- Pomarańcz (`--accent`) przestaje oznaczać status — zostaje dla przycisków i marki.

## Plan (mała zmiana, wykonanie natywne)
1. Test: `StatusBadge` renderuje `data-status` dla każdego z 4 statusów (już jest atrybut) — dopisać test, że etykiety i atrybut są poprawne dla wszystkich statusów.
2. Tokeny + reguły CSS w `src/ui/shared.css` (zamiast ramki i pomarańczu).
3. Weryfikacja: `npm test`, `tsc -b`, zrzut listy i karty w przeglądarce (lokalnie), porównanie z makietą.
4. Commit → PR → scalenie po zgodzie.
