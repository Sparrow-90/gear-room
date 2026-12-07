# README pod portfolio i testy kursowe — design (krótki)

**Data:** 2026-12-07 · **Status:** zaakceptowany przez użytkownika

## Po co
Repo zostanie czasowo upublicznione na testy kursowe (projekt końcowy kursu, też portfolio). Kursanci czytający README muszą zrozumieć, czym jest Gear Room, jak go przetestować na produkcji i jak działa.

## Cele / nie-cele
- Cel: polskie README z krótką instrukcją testu krok po kroku, zrzutami ekranu i prostym opisem działania.
- Cel: część techniczna (lokalne uruchomienie, utrzymanie chmury) przeniesiona do `docs/UTRZYMANIE.md`, z linkiem.
- Nie-cel: wersja angielska; nazwa kursu i dane autora w stopce (użytkownik: bez nazwy kursu).
- Anty-cel: zrzuty z prawdziwymi danymi (konta, e-maile) — tylko tryb demo, fikcyjne dane.

## Podejścia
1. **Jedno README + zrzuty + krótki GIF** (wybrane): wszystko w jednym miejscu, testerzy nie przeoczą instrukcji.
2. README + osobny `TESTOWANIE.md`: łatwo przeoczyć drugi plik.
3. README oparte na GIF-ach: ciężkie (trailer GIF 20 MB), trudno wrócić do kroku.

## Ustalenia
- Struktura: nagłówek z dużym zrzutem i linkiem do aplikacji → „Co potrafi” (siatka 2×2) → „Jak przetestować” (5 kroków + checklista + zgłaszanie przez GitHub Issues) → „Jak to działa” (diagram przeglądarka → Vercel → Supabase, bezpieczeństwo w 4 punktach) → Technologie → Proces → Dla deweloperów.
- Zrzuty: automatycznie z trybu demo (Playwright), 1400×800, `docs/screenshots/`. GIF ~6 s z obrotem pokoju, < 5 MB (decyzja Claude).
- Zgłaszanie uwag: GitHub Issues (decyzja Claude).
