# Gear Room — plan po notatkach użytkownika (2026-12-03)

## Kontekst
Etapy 1–4 są w `main` (PoC, kreator, Supabase z organizacjami, Zespół, profil z avatarami, zmiany na żywo). Plan darmowej chmury jest zatwierdzony i odłożony (`docs/superpowers/plans/2026-12-03-chmura-darmowa.md`, gałąź `docs/cloud-plan`).

Użytkownik przysłał 14 nieuporządkowanych notatek. Ten plan układa je w pakiety prac w ustalonej kolejności, a pierwszy pakiet opisuje szczegółowo.

Decyzje użytkownika:
- **pkt 1:** „Na żywo” jako mała kropka bez napisu (offline nadal z paskiem);
- **pkt 10:** wypożyczenie na osobę zewnętrzną bez konta;
- **pkt 12:** „rola” to osobne pole **Stanowisko** (np. Operator), niezależne od avatara i uprawnień;
- **kolejność:** najpierw szybkie poprawki UX.

## Mapa notatek → pakiety (kolejność wykonania)
| # | Pakiet | Notatki | Rozmiar |
|---|---|---|---|
| **P1** | **Szybkie poprawki UX** | 1 kropka „na żywo”, 4 lifting nawigacji (Wyloguj przy użytkowniku, własne miejsce dla trybu budowy), 6 większy avatar + czytelne okno profilu, 13 tooltipy przy sprzęcie w 3D, 14 lista wg kategorii | M |
| **P2** | **Wypożyczenie osobie z zewnątrz** | 10 | L (baza + RPC + UI + testy) |
| **P3** | **Nowy sprzęt i meble 3D** | 9 słuchawki (nowa kategoria + model), 2 statyw oświetleniowy (kategoria + model) i wieszak ścienny (nowy typ mebla), 3 statyw foto/wideo zajmujący 2 sloty, 8 tablica perforowana typu IKEA z doczepianymi półkami (mebel ścienny) | L (każdy element z makietą do akceptu) |
| **P4** | **Tryb budowy** | 11 mebel przy ścianie sam obraca się frontem do pokoju, 7 kolor mebla do wyboru | M |
| **P5** | **Avatary i stanowisko** | 12 więcej avatarów (męskie i żeńskie, ten sam styl lat 90., z makietą do akceptu), pole Stanowisko w profilu i zespole | M |
| **P6** | **Animacje** | 5 subtelne animacje z biblioteki Motion, na końcu, żeby animować gotowe ekrany | M |
| — | Chmura (darmowa) | plan zatwierdzony | po P1–P6 albo wcześniej, gdy użytkownik zdecyduje |

Każdy pakiet przechodzi przez: makietę do akceptu (gdy zmienia wygląd) → plan → subagentów z recenzją → końcową recenzję → PR. Scalanie tylko na decyzję użytkownika.

## P1 — szczegóły (do wykonania teraz)
**Najpierw makieta do akceptu**, osobna strona tak jak przy zakładce Zespół, z czterema elementami:
1. **Górny pasek (pkt 1, 4, 6):**
   - po lewej logo i zakładki;
   - wyszukiwarka;
   - po prawej grupa użytkownika: **avatar 32 px** (dziś 24) + imię jako przycisk otwierający profil, mała **kropka stanu** w rogu avatara (zielona = na żywo, wyciszona = łączenie, kwadrat w kolorze ostrzegawczym = offline; podpowiedź po najechaniu i `aria-label`), tuż obok przycisk **Wyloguj**.
   
   Pasek „Brak połączenia…” zostaje bez zmian.
2. **Tryb budowy (pkt 4):** przycisk znika z górnego paska. W widoku EXPLORE dostaje własne miejsce w panelu sterowania sceną obok „Widok domyślny / + / −”, jako wyraźny przycisk `Edytuj układ` (tylko admin, tylko desktop jak dziś). W trybie budowy ten sam panel ma `Zapisz układ` / `Anuluj`.
3. **Okno profilu (pkt 6):** jeden zapis zamiast dwóch.
   - Imię i wybór avatara są wersją roboczą.
   - Na dole jedna para przycisków: `Zapisz zmiany` (aktywny tylko, gdy coś się zmieniło) i `Anuluj`.
   - Komunikat `Zapisano.` po sukcesie; zamknięcie z niezapisanymi zmianami pyta o potwierdzenie.
   - Avatar w podglądzie u góry okna, 64 px.
4. **Tooltip w 3D (pkt 13):** po najechaniu na sprzęt w regale/szafie dymek z nazwą, kodem `GR-…`, statusem i, jeśli pobrany, osobą. Bez opóźnień przy ruchu kamery; na dotyku brak (tam jest kliknięcie → karta).
5. **Lista wg kategorii (pkt 14):** zakładka LISTA grupuje sprzęt pod nagłówkami kategorii w kolejności z `CATEGORIES` (`gearroom/src/domain/categories.ts`), w każdej grupie sortowanie po nazwie; licznik przy nagłówku; wyszukiwanie i „Pokaż wycofane” działają jak dziś.

**Po akceptacji makiety** plan wdrożenia z zadaniami:
- (a) górny pasek, kropka i przeniesienie trybu budowy;
- (b) okno profilu z jednym zapisem;
- (c) tooltipy w 3D;
- (d) lista wg kategorii;
- (e) E2E i dokumentacja.

Wykonanie z subagentami, gałąź `feat/ux-quick-wins`.

**Pliki do zmiany** (orientacyjnie):
- `gearroom/src/ui/TopBar.tsx` (+ css): grupa użytkownika, kropka, usunięcie TRYB BUDOWY;
- `gearroom/src/scene/SceneControls.tsx`: `Edytuj układ`;
- `gearroom/src/ui/BuildToolbar.tsx`;
- `gearroom/src/ui/ProfileDialog.tsx`;
- `gearroom/src/scene/Scene.tsx` (hover i tooltip, wzorzec `Html` z bramką `LabelsReady` z `src/scene/labelsReady.ts`);
- `gearroom/src/ui/ListView.tsx`.

**Do ponownego użycia:**
- `Avatar` (`src/ui/Avatar.tsx`), stan `live` w `useGearStore`, `useModalDialog`, `ConfirmDialog`;
- `statusLabel` i selektory w `src/domain/selectors.ts`;
- istniejące E2E (`gearroom/e2e/*.e2e.mjs`) do aktualizacji selektorów.

## Weryfikacja P1
- `npm test && npm run build && npm run lint`.
- Komplet E2E na świeżej bazie: `e2e:auth`, `e2e:data`, `e2e:team`, `e2e:profile`, `e2e:realtime`, plus nowe kroki:
  - kropka stanu i Wyloguj przy użytkowniku;
  - `Edytuj układ` w panelu sceny;
  - jeden zapis w profilu;
  - tooltip po najechaniu w 3D;
  - nagłówki kategorii w LIŚCIE.
- Zrzuty 1440 i 375.

## P3 — podział i ustalenia (2026-12-05)
- Kolejność zatwierdzona: **P3a** słuchawki → **P3b** wieszak ścienny + statyw oświetleniowy (statyw wisi na wieszaku; złożony ma ok. 1 m i nie mieści się w żadnym obecnym slocie) → **P3c** tablica perforowana (styl IKEA SKÅDIS) → **P3d** statyw foto/wideo na 2 sloty.
- P3a: wygląd leżących słuchawek zaakceptowany (artifact https://claude.ai/artifact/8ATdbPWaCVUByd55FN358A).
- **Pomysł użytkownika do P3c (i ewentualnie P3b):** wersja **wisząca** modeli na haczykach / wieszaku. Model wybierany według kategorii **i rodzaju miejsca** (półka → leżący, haczyk/wieszak → wiszący); słuchawki wiszą na pałąku, muszle w dół, kabel zwisa. Obie wersje do akceptu przy projektowaniu tablicy.
