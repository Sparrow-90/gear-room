# Przenosiny do chmury — wariant darmowy (plan zatwierdzony, do wykonania później)

**Status:** zatwierdzony przez użytkownika 2026-12-03. Wykonanie odłożone, bo najpierw będą inne kroki.

**Cel:** udostępnić Gear Room prawdziwym zespołom bez kosztów i bez własnej domeny.

## Decyzje
| Element | Wybór | Koszt | Uwagi |
|---|---|---|---|
| Hosting aplikacji | **Vercel Hobby**, adres `https://<nazwa>.vercel.app` | 0 zł | Regulamin: tylko użytek niekomercyjny. Przy komercyjnym użyciu plan Pro albo Cloudflare Pages (aplikacja to statyczny build Vite, przeniesienie trwa minuty). |
| Baza i auth | **Supabase Free** (nowy projekt w chmurze) | 0 zł | Projekt usypia się po ~7 dniach bez aktywności i trzeba go wybudzić w panelu. Limity Free z dużym zapasem na pilotaż. |
| Wysyłka maili (potwierdzenie konta, reset hasła) | **Osobne konto Gmail** (np. `gearroom.powiadomienia@gmail.com`) z weryfikacją dwuetapową i **hasłem do aplikacji**, jako custom SMTP w Supabase | 0 zł | Wbudowana wysyłka Supabase dociera tylko do członków zespołu projektu w Supabase, więc nie nadaje się dla użytkowników. Nie używamy prywatnego Gmaila użytkownika. Rezerwa: Brevo Free (300 maili dziennie), które częściej trafia do spamu. |
| Domena, Resend | odłożone | — | Do dodania, gdy aplikacja urośnie, bez przebudowy. |

## Podział pracy
**Użytkownik** (zakładanie kont i hasła wykonuje sam; Claude nie zakłada kont i nie wpisuje haseł):
1. Konto i projekt na supabase.com (region UE, np. Frankfurt), z silnym hasłem do bazy w menedżerze haseł.
2. Konto Vercel z logowaniem przez GitHub i dostępem do repozytorium `Sparrow-90/gear-room`.
3. Osobne konto Gmail z weryfikacją dwuetapową i wygenerowanym hasłem do aplikacji, wpisanym przez użytkownika bezpośrednio w panelu Supabase (Auth → SMTP).

**Claude:**
1. Instrukcja krok po kroku do każdego punktu użytkownika.
2. Podłączenie repozytorium do projektu w chmurze (`supabase link`) i wgranie migracji (`supabase db push`), bez danych testowych z `seed.sql`.
3. Konfiguracja Auth w chmurze:
   - Site URL i Redirect URLs dokładnie na adres Vercela, bez wildcardów;
   - potwierdzanie e-maila włączone;
   - minimalna długość hasła 8.
4. Konfiguracja Vercela:
   - root `gearroom/`;
   - build `npm run build`;
   - zmienne `VITE_SUPABASE_URL` i `VITE_SUPABASE_PUBLISHABLE_KEY` (klucz publishable, nigdy secret ani service_role).
5. Test na żywym adresie:
   - rejestracja z mailem z Gmaila;
   - utworzenie organizacji, zaproszenie, dołączenie;
   - pobranie i zmiany na żywo w dwóch przeglądarkach;
   - izolacja między organizacjami.
6. Aktualizacja `docs/PROGRESS.md` i README z instrukcją utrzymania (wybudzanie projektu, limity, przejście na płatne plany).

## Bezpieczeństwo
- Do repozytorium i Vercela trafiają tylko publiczne wartości (URL i klucz publishable). Hasło do bazy, hasło do aplikacji Gmail i klucze secret zostają w panelach usług i w menedżerze haseł użytkownika.
- Reguły RLS, RPC i izolacja Realtime są te same co lokalnie, bo wchodzą przez te same migracje.
- Lokalne `npm run db:start` (porty na 127.0.0.1) zostaje do dalszej pracy.
