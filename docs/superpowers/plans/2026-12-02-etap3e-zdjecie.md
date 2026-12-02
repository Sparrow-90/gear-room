# Etap 3e — profil i zdjęcie profilowe Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Każdy użytkownik może w ustawieniach profilu zmienić imię oraz wgrać, zmienić albo usunąć własne zdjęcie profilowe. Zdjęcie widzą tylko członkowie tej samej organizacji, a bez zdjęcia jest avatar z inicjałów.

**Architecture:**
- **Baza:** prywatny bucket Supabase Storage `avatars` z RLS na `storage.objects`:
  - każdy zapisuje i usuwa tylko w folderze `{auth.uid()}/`;
  - czytać może właściciel i członkowie jego organizacji.
- **Profil:** `profiles.avatar_path` i `display_name` zmieniane przez RPC (`security definer`), bo `authenticated` ma tylko SELECT.
- **Przeglądarka:** zdjęcie jest przycinane do kwadratu i zmniejszane do 256 px (WebP, a gdy przeglądarka go nie obsługuje, JPEG) przed wysłaniem.
- **Wyświetlanie:** klient pobiera podpisane adresy (signed URLs) zbiorczo przy wczytywaniu workspace. `Avatar` pokazuje zdjęcie albo inicjały.

**Tech Stack:** Supabase Storage + PostgreSQL (migracja, pgTAP), React 19 + TS, Zustand 5, supabase-js 2.x, Canvas API, Vitest + RTL, Playwright E2E.

**Spec:** `docs/superpowers/specs/2026-12-01-etap3-supabase-design.md` (Avatar → „Własne zdjęcie (3e)”; podetap 3e: ustawienia profilu — imię, zdjęcie).

## Global Constraints
- **Środowisko:** projekt w `gearroom/`, gałąź `feat/stage3e-avatar`. Supabase tylko przez `npm run db:start`, nigdy stop/start. Dev server 5173 działa. Nie przełączaj gałęzi i nie pushuj. Nowe migracje tylko jako nowe pliki.
- **Bucket `avatars`:**
  - tworzony migracją (`insert into storage.buckets … on conflict do nothing`), `public = false`;
  - `file_size_limit` 1 MB, `allowed_mime_types` `image/webp`, `image/jpeg`, `image/png`;
  - ścieżka obiektu `{user_id}/{uuid}.{webp|jpg}`; każde wgranie to nowy plik, a poprzedni jest usuwany.
- **RLS `storage.objects`** (tylko `bucket_id = 'avatars'`):
  - insert/update/delete: `(storage.foldername(name))[1] = auth.uid()::text`;
  - select: właściciel albo osoba, której `current_workspace_id()` równa się workspace właściciela folderu;
  - `anon` nie ma dostępu.
- **RPC** (`security definer`, `search_path=''`, revoke od public/anon, grant dla authenticated):
  - `set_avatar(p_path text) → {ok}`: `null` czyści; ścieżka musi zaczynać się od `{auth.uid()}/` i nie zawierać `..`, inaczej `INVALID_INPUT`;
  - `update_profile(p_display_name text) → {ok}`: trim, 1–60 znaków, inaczej `EMPTY_NAME` lub `INVALID_INPUT`.
- **Profil:** kolumna `profiles.avatar_path text null`.
- **Przetwarzanie w przeglądarce:**
  - wejście: JPG, PNG albo WebP do **10 MB**;
  - wycinek środkowy kwadratowy, skalowany do **256×256**;
  - eksport `image/webp` z jakością 0.85, a gdy `toBlob` zwróci inny typ, `image/jpeg` z jakością 0.85;
  - wynik musi mieć mniej niż 1 MB.
- **Teksty (dokładnie):**
  - przycisk otwierający: imię i avatar w górnym pasku stają się przyciskiem z `aria-label="Profil"`;
  - tytuł okna: `PROFIL`;
  - pole `Imię`, przycisk `Zapisz`;
  - sekcja `ZDJĘCIE` z przyciskami `Wgraj zdjęcie` (albo `Zmień zdjęcie`, gdy już jest) i `Usuń zdjęcie`;
  - podpowiedź `JPG, PNG lub WebP, do 10 MB. Zdjęcie zostanie przycięte do kwadratu.`;
  - błędy:
    - zły typ → `Wybierz plik JPG, PNG lub WebP.`
    - za duży → `Plik jest za duży (maks. 10 MB).`
    - nie da się odczytać obrazu → `Nie udało się odczytać zdjęcia.`
    - sieć → istniejący tekst NETWORK
    - EMPTY_NAME → `Podaj imię.`
  - sukcesy (`role="status"`): `Zapisano.`, `Zdjęcie zapisane.`, `Zdjęcie usunięte.`
- **Wyświetlanie:**
  - `User.avatarUrl?: string`, czyli podpisany URL ważny **1 h**, pobierany zbiorczo (`createSignedUrls`) w `loadWorkspace`;
  - `Avatar` renderuje `<img alt="" aria-hidden>` w tym samym kwadracie (`object-fit: cover`), a przy błędzie ładowania wraca do inicjałów;
  - zdjęcie widać wszędzie tam, gdzie dziś są inicjały: górny pasek, zespół, karta osoby, historia.
- **Tryb demo:** bez zmian, przycisk profilu jest nieaktywny, a zdjęć nie ma.

## Review Focus
1. **Inna organizacja:** Ania nie może pobrać (ani podpisać URL) zdjęcia Mateusza, wgrać do folderu Mateusza ani ustawić `avatar_path` na cudzą ścieżkę. Testy w Task 1 (pgTAP) i Task 4 (E2E przez supabase-js).
2. **Duże albo podłużne zdjęcie z telefonu** (np. 4000×3000): wynik 256×256 poniżej 1 MB, wycinek ze środka. Test w Task 3.
3. **Nieudane wgranie po usunięciu starego pliku:** kolejność to wgraj nowy → `set_avatar` → usuń stary, więc błąd w trakcie nie zostawia profilu bez zdjęcia. Test w Task 3.
4. **Wygasły podpisany URL** (karta otwarta ponad 1 h): `Avatar` wraca do inicjałów przy błędzie `img`, a odświeżenie danych daje nowy URL. Test w Task 2.
5. **Usunięty członek:** jego zdjęcie przestaje być dostępne dla byłego zespołu (RLS po aktualnym członkostwie). Test w Task 1.

---

### Task 1: Baza — bucket, RLS Storage, RPC profilu

**Files:**
- Create: `gearroom/supabase/migrations/20261202000009_avatars.sql`, `gearroom/supabase/tests/07_avatars.test.sql`

**Interfaces:**
- Produces: bucket `avatars`, kolumna `profiles.avatar_path`, `set_avatar(p_path)`, `update_profile(p_display_name)`, polityki `storage.objects`.

- [ ] **Step 1: Testy pgTAP:**
  - bucket istnieje i ma właściwe limity;
  - Mateusz może wstawić obiekt `{jego uid}/a.webp` (insert do `storage.objects` jako authenticated z `owner`), ale nie może wstawić `{uid Piotrka}/a.webp`;
  - Piotrek widzi obiekt Mateusza, a Ania nie (Review Focus 1);
  - po `remove_member` Piotrka (jako postgres) Piotrek go już nie widzi (Review Focus 5);
  - `set_avatar` z własną ścieżką daje ok, z cudzą `INVALID_INPUT`, z `..` `INVALID_INPUT`, a `null` czyści;
  - `update_profile`: `'  '` daje `EMPTY_NAME`, 61 znaków `INVALID_INPUT`, a „Mateusz W.” ok;
  - anon nie ma execute.
  
  Sprawdź, jak lokalny Supabase pozwala testować RLS na `storage.objects` w pgTAP (rola `authenticated` i claims jak w `_helpers.sql`).
- [ ] **Step 2:** `npx supabase db reset && npx supabase test db`. Oczekiwane: FAIL.
- [ ] **Step 3:** Migracja.
- [ ] **Step 4:** `npx supabase db reset && npx supabase test db`. Oczekiwane: PASS. Do tego `npm test`.
- [ ] **Step 5:** Commit `feat(db): avatars bucket with workspace-scoped storage RLS; profile RPCs`.

---

### Task 2: Dane i komponent Avatar ze zdjęciem

**Files:**
- Modify: `gearroom/src/domain/types.ts` (`User.avatarUrl?`), `gearroom/src/data/mapRows.ts`, `gearroom/src/data/loadWorkspace.ts` (members z `avatar_path` i zbiorcze `createSignedUrls(paths, 3600)`), `gearroom/src/ui/Avatar.tsx` (+ `.css`)
- Test: `mapRows.test.ts`, `loadWorkspace.test.ts`, `Avatar.test.tsx`

**Interfaces:**
- Produces: `User.avatarUrl`, `<Avatar id name size url? />` (z `url` renderuje img, przy `onError` wraca do inicjałów).

- [ ] **Step 1: Testy:**
  - podpisywanie URL tylko dla osób z `avatar_path`, jednym wywołaniem;
  - błąd podpisywania nie psuje wczytania (wtedy bez zdjęć);
  - `Avatar` z `url` renderuje `img` z `alt=""`, a `onError` przełącza na inicjały (Review Focus 4);
  - wszystkie miejsca użycia avatara przekazują `url`.
- [ ] **Step 2:** `npm test`. Oczekiwane: FAIL.
- [ ] **Step 3:** Implementacja.
- [ ] **Step 4:** `npm test && npm run build && npm run lint`. Oczekiwane: PASS.
- [ ] **Step 5:** Commit `feat(avatar): signed photo URLs with initials fallback`.

---

### Task 3: Okno profilu — imię i zdjęcie

**Files:**
- Create: `gearroom/src/ui/ProfileDialog.tsx` (+ `.css`), `gearroom/src/lib/imageSquare.ts`
- Modify: `gearroom/src/ui/TopBar.tsx` (przycisk `Profil`), `gearroom/src/store/useGearStore.ts` (akcje `updateProfile(name)`, `uploadAvatar(file)`, `removeAvatar()` z przeładowaniem workspace)
- Test: `imageSquare.test.ts`, `ProfileDialog.test.tsx`, testy store

**Interfaces:**
- Produces:
  - `squareImage(file: File, size = 256): Promise<{ ok: true; blob: Blob; type: 'image/webp' | 'image/jpeg' } | { ok: false; error: 'TYPE' | 'SIZE' | 'DECODE' }>` (walidacja typu i 10 MB, `createImageBitmap` albo `Image`, wycinek środkowy, `canvas.toBlob`);
  - akcje store w kolejności: upload nowego pliku → `set_avatar` → usunięcie starego; przy błędzie `set_avatar` nowy plik jest usuwany.

- [ ] **Step 1: Testy:**
  - `squareImage` (canvas i `createImageBitmap` mockowane):
    - zły typ daje `TYPE`, 11 MB daje `SIZE`;
    - 4000×3000 daje wycinek źródła `(500,0,3000,3000)` i cel 256×256 (Review Focus 2);
    - brak WebP w `toBlob` daje JPEG;
    - błąd dekodowania daje `DECODE`.
  - store `uploadAvatar`:
    - kolejność wywołań;
    - błąd `set_avatar` usuwa nowy plik i nie rusza starego (Review Focus 3);
    - sukces przeładowuje workspace.
  - `removeAvatar`: najpierw `set_avatar(null)`, potem usuwa plik.
  - `ProfileDialog`:
    - otwiera się z górnego paska (`Profil`), fokus na polu `Imię`;
    - `Zapisz` daje `Zapisano.`;
    - wybór pliku pokazuje podgląd i wysyła;
    - teksty błędów;
    - `Usuń zdjęcie` tylko, gdy zdjęcie jest;
    - Escape zamyka i oddaje fokus.
  - Tryb demo: przycisk profilu nieaktywny.
- [ ] **Step 2:** `npm test`. Oczekiwane: FAIL.
- [ ] **Step 3:** Implementacja. Okno na wzorcu `useModalDialog`.
- [ ] **Step 4:** `npm test && npm run build && npm run lint`. Oczekiwane: PASS.
- [ ] **Step 5:** Commit `feat(profile): profile dialog with name edit and square photo upload`.

---

### Task 4: E2E i dokumentacja

**Files:**
- Create: `gearroom/e2e/profile.e2e.mjs`, `gearroom/e2e/fixtures/portrait.png` (wygenerowany w skrypcie albo mały plik w repo, < 200 KB, prostokątny, np. 1200×800)
- Modify: `gearroom/package.json` (`e2e:profile`), `docs/PROGRESS.md`

- [ ] **Step 1:** Skrypt (wzorzec `team.e2e.mjs`, bez whitelisty błędów konsoli, sprawdzenie seeda). Scenariusze:
  1. **Mateusz:** `Profil` → zmiana imienia na „Mateusz W.” → `Zapisano.` → górny pasek pokazuje nowe imię. Na końcu przywraca „Mateusz”.
  2. **Mateusz wgrywa zdjęcie:**
     - górny pasek pokazuje `img` avatara;
     - naturalny rozmiar 256×256 (sprawdzone przez `naturalWidth`).
  3. **Piotrek** w `ZESPÓŁ` widzi zdjęcie Mateusza (`img` się ładuje).
  4. **Ania** przez supabase-js w Node:
     - `createSignedUrl` i `download` na ścieżce Mateusza dają błąd;
     - `upload` do folderu Mateusza daje błąd;
     - `rpc('set_avatar', {p_path: '<uid Mateusza>/x.webp'})` daje `INVALID_INPUT` (Review Focus 1).
  5. **Mateusz** `Usuń zdjęcie` → `Zdjęcie usunięte.` → inicjały wracają, a plik znika z bucketu (lista folderu pusta).
  6. **Telefon 375:** okno profilu bez poziomego przewijania.
- [ ] **Step 2:** `npx supabase db reset`, potem `npm run e2e:profile`. Oczekiwane: 6/6. Następnie `db reset` przed każdym z `e2e:team`, `e2e:data`, `e2e:auth` i `npx supabase test db`, wszystko PASS. Na końcu baza zresetowana.
- [ ] **Step 3:** Zrzuty: okno profilu i zespół ze zdjęciem (1440 i 375) w `/private/tmp/claude-502/-Users-mateusz-wrobel-Documents-GitHub-Sparrow-90-Gear-room/0d165406-74b5-4790-9c23-d178433c24c0/scratchpad/profile/`.
- [ ] **Step 4:** `docs/PROGRESS.md`, sekcja „Etap 3e — profil i zdjęcie”:
  - co działa;
  - prywatny bucket i RLS po organizacji;
  - limit 10 MB na wejściu, 256 px na wyjściu;
  - `npm run e2e:profile`.
  
  Następny krok: podsumowanie etapu 3 i przenosiny do chmury albo etap 4 (Realtime, QR) według decyzji użytkownika.
- [ ] **Step 5:** `npm test && npm run build && npm run lint`. Commit `test(profile): e2e for profile and avatar privacy; docs`.
