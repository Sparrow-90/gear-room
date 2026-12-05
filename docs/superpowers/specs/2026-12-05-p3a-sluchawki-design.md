# P3a: słuchawki (krótki projekt)

**Status:** zaakceptowany przez użytkownika 2026-12-05; zaimplementowany (gotowe), następny P3b.
**Gałąź:** `feat/p3-gear-furniture` (z `main`).
**Kontekst:** P3 podzielone na P3a słuchawki → P3b wieszak ścienny + statyw oświetleniowy (wisi na wieszaku, nie mieści się w żadnym obecnym slocie) → P3c tablica perforowana → P3d statyw foto/wideo na 2 sloty. Kolejność zatwierdzona przez użytkownika.

## Po co
Słuchawki są w magazynie osobnym rodzajem sprzętu, a dziś trafiają do „Akcesoriów”. Chodzi o własną grupę na LIŚCIE i rozpoznawalny model w scenie 3D.

## Zakres
- Nowa kategoria `headphones` z etykietą **„Słuchawki”**, w kolejności zaraz po „Mikroport” (`wireless`).
- Wszędzie, gdzie lista kategorii jest wyliczona na sztywno:
  - `src/domain/types.ts` (`Category`), `src/domain/categories.ts` (`CATEGORIES`);
  - `src/scene/layout.ts` (`MODEL_BOUNDS`), `src/scene/models/index.ts` (`MODELS`);
  - baza: ograniczenie `assets.category` oraz listy w `create_asset` / `update_asset` (`20261201000004_catalog_rpc.sql`). Nowa migracja usuwa i odtwarza ograniczenie, a funkcje odtwarza z rozszerzoną listą, zachowując resztę logiki i uprawnienia.
- **Model 3D**, rysowany w kodzie jak pozostałe (`src/scene/models/HeadphonesModel.tsx`, części z `parts.ts`):
  - studyjne słuchawki zamknięte, nauszne, w stylu Sony MDR-7506: pałąk, dwie muszle z poduszkami i zwinięty kabel;
  - leżą płasko na półce;
  - mieszczą się w najciaśniejszym slocie (szafa: 0,47 m szerokości, 0,42 m wysokości), z wymiarami w `MODEL_BOUNDS`;
  - kolory z istniejącej palety modeli.
- **Akcept wyglądu:** zrzuty z galerii modeli (`?gallery`) i ze sceny na półce. Wdrożenie dalszych kroków dopiero po „ok” użytkownika, tak jak przy modelach v2.

## Poza zakresem
Statyw oświetleniowy (P3b) i zmiany w meblach.

## Rozważone podejścia
1. **Nowa kategoria i model w kodzie (wybrane).** Spójne z obecnymi 9 kategoriami.
2. Plik GLB: odrzucony przez użytkownika przy modelach v2.
3. Słuchawki jako podtyp akcesoriów: brak własnej grupy i własnego modelu.

## Weryfikacja
- **Testy jednostkowe:** kategoria i jej kolejność, etykieta, `MODEL_BOUNDS` w granicach slotu, galeria nie zgłasza przekroczenia.
- **pgTAP:** `create_asset` i `update_asset` przyjmują `headphones`, a nieznana kategoria dalej daje błąd.
- **E2E:** admin dodaje słuchawki, a sprzęt pojawia się w grupie „Słuchawki” na LIŚCIE (scena: zrzuty zaakceptowane przez użytkownika).
- Komplet `npm test`, `npm run lint`, `npm run build`, `npm run db:test`, E2E na świeżej bazie.
