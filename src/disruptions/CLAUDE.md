# src/disruptions/ – Grinčo trukdžiai

Vienas aplankas kiekvienam kasdieniam trukdžiui: `NN-pavadinimas/` (pvz. `01-klampios-pusnys/`),
`default export` – `RuleDef` su `kind: 'disruption'`, įregistruotas `index.ts`. Rule API:
`docs/PLAN.md` §3.15. Visų trukdžių žurnalas: `docs/TRUKDZIAI.md`.

## Sutartis

- `id: 'trukdis-NN'`, `day: NN`, `released: 'YYYY-MM-DD'`, `activation: { globes: [...] }` (gaubliai,
  kuriems prakeiksmas parinktas pagal temą; gaublio riba – `curseCap`, lentelė – PLAN §2); `name` / `description` /
  `task` – i18n raktai `rules.trukdisNN.*` faile `src/i18n/lt.ts` (`task` – originalus Grinčo
  įrašas pažodžiui).
- `setup(ctx)` viską registruoja per `ctx` (stat'ų modifikatoriai, zonos, `onTick`, `own`, vaizdo
  vietos; vėliau – purtymo įvykiai / trigeriai, įvesties transformacijos, kabliukai). Reljefo /
  išdėstymo pakeitimai – per `worldGen` kabliukus (jie vyksta prieš pasiekiamumo patikrą).
- Kat-scena ar galvosūkis, kurio niekas neturi pertraukti – `ctx.stage` (`src/sim/stage.ts`): kitos
  taisyklės ir purtymai laukia. `take` gali grąžinti `false` (vyksta purtymas, elfas apsvaigęs) –
  bandyk kitą žingsnį.
- Aplanko failai: `index.ts`, nebūtinas `logic.ts` (gryna, testuojama logika), `view.ts`
  (pateikimas, tik per `ctx.view`, kurio testuose nėra), `*.test.ts`.

## Invariantai

- Niekada nekeisk kito trukdžio aplanko. Niekada nepridėk `if (isActive('trukdis-xx'))` į
  branduolį – pridėk bendrą kabliuką (atskiras commit'as su testais).
- Išjungimas pilnas: po `deactivate` stat'ai, zonos, žingsnio kabliukai, indikatoriai ir objektai
  grįžta į pradinę būseną. Kiekviena taisyklė turi išjungimo testą.
- Veikia kartu su visomis kitomis taisyklėmis (`src/rules/allRules.test.ts` tai tikrina
  automatiškai) ir su bet kuria sėkla. Negali sukurti užstrigimo: niekada neužblokuoti pradžios,
  tikslų ar vienintelio kelio iki jų (`world.protectedTiles`).
- Deterministiška: atsitiktinumas tik iš `ctx.rng`, laikas tik iš `ctx.clock`.
- Pažodinė užduotis įvykdyta tiksliai ir patikrinta testu su tiksliais skaičiais.

## Spąstai

- `ctx.view` naudojimas be patikrinimo → testai be grafikos lūžta.
- Švelninimas, kuris tik artėja prie tikslo: pasiek jį tiksliai (fiksuotas žingsnių skaičius),
  kad testai ir pažodinis reikalavimas galiotų.
- Sumavimas: aiškiai nuspręsk, ar persidengiantys efektai sumuojasi (#1 – ne).
- Be kortelės tekstų ar README / TRUKDZIAI eilučių trukdis nėra padarytas.
