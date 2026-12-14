# Gear Room

**Wspólny magazyn sprzętu filmowego pokazany jako pokój 3D.** Widzisz, gdzie leży kamera, kto wziął mikrofon i od kiedy, a zmiany pojawiają się u całego zespołu na żywo.

### ▶ [Otwórz aplikację: gear-room-bice.vercel.app](https://gear-room-bice.vercel.app)

[Regulamin](https://gear-room-bice.vercel.app/regulamin) · [Polityka prywatności](https://gear-room-bice.vercel.app/polityka-prywatnosci)

![Gear Room w działaniu: pokój 3D, tryb budowy, dodanie i pobranie sprzętu, lista i zespół](docs/screenshots/gearroom-demo.gif)

> Projekt końcowy kursu i element portfolio. Aplikacja działa w przeglądarce na komputerze; na telefonie można przeglądać i pobierać sprzęt, ale układ pokoju zmienia się tylko na komputerze.

---

## Dla kogo i po co

Małe studio, szkoła filmowa albo ekipa produkcyjna trzyma sprzęt w jednym pomieszczeniu. Zwykle nikt nie wie, kto ma statyw, a arkusz w Excelu jest zawsze nieaktualny. Gear Room zastępuje arkusz **mapą magazynu**: każdy sprzęt ma swoje miejsce na regale, wieszaku albo tablicy, a pobranie i zwrot to dwa kliknięcia.

## Co potrafi

| | |
|---|---|
| ![Pokój 3D z meblami i sprzętem](docs/screenshots/pokoj-3d.png) **Pokój 3D** — regały, tablice, wieszaki i stoły ze sprzętem na swoich miejscach. Obracasz widok, przybliżasz, klikasz w sprzęt. | ![Karta sprzętu z notatką przy pobraniu](docs/screenshots/karta-sprzetu.png) **Karta sprzętu** — status, kto trzyma i od kiedy, notatka („oddam w piątek”), historia, zgłoszenie usterki. |
| ![Lista sprzętu pogrupowana po kategoriach](docs/screenshots/lista.png) **Lista i wyszukiwarka** — cały sprzęt w tabeli, pogrupowany po kategoriach; szukasz po nazwie, kodzie albo numerze seryjnym. | ![Tryb budowy z kafelkami mebli](docs/screenshots/tryb-budowy.png) **Tryb budowy** (admin) — układasz pomieszczenie z kafelków: regał, szafa, stół, walizka, wieszak, tablica, box na statywy. |
| ![Zakładka Zespół z avatarami i pobranym sprzętem](docs/screenshots/zespol.png) **Zespół** — kto należy do studia, kto ma jaki sprzęt; zaproszenia e-mailem albo linkiem. | ![Dziennik aktywności](docs/screenshots/aktywnosc.png) **Aktywność** — dziennik pobrań, zwrotów, zgłoszeń i zmian układu. |

## Jak przetestować (ok. 10 minut)

1. **Załóż konto.** Otwórz [aplikację](https://gear-room-bice.vercel.app) → **Nie masz konta? Zarejestruj się** → imię, e-mail, hasło (min. 8 znaków) → zaznacz **Akceptuję Regulamin** → **Załóż konto**.
2. **Potwierdź e-mail.** Przyjdzie wiadomość od „Gear Room” z linkiem. **Jeśli jej nie ma, zajrzyj do Spamu**; ponowną wiadomość można wysłać po minucie. Gdy przy rejestracji pojawi się komunikat o limicie maili (dużo osób rejestruje się naraz), spróbuj ponownie za kilka minut.
3. **Utwórz organizację** (np. „Studio Testowe”) → **Utwórz**. Jesteś jej adminem i dostajesz pusty pokój.
4. **Urządź pokój.** **Tryb budowy** → kliknij kafelki mebli w prawym dolnym rogu → przeciągnij je po podłodze (strzałki przesuwają, **R** obraca; wieszak i tablica przyklejają się do ściany) → **Zapisz układ**.
5. **Dodaj sprzęt.** Kliknij wolne miejsce na meblu → **Dodaj sprzęt tutaj** (albo **Lista → + Dodaj sprzęt**). Statyw oświetleniowy zawiśnie na wieszaku, słuchawki i kable na tablicy.
6. **Pobierz i zwróć.** Kliknij sprzęt → **Pobierz** → dopisz notatkę → potwierdź. Potem **Zwróć** i wybierz stan sprzętu.
7. **Zaproś drugą osobę** *(najciekawsze)*. **Zespół →** w karcie *Link do dołączenia* kliknij **Utwórz link** i skopiuj go → otwórz link w innej przeglądarce albo w oknie prywatnym i załóż tam drugie konto.
   **Ważne:** link z maila potwierdzającego dla drugiego konta **skopiuj i wklej w to samo okno**, w którym je zakładasz. Kliknięty wprost otworzy się w domyślnej przeglądarce i przełączy tam zalogowane konto.
   Ustaw dwa okna obok siebie: pobranie w jednym **pojawia się w drugim bez odświeżania**.

### Na co zwrócić uwagę

- [ ] Czy od razu wiesz, gdzie kliknąć, żeby pobrać sprzęt?
- [ ] Czy łatwo znaleźć konkretny sprzęt (scena vs lista vs wyszukiwarka)?
- [ ] Czy tryb budowy jest zrozumiały bez instrukcji?
- [ ] Czy zmiany na żywo działają między dwoma kontami?
- [ ] Czy coś się zacięło, mignęło albo pokazało dziwny komunikat?

**Uwagi i błędy** zgłaszaj w [Issues](../../issues) — najlepiej ze zrzutem ekranu i opisem, co klikałeś/aś.

> Każda organizacja widzi wyłącznie swoje dane. Testerzy nie widzą się nawzajem, dopóki ktoś nie zaprosi drugiej osoby do swojej organizacji.

## Jak to działa

```mermaid
flowchart LR
  P["Przeglądarka<br/>React + three.js"] -- "strona i kod" --> V["Vercel<br/>hosting"]
  P -- "logowanie, dane (HTTPS)" --> S[("Supabase<br/>Postgres + Auth")]
  S -- "zmiany na żywo (WebSocket)" --> P
  S -- "maile: potwierdzenie, reset hasła" --> G["Gmail SMTP"]
```

- **Scena 3D** jest rysowana w przeglądarce (three.js). Wszystkie meble i sprzęt to modele **proceduralne** — zbudowane w kodzie z prostych brył, bez plików 3D do pobierania.
- **Dane** leżą w bazie Postgres (Supabase). Każda akcja — pobranie, zwrot, zapis układu — to jedna funkcja w bazie, która sprawdza uprawnienia i zasady (np. statyw foto stoi tylko w boxie, wieszak tylko przy ścianie).
- **Zmiany na żywo:** po każdej zmianie baza wysyła sygnał do osób z tej samej organizacji, a ich aplikacja dociąga nowe dane.

**Bezpieczeństwo w czterech punktach**

1. **Każda organizacja widzi tylko swoje dane** — pilnuje tego sama baza (Row Level Security), nie tylko interfejs.
2. **Bez logowania nie da się niczego odczytać** ani wywołać; zapis wyłącznie przez funkcje sprawdzające rolę (admin / członek).
3. **Konta potwierdzane e-mailem**, hasła przechowywane wyłącznie jako skrót, połączenia szyfrowane (HTTPS, wymuszone SSL bazy). Logowanie, rejestrację i reset hasła chroni przed robotami [Cloudflare Turnstile](https://www.cloudflare.com/turnstile/) — zwykle niewidoczny; Cloudflare nie wykorzystuje tych danych do reklam ([polityka prywatności Turnstile](https://www.cloudflare.com/turnstile-privacy-policy/)).
4. **Zabezpieczenia sprawdzają automatyczne testy** — ponad 860 testów samej bazy (m.in. czy jedna organizacja nie zajrzy do drugiej) i ponad 1100 testów aplikacji.

## Technologie

| Warstwa | Narzędzia |
|---|---|
| Interfejs | React 19, TypeScript, Vite, Zustand |
| 3D | three.js, React Three Fiber, drei |
| Backend | Supabase: Postgres, Auth, Realtime, funkcje RPC, RLS |
| Hosting | Vercel (aplikacja), Supabase Free (baza, UE), Gmail SMTP (maile) |
| Testy | Vitest + Testing Library, pgTAP (baza), Playwright (scenariusze w przeglądarce) |

## Jak powstawał

1. **PRD i makiety** — najpierw opis produktu, potem makiety i akceptacja wyglądu przed kodem.
2. **Prototyp (PoC)** bez backendu — czy scena 3D w ogóle pomaga znaleźć sprzęt.
3. **Baza i konta** — organizacje, role, zaproszenia, profile z pikselowymi avatarami.
4. **Zmiany na żywo** między osobami.
5. **Iteracje po testach** — nowy sprzęt i meble (wieszak, tablica perforowana, box na statywy), mebel sam staje frontem do pokoju, obrót widoku, animacje.
6. **Chmura** — wdrożenie, audyt bezpieczeństwa, testy na żywo.

Szczegóły kolejnych etapów: [`docs/PROGRESS.md`](docs/PROGRESS.md).

## Autor i prawa

Autor: **Mateusz Wróbel**. Projekt jest w wersji beta (testy kursowe).

© 2026 Mateusz Wróbel. Kod jest udostępniony na licencji [PolyForm Noncommercial 1.0.0](LICENSE.md): wolno go oglądać, uruchamiać, zmieniać i dzielić się nim w celach niekomercyjnych (nauka, hobby, testy, organizacje non-profit i edukacyjne). Wykorzystanie komercyjne wymaga osobnej zgody autora.
