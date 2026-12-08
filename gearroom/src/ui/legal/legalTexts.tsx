import { LEGAL_CONTACT, LEGAL_CONTROLLER, LEGAL_EFFECTIVE } from './legalRoute'

/* Texts approved by the user on 2026-12-08 (mockup prawne.html). A careful draft, not legal advice. */

export function TermsContent() {
  return (
    <>
      <h1>Regulamin Gear Room</h1>
      <p className="legal-page__meta">{LEGAL_EFFECTIVE}</p>

      <h2>1. Kto świadczy usługę</h2>
      <p>Gear Room (dalej: „aplikacja”) udostępnia <b>{LEGAL_CONTROLLER}</b>, osoba fizyczna (dalej: „Usługodawca”). Kontakt: <b>{LEGAL_CONTACT}</b>.</p>
      <p>Aplikacja jest <b>projektem końcowym kursu i projektem portfolio</b>. Jest bezpłatna i ma charakter niekomercyjny.</p>

      <h2>2. Czym jest aplikacja</h2>
      <p>Aplikacja pozwala zespołom (studiom) prowadzić wspólny magazyn sprzętu: zapisywać sprzęt i jego miejsce w pokoju pokazanym w 3D, pobierać i zwracać sprzęt, zgłaszać usterki i widzieć historię zmian.</p>

      <h2>3. Wymagania techniczne</h2>
      <ul>
        <li>Aktualna przeglądarka internetowa z włączonym JavaScriptem i obsługą WebGL (grafika 3D).</li>
        <li>Zgoda przeglądarki na zapis danych niezbędnych do działania (pamięć przeglądarki — sesja logowania).</li>
        <li>Aktywny adres e-mail.</li>
        <li>Układ pokoju można zmieniać tylko na komputerze; na telefonie można przeglądać i pobierać sprzęt.</li>
      </ul>

      <h2>4. Konto</h2>
      <ol>
        <li>Konto zakładasz, podając imię, e-mail i hasło (min. 8 znaków), akceptując Regulamin i potwierdzając adres e-mail.</li>
        <li>Z aplikacji mogą korzystać osoby, które ukończyły 16 lat.</li>
        <li>Dbasz o poufność hasła. Jedno konto należy do jednej osoby.</li>
        <li>Konto należy do jednego studia. Studio zakłada admin; inne osoby dołączają przez zaproszenie albo link.</li>
        <li>Możesz w każdej chwili usunąć konto w aplikacji: <i>menu pod avatarem → Usuń konto</i>. Skutki usunięcia opisuje Polityka prywatności.</li>
      </ol>

      <h2>5. Zasady korzystania</h2>
      <ul>
        <li>Nie wolno wprowadzać treści bezprawnych, obraźliwych ani naruszających prawa innych osób (dotyczy m.in. nazw sprzętu, notatek i opisów usterek).</li>
        <li>Nie wolno próbować obchodzić zabezpieczeń, uzyskiwać dostępu do danych innych studiów ani zakłócać działania aplikacji.</li>
        <li>Notatki i opisy wpisujesz w historię studia — widzą je inne osoby z Twojego studia.</li>
        <li>Przy naruszeniu tych zasad Usługodawca może zablokować lub usunąć konto, informując o tym e-mailem.</li>
      </ul>

      <h2>6. Dostępność i odpowiedzialność</h2>
      <ul>
        <li>Aplikacja jest udostępniana „taka, jaka jest”, bez gwarancji ciągłej dostępności. Mogą zdarzać się przerwy (np. uśpienie bezpłatnej bazy danych, prace techniczne).</li>
        <li>Aplikacja nie zastępuje ewidencji księgowej ani ubezpieczeniowej sprzętu.</li>
        <li>Usługodawca może zakończyć udostępnianie aplikacji (np. po zakończeniu kursu), uprzedzając o tym e-mailem co najmniej 14 dni wcześniej. Po zakończeniu dane zostaną usunięte.</li>
      </ul>

      <h2>7. Reklamacje</h2>
      <p>Uwagi i reklamacje wyślij na <b>{LEGAL_CONTACT}</b> (opisz problem i podaj e-mail konta). Odpowiemy w ciągu 14 dni.</p>

      <h2>8. Zmiany Regulaminu</h2>
      <p>O zmianach poinformujemy e-mailem co najmniej 7 dni wcześniej. Jeśli się nie zgadzasz, możesz usunąć konto.</p>

      <h2>9. Postanowienia końcowe</h2>
      <p>Obowiązuje prawo polskie. Regulamin nie ogranicza praw, które przysługują Ci jako konsumentowi z mocy przepisów.</p>
    </>
  )
}

export function PrivacyContent() {
  return (
    <>
      <h1>Polityka prywatności Gear Room</h1>
      <p className="legal-page__meta">{LEGAL_EFFECTIVE}</p>
      <p className="legal-page__note">W skrócie: zbieramy tylko to, co potrzebne do działania konta i magazynu studia. Nie sprzedajemy danych, nie mamy reklam ani analityki. Konto usuniesz sam w aplikacji.</p>

      <h2>1. Administrator</h2>
      <p>Administratorem Twoich danych osobowych jest <b>{LEGAL_CONTROLLER}</b>. We wszystkich sprawach danych pisz na <b>{LEGAL_CONTACT}</b>.</p>

      <h2>2. Jakie dane i po co</h2>
      <div className="legal-page__scroll">
        <table>
          <thead>
            <tr><th>Dane</th><th>Cel</th><th>Podstawa (RODO)</th></tr>
          </thead>
          <tbody>
            <tr><td>E-mail, hasło (zapisane wyłącznie jako skrót), imię</td><td>Konto, logowanie, potwierdzenie e-maila, reset hasła</td><td>Wykonanie umowy (art. 6 ust. 1 lit. b)</td></tr>
            <tr><td>Avatar, stanowisko (opcjonalne)</td><td>Pokazanie Cię zespołowi</td><td>Wykonanie umowy</td></tr>
            <tr><td>Pobrania, zwroty, notatki, zgłoszenia usterek, zmiany układu</td><td>Prowadzenie magazynu i historii sprzętu studia</td><td>Wykonanie umowy</td></tr>
            <tr><td>Adres IP, dane techniczne przeglądarki, dzienniki logowań</td><td>Bezpieczeństwo, ochrona przed robotami (CAPTCHA), wykrywanie nadużyć</td><td>Prawnie uzasadniony interes (art. 6 ust. 1 lit. f)</td></tr>
          </tbody>
        </table>
      </div>
      <p>Podanie danych jest dobrowolne, ale bez e-maila, imienia i hasła nie założysz konta. Nie profilujemy i nie podejmujemy zautomatyzowanych decyzji.</p>

      <h2>3. Kto widzi Twoje dane</h2>
      <ul>
        <li><b>Twoje studio:</b> osoby z Twojego studia widzą Twoje imię, e-mail, avatar, stanowisko, pobrany sprzęt, notatki i historię. Inne studia nie widzą niczego.</li>
        <li><b>Dostawcy usług</b>, którzy przetwarzają dane w naszym imieniu:
          <ul>
            <li>Supabase — baza danych i logowanie (serwery w UE, Irlandia);</li>
            <li>Vercel — hosting aplikacji;</li>
            <li>Cloudflare — ochrona przed robotami (Turnstile); nie wykorzystuje danych do reklam;</li>
            <li>Google (Gmail) — wysyłka e-maili (potwierdzenie konta, reset hasła).</li>
          </ul>
        </li>
      </ul>

      <h2>4. Przekazywanie poza UE</h2>
      <p>Vercel, Cloudflare i Google mogą przetwarzać dane w USA. Odbywa się to na podstawie decyzji Komisji Europejskiej (EU-US Data Privacy Framework) lub standardowych klauzul umownych.</p>

      <h2>5. Jak długo</h2>
      <ul>
        <li>Dane konta — do czasu usunięcia konta albo zakończenia projektu.</li>
        <li>Po usunięciu konta usuwamy Twoje imię, e-mail, avatar, stanowisko i zaproszenia wysłane na Twój adres. W historii studia Twoje działania zostają jako <b>„Usunięty użytkownik”</b>.</li>
        <li><b>Teksty, które wpisałeś w historię studia</b> (notatki przy pobraniach, opisy usterek), zostają w historii studia.</li>
        <li>Jeśli byłeś jedyną osobą w studiu, usuwamy całe studio wraz z jego historią.</li>
        <li>Techniczne dzienniki dostawców (np. dziennik logowań Supabase) mogą zawierać Twój e-mail lub identyfikator przez okres określony przez dostawcę.</li>
      </ul>

      <h2>6. Twoje prawa</h2>
      <p>Masz prawo do dostępu do danych, ich sprostowania, usunięcia, ograniczenia przetwarzania, przenoszenia oraz sprzeciwu wobec przetwarzania opartego na uzasadnionym interesie. Konto usuniesz sam w aplikacji; w pozostałych sprawach napisz na adres z punktu 1. Masz też prawo wnieść skargę do <b>Prezesa Urzędu Ochrony Danych Osobowych</b> (ul. Stawki 2, 00-193 Warszawa).</p>

      <h2>7. Pamięć przeglądarki i pliki cookies</h2>
      <p>Zapisujemy w przeglądarce tylko to, co jest niezbędne do działania: sesję logowania i ewentualny link zaproszenia do studia. Mechanizm ochrony przed robotami (Cloudflare Turnstile) działa w ramach bezpieczeństwa usługi. Nie używamy analityki ani reklam, dlatego nie prosimy o zgodę na cookies.</p>

      <h2>8. Zmiany</h2>
      <p>O istotnych zmianach tej polityki poinformujemy e-mailem.</p>
    </>
  )
}
