# src/stats/ – stat'ų grandinė

Kiekvienas žaidimo skaičius, kurį taisyklė ar palaiminimas gali pakeisti (greitis, matuoklio
pildymas, purtymo stiprumas, gravitacija, matomumas…), yra `StatId`, skaitomas per `stats.get()`
kiekvieną žingsnį. Projektas: `docs/PLAN.md` §3.10.

## Sutartis

- Bazinės reikšmės – `base.ts` (`BASE_STATS`; `StatId` = jo raktai); `addModifier(m)` grąžina
  atšaukimo funkciją.
- Skaičiavimo tvarka: `bazė → add → mul → cap (min/max) → final`. Fazės viduje – pagal
  `(order ?? 0, id)`. Modifikatoriaus `value` gali būti `StatContext` funkcija (`entity`).
- `view.visibility` (1 = aišku) skaito pateikimas: ekrano aptemimas `1 − max(0,25, v)`
  (`src/render/screenDim.ts`). Taisyklės jį tik daugina (`mul`), niekada ne `set` į 0.
- `explain(stat, entity)` grąžina kiekvieną žingsnį (derinimo skydeliui).

## Invariantai

- Deterministinė tvarka: niekada nepriklauso nuo registravimo ar objektų iteravimo tvarkos.
- `final` – efektams, kurie turi galioti tiksliai nepaisant kitų modifikatorių (trukdis #1: pusnyje
  greitis lygiai 0,5 × greičio už jos, net su palaiminimais ir ribomis).
- Modifikatorių id unikalūs (`<taisyklėsId>:<vardas>`); dublikatas meta klaidą.
- Pašalinus modifikatorių grįžtama tiksliai į ankstesnę reikšmę (niekas nekešuojama).
- Joks žaidimo kodas neįrašo skaičiaus, kuriam yra stat'as.

## Spąstai

- Du `final` daugikliai vienas kitą sudaugina. Jei efektas negali sumuotis su savimi, sujunk
  šaltinius viename modifikatoriuje (`min` per šaltinius), kaip #1 su persidengusiomis pusnimis.
- `set` ankstyvoje fazėje perrašomas vėlesnių fazių; griežtam perrašymui – `final` + `set`.
- Funkcinės reikšmės vykdomos kiekvieną žingsnį kiekvienai esybei: laikyk jas O(1).
- Naujas `StatId` → bazinė reikšmė ir derinimo skydelio įrašas tame pačiame commit'e.
