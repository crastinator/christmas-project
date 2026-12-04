# src/world/ – procedūrinis gaublio generatorius ir plytelių tinklelis

Gryna funkcija `generateWorld(opts, hooks) → WorldData` ir `TileGrid`. Projektas: `docs/PLAN.md`
§3.7–3.8. Dabar veikia laikinas `createFlatWorld` (plokščias apvalus pasaulis su aikšte, egle,
keliais ir nameliais); tikras generatorius – 12-04, su ta pačia `WorldData` forma.

## Sutartis

- Etapai tokia tvarka: `heightmap → terraces → biomes → pois → roads → goals → props → rules →
validate`. Taisyklės įsiterpia etape `rules` (pagal taisyklės id) per `WorldGenHook`.
- `validate` užlieja nuo pradžios per praeinamas plyteles (tas pats terasos lygis arba rampa).
  Kiekvienas POI ir tikslas pasiekiamas, eglės aikštė laisva. Nepavykus → `seed + 1` (iki 20
  kartų) → ranka sukurtas `fallback.ts`. Generavimas niekada nemeta klaidos kvietėjui.
- `WorldData.protectedTiles` – plytelės, kurių taisyklės niekada negali uždengti ar užblokuoti
  (pradžia, durys, tikslai).
- `WorldData.rocks` – uolos (`x`, `z`, `r`, `h` – iškyšos aukštis), kurias taisyklės gali
  „apkalti“ (trukdis #2). Kiekviena uola yra ir `obstacles` narys. Plokščiame pasaulyje jos stovi
  ne ant kelių, ≥ 1,2 m nuo kelių ir kitų uolų, toliau nuo namelių, pradžios ir krašto; turi savo
  `fork('rocks')`. Tikras generatorius uolomis pavers terasų skardžius su ta pačia forma.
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
