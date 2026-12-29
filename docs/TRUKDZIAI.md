# Grinčo trukdžiai

## Suvestinė

**2026-12-26:** įgyvendinta 14 iš [21 paskelbtos užduoties](ISSUKIS.md#žinučių-žurnalas),
#16 įgyvendinta iš dalies, 6 neįgyvendintos (#6, #7, #10, #19–21).

Patikrinta pagal [taisyklių registrą](../src/disruptions/index.ts) (`2b74d4a`), modulių
`activation.globes`, gaublių tikslus ir testus. Visi 15 registruotų trukdžių turi vienetų ir
[naršyklės testus](../tests/e2e/). Gaubliai lentelėje – įprastas žaidimas; meniu „Išbandyti“
paleidžia vieną taisyklę pirmame gaublyje. Panaši mechanika kitur nėra atlikta užduotis.

„Atlikta (plona)“ – veikia minimali versija, „gilinama“ – pagrindas veikia ir tobulinamas,
„atlikta“ ir „pagilinta“ – galutinė versija.
Lentelėje užduotys sutrumpintos, skyriuose po ja – originalai. Pavadinimai žaidime gali skirtis.

| #   | Data       | Pavadinimas                     | Originali užduotis                                                                                                                                           | Mūsų interpretacija                                                                                                                                                                                                                                                                | Kur žaidime                                                                                                      | Failai                                   | Commit                                                                                                                                                                                                                                                       | Būsena          |
| --- | ---------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------- |
| 1   | 2026-12-02 | Klampios pusnys                 | Sukurti zonas, kuriose veikėjas juda dvigubai lėčiau.                                                                                                        | Sniegas nusėdęs pusnimis, dažniausiai ant kelių; pusnyje elfas eina lygiai 0,5× greičiu                                                                                                                                                                                            | 2 ir 3 gaubliai; 4–6 pusnys nuo gaublio pradžios                                                                 | `src/disruptions/01-klampios-pusnys/`    | [`041fe30`](https://github.com/crastinator/christmas-project/commit/041fe30)                                                                                                                                                                                 | gilinama        |
| 2   | 2026-12-03 | Varvekliai                      | Veikėjui priartėjus, varveklis sudreba ir po sekundės nukrenta.                                                                                              | Po uolų iškyšomis kabo varvekliai; priėjus per 1,6 m varveklis dreba lygiai 1,0 s ir krenta; pataikęs apsvaigina 0,5 s ir atmeta                                                                                                                                                   | Nuo 4-ojo gaublio (Grinčo ola): po uolomis virš atbrailų ir po salės skliautu; 1-ajame – katalogas → „Išbandyti“ | `src/disruptions/02-varvekliai/`         | [`667160f`](https://github.com/crastinator/christmas-project/commit/667160f); salės skliautas – [`c8310ee`](https://github.com/crastinator/christmas-project/commit/c8310ee)                                                                                 | atlikta (plona) |
| 3   | 2026-12-04 | Anglių lietus                   | Anglis sudūžta ir kelias sekundes ekranas aptemsta.                                                                                                          | Grinčas kas 12–18 s per kupolą meta 1–3 anglis; ≤ 6 m nuo elfo sudužusi anglis pakelia dūmus ir ekranas lygiai 3 s aptemsta (iki 35 % matomumo, niekada juodai)                                                                                                                    | 3-iasis gaublys; pirmas sviedinys po 6 s, šalia elfo                                                             | `src/disruptions/03-angliu-lietus/`      | [`69ad4c7`](https://github.com/crastinator/christmas-project/commit/69ad4c7)                                                                                                                                                                                 | atlikta (plona) |
| 4   | 2026-12-05 | Apversti ženklai                | Veikėjui palietus apverstą ženklą, valdymas kelioms sekundėms susikeičia: kairė tampa dešine, o dešinė – kaire.                                              | Grinčas gaublyje pastatė 3 kelio rodykles aukštyn kojomis; užlipus ant ženklo ekrano kairė ir dešinė susikeičia lygiai 5 s (aukštyn / žemyn nesikeičia), po to ženklai 3 s nebeveikia                                                                                              | 3-iasis gaublys; ženklai dažniausiai ant kelių, ≥ 4 m nuo pradžios                                               | `src/disruptions/04-apversti-zenklai/`   | [`d6b95dd`](https://github.com/crastinator/christmas-project/commit/d6b95dd)                                                                                                                                                                                 | atlikta (plona) |
| 5   | 2026-12-06 | Trys rakto dalys                | Vartai atsidaro tik surinkus visas tris dalis.                                                                                                               | Vartai užstoja kelią į užduoties vietą; surinkus tris dalis juos reikia atrakinti vietoje.                                                                                                                                                                                         | Nuo 3-iojo gaublio; oloje – salės žiotyse; 1-ajame – „Išbandyti“.                                                | `src/disruptions/05-rakto-dalys/`        | [`7ed26df`](https://github.com/crastinator/christmas-project/commit/7ed26df); atrakinimas – [`19cf484`](https://github.com/crastinator/christmas-project/commit/19cf484), ola – [`ca44901`](https://github.com/crastinator/christmas-project/commit/ca44901) | atlikta (plona) |
| 6   | 2026-12-07 | Žali pėdsakai                   | Tik žali pėdsakai saugūs, kitur ledas lūžta.                                                                                                                 | –                                                                                                                                                                                                                                                                                  | –                                                                                                                | –                                        | –                                                                                                                                                                                                                                                            | neįgyvendinta   |
| 7   | 2026-12-08 | Netikra šukė                    | Netikra šukė virsta anglimi, pasirodo raštelis.                                                                                                              | –                                                                                                                                                                                                                                                                                  | –                                                                                                                | –                                        | –                                                                                                                                                                                                                                                            | neįgyvendinta   |
| 8   | 2026-12-09 | Pūga                            | Pūgos metu ant kelio atsiranda sniego kauburiai, kuriuos reikia peršokti.                                                                                    | Kas 22–32 s Grinčas sukelia 14 s pūgą (snaigės, ekranas šiek tiek aptemsta); per ją ant kelių išauga 3 kauburiai, kurie stabdo kaip kliūtis; priėjus – „Peršokti“ (0,5 s šuolis į kitą pusę); po 30 s kauburys nugrimzta                                                           | 2 ir 4 gaubliai; 1-ajame – katalogas → „Išbandyti“                                                               | `src/disruptions/08-puga/`               | [`f76bb41`](https://github.com/crastinator/christmas-project/commit/f76bb41)                                                                                                                                                                                 | atlikta (plona) |
| 9   | 2026-12-10 | Žalias rūkas                    | Jei veikėjas patenka į rūką, jis teleportuojamas į žaidimo pradžią.                                                                                          | Grinčas išleidžia du žalio rūko debesis (1,6 m spindulio), kurie 0,7 m/s slenka per gaublį ir niekada nepriartėja prie pradžios; nuo 6-os sekundės užėjus į debesį elfas tą pačią akimirką atsiduria pradžioje                                                                     | Nuo 4-ojo gaublio (Grinčo ola); 1-ajame – katalogas → „Išbandyti“                                                | `src/disruptions/09-zalias-rukas/`       | [`e52309a`](https://github.com/crastinator/christmas-project/commit/e52309a)                                                                                                                                                                                 | atlikta (plona) |
| 10  | 2026-12-11 | Šviesos bijantys šikšnosparniai | Šikšnosparnius išbaido tik laikinai degantis žibintas.                                                                                                       | –                                                                                                                                                                                                                                                                                  | –                                                                                                                | –                                        | –                                                                                                                                                                                                                                                            | neįgyvendinta   |
| 11  | 2026-12-12 | Ledo kerai                      | Veikėjui praeinant, eglės sustingsta į ledą ir paleidžia aštrias ledo adatas.                                                                                | Šešios eglės prie takų užkerėtos (šerkšnas ant šakų kraštų); priėjus per 2,2 m eglė 0,6 s dreba ir nuo apačios virsta ledu, tada paleidžia 8 adatų žiedą (viena – tiesiai į elfą, 7 m/s, iki 4,5 m); pataikiusi adata 1 s prišaldo ir atstumia; eglė 8 s ilsisi                    | 1-asis gaublys (Eglių miškas)                                                                                    | `src/disruptions/11-ledo-kerai/`         | [`0ad6dd1`](https://github.com/crastinator/christmas-project/commit/0ad6dd1); pagilinta – [`3086eef`](https://github.com/crastinator/christmas-project/commit/3086eef)                                                                                       | atlikta         |
| 12  | 2026-12-13 | Sniego seniai sargai            | Sniego senis užtveria kelią ir užduoda klausimą apie Kalėdas; teisingai – pasitraukia, neteisingai – veikėjas grąžinamas į pradžią.                          | Du sniego seniai stovi ant būtinų vietų (ežeruose – ant žvaigždės taškų); „Kalbinti“ atveria klausimą su 3 atsakymais (klavišai 1–3, pelė, bakstelėjimas), pasaulis laukia; teisingai – sargas pasitraukia, neteisingai – elfas grįžta į pradžią ir kitą kartą gauna kitą klausimą | 2-asis gaublys (Užšalę ežerai)                                                                                   | `src/disruptions/12-sniego-seniai/`      | [`59d11e3`](https://github.com/crastinator/christmas-project/commit/59d11e3)                                                                                                                                                                                 | atlikta (plona) |
| 13  | 2026-12-14 | Pikti pingvinai                 | Pingvinai puola veikėją, kol šis neatiduoda jiems dovanos – dalies surinktų taškų.                                                                           | Surinkus 10 džiaugsmo taškų, purtymui pasibaigus, iš sniego išlenda trys pingvinai; iš arti kerta snapu (−1 gyvybė), ant ledo šauna ant pilvo tiesia linija ir parverčia; „Dovanoti“ atiduoda ketvirtadalį taškų, puolimas baigiasi ir jie tampa draugais                          | 2-asis gaublys (Užšalę ežerai)                                                                                   | `src/disruptions/13-pikti-pingvinai/`    | –                                                                                                                                                                                                                                                            | atlikta         |
| 14  | 2026-12-15 | Grinčo juokas                   | Iš dangaus krenta didelės raidės „CHA CHA CHA“ – kliūtys, nuo kurių reikia išsisukti.                                                                        | Grinčas kvatoja pirmą kartą po 6 s, paskui kas 16–22 s: trys žodžiai „CHA“ kas 0,6 s krenta ant elfo (šešėlis, 1,2 s kritimas); užkritusi raidė 0,5 s sustabdo ir atstumia, kitos 10 s stovi kaip kliūtys                                                                          | 4-asis gaublys (Grinčo ola)                                                                                      | `src/disruptions/14-grinco-juokas/`      | [`75b052f`](https://github.com/crastinator/christmas-project/commit/75b052f)                                                                                                                                                                                 | atlikta (plona) |
| 15  | 2026-12-16 | Užburtos eglės                  | Eglių lemputės sumirksi tvarka, veikėjas jas paliečia ta pačia seka; seka ilgėja viena egle, suklydus – iš naujo.                                            | Namelį už miško užstoja užkerėtos šakos su spyna; proskynoje keturios eglės su simboliais parodo seką (1 s kiekviena), „Paliesti“ ta pačia tvarka; 2 → 3 → 4 eglės, kiekvienas ratas uždega spynos kristalą; suklydus – nuo 2, ta pati tvarka                                      | 1-asis gaublys (Eglių miškas)                                                                                    | `src/disruptions/15-uzburtos-egles/`     | [`c781352`](https://github.com/crastinator/christmas-project/commit/c781352); pagilinta – [`2b74d4a`](https://github.com/crastinator/christmas-project/commit/2b74d4a)                                                                                       | atlikta         |
| 16  | 2026-12-17 | Sugadintos dovanos              | Dovaną reikia nunešti iki lygio pabaigos; kas kelias sekundes ji sunkėja ir veikėjas juda vis sunkiau.                                                       | Elfas pradeda su Grinčo dovana rankose; kas 4 s nešama ji sunkėja (−8 % greičio, iki 35 %); „Padėti“ – svoris lieka; „Įteikti“ prie rogių toli nuo pradžios (3-iajame – už sutaisyto tilto) nuima prakeiksmą; pristatyti nebūtina                                                  | 3-iasis gaublys (Ledo tiltai)                                                                                    | `src/disruptions/16-sugadintos-dovanos/` | [`9fc7a22`](https://github.com/crastinator/christmas-project/commit/9fc7a22)                                                                                                                                                                                 | iš dalies       |
| 17  | 2026-12-18 | Lavina                          | Su sniegu nuo kalno rieda dideli eglutės žaisliukai; jie atšoka nuo kliūčių į šalis, pataikęs į veikėją sudūžta ir atima vieną gyvybę.                       | Elfas turi 3 gyvybes (širdelės). Kas 15–20 s šlaitas virš elfo (8–14 m aukštyn keliu) 1,5 s dunda ir ima riedėti 6 žaisliukai; jie rieda keliu žemyn, atšoka nuo sienų, skardžių ir kliūčių; pataikęs sudūžta ir atima 1 gyvybę; netekus visų – atgal į pradžią                    | 4-asis gaublys (Grinčo ola)                                                                                      | `src/disruptions/17-lavina/`             | [`975c958`](https://github.com/crastinator/christmas-project/commit/975c958)                                                                                                                                                                                 | atlikta (plona) |
| 18  | 2026-12-19 | Grinčo šuo                      | Šuo eina veikėjo pėdsakais; kuo ilgiau veikėjas stovi, tuo arčiau prieina; priėjęs pagriebia batą ir nubėga; be bato veikėjas eina lėčiau, kol jo neatgauna. | Po 20 s šuo uodžia elfo pėdsakus 1,5 m/s; elfui stovint 3 s, perspėjęs pagriebia batą ir nubėga 5–7 plyteles; be bato elfas eina 80 % greičiu; priėjus prie šuns ar bato batas grįžta pats, o šuo 90 s žaidžia šalia ir nesiveja                                                   | 1-asis gaublys (Eglių miškas)                                                                                    | `src/disruptions/18-grinco-suo/`         | [`b3d1c9c`](https://github.com/crastinator/christmas-project/commit/b3d1c9c); pagilinta – [`0ed6254`](https://github.com/crastinator/christmas-project/commit/0ed6254)                                                                                       | pagilinta       |
| 19  | 2026-12-20 | Užburtas laikrodis              | Laikas bėga dvigubai greičiau, laikrodyje paslėpta nuotrauka.                                                                                                | –                                                                                                                                                                                                                                                                                  | –                                                                                                                | –                                        | –                                                                                                                                                                                                                                                            | neįgyvendinta   |
| 20  | 2026-12-21 | Pavogta šukė                    | Šešėlis pagrobia šukę, pasivijus paaiškėja, kad tai elfas.                                                                                                   | –                                                                                                                                                                                                                                                                                  | –                                                                                                                | –                                        | –                                                                                                                                                                                                                                                            | neįgyvendinta   |
| 21  | 2026-12-22 | Grinčo olos finalas             | Kovą dėl dvyliktos šukės užbaigia nuotrauka, atsiveria laiško dėžutė.                                                                                        | –                                                                                                                                                                                                                                                                                  | –                                                                                                                | –                                        | –                                                                                                                                                                                                                                                            | neįgyvendinta   |

---

## Šablonas (kopijuoti kiekvienam naujam trukdžiui)

```markdown
## #NN – <Pavadinimas>

- **Data:** YYYY-MM-DD
- **Originali užduotis:** > <tikslus Grinčo įrašo tekstas>
- **Ką reikia padaryti pažodžiui:** <vienas sakinys>
- **Mūsų interpretacija:** <kaip tai susiję su sniego gaubliu, purtymu ir Grinču>
- **Kur žaidime:** <kuriuose gaubliuose, kaip jį pamatyti, kaip išbandyti iš katalogo>
- **Kaip įveikti / atsvara:** <palaiminimas ar veiksmas, jei yra>
- **Priėmimo kriterijus (testas):** <tikslūs skaičiai, kuriuos tikrina testas>
- **Failai:** `src/disruptions/NN-.../`, ...
- **Commit:** <hash ir nuoroda>
- **Būsena:** neįgyvendinta / daroma / iš dalies / atlikta (plona) / atlikta / gilinama
- **Gilinti vėliau:** <idėjos, kurios netilpo į laiko ribą>
```

---

## #1 – Klampios pusnys

- **Data:** 2026-12-02
- **Originali užduotis:**
  > 1 Grinčo trukdis: Klampios pusnys. Grinčas supustė sniegą ant kelių. Užduotis: sukurti zonas, kuriose veikėjas juda dvigubai lėčiau.
- **Ką reikia padaryti pažodžiui:** zonos, kuriose veikėjo greitis yra lygiai perpus mažesnis.
- **Mūsų interpretacija:** Grinčui papurčius gaublį, sniegas nusėdo netolygiai ir suformavo
  **pusnis**, dažniausiai ant kelių ir takų (70 % ant kelio plytelių, 30 % bet kur, kur galima
  vaikščioti). Kiekviename gaublyje, kuriame prakeiksmas aktyvus, jau nuo pradžios yra 4–6 pusnys.
- **Taisyklės:**
  - Pusnyje elfas juda **lygiai 0,5×** tuo greičiu, kokiu judėtų už jos (net su greičio
    palaiminimais).
  - Įeinant ir išeinant greitis pasikeičia sklandžiai per 0,15 s (9 simuliacijos žingsnius), bet pusnies viduje
    yra lygiai 0,5×.
  - Persidengiančios pusnys **nesisumuoja** (imamas mažiausias koeficientas, t. y. vis tiek 0,5×).
  - Pusnys niekada neuždengia pradžios taško ir užduočių tikslų, todėl negali užblokuoti žaidimo.
- **Kur žaidime:** 2 ir 3 gaubliai (miške jo vietą užėmė #18 Grinčo šuo); katalogas →
  „Išbandyti“ – ir 1-ajame. Vaizdas: iškilusi sniego krūva su blizgesiu, pėdsakai,
  lėtesnė eisena, sniego pūstelėjimas įėjus; HUD rodo „Klampu! ×0,5“.
- **Kaip įveikti / atsvara:** palaiminimas **Sniego kastuvas** – veiksmu (F) nukasa pusnis 2 m
  spinduliu, 8 s pertrauka.
- **Priėmimo kriterijus (testas):** elfo greitis pusnyje po 9 žingsnių = lygiai 0,5 × greičio už
  pusnies; dviejose persidengusiose pusnyse – taip pat 0,5×; su +50 % greičio palaiminimu –
  0,5 × padidinto greičio; išėjus – 1×; išjungus taisyklę neliko nė vienos pusnies ir
  modifikatoriaus; 200 sėklų – pusnys niekada ant pradžios ar tikslo plytelių.
- **Kas padaryta (2026-12-02, plona versija):** gaublio pradžioje atsiranda 4–6 pusnys (≈70 %
  ant kelių), niekada ant pradžios taško, prie namelių durų ar po eglute/nameliais. Pusnyje elfas
  juda lygiai 0,5× (sklandus perėjimas per 9 žingsnius), persidengusios pusnys nesisumuoja, HUD
  rodo „Klampu! ×0,5“, prakeiksmas matomas Grinčo prakeiksmų sąraše. Pusnys atrodo kaip
  gumbuotos sniego krūvos.
- **Pagilinta (2026-12-02, vaizdas):** einant per pusnį elfas palieka pėdsakus (kas 0,4 m,
  kairė–dešinė pakaitomis, ant pusnies paviršiaus), jie per 8 s užpustomi ir išnyksta; įėjus į
  pusnį pakyla sniego pūstelėjimas. (Kad elfas atrodo įklimpęs, o eisena lėtesnė, buvo jau
  plonoje versijoje: elfas piešiamas žemės lygyje po krūva, o eisenos tempas `gameView.ts`
  priklauso nuo greičio.) Viskas – vienas instancijų tinklas pėdsakams ir vienas dalelėms (+2
  piešimo komandos); išjungus taisyklę tinklai, geometrijos ir medžiagos atlaisvinami.
- **Dar liko:** naujos pusnys po kiekvieno purtymo (kai bus purtymo sistema, planas – 12-07),
  Sniego kastuvo palaiminimas (reikia veiksmų įvesties ir palaiminimų), katalogas su
  „Išbandyti“ (12-08), pusnių blizgesys.
- **Failai:** `src/disruptions/01-klampios-pusnys/index.ts`, `logic.ts`, `view.ts`,
  `klampios-pusnys.test.ts`; `tests/e2e/trukdis-01.spec.ts`; eilutės `src/i18n/lt.ts`.
- **Commit:** [`041fe30`](https://github.com/crastinator/christmas-project/commit/041fe30) (2026-12-02,
  plona versija); [`9bb372a`](https://github.com/crastinator/christmas-project/commit/9bb372a)
  (2026-12-02, pėdsakai ir pūstelėjimas, PR #4)
- **Būsena:** gilinama
- **Gilinti vėliau:** pusnies gylis iš sniego lauko (gilesnė = didesnė, bet greitis vis tiek 0,5×);
  NPC ir rogės taip pat lėtėja; pusnys tirpsta prie laužo.

## #2 – Varvekliai

- **Data:** 2026-12-03
- **Originali užduotis:**
  > 2 Grinčo trukdis: Varvekliai. Grinčas apkalė uolas aštriais varvekliais. Užduotis: veikėjui priartėjus, varveklis sudreba ir po sekundės nukrenta.
- **Ką reikia padaryti pažodžiui:** kai veikėjas priartėja, varveklis sudreba, o lygiai po 1 s
  nukrenta.
- **Mūsų interpretacija:** gaublio pakraščiuose stovi apsnigtos uolos; Grinčas po jų iškyšomis
  pakabino ledo varveklių kekes (2–3 prie uolos). Priėjus varveklis sudreba, o ant žemės atsiranda
  tamsus smūgio vietos žiedas, kuris auga. Po sekundės varveklis krenta ir sudūžta į ledo šukes.
- **Taisyklės:**
  - Priartėjimas – elfas **≤ 1,6 m** (horizontaliai) nuo varveklio kritimo vietos. Tai `circle`
    zona su žyme `icicle`, todėl priartėjimo trigeris – įprasta zona, ne naujas kabliukas.
    Elfas turi būti ir **≤ 0,6 m** aukščiu nuo žemės, į kurią varveklis krenta (`HEIGHT_REACH`):
    ant kalno kita vija būna arti žemėlapyje, bet ne varveklio kelyje.
  - Drebėjimas trunka **lygiai 60 žingsnių (1,0 s)**, tada varveklis krenta 12 žingsnių (0,2 s).
  - Suveikia **vieną kartą**: nuėjus toliau drebėjimas nesustoja, sudužęs varveklis nebesuveikia,
    kol po 20 s neataugs.
  - Jei nukritęs varveklis pataiko (elfas ≤ 0,7 m nuo kritimo vietos) – elfas **0,5 s apsvaigsta**
    (greitis 0, `final` daugiklis) ir yra atmetamas 6 m/s stumtelėjimu nuo smūgio vietos
    (`ctx.knockback`). Niekada nemirtina, HUD rodo „Bum! Varveklis“. Šokančio elfo neliečia.
  - Visada įveikiama: nuo pirmo drebėjimo iki smūgio lieka 1,2 s, o išeiti reikia mažiau nei 1 m
    (net pusnyje tai užtrunka ~0,5 s). Uolos stovi ne ant kelių ir toliau nuo durų, todėl joks
    tikslas ar kelias neužstoja.
- **Kur žaidime:** 4-asis gaublys (Grinčo ola). Atskirai – meniu „Grinčo trukdžiai“ →
  „Išbandyti“ arba `?debug=1&curse=trukdis-02`. Prieik prie uolos.
- **Kaip įveikti / atsvara:** pastebėk drebantį varveklį ir smūgio žiedą – pasitrauk.
- **Priėmimo kriterijus (testas):** 1,59 m – zona suveikia, 1,61 m – ne; būsena `trembling`
  59 žingsnius po suveikimo, 60-ame – `falling`; nuėjus toliau vis tiek nukrenta, sudužęs
  nebesuveikia 1200 žingsnių; pataikius greitis lygiai 0 30 žingsnių, elfas atmestas > 0,4 m;
  išėjus iš karto – nepataiko; su #1 pusnyje greitis vis tiek lygiai 0,5×; išjungus – jokių zonų,
  modifikatorių ir žingsnio kabliukų, greitis 4.
- **Kas padaryta (plona versija):** uolos gaublyje (`WorldData.rocks`), varvekliai po jų
  iškyšomis, drebėjimas, smūgio žiedas, kritimas, ledo šukės, apsvaigimas ir stumtelėjimas, HUD
  užrašas, prakeiksmo kortelė.
- **Failai:** `src/disruptions/02-varvekliai/index.ts`, `logic.ts`, `view.ts`,
  `varvekliai.test.ts`; `tests/e2e/trukdis-02.spec.ts`; eilutės `src/i18n/lt.ts`; uolos –
  `src/world/flatWorld.ts`, stumtelėjimas – `src/sim/simulation.ts`.
- **Commit:** [`667160f`](https://github.com/crastinator/christmas-project/commit/667160f) (2026-12-04, plona versija; uolos – `a5c4d4c`, stumtelėjimas – `8423635`)
- **Būsena:** atlikta (plona)
- **Pagilinta (12-04):** perkelta į Grinčo olą (nuo 4-ojo gaublio); katalogo mygtukas
  „Išbandyti“ ir `?curse=` derinimo parametras; testai – vienetų (neaktyvus 1–3 gaubliuose,
  aktyvus 4-ajame) ir e2e (katalogo mygtukas, parametras).
- **Grinčo ola (12-12):** varvekliai kabo po uolų lūpomis virš atbrailų (ne ant kelio į olą) ir po
  salės skliautu (ne virš stalo, eglutės, koridoriaus ir įėjimo); dreba ir pataiko tik elfui jų
  žemės aukštyje.
- **Gilinti vėliau:** purtymas (12-07) sudrebina visus kabančius varveklius vienu metu; ledo
  skambesys drebant ir dūžtant (kai bus žaidimo garsas); varvekliai ant tikrų terasų skardžių
  (generatorius); daugiau varveklių didesniuose gaubliuose; pataikius iškrenta nešama dovana.

## #3 – Anglių lietus

- **Data:** 2026-12-04
- **Originali užduotis:**
  > 3 Grinčo trukdis: Anglių lietus. Grinčas mėto anglis, kurios kelia juodus dūmus. Užduotis: anglis sudūžta ir kelias sekundes ekranas aptemsta.
- **Ką reikia padaryti pažodžiui:** anglis nukrenta ir sudūžta, po to kelias sekundes ekranas
  tamsesnis.
- **Mūsų interpretacija:** Grinčas iš už stiklo kupolo svaido rusenančias anglis į gaublį. Kiekviena
  anglis skrenda lanku 1,5 s, o ant žemės matosi augantis tamsus nusileidimo šešėlis. Atsitrenkusi
  ji sudūžta į juodas skeveldras ir pakelia juodų dūmų debesį. Jei tai įvyko netoli elfo, dūmai
  užtemdo vaizdą.
- **Taisyklės:**
  - Pirmas sviedinys – po 6 s, toliau kas 12–18 s (sėklinis RNG); sviedinyje 1–3 anglys kas 20
    žingsnių. Pirmoji kiekvieno sviedinio anglis taikoma 1,5–4 m nuo elfo, kitos – bet kur ant
    sniego (ne į namelius, uolas ar eglę).
  - Ekranas aptemsta **tik jei anglis sudūžo ≤ 6 m nuo elfo** (tada ji ekrane). Toliau sudužusi
    anglis tik dūmija – taip sąžiningiau.
  - Aptemimas trunka **lygiai 180 žingsnių (3,0 s)**: 0,25 s greitai užtemsta, iki 1,5 s pilnai
    tamsu, tada lėtai šviesėja. Pilnas aptemimas – `view.visibility` × 0,35.
  - Kelios anglys **nesisumuoja**: nauja anglis tamsos laikrodį grąžina į pilną tamsą (arba
    tęsia užtemimą), bet niekada daugiau nei pilna ir niekada staiga šviesiau.
  - Ekranas niekada visai nejuoduoja: stat'as ≥ 0,35, o pateikimas dar riboja 0,25. HUD ir lietimo
    valdikliai virš tamsos sluoksnio; HUD rodo „Anglių dūmai!“.
- **Kur žaidime:** 3-iasis gaublys (1-ajame jo vietą užėmė #15 Užburtos eglės, 2-ajame – #12
  sniego seniai, 4-ajame – #14 Grinčo juokas). Pastovėk ~8 s – pirmoji anglis nukris šalia.
- **Kaip įveikti / atsvara:** pamatęs nusileidimo šešėlį – nubėk toliau nei 6 m.
- **Priėmimo kriterijus (testas):** aptemimas tiksliai 180 žingsnių; 6,01 m – neaptemsta, 6 m –
  aptemsta; antras smūgis pilnoje tamsoje → dar 166 žingsniai, lygis ≤ 1 ir niekada nekrenta;
  90 s žaidimo – mažiausias matomumas lygiai 0,35, ekrano tamsa < 1; pirmas sviedinys 6 s ir
  pirmoji anglis 1,5–4 m nuo elfo; deterministiška; išjungus – matomumas 1, jokių modifikatorių ir
  žingsnio kabliukų. E2e: tamsos sluoksnis ir užrašas kompiuteryje ir telefone, lazdelė veikia ir
  tamsoje.
- **Kas padaryta (plona versija):** sviediniai, skrydis lanku, nusileidimo šešėlis, skeveldros,
  dūmų debesis, aptemimas per naują bendrą stat'ą `view.visibility`, HUD užrašas, kortelė.
  Telefone HUD užrašai perkelti po viso ekrano mygtuku, kad neužliptų ant prakeiksmų sąrašo.
- **Failai:** `src/disruptions/03-angliu-lietus/index.ts`, `logic.ts`, `view.ts`,
  `angliu-lietus.test.ts`; `tests/e2e/trukdis-03.spec.ts`, `tests/e2e/mobile.spec.ts`; eilutės
  `src/i18n/lt.ts`; tamsos sluoksnis – `src/render/screenDim.ts`, `src/render/gameView.ts`.
- **Commit:** [`69ad4c7`](https://github.com/crastinator/christmas-project/commit/69ad4c7) (2026-12-04, plona versija; matomumo stat'as – `f62e9dd`)
- **Būsena:** atlikta (plona)
- **Gilinti vėliau:** purtymo įvykis „Anglių kruša“ (ShakeDirector, 12-07); matomas Grinčas už
  stiklo; dūžio ir šnypštimo garsas; anglys lieka ant sniego ir jas galima surinkti (anglis
  neklaužadoms!); vėjas nupučia dūmus.

## #4 – Apversti ženklai

- **Data:** 2026-12-05
- **Originali užduotis:**
  > 4 Grinčo trukdis: Apversti ženklai. Grinčas apsuko kelio rodykles į priešingą pusę. Užduotis: veikėjui palietus apverstą ženklą, valdymas kelioms sekundėms susikeičia: kairė tampa dešine, o dešinė – kaire.
- **Ką reikia padaryti pažodžiui:** palietus ženklą kelias sekundes kairė ir dešinė susikeičia.
- **Mūsų interpretacija:** Grinčas gaublyje apvertė kelio rodykles – ant medinių stulpelių kabo
  lentelės su raudona rodykle aukštyn kojomis. Užlipus ant ženklo lentelė apsisuka, mirksi raudonai,
  o elfas penkias sekundes eina į priešingą pusę, nei liepiama.
- **Taisyklės:**
  - 3 ženklai gaublyje (sėklinis RNG), dažniausiai ant kelių; niekada ant saugomų langelių ar šalia
    jų, ant kliūčių ir arčiau nei 4 m nuo pradžios; vienas nuo kito – bent per 3 langelius.
  - Sukeičiama **ekrano** kairė ir dešinė pagal dabartinį kameros kampą (įvesties kadras neša
    `camAzimuth`, `mirrorScreenX()`); aukštyn / žemyn lieka. Veikia ir klaviatūrai, ir lazdelei.
  - Trukmė – **lygiai 300 žingsnių (5,0 s)**. Ženklą suveikdina tik užlipimas, ne stovėjimas ant jo.
  - Efektai **nesisumuoja**: užlipus ant ženklo, kol valdymas sukeistas, laikas vėl tampa pilnos 5 s.
  - Pasibaigus – ženklai 3 s neveikia, kad elfas neįstrigtų sukeistas.
- **Kur žaidime:** 3-iasis gaublys (oloje jo vietą užėmė #17 Lavina, ežeruose – #13 Pikti
  pingvinai: ant ledo valdymas ir taip slysta); katalogas → „Išbandyti“ – ir
  1-ajame. HUD rodo „Kairė ↔ dešinė! N s“.
- **Kaip įveikti / atsvara:** apeiti ženklus arba 5 s spausti priešingą pusę.
- **Priėmimo kriterijus (testas):** lygiai 300 sukeistų žingsnių; stovint ant ženklo laikas
  nesipildo, užlipus vėl – lygiai 300; 3 s pertrauka; visiems 4 kameros kampams dešinė → kairė, o
  po 5 s – vėl dešinė; aukštyn nesikeičia; 500 sėklų – 3 ženklai ne ant saugomų langelių, ≥ 4 m
  nuo pradžios ir ten, kur elfas gali užlipti; deterministiška; išjungus – jokių transformacijų,
  zonų ir žingsnio kabliukų. E2e: kompiuteryje D veda į kairę ir HUD užrašas, telefone lazdelė į
  dešinę veda į kairę.
- **Failai:** `src/disruptions/04-apversti-zenklai/index.ts`, `logic.ts`, `view.ts`,
  `apversti-zenklai.test.ts`; `src/input/actions.ts`, `src/input/iso.ts`, `src/main.ts`
  (kameros kampas kadre), `src/sim/simulation.ts` (`EDGE_MARGIN`); `tests/e2e/trukdis-04.spec.ts`,
  `tests/e2e/mobile.spec.ts`; eilutės `src/i18n/lt.ts`.
- **Commit:** [`d6b95dd`](https://github.com/crastinator/christmas-project/commit/d6b95dd)
  (2026-12-05, plona versija; tik pasiekiamos plytelės – `d1c31da`)
- **Būsena:** atlikta (plona)
- **Gilinti vėliau:** Grinčas per purtymą apsuka ženklus kitur; ženklo girgždesys; ant sniego
  lieka rodyklės pėdsakas; palaiminimas „Kompasas“ ženklus atitaiso.

## #5 – Trys rakto dalys

- **Data:** 2026-12-06
- **Originali užduotis:**
  > 5 Grinčo trukdis: Grinčas paslėpė tris rakto dalis. Užduotis: vartai atsidaro tik surinkus visas tris dalis.
- **Ką reikia padaryti pažodžiui:** rasti tris atskiras rakto dalis; vartai nepraeina, kol trūksta bent vienos.
- **Mūsų interpretacija:** Grinčas užrakina vartus prie tilto įėjimo, ant rampos, namelio duryse
  arba virš vieno ežero rašto taško. Už vartų lieka bent viena užduočiai būtina vieta. Algoritmas patikrina, kad visos
  trys dalys pasiekiamos neperėjus pro vartus. Tiltuose pirmenybė teikiama vartams, leidžiantiems
  rakto dalių ieškoti ir už stovyklos. Stovykloje visos trys lieka tik jei nėra tinkamos vietos
  toliau. Dalys nesutampa su ženklais; jei dėl vietos stokos dalis tenka pusniai, ji kybo virš sniego.
- **Kur žaidime:** nuo 3-iojo gaublio, kur vartams tinka siauro tilto įėjimas ir lieka vietos
  trims ankstesniems prakeiksmams. Taip pirmojo gaublio mokomoji dalis lieka neapkrauta ir #1,
  #3, #4 telpa į jo trijų prakeiksmų ribą. Katalogas → „Išbandyti“ leidžia žaisti tik su šiuo
  prakeiksmu miške. Vartai ir dalys veikia ir ežeruose, jei prakeiksmas įjungtas derinimui.
  Grinčo oloje vartai stoja į salės žiotis: uždegus žibintą salė (Kūčių stalas, kreiva eglutė)
  atsidaro tik su trimis dalimis, kurios guli ant kalno atbrailų. Rampų vartai nenaudojami – jie
  nukirstų patį kopimą.
- **Kaip įveikti:** surink auksines dalis klavišu Tarpas / Enter arba bakstelėjęs „Paimti“.
  Paimta dalis šokteli elfui į rankas. Jų neatima nei purtymas, nei kritimas, nei grįžimas prie laužo.
  Turint visas tris, virš vartų sužiba žymeklis: reikia nueiti prie jų ir paspausti „Atrakinti“.
  Dalys suskrenda į spyną, ji su grandine nukrenta, abi geležinės varčios atsiveria į priešingą pusę
  nei stovi elfas, o nuo stulpų nubyra sniegas. Kelias laisvas, kai varčios atsidaro (1,4 s).
- **Priėmimo kriterijus:** esant 0, 1 arba 2 dalims vartai tebėra kliūtis ir „Atrakinti“ neveikia.
  Surinkus visas tris, vartai patys neatsidaro, kol elfas jų neatrakina stovėdamas prie jų. Tos pačios
  dalies negalima paimti dukart. Išjungus taisyklę nelieka nei kliūties, nei dalių, nei veiksmų.
  Testai tikrina, ar 100 sėklų kiekviename gaublyje pasiekiamos dalys ir vieta prie vartų, katalogą,
  klaviatūrą ir lietimą.
- **Failai:** `src/disruptions/05-rakto-dalys/`, `tests/e2e/trukdis-05.spec.ts`,
  `tests/e2e/trukdis-05-mobile.spec.ts`, `src/i18n/lt.ts`; modeliai `Gate`, `Gate_Door_L/R`,
  `Gate_Lock`, `Gate_Shackle`, `Key_Part_1..3` (`art/blender/kit.py`); garsai `key-part` ir
  `gate-unlock` (`art/audio/globe3.py`).
- **Būsena:** atlikta (plona).

## #6 – Žali pėdsakai

- **Data:** 2026-12-07
- **Originali užduotis:**
  > 6 Grinčo trukdis: Grinčas palieka pėdsakus ant ledo. Užduotis: saugu eiti tik žaliais Grinčo pėdsakais, o kitur ledas lūžta.
- **Ko trūksta:** Tiltuose yra trapus ledas, bet saugaus kelio nežymi žali Grinčo pėdsakai.
- **Priėmimo kriterijus:** Einant žaliais pėdsakais ledas išlaiko, žengus šalia jų – lūžta.
- **Būsena:** neįgyvendinta.

## #7 – Netikra šukė

- **Data:** 2026-12-08
- **Originali užduotis:**
  > 7 Grinčo trukdis: Grinčas sumaišė šukes. Užduotis: paimta netikra šukė pavirsta anglimi, o šalia pasirodo raštelis su užuomina apie tai, kas nutiko prieš 50 metų.
- **Ko trūksta:** Šukės ir #3 anglys yra atskiros mechanikos. Netikros šukės ir jos raštelio nėra.
- **Priėmimo kriterijus:** Paėmus netikrą šukę jos vietoje lieka anglis, šalia pasirodo užuomina apie įvykį prieš 50 metų.
- **Būsena:** neįgyvendinta.

## #8 – Pūga

- **Data:** 2026-12-09
- **Originali užduotis:**
  > 8 Grinčo trukdis: Grinčas sukėlė pūgą, kuri užpusto kelią. Užduotis: pūgos metu ant kelio atsiranda sniego kauburiai, kuriuos reikia peršokti.
- **Ką reikia padaryti pažodžiui:** pūga ateina ir praeina; tik jos metu ant kelio atsiranda
  sniego kauburiai; per juos negalima pereiti – reikia peršokti.
- **Mūsų interpretacija:** pirmoji pūga – 8-ą sekundę, toliau kas 22–32 s (pagal sėklą), kiekviena
  trunka lygiai 14 s. Pūgos metu skrenda snaigės, ekranas šiek tiek aptemsta (`view.visibility`
  ×0,8), HUD rodo „Pūga! Kauburius peršok“. 1,5, 5 ir 8,5 sekundę ant kelio (oloje – ant tako
  aukštyn ar šalia jo; jei kelių nėra – ant kito tvirto pagrindo) išauga sniego kauburys – apvali kliūtis (0,6 m spindulio). Elfas negali per
  jį pereiti. Priėjus prie kauburio rodomas veiksmas „Peršokti“ (Tarpas / Enter arba lietimo
  mygtukas): elfas per 0,5 s peršoka į kitą kauburio pusę (bendras branduolio šuolis
  `Simulation.hopTo`). Kauburys nugrimzta po 30 s, todėl vienu metu jų būna ne daugiau keturių.
- **Kad nebūtų užstrigimo:** kauburys auga tik ant tvirtos, lygios žemės, kurios visose keturiose
  pusėse elfas gali nusileisti; ne ant saugomų plytelių (pradžia, durys, tikslai) ir ne arčiau kaip
  3 m nuo pradžios, 1,55 m nuo elfo, 1,6 m nuo bet kurio veiksmo (pvz. numestos dovanos) ir 3 m nuo
  kito kauburio. Šokant renkama laisva vieta tiesiai už kauburio (jei užimta – iki 100° į šoną; į
  apverstą ženklą #4 – tik jei kitur nėra vietos). Jei
  laisvos vietos nėra, kauburys tiesiog subyra.
- **Kur žaidime:** 2 ir 4 gaubliai (3-iajame jo vietą užėmė #16 Sugadintos dovanos). Katalogas →
  „Išbandyti“ leidžia jį pamatyti 1-ajame gaublyje.
- **Priėmimo kriterijus:** ne pūgos metu kauburių neatsiranda; pūga prasideda lygiai 8 s ir trunka
  14 s, kauburiai išauga 1,5 / 5 / 8,5 s; einant į kauburį elfas sustoja prie jo krašto; vienas
  paspaudimas peršoka jį per 0,5 s į kitą pusę. 100 sėklų kiekviename gaublyje turi kur augti
  kauburiams, o šuolis visada nusileidžia ant tvirtos žemės. Išjungus nelieka kauburių, veiksmų nei
  aptemimo. Testai – ir klaviatūra, ir lietimu.
- **Failai:** `src/disruptions/08-puga/`, `src/sim/simulation.ts` (`hopTo`), `src/sim/hop.test.ts`,
  `tests/e2e/trukdis-08.spec.ts`, `tests/e2e/trukdis-08-mobile.spec.ts`, `src/i18n/lt.ts`.
- **Gilinti vėliau:** vėjas, stumiantis elfą pūgos metu; kauburio garsas; šuolio garsas.
- **Būsena:** atlikta (plona).

## #9 – Žalias rūkas

- **Data:** 2026-12-10
- **Originali užduotis:**
  > 9 Grinčo trukdis: Žalias rūkas. Grinčas leidžia žalią rūką. Užduotis: jei veikėjas patenka į rūką, jis teleportuojamas į žaidimo pradžią.
- **Ką reikia padaryti pažodžiui:** gaublyje yra žalias rūkas; elfas, patekęs į jį, iš karto
  perkeliamas į gaublio pradžią.
- **Mūsų interpretacija:** Grinčas išleidžia du žalio rūko debesis (apskritimo zonos, 1,6 m
  spindulio). Jie tiesiomis linijomis lėtai (0,7 m/s – elfas eina 4 m/s) slenka tarp atsitiktinių
  vietų ir niekada nepriartėja prie pradžios arčiau nei 4,1 m. Pirmas 6 s rūkas dar tik
  išleidžiamas (ryškėja) ir nieko nedaro. Toliau tą patį žingsnį, kai elfo pėdos debesyje, jis
  grąžinamas į pradžią (bendras branduolio `respawn`, priežastis `hazard`), HUD 2,5 s rodo „Žalias
  rūkas! Atgal į pradžią“. Nešami daiktai lieka rankose – grįžta tik kelias. Debesis turi aukštį:
  jis guli ant žemės, virš kurios slenka, ir liečia tik elfą, esantį tame pačiame olos aukšte
  (mažiau nei 0,9 m aukščiau ar žemiau), ne ant atbrailos virš jo ar po juo; šokančio ar krentančio
  elfo neliečia. Užbaigus gaublį rūkas išsisklaido.
- **Kad nebūtų užstrigimo:** debesys juda, todėl niekada ilgam neuždengia tikslo ar kelio; prie
  pradžios jie neateina, o jei kada ir atklystų, pradžioje (2,5 m) elfas neliečiamas.
- **Kur žaidime:** nuo 4-ojo gaublio – Grinčo oloje rūkas „jo paties“. Katalogas → „Išbandyti“
  leidžia jį pamatyti 1-ajame gaublyje.
- **Priėmimo kriterijus:** iki 6-os sekundės debesyje nieko neįvyksta; po to pirmas žingsnis debesyje
  grąžina elfą tiksliai į pradžią su įvykiu `player:respawn` (`hazard`); vos už debesies krašto
  nieko nevyksta. 4 gaubliai × 30 sėklų po 90 s: debesys juda ne greičiau nei 0,7 m/s ir prie
  pradžios neartėja. Išjungus nelieka zonų, kabliukų ir rūko vaizdo.
- **Failai:** `src/disruptions/09-zalias-rukas/`, `src/zones/zones.ts` (`move`),
  `src/rules/manager.ts` (`respawn`, `zones.move`), `tests/e2e/trukdis-09.spec.ts`,
  `tests/e2e/trukdis-09-mobile.spec.ts`, `src/i18n/lt.ts`.
- **Gilinti vėliau:** Grinčas, iš olos pučiantis rūką; garsas; rūkas po purtymo.
- **Būsena:** atlikta (plona).

## #10 – Šviesos bijantys šikšnosparniai

- **Data:** 2026-12-11
- **Originali užduotis:**
  > 10 Grinčo trukdis: Šviesos bijantys šikšnosparniai. Šikšnosparniai saugo kelią olose. Užduotis: juos galima nubaidyti tik paėmus žibintą, kuris dega ribotą laiką.
- **Ko trūksta:** Kalno žibintas atveria kelią į olą, bet nėra kelią saugančių šikšnosparnių ar juos baidančio nešamo žibinto.
- **Priėmimo kriterijus:** Be šviesos šikšnosparniai nepasitraukia. Paėmus žibintą jie išsisklaido, o šviesa po riboto laiko užgęsta.
- **Būsena:** neįgyvendinta.

## #11 – Ledo kerai

- **Data:** 2026-12-12
- **Originali užduotis:**
  > 11 Grinčo trukdis: Ledo kerai. Grinčas užkerėjo eglių mišką. Užduotis: veikėjui praeinant, eglės sustingsta į ledą ir paleidžia aštrias ledo adatas.
- **Ką reikia padaryti pažodžiui:** kai elfas eina pro eglę, ji sustingsta į ledą ir šauna ledo
  adatas.
- **Mūsų interpretacija:** Grinčas užkeri iki šešių eglių prie takų (ne arčiau kaip 3,5 m viena nuo
  kitos, toli nuo pradžios); jų šakų kraštai apšerkšniję ir žybčioja. Elfui priėjus per 2,2 m (apskritimo
  zona) eglė lygiai 0,6 s dreba, nuo apačios iki viršūnės pati virsta ledu, o iš šakų išauga
  adatos (viena seka elfą) – tai įspėjimas. Tada ji paleidžia 8 adatų
  žiedą: viena skrenda tiesiai į elfą ten, kur jis tuo metu stovi, kitos – į visas puses, 7 m/s, iki
  4,5 m (adata tirpsta atsitrenkusi į kliūtį, šlaitą ar gaublio kraštą). Viena eglė per kartą
  pataiko daugiausia viena adata; ji 1 s prišaldo
  elfą ir atstumia jį 4 m/s adatos kryptimi, ledo kristalai sukausto jam
  kojas, HUD – „Ai! Ledo adata“. Nepataikiusios įsminga į sniegą. Užšalusi eglė 8 s ilsisi, paskui
  ledas subyra šukėmis ir ją vėl galima pažadinti. Grįžus į pradžią adatos ištirpsta, o šalanti
  eglė atšyla. Baigus gaublį kerai išsisklaido.
- **Vaizdas ir garsas:** trijų miško eglių ledo atitikmenys, adata, šukė ir kristalai – `Ice_*`
  modeliai `art/blender/kit.py`; tikroji eglė paslepiama `ctx.view.hideTree`. Žemos kokybės
  grafikoje lieka ledas ir adatos, mažiau šukių, be pėdsakų ir žybčiojimo.
- **Kaip išvengti:** per 0,6 s įspėjimą pasitrauk į šoną – adata skrenda tiesiai.
- **Kur žaidime:** 1-asis gaublys (Užburtas eglių miškas) kartu su #15 ir #18.
  #11 ir #15 naudoja skirtingas egles.
- **Priėmimo kriterijus:** eglė pabunda tik elfui esant arčiau 2,2 m; po 36 žingsnių (0,6 s) šauna
  8 adatas, viena tiksliai į elfą; nejudantį elfą adata pataiko, į šoną einančio – ne; adata skrenda
  7 m/s ir tirpsta ties 4,5 m, kliūtyje ar kraštu; eglė ilsisi 480 žingsnių; pataikius elfas
  60 žingsnių stovi ir yra atstumiamas. 100 miško sėklų – bent 3 užkerėtos eglės. Išjungus nelieka
  zonų, stat'ų ir kabliukų.
- **Failai:** `src/disruptions/11-ledo-kerai/`, `tests/e2e/trukdis-11.spec.ts`,
  `tests/e2e/trukdis-11-mobile.spec.ts`, `src/i18n/lt.ts`.
- **Būsena:** atlikta.

## #12 – Sniego seniai sargai

- **Data:** 2026-12-13
- **Originali užduotis:**
  > 12 Grinčo trukdis: Sniego seniai sargai. Sniego senis užtveria kelią ir užduoda klausimą apie Kalėdas. Užduotis: teisingai atsakius jis pasitraukia, o neteisingai atsakius veikėjas grąžinamas atgal į žaidimo pradžią.
- **Ką reikia padaryti pažodžiui:** sniego senis stovi kelyje; jis klausia apie Kalėdas; teisingas
  atsakymas – pasitraukia, neteisingas – elfas grįžta į pradžią.
- **Mūsų interpretacija:** du sniego seniai (didesni už aikštės senį) stovi ant būtinų vietų –
  ežeruose ant dviejų žvaigždės taškų, todėl be atsakymo žvaigždės nenupiešiama (kituose gaubliuose –
  prie durų, tilto ar pakopos). Abu pasiekiami iš pradžios. Priėjus – „Kalbinti“ (Tarpas / Enter /
  veiksmo mygtukas): atsiveria kortelė „Sniego senis klausia“ su klausimu ir 3 atsakymais, pasaulis
  tuo metu stovi. Atsakoma klavišais 1–3, pele ar bakstelėjimu. Teisingai – „Teisingai! Sargas
  pasitraukė“, senis nušlepsi 1,1 m į šoną ir kelias laisvas. Neteisingai – „Neteisingai! Atgal į
  pradžią“, elfas grįžta į pradžią, sargas lieka ir kitą kartą klausia kito klausimo. Kol sargas
  stovi prie durų, pro jį nieko neįteiksi. 10 klausimų
  (Kūčios, Kalėdų Senelis, eglutė, Grinčas), kiekvienas ratas – visi po vieną, tas pats niekada du
  kartus iš eilės.
- **Branduolys:** `RuleContext.ask` – taisyklė užduoda klausimą, simuliacija laukia atsakymo
  (`Simulation.ask` / `answer`), žaidime jį rodo `PromptDialog`. Išjungta taisyklė klausimą atsiima.
- **Kur žaidime:** 2-asis gaublys (Užšalę ežerai); ten jis užėmė #3 „Anglių lietus“ vietą (riba 4).
- **Priėmimo kriterijus:** 100 ežerų sėklų – lygiai 2 sargai ant žvaigždės taškų, ≥ 2,5 m nuo
  pradžios, abu pasiekiami (≤ 1,3 m), o taškas po sargu nepasiekiamas (0,6 m); klausimo metu laikas
  stovi; teisingas atsakymas nuima kliūtį ir sargas nebeklausia; neteisingas grąžina elfą tiksliai į
  pradžią, sargas lieka, kitas klausimas kitas; su #5 vartais sargas niekada nestovi toje pačioje
  vietoje. Išjungus nelieka kliūčių, veiksmų ir klausimo.
- **Failai:** `src/disruptions/12-sniego-seniai/`, `src/ui/promptDialog.ts`, `src/sim/prompt.ts`,
  `tests/e2e/trukdis-12.spec.ts`, `tests/e2e/trukdis-12-mobile.spec.ts`, `src/i18n/lt.ts`.
- **Gilinti vėliau:** daugiau klausimų; seniai su skirtingais veidais; garsas atsakius.
- **Būsena:** atlikta (plona).

## #13 – Pikti pingvinai

- **Data:** 2026-12-14
- **Originali užduotis:**
  > 13 Grinčo trukdis: Pikti pingvinai. Kalėdų Senelis per Kalėdas pamiršo pingvinus. Užduotis: pingvinai puola veikėją, kol šis neatiduoda jiems dovanos - dalies surinktų taškų.
- **Ką reikia padaryti pažodžiui:** pingvinai puola elfą; puolimas baigiasi tik jam atidavus dovaną;
  dovana – dalis surinktų taškų.
- **Mūsų interpretacija:** taškai – elfo surinktas džiaugsmas (dovana iš luito +8, šukė +12…); HUD
  rodo „Džiaugsmo taškai: 8“. Surinkus 10 taškų ir pasibaigus Grinčo purtymui (jis pingvinus ir
  prižadina) iš sniego už 8–12 žingsnių išlenda trys: vadas su šaliku ir lentele „O MES?“, vidurinis
  su per didele Senelio kepure ir jauniklis, kuris vis atsilieka. Ant pilvo jie atčiuožia prie elfo;
  pirmas 1,5 s nepuola. Puola po vieną, po kiekvieno puolimo visas būrys 3 s laukia:
  - **Snapas** (≤ 1 m): 0,5 s atsilošia ir kerta – −1 gyvybė, 4 m/s stumtelėjimas.
  - **Čiuožimas** (tik kai abu ant ledo, 2,2–6 m, kelias laisvas): 0,6 s taikosi, ant ledo – raudona
    juosta; tada 7,5 m/s šauna ant pilvo tiesiai ir nesisuka. Pataikęs parverčia: 0,5 s elfas
    neina, 5 m/s stumia, gyvybės neatima. Tarp puolimų ant ledo jie atsitraukia įsibėgėti.
- **Dovana:** „Dovanoti“ (Tarpas / Enter / veiksmo mygtukas, ≤ 1,8 m nuo pingvino) atiduoda
  ketvirtadalį taškų (suapvalinta aukštyn): auksinės kibirkštys nuskrenda vadui, HUD „12 → 9“.
  Dovana jam ant galvos, antakiai atsileidžia, lentelėje – širdelė; jie šokinėja, o paskui
  čiuožinėja aplink elfą ir nebepuola. Grinčo matuoklio dovana nekeičia. Kai pasiekiamas kitas
  veiksmas (kauburys, sargas, lempa), mygtukas daro jį, kad taškai nebūtų atiduoti netyčia.
- **Kaip išvengti:** eik (jie lėtesni: 2,6 ir 2,2 m/s, o kai pusnyje jie ar elfas – perpus), nuo snapo atsitrauk, nuo juostos pasitrauk į
  šoną, nuo čiuožimo – ant kranto; arba iškart dovanok – taškų dovanai visada užtenka.
- **Kur žaidime:** 2-asis gaublys (Užšalę ežerai), ten jis užėmė #4 „Apversti ženklai“ vietą
  (riba 4); katalogas → „Išbandyti“ – ir 1-ajame (ten ledo beveik nėra, tad dažniausiai kerta snapu).
- **Priėmimo kriterijus:** su 6 taškais pingvinų nėra, su 12 – trys; dovana iš 12 taškų kainuoja
  lygiai 3 (lieka 9), tik kartą ir visada mažiau, nei surinkta; atsilošimas – lygiai 30 žingsnių,
  taikymasis – 36, stumia 4 ir 5 m/s; paskutinius 12 žingsnių taikinys nebesikeičia, pasitraukus
  1 m nepataiko; čiuožimas lygiai 30 žingsnių sulaiko ir gyvybės neatima; tarp kirčių ≥ 210
  žingsnių; be dovanos puola toliau, po dovanos per 60 s – nė karto; purtant nepuola. Ežeruose
  pirma purtymas, tada pingvinai (10 sėklų). Visuose keturiuose gaubliuose (po 15 sėklų) jie
  pasiekia elfą ir niekada nelipa ant trapaus ledo ar į bedugnę. Gaublį galima užbaigti ir be
  dovanos (25 ežerų sėklos). Išjungus nelieka veiksmo, stat'ų, kabliukų, klausytojų ir modelių.
- **Failai:** `src/disruptions/13-pikti-pingvinai/`, `art/blender/penguin.py` →
  `public/models/penguin.glb`, `art/audio/penguin.py` → `public/audio/penguin.mp3`,
  `tests/e2e/trukdis-13.spec.ts`, `tests/e2e/trukdis-13-mobile.spec.ts`, `src/i18n/lt.ts`.
- **Gilinti vėliau:** pingvinų pėdsakai ir šliūžės ant sniego; jie pasirodo finale.
- **Būsena:** atlikta.

## #14 – Grinčo juokas

- **Data:** 2026-12-15
- **Originali užduotis:**
  > 14 Grinčo trukdis: Grinčo juokas. Grinčas garsiai juokiasi iš savo olos. Užduotis: iš dangaus krenta didelės raidės „CHA CHA CHA“, kurios yra kliūtys, ir nuo jų reikia išsisukti.
- **Ką reikia padaryti pažodžiui:** krenta didelės raidės C, H, A (trys žodžiai „CHA“); jos –
  kliūtys; nuo jų reikia išsisukti.
- **Mūsų interpretacija:** Grinčas kvatoja (HUD „CHA CHA CHA! Saugokis raidžių“) lygiai po 6 s,
  paskui kas 16–22 s. Kiekvienas juokas – trys žodžiai „CHA“ kas 0,6 s; žodis krenta eile per ekraną
  (iš kairės į dešinę), raidė H – virš ten, kur tuo metu stovi elfas. Ant žemės auga šešėlis, raidė
  krenta lygiai 1,2 s. Užkritusi ant elfo (≤ 0,7 m) ji sudūžta, 0,5 s jį sustabdo ir atstumia 4 m/s
  (HUD „Bum! Raidė užkrito“). Kitos lieka stovėti kaip 1,1 m aukščio žalios kliūtys lygiai 10 s,
  tada sulenda į sniegą. Ant pradžios, durų, tikslų ir saugomų kelių raidės nestovi – sudūžta;
  sudūžta ir ta, kuri užtvertų vienintelį praėjimą atbraila ar kabėtų ant jos krašto. Vienas juokas
  pataiko daugiausia kartą; ant kito aukšto ar ore esančio elfo raidė neužkrenta.
  Baigus gaublį juokas nutyla, ore esančios raidės dingsta.
- **Kaip išvengti:** pamatęs šešėlius – eik; stovint vietoje H užkris ant galvos.
- **Kur žaidime:** 4-asis gaublys (Grinčo ola – juokas „iš savo olos“); ten jis užėmė #3 „Anglių
  lietus“ vietą (riba 6).
- **Priėmimo kriterijus:** pirmas juokas lygiai 360-ame žingsnyje; 3 žodžiai po 3 raides C, H, A,
  36 žingsnių tarpais, tarp raidžių 0,9 m, H tiksliai virš elfo; kritimas 72 žingsniai; ant nejudančio
  elfo pataiko ir lygiai 30 žingsnių sustabdo (stūmimas 4 m/s); einantis 4 m/s – niekada; nusileidusi
  raidė stovi lygiai 600 žingsnių; 40 olos sėklų – raidės niekada ant saugomų plytelių, ≥ 1,5 m nuo
  pradžios ir nepersidengia. Išjungus nelieka kliūčių, stat'ų ir kabliukų.
- **Failai:** `src/disruptions/14-grinco-juokas/`, `tests/e2e/trukdis-14.spec.ts`,
  `tests/e2e/trukdis-14-mobile.spec.ts`, `src/i18n/lt.ts`.
- **Gilinti vėliau:** Grinčo kvatojimo garsas; raidžių dužimo skeveldros; Grinčas olos gilumoje.
- **Būsena:** atlikta (plona).

## #15 – Užburtos eglės

- **Data:** 2026-12-16
- **Originali užduotis:**
  > 15 Grinčo trukdis: Užburtos eglės. Grinčas užbūrė eglutes ir užrakino kelią per mišką. Užduotis: eglių lemputės sumirksi tam tikra tvarka, o veikėjas turi tą tvarką atsiminti ir paliesti egles ta pačia seka. Kiekvieną kartą seka pailgėja viena egle, o suklydus viskas prasideda iš naujo.
- **Ką reikia padaryti pažodžiui:** kelias užrakintas; eglių lemputės mirksi tvarka; elfas
  paliečia egles ta pačia tvarka; kiekvieną kartą seka +1 eglė; suklydus – iš naujo.
- **Mūsų interpretacija:** vienas iš trijų namelių stovi už miško; vienintelį taką prie jo užstoja
  susipynusios užkerėtos šakos su didele spyna ir trimis kristalais. Prieš ją – proskyna su keturiomis
  eglėmis: ♥ raudona, ★ auksinė, ❄ mėlyna, ☾ violetinė (simbolis viršūnėje, sava nata). Pirmą kartą
  priėjus trumpa scena parodo namelį, spyną ir kerų gijas iki eglių. „Nuimti kerus“ – kamera
  sustoja virš proskynos ir rodo seką: visa eglė su girlianda įsižiebia, viršūnė išauga, po ja
  nušvinta sniegas, kitos trys pritemsta. Tada „Paliesti“ ta pačia tvarka; pasirinkta eglė
  apvesta baltai. Teisingas ratas uždega spynos kristalą ir seka pailgėja viena egle. Suklydus
  kristalai užgęsta ir viskas nuo 2 eglių, bet ta pati tvarka. „Rodyti dar kartą“ (R) – be ribų ir
  baudų, „Išeiti“ (Esc) – bet kada. Po trečio rato spyna suskyla ir šakos prasiskiria.
- **Kur žaidime:** 1-asis gaublys (Eglių miškas). Be trečiojo namelio „Pasimetusios dovanos“
  neįveikiamos, todėl lieka 2 iš 3 šukių; visa kita daroma ir kelio neatvėrus.
- **Priėmimo kriterijus:** seka 2 → 3 → 4, kiekviena eglė joje vieną kartą; 60 žingsnių pauzė, tada
  60 šviesos ir 24 tamsos; suklydus po 120 žingsnių vėl tos pačios pirmosios 2 eglės; laikas
  neribojamas. Per 18 žingsnių po teisingo prisilietimo antras paspaudimas neskaičiuojamas. 100 sėklų,
  einant 10 cm žingsniais: užtvėrus namelis nepasiekiamas, o eglės ir dovanos – taip; atvėrus
  pasiekiamas. Sprendžiant #11, #18 ir purtymai laukia. Išjungus nelieka pėdsakų.
- **Pilnas aprašas:** [UZBURTOS-EGLES.md](UZBURTOS-EGLES.md).
- **Taip pat:** pataisyta #11 – ledo luobas dabar dedamas ant eglės, stovinčios ant terasos (ne
  grindų aukštyje po ja).
- **Failai:** `src/disruptions/15-uzburtos-egles/`, proskyna – `src/world/generate.ts` (`Glade`),
  modeliai – `art/blender/kit.py` (`charm_props`), `tests/e2e/trukdis-15.spec.ts`,
  `tests/e2e/trukdis-15-mobile.spec.ts`, `src/i18n/lt.ts`.
- **Gilinti vėliau:** garsas kiekvienai eglei (skirtinga nata); daugiau užrakintų kelių.
- **Būsena:** atlikta.

## #16 – Sugadintos dovanos

- **Data:** 2026-12-17
- **Originali užduotis:**
  > 16 Grinčo trukdis: Sugadintos dovanos. Veikėjas turi nunešti dovaną iki lygio pabaigos. Užduotis: kas kelias sekundes dovana sunkėja, todėl veikėjas juda vis sunkiau.
- **Ką reikia padaryti pažodžiui:** elfas neša dovaną iki lygio galo; kas kelias sekundes ji
  sunkėja; kuo sunkesnė, tuo lėčiau jis eina.
- **Mūsų interpretacija:** gaublys prasideda elfui laikant Grinčo dovaną virš galvos. Kas 4 s
  nešama ji sunkėja: greitis −8 % kas žingsnį, iki 35 % (HUD „Dovana sunkėja: greitis 92 %“),
  dovana pamažu žaliuoja ir linksta. Rankos užimtos: lentų ar kitų daiktų
  nepaimsi, kol dovanos nepadėsi, o nešdamas lentą nepaimsi dovanos. Veiksmas („Padėti“) dovaną
  padeda ant tvirto pagrindo (ne ant lentų ar trapaus ledo); padėta ji nesunkėja, bet ir svorio neatgauna. „Paimti“ –
  vėl rankose su tuo pačiu svoriu. Trapus ledas sunkiai einančiam elfui laiko tiek pat ilgiau, todėl
  einant nestojant jis neįlūžta. Rogės laukia toli nuo pradžios (≥ 60 % tolimiausio pasiekiamo
  atstumo, atviroje vietoje, ne ant saugomų plytelių; tiltų gaublyje – už sutaisyto tilto, „iki
  lygio pabaigos“). „Įteikti“ prie rogių – dovana rogėse, prakeiksmas nuimtas visam gaubliui.
- **Kur žaidime:** 3-iasis gaublys (Ledo tiltai – sunki dovana per lieptus); ten jis užėmė #8 „Pūga“
  vietą (riba 5), #8 lieka 2 ir 4 gaubliuose.
- **Priėmimo kriterijus:** greitis lygiai 1 iki 239 žingsnio, 0,92 nuo 240-ojo, 0,36 po 8 žingsnių,
  0,35 – riba; padėta dovana nesunkėja ir svorio neatgauna; veiksmas su dovana rankose – „Padėti“,
  prie rogių – „Įteikti“; ant trapių plytelių padėti negalima; 100 tiltų sėklų – rogės pasiekiamos
  sutaisius tiltą, atviroje vietoje, toliau nei pusė tolimiausio atstumo. Įteikus greitis grįžta ir
  veiksmų nelieka. Išjungus nelieka kliūčių, stat'ų ir veiksmų.
- **Failai:** `src/disruptions/16-sugadintos-dovanos/`, `tests/e2e/trukdis-16.spec.ts`,
  `tests/e2e/trukdis-16-mobile.spec.ts`, `src/i18n/lt.ts`.
- **Gilinti vėliau:** dovanos girgždėjimas, kai sunkėja; elfo eisena su sunkia dovana.
- **Būsena:** iš dalies. Dovaną galima palikti ant žemės ir užbaigti gaublį jos neįteikus.
  [Trečiojo gaublio tikslai](../src/goals/globe3.ts) – tiltas, žiburiai ir laiškas.
  [Dovanos taisyklė](../src/disruptions/16-sugadintos-dovanos/index.ts) įteikimą sieja su
  sulėtinimo panaikinimu, ne su gaublio užbaigimu.

## #17 – Lavina

- **Data:** 2026-12-18
- **Originali užduotis:**
  > 17 Grinčo trukdis: Žaisliukų lavina. Kartu su sniegu nuo kalno rieda dideli eglutės žaisliukai. Užduotis: žaisliukai atšoka nuo kliūčių į šalis, o pataikęs į veikėją žaisliukas sudūžta ir atima vieną gyvybę.
- **Ką reikia padaryti pažodžiui:** nuo kalno su sniegu rieda dideli eglutės žaisliukai; jie atšoka
  nuo kliūčių į šalis; pataikęs į elfą žaisliukas sudūžta ir atima vieną gyvybę.
- **Mūsų interpretacija:** gyvybių žaidime nebuvo, todėl pirma – branduolio širdelės (PLAN §3.5):
  3 kiekvienam gaubliui, rodomos tikslų kortelėje; netekęs paskutinės elfas numeta, ką neša, ir
  atsibunda prie pradžios su pilnomis širdelėmis (žaidimas nesibaigia). Lavina: pirmoji po 8 s,
  vėliau kas 15–20 s. Šlaitas – kelias nuo žemiausios vietos aukštyn (oloje – atbraila spirale
  aplink kalną, plokščiame gaublyje – nuo vieno krašto į kitą); kryptis „žemyn“ eina tik ten, kur
  praeitų ir elfas (rampos, ne skardžiai). Prieš laviną 1,5 s šlaitas 8–14 m aukščiau elfo dunda
  sniegu (HUD „Lavina! Nuo šlaito rieda žaisliukai“), tada kas 0,25 s pajuda 6 žaisliukai
  (spindulys 0,45 m, ne arčiau kaip 3 m nuo elfo). Jie rieda keliu žemyn (iki 4,5 m/s), atšoka nuo
  sienų, skardžių ir kliūčių (uolų, raidžių, vartų) išlaikydami 80 % greičio ir pasisukdami į šoną;
  po 8 s sudūžta patys. Pataikęs į elfą žaisliukas sudūžta šukėmis, stumteli elfą 4 m/s ir atima
  vieną širdelę („Dzin! Žaisliukas sudužo – −1 gyvybė“); per 1 s antras smūgis širdelės neatima.
  Pro šokantį elfą ir aukštu žemiau ar aukščiau žaisliukai praritena.
- **Kur žaidime:** 4-asis gaublys (Grinčo ola – žarija nešama keliu aukštyn, o žaisliukai rieda
  žemyn); ten jis užėmė #4 vietą (riba 6), #4 lieka 2 ir 3 gaubliuose.
- **Priėmimo kriterijus:** dundėti pradeda lygiai 480-ajame žingsnyje, žaisliukai pajuda 570, 585,
  …, 645-ajame; stovint elfui – 8–14 žingsnių aukščiau jo ir ≥ 3 m nuo jo; rieda tik ten, kur
  galėtų eiti elfas, ne greičiau 4,5 m/s; atsimušęs nuo sienos išlaiko 80 % greičio; po 8 s
  sudūžta; pataikęs – sudūžta, stumia 4 m/s, širdelių lieka lygiai 2. Užbaigus gaublį riedantys
  žaisliukai sudūžta, prasidėjusi lavina baigiasi, naujų nėra. Išjungus nelieka žingsnio kabliuko, stat'ų ir klausytojų.
- **Failai:** `src/disruptions/17-lavina/`, `src/sim/simulation.ts` (širdelės), `src/ui/goalHud.ts`,
  `tests/e2e/trukdis-17.spec.ts`, `tests/e2e/trukdis-17-mobile.spec.ts`, `tests/e2e/hearts*.spec.ts`,
  `src/i18n/lt.ts`.
- **Gilinti vėliau:** dūžtančio stiklo garsas, lavinos dundesys, kameros drebulys.
- **Būsena:** atlikta (plona).

## #18 – Grinčo šuo

- **Data:** 2026-12-19
- **Originali užduotis:**
  > 18 Grinčo trukdis: Grinčo šuo. Šuo eina veikėjo pėdsakais. Užduotis: kuo ilgiau veikėjas stovi vietoje, tuo arčiau prieina šuo, todėl reikia nuolat judėti. Priėjęs šuo pagriebia veikėjo batą ir nubėga. Be bato veikėjas eina lėčiau, kol jo neatgauna.
- **Ką reikia padaryti pažodžiui:** šuo seka elfo pėdsakais; stovint jis artėja; priėjęs pagriebia
  batą ir nubėga; be bato elfas lėtesnis, kol batą atgauna.
- **Mūsų interpretacija:** po 20 s iš miško (10–12 plytelių kelio nuo elfo, jei tik yra
  kur – bent už 9 m) išbėga šuo (Blender'io
  modelis su skeletu ir animacijomis) ir eina elfo pėdsakais – jie matyti sniege ir išnyksta, kai
  šuo juos uodžia. Pėdsakais jis eina 1,5 m/s, įsibėgėja ir stabdo sklandžiai; elfas eina 4 m/s,
  todėl einant šuo atsilieka, bet niekada ne daugiau nei 14 m (tada bėga 4,5 m/s). Stovint jis
  artėja; kai elfas stovi 2 s ir šuo jau šalia, jis pritupia (HUD „Šuo taikosi į batą – judėk!“),
  o po 3 s stovėjimo – ne anksčiau nei po 1 s pritūpimo – pagriebia kairįjį batą: batas dingsta
  nuo kojos, matyti dryžuota kojinė, sniege lieka kitokie pėdsakai. Vienas žingsnis atšaukia
  bandymą. Laikas, kai elfas eiti negali (prišaldytas, vyksta scena), stovėjimu nelaikomas. Šuo
  pašoka ir, aplenkdamas elfą, nubėga 5–7 plytelių keliu, kuriuo galėtų eiti elfas, paleidžia batą
  ant tvirto pagrindo ir atsisėda už jo. Be bato elfas eina 80 % greičiu; batui už ekrano HUD
  rodo rodyklę. Priėjus prie šuns (ir bėgančio) ar prie bato batas grįžta pats; šuo pavizgina
  uodegą, pažiūri į elfą ir 90 s žaidžia šalia: uosto sniegą, sėdi, dairosi, bet nesiveja. Tada
  vėl ima uosti pėdsakus ir dar 5 s negali pagriebti. Šuoliai ir grįžimai į pradžią pėdsakų
  nepalieka: šuo randa kelią aplink, o jei kelio nėra – laukia, kol atsiras. Užbaigus gaublį šuo nurimsta ir batas grįžta.
- **Kur žaidime:** 1-asis gaublys (Eglių miškas – pėdsakai sniege); ten jis užėmė #1 vietą
  (riba 3), #1 lieka 2 ir 3 gaubliuose.
- **Priėmimo kriterijus:** šuo pasirodo lygiai 1200-ajame žingsnyje 10–12 plytelių nuo elfo,
  pėdsakai baigiasi ties elfu; stovint jis artėja ne greičiau 1,5 m/s, greitis kinta ne daugiau
  9 m/s²; pritupia ne mažiau 1 s prieš griebdamas ir griebia tik elfui išstovėjus 3 s; vienas
  žingsnis tai atšaukia; nuolat einančio elfo neapvagia ir neatsilieka daugiau nei 14 m; bėga ne
  greičiau 5 m/s, batą numeta 5–7 plytelės kelio toliau ant vaikščiojamos, ne trapios plytelės;
  be bato greitis lygiai 80 %, priėjus prie bato ar šuns – vėl 100 %, ir 90 s stovinčio elfo
  šuo neapvagia. Išjungus nelieka stat'ų, žingsnio kabliuko, klausytojų, modelio, garsų, o elfo
  batas vėl matomas.
- **Failai:** `src/disruptions/18-grinco-suo/`, `art/blender/dog.py`, `art/audio/dog.py`,
  `public/models/dog.glb`, `public/audio/dog.mp3`, `tests/e2e/trukdis-18.spec.ts`,
  `tests/e2e/trukdis-18-mobile.spec.ts`, `src/i18n/lt.ts`.
- **Gilinti vėliau:** šuns lojimas iš tikro įrašo; šuo neša batą tiesiai iš burnos į elfo rankas.
- **Būsena:** pagilinta.

## #19 – Užburtas laikrodis

- **Data:** 2026-12-20
- **Originali užduotis:**
  > 19 Grinčo trukdis: Grinčas užbūrė laikrodį, ir šis ėmė skubėti, todėl žaidimo laikas bėga dvigubai greičiau. Užduotis: veikėjas turi surasti laikrodį ir atidaryti jo langelį, kad jį pataisytų, o viduje randa nuotrauką su Kalėdų Seneliu ir Grinču, darytą prieš 50 metų.
- **Ko trūksta:** Nėra dvigubos laiko tėkmės, laikrodžio taisymo ir nuotraukos, kurios reikės #21.
- **Priėmimo kriterijus:** Iki taisymo žaidimo laikas bėga 2× greičiau. Atidarius langelį randama prieš 50 metų daryta Senelio ir Grinčo nuotrauka, pataisius laikrodį laikas vėl bėga įprastai.
- **Būsena:** neįgyvendinta.

## #20 – Pavogta šukė

- **Data:** 2026-12-21
- **Originali užduotis:**
  > 20 Grinčo trukdis: Pavogta šukė. Veikėjui radus šukę, ją pagriebia paslaptingas šešėlis ir pabėga. Užduotis: veikėjas turi vytis šešėlį, o pasivijęs pamato, kad tai ne Grinčas, o elfas, kuris šnabžda: „Kalėdų Senelis liepė jos neatiduoti.“
- **Ko trūksta:** Radus šukę neprasideda gaudynės, nėra elfo prisipažinimo.
- **Priėmimo kriterijus:** Šešėlis pabėga su rasta šuke. Pasivijus jį atpažįstamas elfas ir pasigirsta žodžiai „Kalėdų Senelis liepė jos neatiduoti.“
- **Būsena:** neįgyvendinta.

## #21 – Grinčo olos finalas

- **Data:** 2026-12-22
- **Originali užduotis:**
  > 21 Grinčo trukdis: Grinčo oloje veikėjas susiduria su pačiu Grinču, kuris saugo paskutinę, dvyliktąją šukę. Užduotis: Grinčas puola naudodamas ankstesnius trukdžius (varveklius, anglis, žalią rūką, savo šunį), tačiau jo nugalėti neįmanoma. Kova baigiasi tik tada, kai veikėjas paduoda Grinčui rastą seną nuotrauką: Grinčas nuleidžia rankas, ir šalia šukės atsiveria dėžutė su jo laišku Kalėdų Seneliui.
- **Ko trūksta:** Ola yra, bet #2 ir #9 veikia joje savarankiškai, #3 – tiltuose, #18 – miške. Grinčas šių atakų nejungia, nėra nuotraukos perdavimo ir dėžutės su laišku.
- **Priėmimo kriterijus:** Grinčas saugo 12-ąją šukę ir puola varvekliais, anglimis, rūku ir šunimi. Jo neįmanoma įveikti jėga. Tik padavus #19 nuotrauką Grinčas nuleidžia rankas ir šalia šukės atsiveria dėžutė su jo laišku Seneliui.
- **Būsena:** neįgyvendinta.
