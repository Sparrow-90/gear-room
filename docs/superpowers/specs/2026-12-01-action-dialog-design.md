# Akcje w pop-upie (ActionDialog) — design

## Cel i powód
Użytkownik uznał, że potwierdzenie pobrania wstawiane w tym samym miejscu karty (Pobierz → Potwierdź pobranie) jest nieczytelnym, zbędnym krokiem. Każda akcja ma otwierać osobną kartę pop-up z informacjami o sprzęcie i przyciskiem potwierdzenia. Liczba kliknięć się nie zmienia (decyzja użytkownika: świadome potwierdzenie zostaje). Zyskujemy skupienie na jednym sprzęcie i potwierdzenie, że to właściwy egzemplarz (PRD: identyfikacja przez kartę i ID).

## Cele
- Pobranie, zwrot i zgłoszenie usterki otwierają się w modalnym pop-upie w stylu karty-etykiety.
- Karta w panelu zostaje uproszczona: informacje, przyciski akcji, historia.

## Poza celem / anty-cele
- Bez zmian w regułach domenowych i store.
- Bez otwierania pop-upu prosto z kliknięcia w 3D (użytkownik wybrał: dopiero po „Pobierz”).
- Pop-up nie może pokazać sukcesu przed `ok: true` ani zgubić wpisanego tekstu przy błędzie.

## Podejścia
1. **Natywny `<dialog>` + `showModal()`** — wybrane. Daje warstwę nad wszystkim (top layer), zablokowane tło, Escape (zdarzenie `cancel`) i fokus w okienku bez dodatkowych zależności.
2. Własny modal na portalu React — ręczne łapanie fokusu i blokowanie tła. Więcej kodu i ryzyko błędów dostępności.
3. Biblioteka (Radix Dialog) — nowa zależność dla jednego komponentu.

## Projekt
- `ActionDialog`: nagłówek „{AKCJA} · {NAZWA}” + ramka z kodem, pola STATUS / SLOT (zwrot: + TRZYMA), kod kreskowy przy pobraniu, treść zależna od akcji, pomarańczowy przycisk główny i „Anuluj”.
  - Pobranie: tylko informacje, „Potwierdź pobranie”.
  - Zwrot: radio Bez uwag / Wymaga uwagi, opis, u admina wybór slotu (domyślnie slot domowy); „Potwierdź zwrot”.
  - Usterka: opis; „Wyślij zgłoszenie” jest nieaktywny, dopóki opis jest pusty.
- Sukces: okienko się zamyka, karta pokazuje komunikat („Pobrano.” / „Zwrot zapisany.” / „Zgłoszenie wysłane.”).
- Błąd: okienko zostaje otwarte, komunikat `role="alert"`, wpisany tekst zostaje.
- Desktop: na środku, szerokość ~420 px, tło przyciemnione półprzezroczystym szarym. Telefon (≤760 px): pełna szerokość, przyklejone do dołu, nad dolnym panelem.
- Zamykanie: Escape, „Anuluj” albo klik w tło. Escape nie zamyka dolnego panelu.
- Fokus: po otwarciu na przycisku potwierdzenia (pobranie) lub pierwszym polu (zwrot, usterka). Po zamknięciu wraca na przycisk, który otworzył okienko.
- Jedno `operationId` na otwarcie okienka (zabezpieczenie przed podwójnym kliknięciem bez zmian).

## Pozostawione wykonawcy
Podział na pliki, nazwy propsów i polyfill `showModal` w jsdom.
