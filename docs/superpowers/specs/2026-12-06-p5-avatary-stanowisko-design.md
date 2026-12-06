# P5 — więcej avatarów i pole Stanowisko: projekt

**Status:** zrealizowany 2026-12-06 (gałąź `feat/p5-avatars-position`); projekt zaakceptowany przez użytkownika 2026-12-06.
**Gałąź:** `feat/p5-avatars-position` (z `main` po PR #17).
**Notatka 12:** więcej avatarów (męskie i żeńskie, ten sam styl lat 90.), „rola” jako osobne pole Stanowisko, niezależne od avatara i uprawnień.

## Cele
- 10 nowych avatarów (5 męskich, 5 żeńskich) w stylu obecnych: siatka 24×24, jeden kolor, ten sam format `presets90.json`; razem 15.
- Podpisy avatarów opisują wygląd, nie rolę (także 5 istniejących; klucze bez zmian — wybrane avatary zostają).
- Pole **Stanowisko** w profilu: opcjonalne, ≤ 40 znaków (code points), przycinane spacje, pusty = brak.
- Podpowiedzi przy wpisywaniu: stanowiska innych osób z tego samego zespołu (wariant C).
- Każdy zmienia tylko własne stanowisko (jak imię).
- Stanowisko widoczne: lista Zespół (pod imieniem), dymek nad avatarem użytkownika w pasku górnym, okno profilu.

## Poza zakresem / anty-cele
- Lista stanowisk zarządzana przez admina (wariant B), uprawnienia zależne od stanowiska.
- Kolorowe avatary, upload zdjęć.
- Anty-cel: zmiana klucza istniejącego avatara (użytkownik traci wybór); stanowisko wpływające na uprawnienia.

## Decyzje użytkownika
- Wariant C (sam wpisuje, z podpowiedziami z zespołu). 10 nowych avatarów, podpisy opisowe, miejsca wyświetlania — zaakceptowane. Makieta avatarów przed kodem.

## Podejścia
- A: dowolny tekst bez podpowiedzi — rozjeżdżające się nazwy.
- B: lista admina — dodatkowy ekran i praca.
- **C (wybrane):** dowolny tekst + podpowiedzi z istniejących stanowisk zespołu.

## Projekt
- Avatary: nowe klucze w `AVATAR_KEYS` (dopisane na końcu), siatki w `presets90.json`, `AVATAR_LABELS` opisowe; baza: `profiles_avatar_key_check` z nowymi kluczami.
- Stanowisko: kolumna `profiles.position text null` (CHECK długości); nowe RPC `set_position(p_position text)` (SECURITY DEFINER, `search_path=''`, tylko `auth.uid()`, przycinanie, pusty → null, za długie → kod błędu jak przy imieniu); dane zespołu (członkowie) niosą `position`; tryb demo odwzorowuje to samo.
- Podpowiedzi: `<datalist>` z unikalnych niepustych stanowisk innych członków bieżącego zespołu (bez rozróżniania wielkości liter przy deduplikacji).

## Pozostawione wykonawcy
- Rysunek avatarów (do akceptu na makiecie), dokładne podpisy, kod błędu dla za długiego stanowiska (spójny z istniejącymi).

## Akcept i weryfikacja
- Makieta 15 avatarów (duże + rozmiary z aplikacji) przed resztą; zrzuty okna profilu z polem i podpowiedziami oraz listy Zespół.
- `npm test && npm run lint && npm run build`, `npx supabase db reset && npm run db:test`, E2E (rozszerzony `e2e:profile`) — komplet na świeżej bazie.
