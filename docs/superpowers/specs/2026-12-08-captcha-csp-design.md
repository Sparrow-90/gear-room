# CAPTCHA (Turnstile) i pełne CSP — design + plan (krótki)

**Data:** 2026-12-08 · **Status:** do akceptu

## Po co
Przed upublicznieniem repo i testami kursowymi: (1) chronić rejestrację, logowanie i reset hasła przed robotami (spam rejestracji groził blokadą Gmaila SMTP), (2) dodać główną część Content-Security-Policy jako drugą linię obrony przed obcym skryptem.

## Decyzje użytkownika
- Dostawca: **Cloudflare Turnstile** (darmowy, zwykle niewidoczny, bez śledzenia reklamowego). Konto Cloudflare: użytkownik (logowanie przez GitHub).
- Secret Key wpisuje użytkownik w Supabase; do repo/Vercela trafia tylko publiczny Site Key.

## Projekt
- **Widżet:** własny mały komponent `Turnstile` (bez nowej zależności) — ładuje `https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit`, renderuje widżet w trybie Managed w jednym formularzu `AuthScreen` dla trybów `login`, `register`, `reset` (nie `newPassword` — wtedy użytkownik jest już zalogowany linkiem). Token przekazywany jako `options.captchaToken` do `signInWithPassword`, `signUp`, `resetPasswordForEmail`. Token jest jednorazowy: po każdej próbie (udanej lub nie) widżet się resetuje. Przycisk wysyłki nieaktywny, dopóki nie ma tokenu.
- **Bez klucza** (`VITE_TURNSTILE_SITE_KEY` puste: lokalnie, E2E, podglądy Vercela) widżetu nie ma i nic się nie zmienia.
- **CSP** (`gearroom/vercel.json`), docelowo:
  `default-src 'self'; script-src 'self' https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' https://aglyekaeiyvovdzzkhre.supabase.co wss://aglyekaeiyvovdzzkhre.supabase.co; worker-src 'self' blob:; frame-src https://challenges.cloudflare.com; frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'`
  Najpierw jako `Content-Security-Policy-Report-Only` (obok obecnego CSP), przegląd konsoli na produkcji przez wszystkie widoki, potem wymuszenie.
- **README:** zdanie o Turnstile (prywatność) i co zrobić przy awarii Cloudflare (wyłączyć CAPTCHA w Supabase).

## Kolejność wdrożenia (żeby nikt nie został odcięty od logowania)
1. PR 1: komponent + tokeny w auth + CSP Report-Only → scalenie; użytkownik dodaje `VITE_TURNSTILE_SITE_KEY` w Vercelu (Production) → redeploy. Supabase jeszcze bez wymogu — logowanie działa jak dotąd, widżet już jest.
2. Przegląd raportów CSP w konsoli na produkcji (logowanie, scena, budowa, pobranie, zespół, realtime).
3. Użytkownik włącza CAPTCHA w Supabase (Auth → Bot and Abuse Protection, Turnstile, Secret Key). Test: logowanie, rejestracja, reset.
4. PR 2: CSP wymuszone (+ poprawki z raportów) → scalenie → test na produkcji.

## Testy
- Jednostkowe: `AuthScreen` z kluczem — przycisk zablokowany bez tokenu, token trafia do wywołań auth, reset widżetu po próbie; bez klucza — brak widżetu, zachowanie jak dziś.
- Pełny `npm test`, `tsc -b`; E2E lokalnie bez zmian (bez klucza).
