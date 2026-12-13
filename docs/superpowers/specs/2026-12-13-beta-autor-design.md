# Plakietka BETA i informacja o autorze

Data: 2026-12-13 · Gałąź: `feat/beta-autor` · Mała zmiana (decyzje zapadły w rozmowie)

## Cel

Przed upublicznieniem repo i testami kursowymi aplikacja ma jasno mówić, że jest w wersji beta, i wskazywać autora.

## Decyzje użytkownika

1. Plakietka `BETA` przy logo `gearroom.`: w górnym pasku aplikacji i przy logo na ekranach logowania, onboardingu, błędu linku oraz stronach Regulaminu i Polityki.
2. Podpis `© 2026 Mateusz Wróbel` w stopce ekranów logowania i onboardingu (obok linków Regulamin / Polityka prywatności) oraz w stopce stron Regulaminu i Polityki. Nie w aplikacji po zalogowaniu.
3. Repo bez licencji open source (wariant A): w README „Autor: Mateusz Wróbel” i „© 2026 Mateusz Wróbel. Wszelkie prawa zastrzeżone.”
4. Szablony maili bez zmian (wymagałyby ponownego wklejenia w panelu).

## Projekt

- `BetaBadge`: mała plakietka w stylu aplikacji (mono, wersaliki, ramka 1px w kolorze tuszu, jak „metka”), tekst `BETA`, `title="Wersja testowa — mogą zdarzyć się błędy"`. Wspólna dla `AuthBrand` i logo w `TopBar`.
- Stała `LEGAL_COPYRIGHT = '© 2026 Mateusz Wróbel'` w `legalRoute.ts` (z `LEGAL_CONTROLLER`). Rok jest stały, bo to rok pierwszej publikacji.
- `LegalLinks` pokazuje podpis przed linkami. `LegalPage` pokazuje go w stopce obok linku do drugiego dokumentu.
- ™ ani ® nie są używane, bo dotyczą znaków towarowych, nie autorstwa.

## Poza zakresem

Plik `LICENSE`, zmiany w mailach, podpis w aplikacji po zalogowaniu.
