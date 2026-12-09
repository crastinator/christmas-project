# src/world/ – procedūrinis gaublio generatorius ir plytelių tinklelis

Gryna funkcija `generateWorld(opts, hooks) → WorldData` (`generate.ts`) ir `TileGrid`. Projektas:
`docs/PLAN.md` §3.7–3.8. Hibridas: triukšmo reljefas + ranka sukurti šablonai (`templates.ts`) +
atsarginis išdėstymas (`fallback.ts`). `createFlatWorld` lieka testams (plokščias pasaulis).

## Sutartis

- Kiekvienas gaublys turi savo generatorių (`themes.ts`: `themeForGlobe` → `generateFor`). Miškas –
  `generate.ts`, ežerai – `lakes.ts` (`generateLakes`, spindulys 13): didysis ežeras su žvaigždės
  raštu ir laišku, du maži su ledo luitais, pastogė su laužu prie kranto, takai aplink ledu.
  Tiltai – `bridges.ts` (`generateBridges`, spindulys 15): uolų stulpai virš bedugnės, sujungti
  vienos plytelės pločio virvių ir ledo tiltais; stovykla su laužu ant žemiausios plokštumos
  (lygis 0), už jos – sugriuvęs tiltas (3 tarpai, `laterFloor`), toliau 5–7 stulpai, kylantys
  rampomis iki 3 viršūnių su žiburiais, tolimiausiame – laiškas; kelias iki laiško – trapus ledas.
  Pakraštys prie stiklo – neįlipami šlaitai (`Blocked`). Patikra (`validateBridges`) užlieja abi
  būsenas: prieš pataisant tiltą pasiekiamos lentos ir tilto galas, pataisius – viskas. Savo
  `fork()` kiekvienam etapui; nepavykus – `seed + 1`, po to `fixedBridges` (fiksuota sėkla).
  `WorldData.theme` pasako, kuris; `sites` – miško, `lakes` – ežerų, `bridges` – tiltų užduočių
  vietos (kiti – `null`). Olos generatoriaus dar nėra – ji naudoja miško.
- Bendra visiems generatoriams – `shared.ts`: `firstValid` (sėklos `seed`, `seed + 1`, … iki
  `MAX_ATTEMPTS`, `GenError` tik praleidžia sėklą), `validOrCleared` / `clearDecor`,
  `chokepointToward`, kelių ir terasų pagalbininkai, `worldHash`. Generatorius importuoja iš jo,
  ne iš kito generatoriaus.
- `WorldData.chokepoints` – siauros vietos, kurias taisyklė gali uždaryti (trukdis #5): tiltuose –
  tiltų įėjimai ir rampos su `guards` (užduotys, kurių tikslai tik už jų), miške – namelių durys,
  ežeruose – žvaigždės taškai. `laterFloor` – plytelės, kurias užduotis vėliau pavers grindimis.

- Etapai tokia tvarka: `heightmap → terraces → biomes → pois → roads → goals → props → rules →
validate`. Taisyklės įsiterpia etape `rules` (pagal taisyklės id) per `WorldGenHook`.
- `validate` užlieja nuo pradžios per praeinamas plyteles, atsižvelgdama į kliūtis ir elfo
  spindulį (`src/nav/reach.ts`). Kiekvienos durys, žibintas, varpas, akmuo, aptvaro vartai ir
  dovanų vieta pasiekiami. Nepavykus → nuimamos dekoracijos → `seed + 1` (iki 20 kartų) → ranka
  sukurtas `fallback.ts`. Generavimas niekada nemeta klaidos kvietėjui.
- `WorldData.protectedTiles` – plytelės, kurių taisyklės niekada negali uždengti ar užblokuoti
  (pradžia, durys, tikslai).
- `WorldData.rocks` – uolos (`x`, `z`, `r`, `h` – iškyšos aukštis), kurias taisyklės gali
  „apkalti“ (trukdis #2). Kiekviena uola yra ir `obstacles` narys. Miške ir ežeruose jų visada
  ≥ 2; aplink kiekvieną `r + 1,9` m laisvos grindys (varveklio smūgis turi kur nublokšti elfą).
  Savo `fork('rocks')`. Tiltuose uolų nėra: #2 veikia tik nuo 4-ojo gaublio, o ant stulpų nėra
  vietos smūgiui.
- `TileFlag.Ice` – tik piešiama kaip ledas (miško tvenkinys). `TileFlag.Slippery` – slidus ledas
  (ežerai): elfas įsibėgėja ir slysta pagal `ice.accel` / `ice.friction`; tą patį daro zona su
  žyma `ice`.
- Vaikščiojamos tik lygio 0 plytelės (`Walkable`); `levels > 0` – užblokuotos kalvos (`Blocked`).
  Simuliacija plyteles be `Walkable` laiko kietais kvadratais. Išimtis – pasaulis su
  `WorldData.heights` (`height.ts`, tiltų gaublys): ten vaikščiojamos ir aukštesnės terasos
  (žingsnis 1 m), kiekviena plytelė turi 4 kampų aukščius (plokščia arba rampa) ir per kraštą
  galima žengti tik ten, kur abiejų pusių aukščiai sutampa (`edgeOpen`, `openFrom`): 1 m skardis –
  siena, rampos šonai ir tilto virvės (`rails`) – irgi. Pažymėti kraštai (`heights.drops`, bitas
  šonui) – vienkryptis šuolis žemyn vienu lygiu. `markDrops` (`bridges.ts`) juos deda tik tarp
  plokščių plytelių be virvių, jei apatinė plytelė ir be šuolio priklauso tai pačiai sričiai
  (nepataisius tilto), todėl pasiekiamumas nepasikeičia. `TileFlag.Chasm` – bedugnė:
  į ją galima įžengti, ir elfas krenta (`player:fall`), po `FALL_TIME` (1,2 s) grįžta į paskutinę
  vietą, kur aplink visa plytelė kieto pagrindo (≥ 1 m nuo krašto). Stūmimas (`knockback`) į
  bedugnę niekada nenumeta. `heights === null` – senieji plokšti gaubliai, jų elgesys nepakitęs
  (auksinės maišos `src/sim/height.test.ts`).
- `TileFlag.Fragile` arba zona su žyma `fragile` (be `fragile-safe`) – trapus ledas
  (`src/sim/fragile.ts`, bet kuriame gaublyje): pastovėjus `fragile.crackTime` s įtrūksta
  (`fragile:crack`), nuo užlipimo praėjus `fragile.breakTime` s lūžta (`fragile:break`, skylė –
  elfas krenta), po lūžio praėjus `fragile.regrowTime` s vėl užšąla (`fragile:regrow`). Pereiti
  nesustojant saugu. Pašalinus trapią zoną ar pridėjus saugią, jos padarytos skylės nelieka.
  `sim.fragile.collapse(tiles)` – tilto tarpatramis griūva iškart (purtymas).
- `WorldData.sites` – tikslų vietos (žibintai, dovanos ir jų atsarginės vietos, varpai, akmuo,
  aptvaras, elnias, tvenkinys). Plokščiame pasaulyje – `null`.
- Tinklelio pakeitimai žaidimo metu – per `setFlag` / lygio keitiklius (vėliau skleis `grid:changed`).

## Invariantai

- Deterministiška: ta pati `seed` + parinktys + kabliukai → identiškas `WorldData` (tikrinama).
  Atsitiktinumas tik iš `rng.fork('worldgen')` arba kabliukui perduoto `rng`.
- Be grafikos: jokių three.js scenos objektų, jokio DOM. Tinklai kuriami pateikimo kode iš duomenų.
- 1 plytelė = 1 m, terasos žingsnis 0,5 m, tinklelis – kvadratas, apkirptas `radius` plytelių
  apskritimu; plytelės (x, z) centras pasaulyje – (x − radius, z − radius).
- Pradžios, eglės aikštės ir tikslų plytelių niekada neužblokuoja daiktai, vanduo ar taisyklės.

## Spąstai

- Naujas atsitiktinis kvietimas ankstyvame etape pakeičia visus vėlesnius: naujai funkcijai duok
  savo `fork(raktas)`, kad senos sėklos išlaikytų išdėstymą.
- Kaimyniniai terasų lygiai turi skirtis ≤ 1, kitaip rampa jų nesujungs.
- Pakeista patikra gali tyliai sugadinti senas sėklas: paleisk 500 sėklų testą.
