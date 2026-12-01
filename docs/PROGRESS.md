# Gear Room — postęp

## Stan na 2026-11-30
Etap 1 (PoC lokalny) jest ukończony na gałęzi `feat/gearroom-poc`.
- Aplikacja w `gearroom/`. Uruchomienie: `npm install && npm run dev`, potem http://localhost:5173. Tryb bez WebGL: `?nowebgl`.
- 96 testów (`npm test`), build działa (`npm run build`).
- Design: `docs/superpowers/specs/2026-11-30-gearroom-poc-design.md`
- Plan: `docs/superpowers/plans/2026-11-30-gearroom-poc.md`
- Pierwsza opinia: kolorystyka i model 3D wyglądają bardzo dobrze. Pełne flow nie zostały jeszcze przetestowane ręcznie.

## Następny krok: uproszczenie pobrania (do zaprojektowania)
Pobranie ma dziś zbędny krok: „Pobierz” → inline „Potwierdź pobranie” → stan z „Zwróć”.
Pomysł: „Pobierz” otwiera **kartę pop-up (modal)** z informacjami o sprzęcie (nazwa, ID, slot, stan, kod kreskowy) i przyciskiem „Potwierdź pobranie”.
Przed implementacją trzeba ustalić:
- czy modal zastępuje inline-potwierdzenie także dla zwrotu i zgłoszenia usterki;
- jak modal ma wyglądać na telefonie (pełny ekran albo dolny panel);
- skąd można go wywołać: z karty, z listy, czy bezpośrednio ze sceny 3D.

## Otwarte drobiazgi
- Wybór slotu przy zwrocie (admin) jest zapisywany w `lastSlotId`, ale nigdzie się nie wyświetla. Do zrobienia razem z modelem slotów w etapie 3.
- „Anuluj” w karcie gubi fokus klawiatury.
- Na telefonie dolny panel nie przenosi fokusu do siebie.
- Przejście przez szerokość 760 px resetuje otwarty formularz.
- Testy store nie obejmują zwrotu, zgłoszenia ani zamknięcia zgłoszenia.
- Nie przetestowano na prawdziwym telefonie w sieci LAN (`npm run dev -- --host`).

## Dalsze etapy (wg PRD)
2. Prototyp w Figma Make. 3. Fundament danych: Supabase, auth, RLS, RPC. 4. MVP 3D + QR, Room Builder, Realtime.
