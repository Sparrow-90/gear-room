# Gotowe modele 3D dla Gear Room - przegląd źródeł

Data researchu: **2026-12-01**. Ceny i licencje z tej daty - sprawdzić ponownie przed zakupem.

**Uwaga metodologiczna.** Research przez wyszukiwarkę i pobieranie stron. Strony CGTrader i część Sketchfab nie dały się pobrać, więc ich dane (ceny, poligony) pochodzą z fragmentów wyników wyszukiwania i są oznaczone **(niepewne)**. Licencje na Poly Pizza zweryfikowano na stronach modeli. Liczby trójkątów Poly Pizza nie pokazuje na stronie modelu - trzeba sprawdzić po pobraniu GLB.

## TL;DR

- W darmowych bibliotekach CC0/CC-BY **nie znalazłem** modeli o realnym sprzęcie produkcyjnym (FX3, NTG, Zoom H6, V-mount, klatka). Są tylko prostsze, generyczne odpowiedniki.
- Darmowo realnie pokryjemy **ok. 4 z 8 kategorii** w formie generycznej (aparat, mikrofon, statyw, gimbal), reszta to płatne lub procedural.
- Największe ryzyko to **licencje płatne** (CGTrader/TurboSquid/Fab) a serwowanie pliku GLB do przeglądarki - plik jest wyciągalny przez DevTools.
- Rekomendacja: **ścieżka mieszana** - generyczne CC0/CC-BY jako baza, reszta nadal proceduralnie; ew. 2-3 zakupy.

## 1. Darmowe źródła - kandydaci per kategoria

### Poly Pizza (zweryfikowane strony modeli)

| # | Kategoria | Model | Autor | Licencja | URL | Styl / uwagi |
|---|---|---|---|---|---|---|
| 1 | Korpus aparatu | Camera | Gabriel Valdivia | CC-BY 3.0 | https://poly.pizza/m/eAoNPV5bfmK | low-poly, stylizowany; generyczny, nie mirrorless (niepewne czy kształt pasuje) |
| 1 | Korpus aparatu | Camera | Poly by Google | CC-BY 3.0 | https://poly.pizza/m/dp6b5ILj6At | typowy styl Google Poly; generyczny |
| 1 | Korpus aparatu | Leica M3 | Damon Lam | CC-BY 3.0 | https://poly.pizza/m/4mafzKwst8_ | rangefinder analogowy, marka Leica - raczej odpada (trademark) |
| 1 | Kamera wideo | Video Camera | dook | CC-BY 3.0 | https://poly.pizza/m/7IV9LlcdNB | low-poly, kształt kamery barkowej, nie FX3 |
| 2 | Obiektyw zoom | brak sensownego kandydata | - | - | - | na Poly Pizza nie znalazłem samodzielnego obiektywu; można wyciąć z modelu aparatu lub zrobić proceduralnie (cylindry) |
| 3 | Mikrofon shotgun | Mic | iPoly3D | **CC0** | https://poly.pizza/m/yqbacXdPsg | generyczny mikrofon, nie shotgun (niepewne - obejrzeć kształt) |
| 3 | Mikrofon | Microphone | Poly by Google | CC-BY 3.0 (typowo; nie sprawdzałem każdej strony) | https://poly.pizza/m/bD-LseANe2b | wokalowy, raczej nie shotgun |
| 4 | Światło LED/COB | Light Stand | Quaternius | **CC0** | https://poly.pizza/m/9L6lLUl9sD | lampa na statywie, bardzo low-poly, stylizowany; bliżej lampy ogrodowej niż panelu LED |
| 4 | Światło | Light Cube | Quaternius | **CC0** | https://poly.pizza/m/gJpALEpLcy | kostka światła, formaty FBX/GLTF; można użyć jako bazy panelu |
| 5 | Statyw | Tripod | Quaternius | **CC0** | https://poly.pizza/m/sVTKUSz3m2 | low-poly, stylizowany; bez głowicy fluid (głowicę dołożyć proceduralnie) |
| 5 | Statyw + kamera | Movie / film camera on tripod | Franziska Haaf | CC-BY 3.0 | https://poly.pizza/m/3-paG1j-iYS | retro kamera filmowa na statywie - stylowo za bardzo "vintage" |
| 6 | Bateria | brak | - | - | - | nie znalazłem V-mount/NP-F w żadnym darmowym źródle |
| 7 | Rejestrator audio | brak | - | - | - | nie znalazłem darmowego odpowiednika Zoom H5/H6 (Zoom H8 i H1 tylko płatne na CGTrader) |
| 8 | Gimbal | DJI RS3 Mini gimbal | MisterGoodDeal | CC-BY 3.0 | https://poly.pizza/m/Xdm7hAkghi | realny produkt DJI (marka); realistyczniejszy niż reszta; poligony do sprawdzenia |
| 8 | Klatka (cage) | brak | - | - | - | nie znalazłem darmowej |

### Sketchfab / itch.io / CGTrader free (część niezweryfikowana)

| Kategoria | Model | Autor | Licencja | URL | Uwagi |
|---|---|---|---|---|---|
| 1 | Set of four low-poly cameras (film, broadcast, video, drone) | nieustalony | CC-BY (wg wyników wyszukiwania, **niepewne**), ok. 5,8k trójkątów | https://sketchfab.com/3d-models/set-of-four-4-low-poly-cameras-275be0c563754a038c0a50f19785a8ea | styl low-poly, spójny pakiet 4 kamer; sprawdzić czy "downloadable" |
| 1 | Low poly VFX Sony camera | nieustalony | CGTrader Royalty Free (free) - niepewne | https://www.cgtrader.com/free-3d-models/electronics/video/low-poly-vfx-sony-camera-3d-model | marka Sony - ryzyko logo; formaty Blender/OBJ |
| 1,5 | Studio Camera Gear Pack (16 modeli stylizowanych: kamery, statywy) | PolyClem (itch.io) | **niepodana** na stronie wyniku | https://polyclem.itch.io/studiocameragearpack | .blend/.fbx/.obj; cena i licencja nieznane - sprawdzić ręcznie |
| 1 | Low Poly Rigged Security Camera | chafmere (itch.io) | CC0 | https://chafmere.itch.io/low-poly-security-camera | kamera przemysłowa - nie pasuje tematycznie |
| 4 | Hexagonal LED panel | nieustalony | CGTrader free - **niepewne** | https://www.cgtrader.com/free-3d-models/interior/bedroom/hexagonal-led-panel | panel dekoracyjny, nie film |
| 1 | Camera / Nikon Camera Low Poly free | nieustalony | CGTrader Royalty Free (no AI) | https://www.cgtrader.com/products/nikon-camera-low-poly-free | marka Nikon |

Pozostałe wskazane źródła: **Kenney** i **Quaternius** - świetny spójny styl, ale nie mają sprzętu foto/wideo (poza ogólnymi lampami/statywem wyżej). **Poly Haven** modeli sprzętu nie oferuje (nie znalazłem). **Free3D**, **BlendSwap**, **TurboSquid free** - w wynikach pojawiły się tylko modele high-poly lub z niejasną licencją (np. Free3D "Camera lens" - nie low-poly). Nie widzę tu nic godnego rekomendacji.

## 2. Źródła płatne

| Kategoria | Przykład | Cena (wg wyników, **niepewne**) | Uwagi |
|---|---|---|---|
| Aparat | Sony A7 IV (RenderHub) | ok. 29 USD | duża liczba poligonów; marka Sony |
| Aparat | Sony A5100 body low-poly (CGTrader) | ok. 56 USD | |
| Aparat | Sony FX3 (CGTrader, "cinema line") | cena nieustalona | |
| Mikrofon | Rode NTG4+ low-poly PBR (CGTrader) | ok. 20 USD | marka Rode - patrz sekcja ryzyk |
| Rejestrator | Zoom H8 (CGTrader) | ok. 35 USD, high-poly | brak H5/H6 |
| Światło | LED Light Panel (Superhive, 86 844 poli, zawiera GLB) | ok. 25 USD | za ciężki, wymaga decymacji |
| Statyw | OConnor 2560 fluid head tripod (TurboSquid) | cena nieustalona | **Editorial Uses Only** |
| Ogólnie | modele sprzętu 3D | typowo 5-60 USD sztuka | |

Typowe ceny po przeglądzie wyników: proste modele 5-20 USD, markowe/high-poly 20-60 USD. Bez gwarancji - to próbka.

### Co dozwala licencja w aplikacji SaaS

| Sklep | Licencja standardowa | Kluczowy problem |
|---|---|---|
| TurboSquid | Royalty Free; modele "Editorial Use Only" nie mogą być użyte komercyjnie ani zmodyfikowane tak, by usunąć markę; nie można ich uaktualnić do licencji komercyjnej | Modele z realną marką bywają editorial-only - **odpadają dla SaaS**. Wymagana licencja wprost od właściciela marki |
| CGTrader | Royalty Free: użycie dozwolone gdy model jest włączony w produkt i strona trzecia **nie może go pobrać samodzielnie** | Wg help center i streszczeń: wyciągalny plik GLB serwowany do przeglądarki to szara strefa. Brak potwierdzenia, że embedding w web-app jest OK - **zapytać supportu pisemnie** |
| Sketchfab Store | Standard vs Editorial; zakaz udostępniania assetu jako samodzielnego pliku do pobrania/wyodrębnienia; umowa nie omawia aplikacji webowych wprost | Ten sam problem: GLB dostępny w sieci. Editorial - zakaz użycia komercyjnego |
| Fab.com | Standard License; pytanie o web-app bez odpowiedzi na forum Epic | Nie zweryfikowałem treści EULA - przeczytać `fab.com/eula` |

**Wniosek:** w aplikacji webowej plik modelu zawsze trafia do przeglądarki użytkownika. Żadna płatna licencja, którą sprawdziłem, tego nie dopuszcza wprost. Dla płatnych modeli: uzyskać pisemne potwierdzenie sprzedawcy/platformy, lub kupić licencję "extended"/custom. Modele CC0 nie mają tego problemu.

## 3. Kosztorys (8 modeli, USD/EUR ok. 1:1, orientacyjnie)

| Ścieżka | Zakup | Czas pracy (cleanup, recolor, optymalizacja) | Uwagi |
|---|---|---|---|
| Tylko darmowe | 0 | 3-6 h na model (generyczne, brak 3-4 kategorii) -> kategorie brakujące nadal proceduralnie | Atrybucja CC-BY w aplikacji wymagana (Valdivia, Google, Haaf, MisterGoodDeal) |
| Mieszana | ok. 40-120 USD (2-4 zakupy: np. mikrofon, rejestrator, bateria/cage) | 2-4 h na model | Reszta CC0 + proceduralnie; potrzebna weryfikacja licencji sprzedawcy |
| Wszystko płatne | ok. 150-400 USD (8 x 20-50 USD, szacunek) | 2-5 h na model (decymacja, usunięcie logo, ujednolicenie skali) | Najwyższe ryzyko licencyjne i spójności stylu |

Ukryte koszty: usuwanie logo/napisów z tekstur (przy recolorze do płaskiego szarego i tak znika tekstura), decymacja/retopologia modeli high-poly, ujednolicenie skali i pivotów, przygotowanie pliku z atrybucją, konsultacja prawna przy płatnych licencjach.

## 4. Ryzyka

- **Znaki towarowe (Sony, Canon, Rode, Zoom, DJI, Leica).** Modele z realną marką mogą być editorial-only (TurboSquid wprost zakazuje użycia komercyjnego i usuwania IP). Nawet gdy model jest komercyjny, kształt + logo to ryzyko. Stylizowany szary kształt bez logo jest bezpieczniejszy - ale nadal może to być "trade dress"; do oceny prawnika.
- **CC-BY 3.0.** Wymaga atrybucji (autor, tytuł, link, licencja). W aplikacji: strona "Credits" / stopka. Poly Pizza nie podaje gotowego tekstu - trzeba go zbudować.
- **Spójność stylu.** Mieszanie autorów (Quaternius low-poly vs realistyczne modele) da niespójny wygląd - pomaga flat-grey recolor, ale proporcje i poziom detalu i tak się różnią.
- **Waga plików.** Modele realistyczne (np. 86k poli) trzeba decymować do < 5-10k trójkątów, usunąć tekstury (flat grey).
- **Pipeline glTF.** `gltfjsx` do komponentów R3F, `gltf-transform` (`optimize`, `draco`/`meshopt`, `dedup`, `prune`), merge materiałów do jednego flat-grey, instancing powtarzalnych modeli.
- **Licencja a przeglądarka.** Patrz sekcja 2 - plik GLB jest zawsze pobieralny z sieci.

## 5. Rekomendacja

1. **Nie kupować hurtem.** Płatne licencje z realną marką są ryzykowne dla SaaS, a darmowe CC0 nie pokrywają specyficznego sprzętu.
2. **Ścieżka mieszana:** statyw (Quaternius Tripod, CC0), światło (Quaternius Light Stand/Cube, CC0) i mikrofon (iPoly3D Mic, CC0) jako baza, resztę (aparat, obiektyw, bateria, rejestrator, cage) zostawić proceduralnie lub dla 1-2 pozycji kupić generyczny low-poly model **z pisemnym potwierdzeniem licencji na web-app**.
3. Unikać modeli editorial-only i realnych logo; preferować CC0 (brak obowiązku atrybucji).
4. Przed decyzją: ręcznie sprawdzić Sketchfab (filtr Downloadable + CC0/CC-BY, frazy "FX3", "NTG", "H6", "V-mount", "camera cage") oraz pobrać GLB z Poly Pizza i zmierzyć liczbę trójkątów.
