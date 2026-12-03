# CLAUDE.md

**Supurtytos Kalėdos** – izometrinis, procedūriškai generuojamas kalėdinis žaidimas **sniego
gaublio viduje** (Three.js + TypeScript, vėliau Rapier), kuriamas lietuviškam mėnesio trukmės
žaidimų kūrimo iššūkiui. Žaidėjas – elfas, gelbstintis užkeiktus gaublius; kai džiaugsmas kyla,
Grinčas papurto gaublį, o kiekvienas purtymas sukelia įvykį. Kiekvienas kasdienis „Grinčo trukdis“
– tai `Rule` modulis, žaidime rodomas kaip prakeiksmo kortelė. **Visas projektas aprašytas
[`docs/PLAN.md`](docs/PLAN.md) (sprendimai – §0); prieš liesdamas sistemą perskaityk atitinkamą
skyrių.** Trukdžių žurnalas: [`docs/TRUKDZIAI.md`](docs/TRUKDZIAI.md).

**Originalūs organizatorių tekstai** (taisyklės, vertinimas, oficiali istorija „Pavogta žvaigždė“,
Grinčo žinutės) – [`docs/ISSUKIS.md`](docs/ISSUKIS.md). Tai kryptis, kuria žaidimas turi eiti:
vertinama, ar žaidimas „atitinka kalėdinę istoriją ir ją originaliai plėtoja“. Naujas
organizatorių žinutes pažodžiui pridėk ten su data.

**Siužetas ir pateikimas** (šukės gaubliuose, vietos, veikėjai, meniu kambarys, įskridimas,
grafikos profiliai, bibliotekos) – [`docs/ISTORIJA.md`](docs/ISTORIJA.md); jei PLAN prieštarauja,
galioja ISTORIJA. Kūrėjams skirtas Obsidian vault'as – [`lore/`](lore/README.md). Pakeitus istoriją,
atnaujink abu tame pačiame commit'e; vault'e nuorodos – įprastas markdown, ne `[[wikilinks]]`.

## Iššūkio taisyklės, svarbios kodui

- 21 trukdis, skelbiamas kiekvieną rytą 12-02 – 12-22. Galutinė riba **2027-01-04 23:59
  Europe/Vilnius**; vėlesni commit'ai nevertinami. Funkcijų užšaldymas – 01-02.
- **Nauji pakeitimai niekada negali sugadinti ankstesnių trukdžių ar funkcijų.** Vertinamas
  stabilumas ir žaidimas nuo pradžios iki galo be užstrigimų.
- **Vienas commit'as vienam trukdžiui.** Commit'ų istorija vertinama – švari ir nuosekli.
- Vertinama tik ši repozitorija ir jos README.
- Vienas kitas žmogus teikia PR; juos tikrina CI ir CodeRabbit, sujungiama „squash“ būdu.

## Komandos

```sh
pnpm install          # priklausomybės (pnpm 12, Node >= 24)
pnpm dev              # Vite kūrimo serveris
pnpm dev:tunnel       # Vite + Cloudflare quick tunnel (https adresas telefonui; reikia cloudflared)
pnpm build            # dist/ (base /christmas-project/)
pnpm preview          # dist/ per :4173
pnpm typecheck        # tsc --noEmit
pnpm lint             # eslint + prettier --check
pnpm format           # prettier --write
pnpm test             # vitest run (vienetų testai, simuliacija be grafikos)
pnpm test:e2e         # playwright prieš vite preview (pirma pnpm build)
pnpm check            # lint + typecheck + test + build + test:e2e (prieš kiekvieną commit'ą)
```

Pirmą kartą: `pnpm exec playwright install chromium`. Naršyklėje: `?debug=1` (`window.__game`),
`?seed=<n>`.

## Architektūros taisyklės

- **Simuliacija be grafikos ir deterministinė.** Kodas `src/{core,sim,world,nav,entities,stats,
zones,events,rules,goals,physics,input}` ir trukdžių logika turi veikti Node: jokio DOM, atvaizdavimo
  ar krovėjų. `three` matematikos klasės ir `import type` leidžiami.
- **Fiksuotas žingsnis 1/60 s.** Žaidimo logika vyksta simuliacijos žingsniuose; vaizdas
  interpoliuoja.
- **Žaidimo kodas niekada neskaito realaus laiko** (`Date.now`, `performance.now`, `setTimeout`
  logikai). Naudok `SimClock` / `Scheduler`. Laiką skaito tik `src/core/loop.ts` (ESLint tai tikrina).
- **Visas atsitiktinumas – iš sėklinio RNG** (`src/core/rng.ts`) per pavadintą `fork()`. Niekada
  `Math.random()`. Naujai sistemai – nauja šaka, ne svetima seka.
- **Rapier importuojamas tik `src/physics/`** (ESLint tai tikrina). Reljefo kolaideriai niekada
  nejuda; purtymas = pasukta gravitacija + impulsai. Zonos, sniegas ir kelio paieška – be Rapier.
- **Trukdžiai – tik per Rule API** `src/disruptions/NN-pavadinimas/`. Trukdis nekeičia kito trukdžio
  aplanko ir neprideda `if (ruleActive)` į branduolį. Trūksta kabliuko – pridėk bendrą kabliuką
  branduolyje (atskiras commit'as su testais).
- **Kiekvienas skaičius, kurį taisyklė gali keisti, yra stat'as** (`src/stats/`). Taisyklės keičia
  elgesį per stat'ų modifikatorius, zonas, kabliukus, purtymo įvykius / trigerius, įvesties
  transformacijas, vaizdo vietas.
- **Viskas, ką taisyklė registruoja, eina per jos `RuleContext`**, todėl išjungimas automatinis.
  Išjungta taisyklė neturi palikti pėdsakų.
- **Žaidėjui matomas tekstas – tik per `t('raktas')`**, raktai `src/i18n/lt.ts`. Jokių tekstų kode.
  Žaidimas tik lietuviškas.
- Pateikimas (`render`, `globe`, `camera`, `ui`, `audio`, `room`) skaito simuliacijos būseną ir
  įvykius; simuliacijos būsenos nekeičia, išskyrus per įvestį ar aiškias API.
- Išteklių adresai per `import.meta.env.BASE_URL`. Kiekvienas `public/` failas įrašomas `ASSETS.md`
  (tik CC0 / CC-BY arba DI sugeneruoti, su šaltiniu).
- Įrankiai užrakinti: TypeScript 6.0.x (typescript-eslint kol kas nepalaiko TS 7). Po 12-20
  priklausomybių neatnaujinti, nebent taisant klaidą. Build be įspėjimų.

## Platformos: kompiuteris ir telefonas

Žaidimas turi veikti **ir kompiuteryje (klaviatūra + pelė), ir telefone (lietimas, portretas ir
gulsčias)**. Tai galioja kiekvienam pakeitimui, trukdžiams ir UI – rašyk kodą abiem iš karto, o ne
„telefoną vėliau“.

- Įvestis – abstrakti: klaviatūra (`src/input/keyboard.ts`) ir lietimo valdikliai
  (`src/ui/touchControls.ts`: plaukiojanti lazdelė + kameros mygtukai) duoda tas pačias ašis ir
  veiksmus. Naujas veiksmas (pvz. sąveika) → klavišas **ir** lietimo mygtukas tame pačiame commit'e.
  Trukdžio `InputTransform` veikia abiem, nes keičia `InputFrame`, ne klavišus.
- Niekas nepriklauso tik nuo užvedimo pele (`hover`) ar klavišo: lietimo ekrane tą patį turi
  pasiekti bakstelėjimas. Mygtukų lietimo plotas ≥ 44 px.
- UI telpa į mažą ekraną: tikrink ~412×915 (portretas) ir ~915×412 (gulsčias); naudok
  `dvh`, `env(safe-area-inset-*)`, esamas `@media` taisykles `src/style.css`. Valdymo tekstai –
  atskiri raktai klaviatūrai ir lietimui (`menu.controls` / `menu.controlsTouch`).
- Našumas: telefonas – silpniausias įrenginys; nauji efektai turi pigų variantą.
- Testai: matomoms funkcijoms – e2e ir telefone (`tests/e2e/mobile.spec.ts`, Playwright projektas
  `mobile`, Pixel 7 su lietimu). Ranka – `pnpm dev:tunnel` ir atidaryk adresą telefone.

Modulių sutartys: `src/disruptions/CLAUDE.md`, `src/events/CLAUDE.md`, `src/physics/CLAUDE.md`,
`src/world/CLAUDE.md`, `src/stats/CLAUDE.md`.

## Trukdžio darbo eiga (trumpai; pilnai – PLAN §5)

Laiko riba: plona versija per 3 h, visa diena ≤ 5 h. Pirma – ploniausia veikianti versija.

1. Originalų tekstą įrašyk į `docs/TRUKDZIAI.md`; parašyk interpretaciją ir priėmimo kriterijų
   (tinka gaublio / purtymo idėjai, matomas, įveikiamas).
2. Susiek su sistemomis (PLAN §6). Trūksta kabliuko → pirma branduolys, atskiras commit'as.
3. `src/disruptions/NN-pavadinimas/index.ts` (`default export RuleDef`), įregistruok
   `src/disruptions/index.ts`.
4. Testai: pažodinis reikalavimas su tiksliais skaičiais + išjungimo testas; `allRules.test.ts`
   žalias; e2e `tests/e2e/trukdis-NN.spec.ts`, jei matoma žaidime.
5. Tekstai `rules.trukdisNN.{name,description,task}` → kortelė ir sąrašas.
6. Atnaujink `docs/TRUKDZIAI.md` ir README lentelę.
7. `pnpm check`, tada sužaisk gaublį su prakeiksmu (`?debug=1`).
8. Vienas commit'as, push, patikrink, kad CI žalias ir Pages atnaujinta.

## Prieš kiekvieną commit'ą

- `pnpm check` praeina be naujų įspėjimų. Niekada nekomituok neveikiančio ar netestuoto darbo.
- Pataisyta klaida → regresijos testas.
- Ko testai nepatikrina (vaizdas, garsas, pojūtis, kameros perėjimas, našumas) – pasakyk ir
  išvardyk, ką patikrinti ranka.
- Jokių sugeneruotų failų (`dist/`, `node_modules/`, `test-results/`, `playwright-report/`).
- Jokių paslapčių, raktų ar asmens duomenų.

## Commit'ai

- Conventional Commits, **viskas lietuviškai** (antraštė ≤ 72 simboliai, tekstas – kas ir kodėl,
  kaip pamatyti žaidime).
- Trukdžiai: `feat(trukdis-NN): <pavadinimas> – <kas padaryta>`, pvz.
  `feat(trukdis-01): Klampios pusnys – pusnys perpus sulėtina elfą`.
  Gilinimas: `feat(trukdis-NN): <pavadinimas> – pagilinta: <kas>`.
- Kiti: `feat(core|world|physics|globe|ui|audio|camera)`, `fix(...)`, `test`, `docs`, `ci`,
  `chore`, `perf`, `refactor`.
- Viena funkcija – vienas commit'as. Jokių `Co-Authored-By` eilučių.

## Kalba

- Kodas, identifikatoriai ir kodo komentarai – **angliškai**.
- Visa kita – **lietuviškai**: žaidimo tekstai, README, `docs/`, CLAUDE.md failai, commit'ai,
  PR aprašai. Taisyklingos raidės: ą č ę ė į š ų ū ž.
- Komentarai tik tada, kai kodas pats to nepasako (neakivaizdi priežastis, apėjimas, bibliotekos
  ypatybė).

## Kai neaišku

Skaityk `docs/PLAN.md`. Jei ten atsakymo nėra – klausk, o ne sugalvok apimties. Nepridėk funkcijų,
gaublių, mechanikų ar priklausomybių, kurių nereikia planui ar dabartiniam trukdžiui.
