# Pagrindinis planas: „Supurtytos Kalėdos“

Viso iššūkio tiesos šaltinis (2026-12-01 → 2027-01-04 23:59, Europe/Vilnius).
Trukdžių žurnalas: [`TRUKDZIAI.md`](TRUKDZIAI.md). Taisyklės agentams: [`../CLAUDE.md`](../CLAUDE.md).
Originalūs organizatorių tekstai ir oficiali istorija: [`ISSUKIS.md`](ISSUKIS.md). Siužeto, meniu
kambario ir vaizdo sprendimai: [`ISTORIJA.md`](ISTORIJA.md) – **jei kas nors čia prieštarauja, galioja
ISTORIJA.md**. Žmonėms skirtas lore vault'as (Obsidian): [`../lore/`](../lore/README.md).

Kalba: viskas lietuviškai, išskyrus patį žaidimo kodą (identifikatoriai, kodo komentarai ir
TypeScript sąsajos žemiau lieka angliškai).

Bibliotekų versijos ir API patikrinti npm / GitHub 2026-12-02.

---

## 0. Priimti sprendimai (2026-12-02)

| Klausimas                | Sprendimas                                                                                     |
| ------------------------ | ---------------------------------------------------------------------------------------------- |
| Pavadinimas              | **Supurtytos Kalėdos**                                                                         |
| Žaidimo trukmė           | **4 gaubliai** (3 + Grinčo gaublys), ~25–35 min                                                |
| Pralaimėjimas            | Jokio „game over“, tik nesėkmės (atsitraukimai)                                                |
| Kaip atsiranda trukdžiai | **Su laiku**: atrakinami dienų tvarka, purtymai atneša naujus (žr. §2)                         |
| Kiti PR teikėjai         | Vienas kitas žmogus; jo PR tikrina CI ir **CodeRabbit**, sujungiama „squash“ būdu              |
| Kalba žaidime            | **Tik lietuvių**                                                                               |
| Derinimo skydelis        | Veikia ir galutinėje versijoje su `?debug=1`                                                   |
| Ištekliai                | Tinka ir DI sugeneruoti, ir laisvos licencijos (CC0 / CC-BY); muzika – iš interneto, CC0/CC-BY |
| Silpniausias kompiuteris | Tipinis nešiojamasis (Ryzen 5 3500U / 3600 klasės CPU, integruota grafika)                     |
| Platformos (12-03)       | **Kompiuteris ir telefonas** (lietimas, portretas ir gulsčias); kiekvienas pakeitimas – abiem  |
| `.gitignore`             | Pakeistas į Node/Vite (padaryta)                                                               |
| TypeScript               | 6.0.x (TS 7 kol kas nepalaiko typescript-eslint)                                               |
| Kalba repozitorijoje     | Commit'ai, dokumentai, README, CLAUDE.md – lietuviškai; kodas ir kodo komentarai – angliškai   |
| Commit'ų antraštės       | `feat(trukdis-01): Klampios pusnys – pusnys perpus sulėtina elfą` (viskas lietuviškai)         |
| Grinčas                  | Savo išvaizdos (ne Seuss / filmo); **kalba trumpomis frazėmis** tarp gaublių ir per purtymus   |
| Elfo vardas              | **Šiaudinukas**                                                                                |

---

## 1. Vizija

**Pristatymas.** Gruodžio 23-iosios naktį Grinčas sudaužė Kelrodę žvaigždę į 12 šukių (oficiali
issūkio istorija). Mūsų posūkis: jis **užbūrė keturias vietas į sniego gaublius** ir paslepė šukes
juose. Tu – elfas **Šiaudinukas**: įšok į kiekvieną gaublį ant Kalėdų Senelio kabineto palangės,
surink šukes ir ištverk Grinčo pyktį: kai džiaugsmo pasidaro per daug, jis **supurto gaublį**, ir
pasaulis viduje pasikeičia. Kiekvienas kasdienis „Grinčo trukdis“ – dar vienas jo prakeiksmas.
Iki Kūčių vidurnakčio reikia surinkti visas 12 šukių ir sužinoti, ką Kalėdų Senelis padarė prieš
50 metų.

**Kodėl tai tinka iššūkiui.** Grinčas – ne tik puošmena, o sistema, kuri ir sukuria trukdžius.
Kiekvienas trukdis žaidime yra **Grinčo pasirašyta prakeiksmo kortelė**, todėl vertintojas mato
visus juos viename sąraše, o purtymas yra natūrali priežastis bet kokiam pokyčiui (naujos zonos,
priešai, apversti valdymai, rūkas…).

**Lengva istorija (4 gaubliai, 5 taktai).**

1. _Įžanga (meniu kambarys)._ Kalėdų Senelio kabinetas: palangė su 4 gaubliais, už lango tuščia
   žvaigždės vieta, židinys, laikrodis, ant stalo Grinčo žemėlapis su rašteliu. Paskutinis gaublys
   tamsus ir dvelkia Grinču (matomas nuo pradžios).
2. _Gaubliai 1–3._ Elfas atlieka užduotis (žiburiai, dovanos, eglutė), o kiekviena užduotis atveria
   žvaigždės šukę (3 gaublyje). Grinčas stebi pro stiklą, jo pykčio matuoklis kyla; jis papurto
   gaublį ir palieka prakeiksmą. Po gaublio – prisiminimo scena apie paslaptį prieš 50 metų. Tarp gaublių ir per
   purtymus Grinčas taria **trumpas frazes** („Per daug triukšmo!“, „Še tau pusnių!“).
3. _Grinčo gaublys (paskutinis)._ Tamsus vėjuotas kalnas su vienu nameliu. Čia gali pasirodyti
   visi atrakinti prakeiksmai. Tikslai: uždegti jo namo žiburius, nunešti dovaną, papuošti kreivą
   eglutę.
4. _Pabaiga._ Atlikus paskutinį tikslą Grinčo matuoklis perpildomas – virsta širdele; jis liaujasi
   purtęs, žvaigždė už lango susideda ir nušviečia Ledinį kalną, laikrodis muša vidurnaktį (žr.
   [`ISTORIJA.md`](ISTORIJA.md) „Finalas“).
5. _Titrai._ Visų trukdžių sąrašas („Grinčo trukdžiai, kuriuos įveikei“), išteklių autoriai,
   iššūkio paminėjimas.

Lietuviškas koloritas: šiaudinukai kaip eglutės papuošimai, Kūčių stalas Grinčo namelyje, Kalėdų
Senelio rogės viename gaublyje.

**Intelektinė nuosavybė.** Iššūkis vadina jį „Grinču“, tad vardą naudojame, bet išvaizda – mūsų
(ne Seuss / filmo personažas): jokio žalio kailio, jokių filmo išteklių ar citatų.

---

## 2. Pagrindinis ciklas ir progresas

### Ciklas viename gaublyje

```
Įeinama į gaublį (sėkla) ──► rodomi 3 tikslai ──► žaidžiama: vaikščioti, sąveikauti, rinkti
        ▲                              │ kiekvienas džiaugsmo veiksmas pildo Grinčo matuoklį
        │                              ▼
        │       matuoklis pilnas ─► PURTYMAS ─► įvykis (bendras arba trukdis) + gal naujas prakeiksmas
        │                              │
        │                              ▼
        │                   visi tikslai atlikti ─► pasirink 1 iš 3 palaiminimų ─► gaublys ant palangės
        └───────────────────────────────────────────────────────────────────────────── kitas gaublys
```

### Žaidimo struktūra (pirmam ėjimui ~25–35 min)

| Gaublys | Pavadinimas (juodraštis) | Spindulys (plytelės) | Tikslai              | Aktyvių prakeiksmų riba | Laikas   |
| ------- | ------------------------ | -------------------- | -------------------- | ----------------------- | -------- |
| 1       | Užburtas eglių miškas    | 12                   | 3 (vienas mokomasis) | 3                       | 5–7 min  |
| 2       | Užšalę ežerai            | 13                   | 3                    | 4                       | 6–9 min  |
| 3       | Griūvantys ledo tiltai   | 15                   | 3                    | 5                       | 7–9 min  |
| 4       | Grinčo ola               | 15                   | 3 fiksuoti istorijai | 6                       | 8–10 min |

Kiekvienas atliktas tikslas atveria vieną žvaigždės šukę: 4 gaubliai × 3 tikslai = 12 šukių.

- **Tikslai** – iš duomenų sąrašo (`src/goals/defs.ts`): uždegti namų žiburius, surinkti dovanas ir
  nunešti prie eglutės, pakabinti šiaudinukus, pažadinti šiaurės elnius varpeliu, nukasti kelią.
  Naujas tikslas = naujas `GoalDef` įrašas.
- **Grinčo matuoklis** (0–100): pildosi nuo džiaugsmo veiksmų (stat'as `grinch.meterGain`).
  Pilnas → purtymas, matuoklis grįžta į 0. Tikimasi 3–4 purtymų per gaublį.
- **Palaiminimai** (po kiekvieno gaublio pasirenkamas 1 iš 3, pagal sėklą): stat'ų patobulinimai,
  įrankiai (sniego kastuvas nukasa pusnis, žibintas praplečia matomumą), prakeiksmų atsvaros.
  Palaiminimai – tai `Rule` su `kind: 'blessing'`.

### Prakeiksmai atsiranda su laiku

- Prakeiksmai **atrakinami dienų tvarka** (#1, #2, #3…), todėl žaidimas atpasakoja iššūkį
  chronologiškai. 1 gaublys prasideda su #1.
- **Kiekvienas purtymas atrakina 1–2 naujus prakeiksmus** (Grinčas juos paskelbia trumpa fraze ir
  kortele). Atrakinti prakeiksmai lieka aktyvūs ir kituose gaubliuose.
- **Kiekvienam gaubliui prakeiksmai parinkti ranka pagal temą** (sprendimas 2026-12-19, vietoj
  „naujausi išstumia seniausius“): `RuleDef.activation.globes` išvardija gaublius. Vienu metu
  aktyvių prakeiksmų riba – 3 / 4 / 5 / 6 (`curseCap`), ir parinkta niekada nedaugiau
  (`allRules.test.ts` tai tikrina); jei vis dėlto viršytų, seniausi „užmiega“. Prakeiksmai su
  `conflicts` niekada neaktyvūs kartu.
- Grinčo gaublyje garantuotai atrakinti visi išleisti prakeiksmai (jei ėjimo metu nespėta –
  likusieji atrakinami įėjus).
- Meniu skiltis **„Grinčo trukdžiai“** (katalogas) rodo visus išleistus prakeiksmus su mygtuku
  „Išbandyti“ – trumpas gaublys tik su tuo prakeiksmu, kad vertintojai galėtų greitai pamatyti
  kiekvieną.

Dabartinė (12-11) versija: žaidžiami visi keturi gaubliai, ola – aukštas Ledinis kalnas su atskira
Grinčo sale. Pirmą kartą įveikus olą, rodomas finalas (12-22, `src/cutscene/finale.ts`).
„Žaisti“ veda į pirmą neįveiktą,
įveiktus galima žaisti iš naujo. Prakeiksmai gaubliuose (riba 3 / 4 / 5 / 6):

| Gaublys         | Prakeiksmai                                                                |
| --------------- | -------------------------------------------------------------------------- |
| 1 Eglių miškas  | #11 Ledo kerai, #15 Užburtos eglės, #18 Grinčo šuo                         |
| 2 Užšalę ežerai | #1 Klampios pusnys, #4 Apversti ženklai, #8 Pūga, #12 Sniego seniai sargai |
| 3 Ledo tiltai   | #1, #3 Anglių lietus, #4, #5 Trys rakto dalys, #16 Sugadintos dovanos      |
| 4 Grinčo ola    | #2 Varvekliai, #5, #8, #9 Žalias rūkas, #14 Grinčo juokas, #17 Lavina      |

Katalogo „Išbandyti“ paleidžia 1-ąjį gaublį tik su tuo prakeiksmu;
`?debug=1&globe=3&curse=trukdis-NN` leidžia pasirinkti tiltus ir vieną prakeiksmą. Bandomasis
ėjimas progreso nesaugo (žvaigždės ir prisiminimo nėra). Purtymas parodo dar nerodyto aktyvaus
prakeiksmo kortelę; atrakinimas per purtymus – būsimo `CurseDirector` darbas.

### Laimėjimas ir nesėkmės

- **Laimėjimas:** įveiktas Grinčo gaublys → pabaiga → titrai. Ėjimas išsaugomas kaip baigtas;
  naują galima pradėti su nauja sėkla.
- **Jokio „game over“.** Nesėkmės vietinės ir atitaisomos: pataikius pavojui elfas išmeta nešamus
  daiktus vietoje; pauzės meniu visada siūlo **„Grįžti prie eglės“**; iškritus už ribų –
  automatinis sugrąžinimas. Jei trukdis prideda laiko ribą, pasibaigus laikui Grinčas pavagia to
  tikslo progresą, bet niekada viso ėjimo.

---

## 3. Sistemų projektas

### 3.0 Architektūra

Du sluoksniai, atskirti aplankų taisyklėmis:

- **Simuliacija** (be grafikos, deterministinė): pasaulis, esybės, stat'ai, zonos, fizika,
  įvykiai, taisyklės, tikslai. Veikia Node aplinkoje per Vitest be atvaizdavimo ir DOM. Gali
  importuoti `three` _matematikos_ klases (`Vector3`, `Quaternion`, `MathUtils`) ir `import type`
  bet kurių tipų, bet ne `WebGLRenderer`, medžiagų, krovėjų ar DOM.
- **Pateikimas**: atvaizdavimas, gaublio vaizdas, kameros, dalelės, UI, garsas. Skaito simuliacijos
  būseną ir klausosi įvykių; simuliacijos būseną keičia tik per įvesties veiksmus ar aiškias API.
  Taisyklės vaizdo dalis (`view.ts`) gali naudoti `three`, bet tik per `ctx.view`, kurio nėra
  testuose be grafikos.

```
            įvesties veiksmai                   įvykiai (mitt)
 Įvestis ───────────────────► Simuliacijos žingsnis ──────────────► Vaizdas, HUD, garsas
 (klaviatūra, pelė,            (60 Hz fiksuotas)                     (kiekvienas kadras,
  pultas, testų botas)         taisyklės + sistemos                   interpoliuota)
                                     ▲
                      RuleManager ───┘ registruoja modifikatorius, zonas, įvykius, trigerius, kabliukus
```

### 3.1 Pagrindinis ciklas ir fiksuotas žingsnis (`src/core/loop.ts`, `src/sim/clock.ts`) – įgyvendinta

- Vienintelė vieta, skaitanti realų laiką (`requestAnimationFrame` laiko žymė, `performance.now()`).
- Fiksuotas žingsnis `DT = 1/60`, kaupiklis, daugiausia 5 žingsniai per kadrą (likutis išmetamas),
  atvaizdavimo interpoliacija `alpha = acc / DT`.
- Atvaizdavimui kadro trukmė apribota iki 0,25 s; raiškos valdiklis naudoja neapribotą trukmę.
- Simuliacijos laikas = `tick * DT`; visi žaidimo laikmačiai naudoja `SimClock`.

```ts
export const DT = 1 / 60;

export interface SimClock {
  readonly tick: number;
  readonly time: number; // tick * DT
}

export function consumeFrame(acc: number, frameDt: number): { steps: number; acc: number };

export class FixedLoop {
  constructor(
    tick: () => void,
    frame: (alpha: number, frameDt: number, rawFrameDt: number) => void,
  );
  start(): void;
  stop(): void;
}

export interface Scheduler {
  // sim-time timers, owned per globe, cleared on teardown
  after(seconds: number, fn: () => void): () => void;
  every(seconds: number, fn: () => void): () => void;
}
```

`Scheduler` įgyvendintas 12-03 (`src/sim/scheduler.ts`): laikas sveikais žingsniais (bent 1),
tvarka – pagal žingsnį, po to pagal sukūrimą; taisyklės naudoja `ctx.scheduler`, laikmačiai
atšaukiami išjungus taisyklę. Laikmačiai vykdomi žingsnio pradžioje.

Žingsnio tvarka (fiksuota, `src/sim/simulation.ts`):
`įvestis → taisyklių 'pre' → judėjimas (stat'ai + zonos) → physics.step → jutikliai → tikslai →
shakeDirector → taisyklių 'post' → įvykių išsiuntimas`.

### 3.2 Žaidimo būsenų mašina (`src/app/state.ts`)

```
Boot ─► Loading ─► Menu ─► TransitionIn ─► Playing ⇄ Paused
                    ▲                          │
                    │                          ▼ (tikslai atlikti)
                    │                   BlessingPick ─► TransitionOut ─► Sill ──┬─► TransitionIn (kitas gaublys)
                    └──────────────────────────────────────────────────────────┴─► Ending ─► Credits ─► Menu
```

```ts
export type GameState =
  | 'Boot'
  | 'Loading'
  | 'Menu'
  | 'TransitionIn'
  | 'Playing'
  | 'Paused'
  | 'BlessingPick'
  | 'TransitionOut'
  | 'Sill'
  | 'Ending'
  | 'Credits';

export interface StateMachine {
  readonly current: GameState;
  go(next: GameState, payload?: unknown): void; // throws on an illegal transition
  can(next: GameState): boolean;
}
```

Leistini perėjimai – lentelė; neleistinas perėjimas meta klaidą ir yra testuojamas. `Loading`
apima `await RAPIER.init()` ir išteklių įkėlimą su progreso juosta. Įgyvendinta (12-02): `Menu` → `TransitionIn` →
`Playing` (`src/app/state.ts`). **12-04:** `Playing ⇄ Paused`, `Playing | Paused → TransitionOut`
(išskridimas – įskridimo kelias atgal), `TransitionOut → Sill` (3 šukės išskrenda pro langą į
žvaigždės vietą, žvaigždė prisipildo n/12, laikrodis pasistumia valanda, prie gaublio sušvinta
šukė) `→ Memory` (prisiminimo kat-scena `src/cutscene/memory*.ts`, finalas `finale.ts`,
`src/room/memoryStage.ts`) `→ Menu`. Išėjus per pauzę –
`TransitionOut → Menu` be išsaugojimo. `BlessingPick`, `Ending`, `Credits` – vėliau. Kiekvienas
įskridimas po pirmo kuria naują simuliaciją (naujas miškas, jei nėra `?seed=`).

### 3.3 Įvestis (`src/input/`)

Abstraktūs veiksmai; žaidimo kodas niekada neskaito klavišų tiesiogiai.

Įgyvendinta (12-03, `src/input/actions.ts`): `Action`, `InputFrame.pressed` / `held`,
`InputTransform` (tvarka – `priority`, po to `id`; taikoma prieš `pre` fazę). Taisyklės:
`ctx.input.addTransform()` ir `ctx.input.current`. Klaviatūra ir lietimas duoda tuos pačius veiksmus.

```ts
export type Action =
  | 'interact'
  | 'useTool'
  | 'ringBell'
  | 'rotateCamLeft'
  | 'rotateCamRight'
  | 'pause'
  | 'confirm'
  | 'cancel'
  | 'toggleCurses';

export interface InputFrame {
  moveX: number; // world-space direction, length <= 1 (already rotated for the iso camera)
  moveZ: number;
  pressed?: ReadonlySet<Action>; // edge-triggered, buffered between frames
  held?: ReadonlySet<Action>;
}

/** Rules can bend input (reversed controls, delay, drift). Applied in priority order. */
export interface InputTransform {
  id: string;
  priority: number;
  apply(frame: InputFrame, clock: SimClock): InputFrame;
}
```

Klavišai: WASD / rodyklės – judėti, Q/E – sukti kamerą, Esc – pauzė, Tab – prakeiksmų sąrašas
(padaryta); sąveika bus Space, įrankis – F. Pelė – UI ir gaublio purtymas meniu. Žaidimų pultas
(Gamepad API) – nebūtinas.

Telefone (padaryta 12-03, `src/ui/touchControls.ts`): plaukiojanti lazdelė – pirštas bet kur ekrane
ir vilkti (analoginė, su negyvąja zona, `src/input/stick.ts`), ⟲ ⟳ mygtukai suka kamerą. Valdikliai
atsiranda, kai ekranas lietimo (`pointer: coarse`) arba po pirmo prisilietimo. Kiekvienas naujas
veiksmas gauna ir lietimo mygtuką (CLAUDE.md, „Platformos“).
Mygtukas kairiame viršutiniame kampe įjungia visą ekraną (Fullscreen API: Android naršyklės; iPhone
Safari jo nepalaiko, todėl ten mygtuko nėra). Paspaudimai kaupiami iki kito žingsnio, todėl trumpas paspaudimas
niekada neprarandamas.

### 3.4 Izometrinė kamera ir CameraDirector (`src/camera/`)

- Žaidime: `OrthographicCamera`, tikra izometrija: azimutas 45° + k·90°, pakilimas
  `atan(1/√2) ≈ 35,264°`. Q/E suka 90° žingsniais su švelninimu; įvestis sukasi kartu (padaryta
  `src/render/gameView.ts`, bus perkelta į `src/camera/`).
- Seka žaidėją su švelniu vėlavimu; ribojama gaublio apskritimu.
- Objektai tarp kameros ir žaidėjo (eglės, namai) išblunka (`uOcclusion` uniform, spindulys nuo
  kameros iki žaidėjo prieš `occluder` žymėtus objektus).

```ts
export type ShotId = 'room.wide' | 'room.globe' | 'globe.iso' | 'room.sill' | 'ending.pullback';

export interface CameraDirector {
  readonly active: THREE.Camera;
  cut(shot: ShotId): void;
  transition(to: ShotId, opts?: { duration?: number; skippable?: boolean }): Promise<void>;
  skip(): void;
  addModifier(m: CameraModifier): () => void; // rules: zoom, lock rotation, wobble
}
```

**Įskridimas (meniu → žaidimas)**, `transition('globe.iso')`:

1. Kelias (Catmull-Rom per 3–4 taškus) nuo kambario kadro link gaublio, baigiasi izometrine kryptimi.
2. Paskutiniuose 60 % – „dolly zoom“: kadro aukštis `H` (gaublio skersmuo ekrane) pastovus,
   `d = H / (2·tan(fov/2))`, FOV 50° → 6°, todėl perspektyva artėja prie ortografinės. Su 0,3 m
   gaubliu galutinis atstumas ≈ 2,9 m – kambarys turi tilpti (sienos vienpusės, į vidų).
3. Ties FOV 6° perjungiama į ortografinę kamerą su `orthoHeight = H`; tuo pačiu metu gaublio vidus
   perkeliamas iš kambario scenos (sumažintas) į žaidimo sceną (mastelis 1, 1 plytelė = 1 m).
   Sniego blyksnis pro stiklą (200 ms) paslepia perjungimą.
4. Ortografinis priartinimas iki žaidimo mastelio.

Trukmė 2,2 s; `prefers-reduced-motion` → 0,6 s perėjimas be kelio. Galima praleisti. Išskridimas –
atvirkščiai, baigiasi `room.sill`, kur baigtas gaublys padedamas atgal ant palangės.

### 3.5 Įvykių magistralė (`src/events/bus.ts`) – įgyvendinta bazė

Įgyvendinta (12-03): `EventBus` (eilė, išsiunčiama žingsnio gale), `HookBus` (prioritetai),
įvykiai `rule:activated/deactivated`, `zone:enter/exit` (žaidėjui), `player:respawn` ir kabliukas
`respawn:before`; taisyklės juos naudoja per `ctx.events` / `ctx.hooks` (išvaloma automatiškai).
Likę įvykiai ir kabliukai pridedami kartu su jų sistemomis.

**Gyvybės** (12-19, #17): gaublys prasideda su 3 širdelėmis (rodomos tikslų kortelėje šalia
šukių). Taisyklė smūgį žymi `ctx.hurt()` (`Simulation.hurt`): −1 širdelė, bet ne dažniau kaip kas
1 s (`HURT_GRACE`) ir ne ore, įvykis `player:hurt`. Paskutinė – `player:faint`: tikslai numeta tai, ką elfas
neša (dovana lieka ten, kur jis krito; lenta, žarija, šiaudai ir olos daiktai grįžta į vietas), elfas atsibunda
prie pradžios (`player:respawn`, priežastis `fainted`), širdelės vėl 3. Žaidimas nesibaigia.

`mitt` su tipizuotu įvykių žemėlapiu „iššauk ir pamiršk“ pranešimams, plius maža tvarkinga
`HookBus` dalykams, kuriuos taisyklė turi galėti **pakeisti ar atšaukti**.

```ts
export type Events = {
  'state:changed': { from: GameState; to: GameState };
  'globe:entered': { index: number; seed: number };
  'globe:completed': { index: number };
  'goal:progress': { goalId: string; current: number; target: number };
  'goal:completed': { goalId: string };
  cheer: { amount: number; source: string };
  'grinch:meter': { value: number; max: number };
  'grinch:line': { key: StringKey }; // short Grinch speech line
  'shake:requested': { source: ShakeSource; strength: number };
  'shake:started': { strength: number };
  'shake:peak': { strength: number; eventId: string | null };
  'shake:settled': {};
  'curse:unlocked': { ruleId: string };
  'zone:enter': { zoneId: string; entityId: EntityId; tags: readonly string[] };
  'zone:exit': { zoneId: string; entityId: EntityId; tags: readonly string[] };
  interact: { entityId: EntityId; targetId: EntityId };
  'item:picked': { entityId: EntityId; itemId: EntityId; kind: string };
  'item:dropped': { entityId: EntityId; itemId: EntityId; kind: string };
  'player:respawn': { reason: 'fell' | 'stuck' | 'hazard' };
  'rule:activated': { ruleId: string };
  'rule:deactivated': { ruleId: string };
  'blessing:chosen': { ruleId: string };
  'ui:toast': { key: StringKey; params?: Record<string, string | number> };
};

export type Hooks = {
  'interact:before': { actor: EntityId; target: EntityId; cancel(): void };
  'cheer:before': { amount: number; source: string; setAmount(n: number): void };
  'shake:before': {
    source: ShakeSource;
    strength: number;
    cancel(): void;
    setStrength(n: number): void;
  };
  'respawn:before': { reason: string; setPosition(p: Vector3): void };
};
export interface HookBus {
  tap<K extends keyof Hooks>(k: K, priority: number, fn: (e: Hooks[K]) => void): () => void;
  run<K extends keyof Hooks>(k: K, e: Hooks[K]): Hooks[K];
}
```

Simuliacijos įvykiai kaupiami žingsnio metu ir išsiunčiami jo gale, todėl tvarka deterministinė.

### 3.6 Sėklinis RNG (`src/core/rng.ts`) – įgyvendinta

mulberry32 su pavadintomis **šakomis**: nauja sistema niekada nepakeičia kitos sekos.

```ts
export interface Rng {
  next(): number; // [0, 1)
  int(minIncl: number, maxIncl: number): number;
  range(min: number, max: number): number;
  pick<T>(items: readonly T[]): T;
  chance(p: number): boolean;
  shuffle<T>(items: T[]): T[];
  fork(key: string): Rng; // seed = hash32(parentSeed, key), independent of consumption
}
export function createRng(seed: number): Rng;
export function hash32(...parts: (number | string)[]): number;
export function randomSeed(): number; // crypto, only for a new run
```

Sėklos: `runSeed` (atsitiktinė naujam ėjimui, rodoma pauzėje, galima `?seed=`), gaublio sėkla
`hash32(runSeed, globeIndex)`, šakos `worldgen`, `shake`, `goals`, `blessings`, `rule:<id>`, `fx`.
ESLint draudžia `Math.random`, `Date.now`, `performance.now` už `src/core/loop.ts` ir `rng.ts`.

### 3.7 Pasaulio generatorius (`src/world/`)

Gryna funkcija iš sėklos ir parinkčių į `WorldData`; etapai pavadinti, kad taisyklės galėtų
įsiterpti. **Įgyvendinta (12-04), hibridinis variantas** – žemiau aprašyta pradinė schema, o
tikrasis 1-ojo gaublio generatorius `src/world/generate.ts` nuo jos skiriasi taip:

- **Vaikščiojamos grindys – vienas lygis (y = 0).** Terasos (žingsnis 0,5 m) – tai užblokuotos,
  miškingos kalvos, kylančios link stiklo; elfas ant jų nelipa. Taip senieji trukdžiai (pusnys,
  varvekliai, anglys) veikia be pakeitimų, o kelio paieškai ir zonoms nereikia rampų.
- **Ranka sukurti šablonai** (`templates.ts`): kaimelio aikštė su 4 žibintais, 3 nameliai, varpų
  giraitė su akmeniu, elnio aptvaras. Sėkla parenka jų kampus, reljefą, mišką, kelius, tvenkinį,
  dovanų vietas ir dekoracijas.
- Keliai – Dijkstra (kalvos kerta brangiau) nuo kiekvienos vietos iki eglės; kelias išlygina kalvą.
- **Patikra** – užliejimas (`src/nav/reach.ts`) su elfo spinduliu per kliūtis; nepavykus pirmiausia
  nuimamos dekoracijos, tada `seed + 1` (iki 20), tada `fallback.ts` (tie patys šablonai,
  fiksuoti kampai). 500 sėklų testas: 0 atsarginių, ~4 ms pasauliui.
- Uolos trukdžiui #2: bent 2, su laisvomis grindimis aplink; jei vietos trūksta, kalva aplink uolą
  nukasama.
- Vaizdas (`src/render/levelView.ts`) iš duomenų stato reljefą (viena tinklo dalis), egles ir
  smulkius daiktus per `InstancedMesh`, namelius, žibintus ir varpus – po vieną sujungtą tinklą.
- **3-iasis gaublys (12-08)** – `src/world/bridges.ts`: ne triukšmas, o stačiakampių stulpų
  medis – kiekvienas naujas stulpas prijungiamas prie esamo vienos plytelės pločio tiltu išilgai
  x arba z, su bent viena bedugnės plytele tarp dalių. Stulpas gali turėti rampą į aukštesnę
  pakopą (lygiai 0–3, 1 m). Patikra užlieja abi sugriuvusio tilto būsenas; 500 sėklų – 0
  atsarginių.
- **4-asis gaublys (12-10, perdirbta 12-11)** – `src/world/cave.ts`: Ledinis kalnas gaublio
  viduryje – viena atbraila (~2,5 m pločio) spirale du kartus apsivija viršūnę. Kiekvienoje
  ketvirčio linijoje (viršūnės eilutėje / stulpelyje) – viena rampa per atbrailos vidurį (+1 m),
  šalia – uolos laiptelis, nuo kurio galima nušokti (`drops`); 8 rampos, žiotys 8 m aukštyje, tarp
  vijų – 4 m uolos. Viršūnėje iškirsta apvali Grinčo salė (spindulys 3,35, ≥ 30 plytelių),
  koridorius ketvirčio linija į žiotis, jo galas – varveklių uždanga (`laterFloor`). Plyšiai – tik
  atbrailos išoriniame krašte (skylė + trapus ledas, niekada ne vienintelis kelias), slidaus ledo
  lopai, trys fakelai po 2, 4 ir 6 rampų, iškyšos (#2) uolose 2,1 m virš atbrailos ir salės
  skliaute. Patikra užlieja abi uždangos būsenas be trapaus ledo; 500 sėklų – 0 atsarginių,
  ~4 ms pasauliui.

```ts
export interface WorldGenOptions {
  seed: number;
  globeIndex: number;
  radius: number; // tiles
  terraceLevels: number; // e.g. 4
  biomeSet: BiomeId[];
  goals: GoalDefId[];
}

export interface WorldDraft {
  grid: TileGrid;
  pois: Poi[]; // tree (centre), houses, lake, reindeer pen, spawn
  roads: TilePath[];
  props: PropSpawn[];
  goalTargets: GoalTargetSpawn[];
  zones: ZoneSpec[];
  protectedTiles: Set<number>; // spawn, doorsteps, goal targets
  rng: Rng; // fork 'worldgen'
}

export type GenStage =
  'heightmap' | 'terraces' | 'biomes' | 'pois' | 'roads' | 'goals' | 'props' | 'rules' | 'validate';

export interface WorldGenHook {
  ruleId: string;
  stage: Exclude<GenStage, 'validate'>;
  apply(draft: WorldDraft, rng: Rng): void;
}

export function generateWorld(opts: WorldGenOptions, hooks: readonly WorldGenHook[]): WorldData;
```

Etapai:

1. **heightmap** – simplex-noise fBm (3 oktavos) × radialinis kritimas, šiek tiek pakeliantis kraštą.
2. **terraces** – kvantavimas į `terraceLevels` (žingsnis 0,5 m); kaimyninės plytelės skiriasi ne
   daugiau kaip vienu lygiu; ten, kur kelias kerta lygį, – rampa.
3. **biomes** – antras triukšmo laukas: sniegynas, pušynas, užšalęs ežeras (lygis 0), kaimelis.
4. **pois** – eglė centre ant aikštės; namai / aptvaras / ežeras Poisson disko atranka; pradžia
   prie eglės.
5. **roads** – A\* nuo eglės iki kiekvieno POI (pigiau lygiu), išpjaunami keliai ir rampos.
6. **goals** – tikslų taškai pagal pasirinktus `GoalDef`.
7. **props** – medžiai, akmenys, tvoros, laisvi fizikos daiktai (dovanos, statinės, rogutės).
8. **rules** – aktyvių taisyklių `WorldGenHook` pagal taisyklės id. Reljefą keičiančios taisyklės
   tai daro čia, _prieš_ patikrą.
9. **validate** – užliejimas nuo pradžios per praeinamas plyteles (tas pats lygis arba rampa);
   kiekvienas POI ir tikslas turi būti pasiekiamas. Nepavykus – `seed + 1` (iki 20 kartų), po to
   ranka sukurtas saugus išdėstymas (`src/world/fallback.ts`). Generavimas niekada neužblokuoja
   žaidimo.

### 3.8 Plytelės ir kelio paieška (`src/world/grid.ts`, `src/nav/`)

```ts
export const TileFlag = { Walkable: 1, Road: 2, Plaza: 4, Blocked: 8 } as const; // + Water, Ice, Ramp later

export class TileGrid {
  readonly size: number; // square side, clipped to a circle
  readonly radius: number;
  readonly flags: Uint8Array;
  idx(x: number, z: number): number;
  pos(idx: number): TilePos;
  inGlobe(x: number, z: number): boolean;
  worldToTile(wx: number, wz: number): TilePos | null;
  worldToIndex(wx: number, wz: number): number; // -1 outside
  tileCenter(x: number, z: number): { x: number; z: number };
  has(idx: number, flag: TileFlag): boolean;
  setFlag(idx: number, flag: TileFlag, on: boolean): void;
  indices(pred?: (idx: number) => boolean): number[];
}

export interface NavQuery {
  findPath(
    from: TileRef,
    to: TileRef,
    opts?: { costFn?: (t: TileRef) => number },
  ): TileRef[] | null;
  reachable(from: TileRef): Uint8Array; // flood-fill mask: validation and the "stuck" check
}
```

A\* su dvejetaine krūva, 4 kaimynai + rampos; numatyta kaina prideda zonų greičio daugiklį
(pusnis kainuoja 2), todėl NPC irgi vengia pusnių.

**Aukštis (12-08, 3-iasis gaublys).** Simuliacija lieka 2D (be Rapier), bet `WorldData.heights`
(`src/world/height.ts`) duoda kiekvienai plytelei 4 kampų aukščius: terasos 0–3 lygio, žingsnis
1 m, rampos jas jungia. Per plytelės kraštą elfas žengia tik ten, kur aukščiai sutampa, todėl
skardis, rampos šonai ir tilto virvės – sienos. Išimtis – pažymėti 1 m kraštai (`heights.drops`):
nuo jų galima nušokti žemyn (vaizde – šuoliukas), bet ne užlipti atgal. Generatorius juos pažymi
tik ten, kur iš apačios jau galima grįžti aukštyn ir nepataisius tilto, todėl šuolis tik sutrumpina
kelią: neįstringama, tilto taisymas ir vartai neapeinami. `TileFlag.Chasm` – bedugnė: įžengus elfas krenta
1,2 s ir grįžta į paskutinę saugią vietą (aplink – visa kieto pagrindo plytelė). Elfo aukštis
`player.y` skaičiuojamas iš plytelės; vaizdas jį interpoliuoja. Plokšti gaubliai nepakito.

**Trapus ledas (12-08, branduolys).** `TileFlag.Fragile` arba zona `fragile` (be `fragile-safe`):
pastovėjus 0,8 s įtrūksta, o nuo užlipimo praėjus 1,2 s lūžta (skylė, elfas krenta). Po lūžio
praėjus 6 s vėl užšąla. Laikai –
stat'ai `fragile.crackTime` / `breakTime` / `regrowTime`, įvykiai `fragile:crack` / `break` /
`regrow`. Pereiti nesustojant saugu. Trukdis #6 („saugu eiti tik žaliais pėdsakais“) galės tai
naudoti per zonas, branduolio nekeisdamas.

### 3.9 Esybės (`src/entities/`)

Žymės + komponentų rinkiniai, jokių klasių hierarchijų. Sistemos – paprastos funkcijos.

```ts
export type EntityId = number & { readonly __brand: 'EntityId' };

export interface Components {
  transform: { pos: Vector3; rotY: number };
  body: PhysicsHandle;
  mover: { baseSpeed: number; velocity: Vector3; controlLock: number };
  interactable: { radius: number; verb: StringKey };
  carryable: { kind: string };
  inventory: { items: EntityId[]; capacity: number };
  goalTarget: { goalId: string; done: boolean };
  light: { on: boolean; intensity: number };
  ai: { behavior: string; state: Record<string, unknown> };
  view: { model: string; scale?: number };
}

export interface EntityStore {
  create(tags: readonly string[], comps?: Partial<Components>): EntityId;
  destroy(id: EntityId): void;
  get<K extends keyof Components>(id: EntityId, k: K): Components[K] | undefined;
  set<K extends keyof Components>(id: EntityId, k: K, v: Components[K]): void;
  has(id: EntityId, tag: string): boolean;
  query(tags: readonly string[]): Iterable<EntityId>;
  near(pos: Vector3, radius: number, tag?: string): EntityId[];
}
```

Dažnos žymės: `player`, `npc`, `prop`, `loose`, `occluder`, `present`, `house`, `tree`,
`reindeer`, `hazard`. 12-02 versijoje žaidėjas dar yra paprasta `PlayerState` struktūra
simuliacijoje (`PLAYER_ID = 1`).

### 3.10 Stat'ų grandinė (`src/stats/`) – įgyvendinta

Kiekvienas skaičius, kurį taisyklė ar palaiminimas gali pakeisti, yra **stat'as**, skaitomas kas
žingsnį.

```ts
export type StatId = 'player.moveSpeed'; // grows: player.accel, grinch.meterGain, shake.strength, ...
export type ModPhase = 'add' | 'mul' | 'cap' | 'final';
export type ModOp = 'add' | 'mul' | 'min' | 'max' | 'set';

export interface StatContext {
  entity: number | null;
}

export interface StatModifier {
  id: string; // unique, e.g. 'trukdis-01:drift'
  stat: StatId;
  phase: ModPhase;
  op: ModOp;
  value: number | ((ctx: StatContext) => number);
  order?: number; // within a phase; ties broken by id
  source: string; // rule id
}

export class Stats {
  base(stat: StatId): number;
  setBase(stat: StatId, v: number): void;
  get(stat: StatId, entity?: number | null): number;
  explain(stat: StatId, entity?: number | null): { base: number; steps: StatStep[] };
  addModifier(m: StatModifier): () => void;
}
```

Skaičiavimas: `bazė → add → mul → cap (min/max) → final`; fazės viduje pagal `(order, id)`.
`final` skirtas efektams, kurie turi galioti _tiksliai_: trukdis #1 naudoja `final`, todėl
„pusnyje = lygiai 0,5 × greičio už jos“ net su palaiminimais ir ribomis.

### 3.11 Zonos ir laukai (`src/zones/`) – įgyvendinta (be erdvinio indekso)

Žaidimo sritys laikomos už Rapier ribų (pigu, deterministiška, lengva testuoti).

```ts
export type ZoneShape =
  | { kind: 'circle'; x: number; z: number; r: number }
  | { kind: 'rect'; x: number; z: number; hw: number; hd: number }
  | { kind: 'tiles'; tiles: readonly number[] };

export interface Zone {
  readonly id: string;
  readonly tags: readonly string[]; // 'drift', 'ice', 'fog', 'portal', ...
  readonly shape: ZoneShape;
  readonly source: string; // rule id
}

export class ZoneSystem {
  version: number; // bumped on add/remove, views rebuild lazily
  add(spec: ZoneSpec): Zone;
  remove(id: string): boolean;
  removeWhere(pred: (z: Zone) => boolean): number;
  all(tag?: string): Zone[];
  at(x: number, z: number, tag?: string): Zone[];
  any(x: number, z: number, tag: string): boolean;
}

/** Continuous per-tile values (snow depth, wind, warmth, fog density). Later. */
export interface Field<T extends number | Vector2> {
  sample(x: number, z: number): T;
  set(tileIdx: number, v: T): void;
}
```

Žyma `slow-movement` nurodo zonas, kurių reikia vengti parenkant vietas ledo luitams, kad liktų laisvas įsibėgėjimo kelias.

Vėliau: erdvinis indeksas (2 plytelių celės) ir `zone:enter/exit` įvykiai.

### 3.12 Fizikos apvalkalas (`src/physics/`)

Rapier (`@dimforge/rapier3d-compat` 0.21.0) importuojamas **tik** čia. Planas – 12-05.

```ts
export type PhysicsHandle = number & { readonly __brand: 'PhysicsHandle' };

export interface PhysicsWorld {
  step(): void; // fixed 1/60
  setGravity(dir: Vector3, scale: number): void; // tilted during shakes
  addTerrain(grid: TileGrid): void;
  addDomeRing(radius: number, height: number, segments: number): void;
  addStaticBox(pos: Vector3, half: Vector3, rotY?: number): PhysicsHandle;
  addLoose(desc: {
    pos: Vector3;
    half: Vector3;
    mass: number;
    shape: 'box' | 'cylinder' | 'ball';
  }): PhysicsHandle;
  addSensor(pos: Vector3, radius: number, entity: EntityId): PhysicsHandle;
  addCharacter(pos: Vector3, radius: number, halfHeight: number): CharacterHandle;
  moveCharacter(c: CharacterHandle, desired: Vector3): { pos: Vector3; grounded: boolean };
  teleport(h: PhysicsHandle | CharacterHandle, pos: Vector3): void;
  applyImpulse(h: PhysicsHandle, impulse: Vector3): void;
  wakeAll(): void;
  getTransform(h: PhysicsHandle): { pos: Vector3; rot: Quaternion };
  drainSensorEvents(): { sensor: EntityId; other: EntityId; started: boolean }[];
  remove(h: PhysicsHandle): void;
  dispose(): void;
}
export function initPhysics(): Promise<void>; // wraps `await RAPIER.init()`
export function createPhysicsWorld(): PhysicsWorld;
```

Pastabos (patikrinta pagal 0.21.0 tipus):

- Veikėjas: `world.createCharacterController(offset)`,
  `enableAutostep(maxHeight, minWidth, includeDynamic)` (maxHeight 0,25 < terasos 0,5, todėl
  terasoms reikia rampų), `enableSnapToGround(0.3)`, `setMaxSlopeClimbAngle`,
  `setApplyImpulsesToDynamicBodies(true)`, kas žingsnį `computeColliderMovement(collider, delta)` →
  `computedMovement()` / `computedGrounded()`.
- Reljefas: `ColliderDesc.heightfield(nrows, ncols, heights, scale)` – aukščiai **stulpelių
  tvarka**. Pirmoje versijoje – sujungti `cuboid` kiekvienai vienodo lygio atkarpai.
- Kupolo kraštas: 48 `cuboid` segmentų žiedas.
- Purtymas: sukasi tik _vaizdas_; fizika lieka gaublio koordinatėse. Purtant gravitacija pasukama ir
  sustiprinama, laisviems kūnams duodami impulsai, viskas pažadinama. Reljefo kolaideriai nejuda.
- Sniego dalelės, zonos ir kelio paieška niekada neina per Rapier.

### 3.13 Gaublio vaizdas ir GlobeShaker (`src/globe/`)

`Globe` – vienas komponentas meniu kambariui ir žaidimui:

- `GlobeView`: pjedestalas (medis + žalvarinė lentelė su gaublio vardu; dabar – medinis pagrindas
  su auksiniu žiedu), stiklo kupolas (sfera, Fresnel krašto `ShaderMaterial`, be `transmission`),
  vidaus grupė.
- `SnowParticles`: `InstancedMesh` iš mažų kvadratėlių; purtant snaigės pakeliamos pagal gaublio
  kampinį pagreitį ir vėl nusėda. 4000 numatyta / 1500 „Žema“.
- Reljefo tinklas: žemų poligonų terasos iš tinklelio, viena piešimo komanda.

```ts
export interface GlobeShaker {
  kick(strength: number, dir?: Vector2): void; // impulse to the tilt spring
  update(dt: number): void; // damped spring, sim tick
  readonly tilt: { pitch: number; roll: number; yaw: number };
  readonly angularAccel: Vector3; // snow particles and gravity tilt
  readonly energy: number; // 'shake:settled' when < epsilon for 0.3 s
}
```

### 3.14 ShakeDirector, įvykių rinkinys ir CurseDirector (`src/events/`)

```ts
export type ShakeSource = 'grinch-meter' | 'bell' | 'cursed-present' | 'debug' | `rule:${string}`;

export interface ShakeTrigger {
  id: string;
  source: ShakeSource;
  check(ctx: RuleContext): number | null; // strength 0..1 to request a shake
}

export interface ShakeEventDef {
  id: string;
  name: StringKey;
  kind: 'general' | 'disruption';
  weight: number | ((ctx: ShakeContext) => number);
  condition?: (ctx: ShakeContext) => boolean;
  cooldownShakes?: number;
  minGlobe?: number;
  apply(ctx: ShakeContext, strength: number): void | (() => void); // cleanup on settle/teardown
}

export interface ShakeDirector {
  request(source: ShakeSource, strength: number): void;
  registerEvent(def: ShakeEventDef): () => void;
  registerTrigger(t: ShakeTrigger): () => void;
  force(eventId: string, strength?: number): void;
  readonly busy: boolean;
}

export interface CurseDirector {
  unlocked(): readonly string[]; // in day order
  unlockNext(n: number): string[]; // called on shake peak; emits 'curse:unlocked' + Grinch line
  activeFor(globeIndex: number): string[]; // respects the per-globe cap and conflicts
}
```

Eiga: trigeris arba `request()` → kabliukas `shake:before` → bendra pertrauka (`shake.cooldown`,
8 s) → `GlobeShaker.kick` + valdymo užrakinimas (0,6 s) → viršūnėje: `CurseDirector.unlockNext(1–2)`
ir vienas įvykis iš rinkinio (`rng.fork('shake')`, filtrai, svoriai; aktyvių trukdžių įvykiai ×2) →
`apply` → `shake:peak` → nurimus – valymas ir `shake:settled`. Prašymai purtymo metu atmetami.

Bendri įvykiai (v1): `objects-shuffle`, `presents-scatter`, `snow-settle`, `lake-freeze-toggle`,
`terrain-chunk-rearrange` (keičia tik daiktų grupes; reljefas – tik per tinklelio API su patikra).

**Įgyvendinta (12-04, plona versija).** `src/events/shake.ts` – `ShakeDirector` simuliacijoje:
Grinčo matuoklis = tikslų `cheer`, slenksčiai 36 / 70 / 100; ežeruose pirmas slenkstis – 16, kad po
antro sudaužyto luito dar būtų ką pastumti. Eiga: 0,8 s artėja Grinčo rankos (`grinch` 0→1,
tamsesnis dangus, kamera atitolsta iki viso gaublio) → `GlobeShaker.kick` (`src/sim/shaker.ts`, spyruoklė + 1,1 s
supimas) + 0,6 s valdymo užraktas → po 0,5 s vienas įvykis (`src/events/general/`: dovanos
nurieda į kitas pasiekiamas vietas, nešama dovana iškrenta, varpai susimaišo, elfas nusirita;
svoris 0 – negalimas) ir prakeiksmo kortelė (kitas aktyvus trukdis, dar nerodytas) → nurimus
`shake:settled`. Visi atsitiktiniai sprendimai – `rng.fork('shake')`. Užbaigus gaublį – nebepurto.
Prakeiksmai kol kas aktyvūs nuo pradžios (kortelė tik praneša); `CurseDirector.unlockNext` – vėliau.

### 3.15 Taisyklių sąsaja: trukdžiai ir palaiminimai (`src/rules/`, `src/disruptions/`) – įgyvendinta bazė

Prisitaikymo širdis. Viena taisyklė = vienas aplankas, vienas `default export`.

```ts
export type RuleKind = 'disruption' | 'blessing' | 'core';

export interface RuleDef {
  id: string; // 'trukdis-01', 'blessing-shovel'
  kind: RuleKind;
  day?: number; // 1..21
  released?: string; // ISO date
  name: StringKey; // 'rules.trukdis01.name'
  description: StringKey;
  task?: StringKey; // original Grinch post
  activation?: { fromGlobe: number }; // later: unlock order by day (CurseDirector)
  conflicts?: string[]; // later
  worldGen?: Omit<WorldGenHook, 'ruleId'>[]; // later
  setup(ctx: RuleContext): void;
}

export interface RuleContext {
  readonly ruleId: string;
  readonly rng: Rng; // fork 'rule:<id>'
  readonly clock: SimClock;
  readonly world: WorldData;
  readonly player: PlayerView; // x, y, z, airborne (krenta ar šoka), held (negali eiti)
  readonly stats: { addModifier(m: Omit<StatModifier, 'source'>): void };
  readonly zones: ZoneQuery & {
    add(spec: Omit<ZoneSpec, 'source'>): Zone;
    remove(id: string): void;
  };
  readonly view: RuleViewContext | undefined; // undefined headless
  onTick(fn: () => void, phase?: 'pre' | 'post'): void;
  knockback(vx: number, vz: number): void; // m/s push, decays ×0.85 per tick, stops at walls
  readonly hands: { readonly full: boolean; hold(fn: () => boolean): void };
  own(dispose: () => void): void;
  // later: bus, hooks, fields, entities, nav, physics, shake, input, scheduler, goals
}

export interface RuleViewContext {
  addToWorld(obj: Object3D): void;
  addIndicator(ind: HudIndicator): void;
  onFrame(fn: (alpha: number) => void): void;
  lowDetail(): boolean; // žemos kokybės grafika
  elf(): Object3D | null; // elfas, koks nupieštas šį kadrą (nešamiems daiktams)
  hideTree(index: number): () => void; // taisyklė piešia savo eglę vietoj miško eglės
  // later: post-fx slots, camera modifiers, audio, particles, Grinch lines
}
```

Taisyklė gali užimti sceną (`ctx.stage.take('scene' | 'watch' | 'play')`, `src/sim/stage.ts`): kol jos
neatlaisvina, kitos taisyklės įšaldytos (žingsniai, laikmačiai, įvesties transformacijos), purtymai
neprasideda ir veikia tik jos veiksmai. Fiksuotą kadrą duoda `ctx.view.addShot`, mygtukus –
`ctx.view.addButton`, repliką – `addIndicator` su `style: 'line'` (trukdis #15).

**Rankos vienos** (`ctx.hands`): `hold(fn)` pasako, kada taisyklės daiktas yra elfo rankose – tada
tikslų daiktų paimti negalima; `full` – ar rankose jau kas nors yra. **Smūgiai ore** negalioja:
`ctx.knockback`, `ctx.hurt` ir `ctx.hop` krentant ar šokant nieko nedaro. `ctx.interact` papildomai
priima `bars` (metrai aplink veiksmą, kur kol jis galioja kiti veiksmai nepasiekiami – sargas prieš
duris) ir `passive` (visada po ranka esantis veiksmas, neužstojantis užuominos apie šukę).

Viskas, kas registruojama per `RuleContext`, sekama taisyklės `Disposer`, todėl **išvalymas
automatinis**: taisyklę galima įjungti / išjungti gyvai iš derinimo skydelio ir ji neturi palikti
pėdsakų. Testai tai tikrina (stat'ai, zonos, žingsnio kabliukai grįžta į pradinę būseną).

`RuleManager`: `all()`, `activeIds()`, `isActive(id)`, `unlockedFor(globeIndex)`,
`activate(id)`, `deactivate(id)`.

Prakeiksmo kortelės generuojamos iš `RuleDef` (`name`, `description`, `task`, `day`), todėl nauja
taisyklė automatiškai atsiranda žaidimo sąraše.

**Trukdis #1 (Klampios pusnys)** – `src/disruptions/01-klampios-pusnys/`, išsamiai – `TRUKDZIAI.md`.

- Gaublio pradžioje 4–6 pusnys (`tiles` zonos, 1–2,2 m spindulio dėmės), 70 % ant kelių; niekada
  ant pradžios taško, durų ar po kliūtimis.
- Stat'o modifikatorius `player.moveSpeed`, fazė `final`, `mul`, reikšmė = žaidėjo pusnies
  koeficientas. Koeficientas 1 → 0,5 per 9 žingsnius (0,15 s) ir atgal, **tiksliai** pasiekiant
  0,5 / 1. Persidengiančios pusnys nesisumuoja.
- Vaizdas: gumbuotos sniego krūvos, pėdsakai pusnyje (užpustomi per 8 s), sniego pūstelėjimas
  įėjus; HUD „Klampu! ×0,5“.
- Vėliau: naujos pusnys po purtymo (purtymo įvykis `drifts-settle`), Sniego kastuvo palaiminimas.

**Trukdis #2 (Varvekliai)** – `src/disruptions/02-varvekliai/`.

- Varvekliai kabo po uolų (`WorldData.rocks`) iškyšomis. Priartėjimo trigeris – `circle` zona
  (1,6 m, žymė `icicle`): taisyklė kas žingsnį (`post`) klausia `zones.at(player)`. Tai bendras
  būdas daryti priartėjimo trigerius be naujo kabliuko.
- Būsenos `hanging → trembling (60 žingsnių) → falling (12) → shattered (1200) → hanging`.
- Pataikius: `player.moveSpeed` `final` ×0 30 žingsnių + `ctx.knockback` 6 m/s.
- Vėliau: purtymas sudrebina visus varveklius, garsas.

**Matomumas (bendras kabliukas, 12-04).** Stat'as `view.visibility` (bazė 1). `GameView` kiekvieną
kadrą jį skaito ir rodo tamsų ekrano sluoksnį `.screen-dim` (virš drobės, po lietimo valdikliais ir
HUD), kurio neskaidrumas = `1 − max(MIN_VISIBILITY, v)`, `MIN_VISIBILITY = 0,25`
(`src/render/screenDim.ts`). Todėl joks taisyklių derinys ekrano visiškai neužtemdo, o HUD lieka
įskaitomas. Taisyklės (dūmai, rūkas, naktis) keičia tik stat'ą – `mul` modifikatoriais.

**Trukdis #3 (Anglių lietus)** – `src/disruptions/03-angliu-lietus/`.

- `CoalRain` (be grafikos): sviediniai (pirmas po 6 s, toliau 12–18 s), skrydis 90 žingsnių,
  smūgis; ≤ 6 m nuo elfo → tamsos laikrodis (180 žingsnių; `refreshDark` – pratęsia, nesumuoja).
- `view.visibility` `mul` 1 − 0,65 × tamsa. Vaizdas: anglis su žarijų švytėjimu, šešėlis,
  skeveldros, dūmų debesis.
- Vėliau: purtymo įvykis, Grinčas už stiklo, garsas.

### 3.16 Tikslai (`src/goals/`)

```ts
export interface GoalDef {
  id: string; // 'light-houses'
  name: StringKey;
  minGlobe?: number;
  place(draft: WorldDraft, rng: Rng): GoalTargetSpawn[];
  create(ctx: RuleContext): GoalInstance;
}
export interface GoalInstance {
  readonly id: string;
  progress(): { current: number; target: number };
  readonly done: boolean;
  dispose(): void;
}
```

Visi tikslai atlikti → `BlessingPick`. Progresas skleidžia `cheer`, kuris pildo Grinčo matuoklį.
Taisyklės gali registruoti naujus tikslų tipus.

**Įgyvendinta (12-04, 1-asis gaublys).** Paprastesnė nei schema aukščiau: `GoalDef` – duomenys
(`src/goals/globe1.ts`: `id`, `kind`, pavadinimas, užuomina, `after` – po kurių šukių atsirakina,
`cheer` už žingsnį ir išsprendimą), o elgesį duoda rūšys `src/goals/kinds.ts`:

- `light` – „Žiburių kelias“ (mokomasis): uždegti 4 aikštės žibintus → užsidega eglės žvaigždė,
  šukė nukrenta prie eglės.
- `deliver` – „Pasimetusios dovanos“: 3 spalvotos dovanos miške, nešama po vieną į namelį su tos
  pačios spalvos kaspinu (spalvos namams sumaišomos pagal sėklą); netinkamas namelis atmeta →
  šukė iš paskutinio namelio kamino.
- `sequence` – „Varpų giesmė“: 3 skirtingo dydžio varpai ant stulpų (išdėstymas pagal sėklą),
  akmenyje išraižyta tvarka (niekada ne tiesiog maža → didelė); klaida – iš naujo → pabunda
  elnias, šukė prie aptvaro vartų.

**3-iasis gaublys (12-08)** – `src/goals/globe3.ts`, rūšys `src/goals/bridgeKinds.ts`:

- `repair` – „Pataisyk tiltą“ (mokomasis): 3 lentos stovykloje, nešama po vieną; kiekviena
  užpildo kitą sugriuvusio tilto tarpą (plytelė tampa grindimis). Įkritus su lenta ji grįžta į
  vietą; pataisytu tiltu – prie šukės ant pirmojo stulpo.
- `beacons` – „Signaliniai žiburiai“: 3 žiburiai ant viršūnių; uždegus visus spinduliai susikerta
  ir šukė nusileidžia ant stulpo arčiausiai jų vidurio.
- `farLetter` – „Laiškas ant tolimos uolos“: laiškas tolimiausiame stulpe, kelias – trapaus ledo
  tiltai; užlipus paimamas, rodoma kita laiško ištrauka ir šukė.

Purtymo įvykiai tiltuose: dar nepereitas tilto tarpatramis griūva 6 s (`span-collapse`),
paskutinė padėta lenta nuslysta, jei tiltas nebaigtas (`plank-slide`, niekada iš po elfo kojų),
vėjas nuneša laišką ant kito stulpo (`far-letter-away`), elfas nusirita – niekada į bedugnę.
Slenksčiai 12 / 56 / 88.

**4-asis gaublys (12-10)** – `src/goals/globe4.ts`, rūšys `src/goals/caveKinds.ts`:

- `ember` – „Grinčo žiburys“ (mokomasis): žarija iš seno laužo papėdėje nešama keliu aplink
  kalną iki didžiojo žibinto prie olos. Pakeliui ji uždega fakelus (`torch:lit`, ≤ 2,3 m ir ≤ 1,2 m aukščiu – ne iš kitos vijos).
  Įkritus į plyšį ar purtymui ją užgesinus, nauja žarija rusena prie paskutinio uždegto fakelo
  (jei nėra – lauže). Uždegus žibintą varveklių uždanga ištirpsta (plytelė tampa grindimis),
  šukė – prie žiočių.
- `kucios` – „Kūčių stalas“: dubenėlis kūčiukų, žvakė ir šieno sauja ant viršutinės vijos
  (iki ~0,85 apsukimo žemiau žiočių), nešami po vieną ant tuščio stalo salėje.
- `ornaments` – „Kreiva eglutė“: trys šiaudinukai ant atbrailos žemiau (iki ~1,35 apsukimo),
  kabinami ant kreivos eglutės.

Vaizdas (`src/render/caveView.ts`, uolos – `src/render/mountain.ts`): kamera eina ratu kartu su
elfu (`cameraYaw`, Q / E prideda 90°). Salė – atskira vieta: įžengus už uždangos ekranas
patamsėja (`VEIL_TIME` 0,5 s), kalnas, stiklas ir sniegas paslepiami, kamera priartėja (0,8),
artimosios sienos atsuktos nugara (nupiešiamos tik tolimosios), taisyklių daiktai už salės
nukerpami (`clipPlanes`). Purtant salėje kamera lieka viduje.

Elfas neša tik vieną daiktą (`GoalContext.handsFull`). Purtymo įvykiai oloje: užgęsta nešama
žarija (`ember-out`), nuo stalo nuslysta daiktas į žemesnę terasą (`item-slide`), nuo eglutės
nukrenta šiaudinukas ant olos grindų (`straw-fall`), sniego luitas 6 s užverčia rampos papėdę
(`snow-slab`, niekada ne ant elfo), elfas nusirita – niekada į bedugnę ir nuo tvirto pagrindo ne
ant trapaus ledo. Slenksčiai – sukaupto džiaugsmo taškai 22 / 32 / 65: einant tikslus iš eilės antras purtymas
ateina, kai ant pirmo (stalo ar eglutės) jau du daiktai, trečias – kai du ant antro. Numetimo
įvykiai tinka tik kol tas tikslas aktyvus ir jame yra bent vienas daiktas; nešiojant pakaitomis
purtymas gali ateiti ir kitu metu (pvz., abu tikslus užbaigus), tada lieka kiti įvykiai.

Sąveika – `src/sim/interact.ts` (artimiausias pasiekiamas objektas, `Tarpas`/`Enter` arba lietimo
mygtukas su veiksmažodžiu). Šukė tūpia 1,2 s, paimama priėjus ≤ 0,9 m. Visos 3 → `globe:complete`.
Nėra laikmačių ir pralaimėjimo. `src/debug/autoplay.ts` išsprendžia tikslus testams ir `?debug=1`.

### 3.17 Palaiminimai ir prakeiksmų kortelės (`src/rules/blessings/`, `src/ui/curses/`)

- Palaiminimas – `RuleDef` su `kind: 'blessing'`, aktyvus iki ėjimo pabaigos. Siūlomi 3 (pagal
  sėklą), bent vienas – aktyvaus prakeiksmo atsvara, jei įmanoma.
- Kortelė: priekis (ikona, pavadinimas, vieno sakinio efektas), nugara (originali užduotis, diena,
  data). Pirmą kartą atrakinus – per visą ekraną su Grinčo fraze („Grinčas sugalvojo naują
  trukdį!“), vėliau – ikonos HUD; Tab atidaro aktyvių prakeiksmų sąrašą. Meniu – visas katalogas.

### 3.18 UI ir HUD (`src/ui/`)

HTML/CSS sluoksnis virš drobės, be karkaso. Visas tekstas per `t()`.

- Meniu: Žaisti, Tęsti (jei yra išsaugojimas), Grinčo trukdžiai (katalogas), Nustatymai, Apie
  (autoriai, išteklių licencijos iš `ASSETS.md`). Įgyvendinta (12-02): kortelė
  dešinėje virš 3D kambario (`src/ui/menu.ts`) su „Žaisti“, „Grinčo trukdžiai“ ir „Apie“;
  kambario objektai paspaudžiami (gaublys, žemėlapis, židinys). Nuo 12-29 visa sąsaja – „Šiaurės
  paštas“: meniu, skydeliai ir pauzė yra vokai (`src/ui/letter.css`), nustatymai atsidaro mygtuku
  viršuje kairėje, piktogramos – `src/ui/icons.ts`.
- HUD: tikslai, Grinčo matuoklis, aktyvių prakeiksmų sąrašas (padaryta), indikatorių eilė
  (padaryta, pvz. pusnis), pranešimai, sąveikos užuominos, **Grinčo frazių burbulas**. Prakeiksmai
  rodomi pašto ženklais, aprašai atsidaro su Tab ar bakstelėjus; visa užduoties užuomina – paspaudus
  žibintą jos lapelyje (`src/ui/hud.css`).
- Pauzė: Tęsti, Grįžti prie eglės, Nustatymai, sėkla, Į meniu. Įgyvendinta (12-03, `src/ui/pauseMenu.ts`):
  Esc arba ⏸ mygtukas (ir telefone), Tęsti, Grįžti prie eglės (`sim.respawn('manual')`), sėkla;
  paslėpus kortelę žaidimas sustoja pats. Nustatymai ir Į meniu – vėliau.
- Nustatymai: garsumas, kokybė (Žema/Vidutinė/Aukšta), ekrano drebėjimo stiprumas (0–100 %),
  sumažintas judesys (pagal `prefers-reduced-motion`).

```ts
export interface HudIndicator {
  id: string;
  text: () => string;
  visible: () => boolean;
}
```

### 3.19 Garsas (`src/audio/`)

Howler.js 2.2.4 už mažo valdiklio; id iš manifesto; trys kanalai `music`, `sfx`, `ambience`.
Reaguoja į magistralės įvykius (`shake:started` → barškėjimas, `goal:completed` → skambesys).
Simuliacija garso tiesiogiai nekviečia. Atrakinama pirmu vartotojo veiksmu.

**Įgyvendinta (12-04):** `src/audio/gameSound.ts` – gaublio garsai (`art/audio/globe1.py`, CC0
sintezė): miško melodija su rogių varpeliais (ciklas, purtant prislopinama), žingsniai kas
0,75 m, žibintas, sprendimas, šukė, dovanos paėmimas / įteikimas / atmetimas, trys varpai ir
klaidos dzingtelėjimas, Grinčo purtymo akordas su stiklo ūžesiu. Garsumas ir nutildymas –
bendras Howler garsumas (meniu slankiklis); paslėptame skirtuke tyla. Vibracija (`shake`,
`shard`) – per `MenuVibration`, paisant „Vibracija“ jungiklio.

### 3.20 Tekstai (`src/i18n/`) – įgyvendinta

Tik lietuvių kalba. `src/i18n/lt.ts` – plokšti raktai, `t(key, params)` su `{vardas}` pakaitais.
Daugiskaita (vėliau): `{n|one|few|other}` per `Intl.PluralRules('lt')` (patikrinta Node 26:
`one` = 1, 21, 31…; `few` = 2–9, 22–29…; `other` = 0, 10–20, 30…; `many` – tik trupmenoms,
laikoma `other`). Struktūra leidžia pridėti kitą kalbą, bet tai neplanuojama.

### 3.21 Išsaugojimas (`src/save/`)

`localStorage` raktas `supurtytos-kaledos.save.v1`, nustatymai atskirai. Saugoma tik **tarp
gaublių** (`Sill`) ir pakeitus nustatymus.

```ts
export interface SaveV1 {
  version: 1;
  runSeed: number;
  globeIndex: number;
  completedGlobes: { index: number; seed: number; name: string }[];
  blessings: string[];
  unlockedCurses: string[];
  finished: boolean;
}
```

Migracijos pagal versiją; nežinomi taisyklių id ignoruojami; sugadintas įrašas → `null` + pranešimas.

**Įgyvendinta (12-04, plona versija):** `src/save/save.ts` saugo tik `{ version: 1, completed:
GlobeTheme[] }` – įrašoma užbaigus gaublį (prieš `Sill`), nuskaitoma paleidus: įveiktas gaublys
švyti, prie jo šukė, žvaigždė ir laikrodis atitinka pažangą. Prieš įrašant sujungiami atmintyje ir
saugykloje esantys įveiktų gaublių sąrašai, kad sena kortelė neprarastų kitoje kortelėje išsaugotos
pažangos. Sugadintas ar kitos versijos įrašas → tuščias.

### 3.22 Derinimo skydelis (`src/debug/`)

lil-gui 0.21, atskiras gabalas, įjungiamas kuriant arba su `?debug=1` (**ir galutinėje versijoje**).

- Sėkla + „Generuoti iš naujo“, gaublio numeris, „Atlikti tikslą“, „Praleisti gaublį“.
- Priverstinis purtymas ir bet kuris purtymo įvykis; „Atrakinti kitą prakeiksmą“.
- Taisyklių sąrašas su varnele (gyvas įjungimas / išjungimas).
- Zonų, tinklelio, pasiekiamumo ir fizikos kolaiderių rodymas.
- Stat'ų lentelė su `explain()` žingsniais.
- Teleportas, laiko mastelis (pauzė / vienas žingsnis / ×4), FPS, `renderer.info`.
- `window.__game` (padaryta): `{ state, sim, teleport }`, vėliau
  `debug: { forceShake, completeGoal, setRule }`.

---

## 4. Aplankų struktūra

```
.
├── CLAUDE.md
├── README.md                    # kaip paleisti ir žaisti, trukdžių lentelė
├── ASSETS.md                    # kiekvienas išteklius: šaltinis, autorius, licencija
├── .coderabbit.yaml             # CodeRabbit PR apžvalgos (lietuviškai)
├── index.html / package.json / pnpm-lock.yaml / pnpm-workspace.yaml
├── tsconfig.json / vite.config.ts / eslint.config.js / .prettierrc.json / playwright.config.ts
├── .github/workflows/ci.yml     # lint, typecheck, testai, build, e2e; Pages iš main
├── docs/
│   ├── PLAN.md                  # šis failas
│   └── TRUKDZIAI.md             # trukdžių žurnalas
├── public/                      # models/, audio/, textures/
├── scripts/optimize-assets.mjs  # gltf-transform
├── src/
│   ├── main.ts                  # paleidimas
│   ├── app/                     # Game, būsenų mašina, įkėlimo ekranas
│   ├── core/                    # loop, rng, disposer, hooks
│   ├── sim/                     # Simulation (be grafikos), clock
│   ├── input/                   # klaviatūra, izometrinis pasukimas, transformacijos
│   ├── camera/                  # CameraDirector, kadrai, užstojimas
│   ├── events/                  # magistralė, ShakeDirector, CurseDirector, bendri įvykiai
│   ├── world/                   # generatorius, TileGrid, laikinas flatWorld
│   ├── nav/                     # A*, pasiekiamumas
│   ├── entities/                # EntityStore, sistemos
│   ├── stats/                   # stat'ų grandinė, bazinės reikšmės
│   ├── zones/                   # ZoneSystem, laukai
│   ├── physics/                 # vienintelis Rapier importuotojas
│   ├── globe/                   # GlobeView, GlobeShaker, stiklas, sniegas
│   ├── room/                    # meniu kambarys, palangė
│   ├── render/                  # GameView, post-processing, paletė, kokybė
│   ├── goals/
│   ├── rules/                   # RuleManager, Rule tipai, blessings/, allRules.test.ts
│   ├── disruptions/             # index.ts + NN-pavadinimas/ kiekvienam trukdžiui
│   ├── ui/                      # pradžios ekranas, HUD, kortelės, pauzė, stiliai
│   ├── audio/
│   ├── i18n/                    # lt.ts, t()
│   ├── save/
│   └── debug/                   # lil-gui, window.__game
└── tests/e2e/                   # Playwright: smoke, trukdžių patikros, žaidimas iki galo
```

Vienetų testai – šalia kodo (`*.test.ts`).

---

## 5. Trukdžio darbo eiga (kiekvieną rytą 12-02 – 12-22)

**Laiko riba:** plona versija – per **3 valandas** nuo pradžios; visas dienos trukdžio darbas – ne
daugiau **5 valandų**. Kas netilpo – į „Gilinti vėliau“ `TRUKDZIAI.md`.

**Pirma – ploniausia veikianti versija:** mažiausias pakeitimas, sąžiningai įvykdantis pažodinę
užduotį, veikiantis be klaidų ir matomas kortelėje. Kūrybiškumas – antru ėjimu tą pačią dieną arba
12-23 – 01-01. Niekada neišleisti gražios, bet pusiau veikiančios versijos.

Sąrašas:

1. **Perskaityti** įrašą. Originalų tekstą pažodžiui įrašyti į `TRUKDZIAI.md` (eilutė + skyrius).
2. **Interpretuoti** (≤ 30 min): kaip tai tinka gaublio / purtymo idėjai? Geriausia – susieti su
   purtymu ar Grinču, padaryti matomą ir įveikiamą. Įrašyti interpretaciją, pažodinį reikalavimą ir
   priėmimo kriterijų.
3. **Susieti** su sistemomis (§6). Jei trūksta kabliuko – pirma jį pridėti į branduolį atskiru
   commit'u (`feat(core): …`) su testais.
4. **Įgyvendinti** `src/disruptions/NN-pavadinimas/index.ts` (`default export RuleDef`) ir
   įregistruoti `src/disruptions/index.ts`. Kitų trukdžių aplankų neliesti.
5. **Testai**: bent vienas pažodiniam reikalavimui (tikslūs skaičiai), vienas švariam išjungimui;
   `allRules.test.ts` turi praeiti. E2E patikra `tests/e2e/trukdis-NN.spec.ts`, jei matoma žaidime.
6. **Derinimo jungiklis**: automatiškai per taisyklių sąrašą.
7. **Kortelė ir tekstai**: `rules.trukdisNN.{name,description,task}` `src/i18n/lt.ts`.
8. **Dokumentai**: `TRUKDZIAI.md` eilutė ir skyrius, README lentelė.
9. **Patikra**: `pnpm check`, tada sužaisti gaublį su prakeiksmu (`?debug=1`).
10. **Vienas commit'as**: `feat(trukdis-NN): <pavadinimas> – <kas padaryta>`, tekstas lietuviškai.
11. **Push** → CI žalias → Pages atnaujinta. Patikrinti gyvą versiją.

Jei trukdis visai netinka idėjai – įgyvendinti pažodžiui kaip „Grinčo triuką“ (mini režimas ar
HUD / meta efektas), vis tiek kaip `Rule`, ir tai parašyti kortelėje.

---

## 6. Prisitaikymo analizė

Tikėtini būsimų trukdžių tipai ir kuri sistema juos sugeria. Tai pagrindžia §3 sąsajas; jei
trūksta kabliuko – jis pridedamas į branduolį.

| #   | Tipas                  | Pavyzdys                          | Kas sugeria                                    | Reikalingas kabliukas                            |
| --- | ---------------------- | --------------------------------- | ---------------------------------------------- | ------------------------------------------------ |
| 1   | Lėtos zonos            | Klampios pusnys (#1)              | Zonos + stat'o `final` daugiklis               | `ZoneSystem`, `StatModifier.phase`               |
| 2   | Slidus paviršius       | Ledas: inercija                   | Judėjimas naudoja pagreičio / trinties stat'us | `player.accel`, `player.friction`, zona `ice`    |
| 3   | Apversti valdymai      | Kairė tampa dešine                | Įvesties transformacijos                       | `InputTransform`                                 |
| 4   | Įvesties vėlavimas     | 0,5 s vėlavimas                   | Transformacija su žingsnių buferiu             | `InputTransform` + `SimClock`                    |
| 5   | Prastas matomumas      | Rūkas, pūga, anglių dūmai (#3)    | Stat'as `view.visibility` → ekrano aptemimas   | `view.visibility` (yra), `view.postFx.add`       |
| 6   | Tamsa                  | Užgeso šviesos, nešk žibintą      | Apšvietimo valdiklis + `light` komponentas     | `view.lighting`, esybės                          |
| 7   | Persekiojantys priešai | Grinčo sniego seniai              | Esybės + `ai` + kelio paieška                  | `EntityStore`, `NavQuery`, `respawn:before`      |
| 8   | Sviediniai             | Sniego gniūžtės atstumia          | Laisvi fizikos kūnai + jutikliai               | `addLoose`, `drainSensorEvents`, valdymo užrakas |
| 9   | Laiko riba             | Spėk iki vidurnakčio              | Planuoklis + HUD laikmatis + nesėkmė           | `Scheduler`, `HudIndicator`                      |
| 10  | Vėjas / jėgos          | Gūsiai stumia elfą                | Vektorinis laukas judėjime + impulsai          | `Field<Vector2>`, judėjimas skaito jėgas         |
| 11  | Gravitacija            | Maža gravitacija                  | Fizikos gravitacijos stat'as                   | `physics.gravityScale`, `setGravity`             |
| 12  | Daugiau purtymų        | Žemės drebėjimas kas 30 s         | Naujas purtymo trigeris                        | `registerTrigger`, `shake.cooldown`              |
| 13  | Daiktų vagystė         | Grinčas vagia dovanas             | Inventorius + įvykiai + kabliukai              | `inventory`, `item:dropped`, planuoklis          |
| 14  | Ekonomika              | Mokėk monetomis už vartus         | Skaitikliai + sąveikos kabliukai               | `interact:before` atšaukimas, HUD indikatorius   |
| 15  | Garsas                 | Muzika atbulai / netaisyklinga    | Garso kanalų greitis / garsumas                | `view.audio.setRate`, `audio.musicRate`          |
| 16  | UI sabotažas           | Paslėptas HUD, netikras matuoklis | HUD matomumo vėliavos + indikatorių API        | `Hud` vėliavos, `HudIndicator`                   |
| 17  | Kameros sabotažas      | Užrakintas sukimas, apversta      | Kameros modifikatoriai                         | `CameraDirector.addModifier`                     |
| 18  | Portalai               | Kaminai teleportuoja              | Zonos įėjimas + teleportas                     | `zone:enter`, `teleport`                         |
| 19  | Netikri daiktai        | Užkeiktos dovanos                 | Žymės + sąveikos kabliukai + purtymo prašymas  | `interact:before`, `shake.request`               |
| 20  | Griūvantis pasaulis    | Griūva tiltas, užgęsta šviesos    | Tinklelio keitimas + pakartotinė patikra       | `grid.setFlag`, `nav.reachable`, `grid:changed`  |
| 21  | Oras                   | Pūga, atodrėkis                   | Dalelės + laukai + stat'ai                     | `world.snowRate`, `Field`, dalelės               |
| 22  | Papildomas tikslas     | Surask Grinčo šunį                | Naujas tikslo tipas                            | `GoalRegistry.register`                          |
| 23  | Istorija / dialogai    | Grinčas erzina                    | Grinčo frazės, burbulai per i18n               | `grinch:line`, `ui:toast`                        |
| 24  | Dydžio keitimas        | Elfas susitraukia                 | Mastelio stat'as → naujas kolaideris           | `player.scale`, fizikos perkūrimas               |
| 25  | Atsitiktinis chaosas   | Efektas kas N s                   | Planuoklis + priverstinis įvykis               | `Scheduler`, `ShakeDirector.force`               |
| 26  | Spalvų vagystė         | Pasaulis papilkėja                | Post-fx (`HueSaturationEffect`)                | `view.postFx.add`                                |
| 27  | Diena / naktis         | Paros ciklas                      | Apšvietimas pagal simuliacijos laiką           | `view.lighting`, `SimClock`                      |
| 28  | Mini žaidimas          | Rogių lenktynės gaublyje          | Režimas `Playing` viduje su savo tikslais      | `GoalRegistry`, taisyklės `setup`                |
| 29  | Meta / išsaugojimas    | Grinčas „pavagia“ gaublį          | Išsaugojimo įvykiai                            | `SaveStore`, palangės vaizdas                    |
| 30  | Kitas veikėjas         | Žaisk kaip elnias                 | Veikėjo konfigūracija iš stat'ų + modelis      | `view.model` komponentas, stat'ai                |

Išvados §3: judėjimas visus greičius / pagreičius / trintį ima iš stat'ų ir sumuoja išorines jėgas;
kiekviena taisyklės registracija atšaukiama; yra tvarkingi atšaukiami kabliukai sąveikai,
džiaugsmui, purtymui ir sugrąžinimui; pateikimas turi vietas (post-fx, kamera, HUD, garsas,
apšvietimas, Grinčo frazės), kurias taisyklės užpildo neliesdamos branduolio vaizdo kodo.

---

## 7. Testavimas ir stabilumas

**Vienetų testai (Vitest 5, Node, `pnpm test`)**

- Branduolys: RNG determinizmas ir šakų nepriklausomumas; ciklo kaupiklis; būsenų mašinos
  perėjimai; daugiskaitos taisyklės.
- Stat'ai: fazių tvarka, lygiųjų sprendimas pagal id, `final` tikslumas, `explain()`.
- Zonos: formų priklausymas, šalinimas.
- Pasaulis: 500 sėklų × kiekvienas dydis → patikra praeina arba naudojamas atsarginis; ta pati sėkla –
  tas pats rezultatas.
- Fizika (Rapier veikia Node): veikėjas ant lygaus pagrindo; terasos be rampos neįveikiamos; laisvi
  kūnai lieka kupole stipriausiai purtant.
- ShakeDirector / CurseDirector: pertrauka, filtrai, deterministinis pasirinkimas, atrakinimo tvarka.
- **Kiekviena taisyklė**: ≥ 1 pažodinio reikalavimo testas su tiksliais skaičiais ir išjungimo
  testas. Pvz. (#1): pusnyje po 9 žingsnių greitis lygiai 0,5×, persidengusios – vis tiek 0,5×.
- **Visos taisyklės kartu** (`src/rules/allRules.test.ts`, padaryta): 20 sėklų × 3000 žingsnių su
  scenarijine įvestimi, be klaidų ir NaN, elfas ribose, išjungimas bet kuria tvarka grąžina į
  pradžią. Nauji trukdžiai įtraukiami automatiškai.
- **Determinizmas** (padaryta): ta pati sėkla + įvestis → ta pati būsenos maiša.

**E2E (Playwright 1.65, `pnpm test:e2e`, Chromium, prieš `vite preview`)**

- `smoke.spec.ts` (padaryta): pradžios ekranas, „Žaisti“, elfas pajuda, jokių konsolės klaidų.
- `trukdis-NN.spec.ts` (padaryta #1): trukdis matomas žaidime.
- `playthrough.spec.ts` (vėliau): automatinis ėjimas per `window.__game.debug` iki titrų.

**Taisyklės**

- Jokio `Math.random()`, `Date.now()`, `performance.now()` simuliacijos kode (ESLint).
- Kiekviena pataisyta klaida gauna regresijos testą.
- **Regresijos sąrašas** prieš kiekvieno trukdžio commit'ą: `pnpm check`; sužaisti 1 gaublį su
  nauju prakeiksmu; kataloge išbandyti 3 senesnius; 3 kartus papurtyti; užbaigti gaublį.
- **Užstrigimų gynyba**: patikra po generavimo ir po kiekvieno tinklelio pakeitimo; „įstrigimo“
  aptikimas; sugrąžinimas iškritus; „Grįžti prie eglės“ visada pauzėje; tikslai niekada ant
  plytelių, kurias gali užblokuoti taisyklės.

---

## 8. CI/CD ir GitHub Pages

`.github/workflows/ci.yml` (padaryta; versijos patikrintos 2026-12-02):

- Paleidžiama: `push` (visos šakos), `pull_request`, `workflow_dispatch`.
- `check`: `actions/checkout@v7` → `pnpm/action-setup@v6` (versija iš `packageManager`, pnpm 12) →
  `actions/setup-node@v7` (Node 24) → `pnpm install --frozen-lockfile` → `lint` → `typecheck` →
  `test` → `build` → `playwright install --with-deps chromium` → `test:e2e`. `main` šakoje `dist/`
  įkeliamas su `actions/upload-pages-artifact@v5`.
- `deploy` (tik `main`): `actions/configure-pages@v6`, `actions/deploy-pages@v5`.
- **Reikia vieną kartą įjungti**: repozitorijos Settings → Pages → Source = „GitHub Actions“; šakos
  apsauga `main`, reikalaujant `check` PR'ams (savininko tiesioginiai push'ai lieka leidžiami).
- Vite `base: '/christmas-project/'`; išteklių adresai per `import.meta.env.BASE_URL`.
- **Kitas PR teikėjas**: jo PR paleidžia CI (be diegimo) ir **CodeRabbit** (`.coderabbit.yaml`;
  CodeRabbit neturi lietuvių lokalės, todėl kalba nurodyta per `tone_instructions`). Savininkas
  peržiūri ir sujungia **„squash“** būdu su mūsų commit'ų konvencija. CodeRabbit GitHub programėlę
  repozitorijai įdiegia savininkas.

---

## 9. Našumo biudžetas

Tikslinis kompiuteris: **tipinis nešiojamasis** – Ryzen 5 3500U / 3600 klasės CPU (ar Intel i5
10-os kartos), integruota grafika (Vega 8 / Intel Iris Xe), 8–16 GB RAM, 1080p.

| Kas                        | Riba                                                                                    |
| -------------------------- | --------------------------------------------------------------------------------------- |
| Tikslas                    | 60 FPS 1080p „Vidutinė“ kokybe tiksliniame nešiojamajame; ≥ 30 FPS „Žema“               |
| Piešimo komandos (žaidime) | ≤ 150 (reljefas 1, daiktai instancijomis, dalelės 1)                                    |
| Trikampiai                 | ≤ 300 k žaidime, ≤ 400 k meniu kambaryje                                                |
| Sniego dalelės             | 4000 (Aukšta 8000, Žema 1500), vienas `InstancedMesh`                                   |
| Šešėliai                   | viena kryptinė šviesa, 2048 (Žema: 1024 arba išjungti)                                  |
| Pikselių santykis          | `min(devicePixelRatio, 1.5)`; Žema – 1,0                                                |
| Post-fx                    | vienas `EffectPass`: SMAA, Bloom, Vignette, ToneMapping (+ TiltShift „Aukšta“)          |
| Fizika                     | ≤ 150 dinaminių kūnų, miegas įjungtas; žingsnis ≤ 2 ms                                  |
| JS (gzip, be Rapier)       | ≤ 600 KB (12-02: 143 KB)                                                                |
| Rapier compat              | ≈ 1,65 MB gzip (WASM įterptas base64; 4,3 MB neglaustas), atskiras gabalas įkėlimo metu |
| Ištekliai iš viso          | ≤ 15 MB; modeliai su meshopt; muzika .ogg ≤ 3 MB                                        |
| Iki įkėlimo ekrano         | < 1 s                                                                                   |

**1-asis gaublys (12-04, „Aukšta“, su šešėlių praėjimu ir post-fx):** ~108 piešimo komandos
žaidžiant, ~121 purtant (Grinčo rankos), ~94 k trikampių. Kaip laikomasi: daugiamedžiagiai modeliai
(elfas su skeletu, elnio galva, Grinčo pirštai, uolos) sulieti į vieną viršūnių spalvų tinklą;
smulkios detalės (žibintų stiklai, vainikų kaspinai, langai, akmens raštas) ir pakylos dalys
šešėlių nemeta. Ribą tikrina `tests/e2e/budget.spec.ts` (`renderInfo()` žaidžiant ir purtant).

Kokybės lygis parenkamas pagal 2 s FPS bandymą meniu, keičiamas nustatymuose. Atvaizdavimas –
`WebGLRenderer` (pmndrs `postprocessing` 6.39 skirtas WebGL; WebGPU nenaudojamas).

---

## 10. Menas, garsas ir ištekliai

**Stilius**

- Žemų poligonų, plokščio šešėliavimo, žaislinė diorama. Apvalūs siluetai, beveik be tekstūrų.
- Paletė (`src/render/palette.ts`): sniegas `#F4F7FB`, šešėlio mėlyna `#9DB4D3`, pušis `#2F5D50`,
  uogų raudona `#C8323C`, šilta šviesa `#FFC874`, auksas `#E9B949`, medis `#8A5A3B`, nakties
  dangus `#1B2440`, Grinčo akcentas `#6B8F3A` (tik prakeiksmų UI ir jo gaubliui).
- Apšvietimas: vėsi mėnesienos kryptinė šviesa + šiltos taškinės (langai, žibintai), pusrutulio
  užpildas; ACES tonų atvaizdavimas; švytėjimas šiltoms šviesoms. Meniu kambarys – židinio mirgėjimas.
- UI: popierinių kortelių stilius (kreminės kortelės, raudoni akcentai), antraštės su serifais,
  pilna lietuviškų raidžių aprėptis (ą č ę ė į š ų ū ž).

**Ištekliai**

- **Be z-fighting:** skirtingų medžiagų paviršiai nedalija plokštumos ten, kur matoma (detalė
  įlenda arba išsikiša ≥ 1 cm). Taisyklės – CLAUDE.md „Modeliai ir z-fighting“; tikrina
  `src/render/models.test.ts` ir `tests/e2e/z-fighting*.spec.ts`.
- Modeliai: Kenney (CC0), Quaternius (CC0), Poly Pizza (tik CC0 / CC-BY) arba **DI sugeneruoti**
  (įrankis ir užklausa įrašomi `ASSETS.md`). Kelias: `scripts/optimize-assets.mjs` su
  `@gltf-transform/cli` 4.5 (`optimize`, meshopt, tekstūros ≤ 512) → `public/models/`.
- Garsai: Freesound (CC0, CC-BY su paminėjimu), jsfxr UI garsams.
- **Muzika**: iš interneto tik su CC0 / CC-BY (pvz. OpenGameArt, Freesound, Incompetech – CC-BY).
- **`ASSETS.md`**: lentelė `failas | šaltinis | autorius | licencija | pakeitimai`. Vitest testas
  krenta, jei `public/` failo nėra `ASSETS.md`. „Apie“ ekranas rodo tuos pačius duomenis.

---

## 11. Etapai ir tvarkaraštis (Europe/Vilnius)

| Data          | Etapas / dėmesys                                                                                             | Trukdis     |
| ------------- | ------------------------------------------------------------------------------------------------------------ | ----------- |
| Tr 12-02      | **Padaryta:** planas, CLAUDE.md, karkasas, CI, izometrinis gaublys, elfas, stat'ai, zonos, Rule API          | #1 plonas ✔ |
| Kt 12-03      | Įvesties veiksmai, būsenų mašina, įvykių magistralė, `Scheduler`, pauzė (PR #9)                              | #2 plonas ✔ |
| Pn 12-04      | PR #9 sujungimas, **tikslai v1** (dovanos prie eglutės, namų žiburiai), tikslų HUD                           | #3 plonas ✔ |
| Š 12-05       | Grinčo matuoklis, GlobeShaker, ShakeDirector + bendri įvykiai; #1 gilinimas (pusnys po purtymo)              | #4          |
| S 12-06       | CurseDirector (atrakinimas dienų tvarka, riba gaubliui), prakeiksmo kortelė, Grinčo frazės                   | #5          |
| Pr 12-07      | Gaublio pabaiga → palaiminimas (1 iš 3; Sniego kastuvas) → gaublys grįžta ant palangės                       | #6          |
| A 12-08       | Išsaugojimas, „Tęsti“, katalogas su „Išbandyti“                                                              | #7          |
| **Tr 12-09**  | **Branduolys baigtas**: vienas gaublys žaidžiamas nuo pradžios iki galo, `playthrough` e2e v1                | #8          |
| 12-10 – 12-13 | Pasaulio generatorius v1 → 2–3 gaubliai; Rapier apvalkalas, veikėjo valdiklis, laisvi daiktai, kupolo žiedas | #9–#12      |
| 12-14 – 12-16 | Gaublio stiklas ir pjedestalas, meno etapas 1, #2–#5 gilinimas                                               | #13–#15     |
| 12-17 – 12-22 | Grinčo gaublys, pabaiga, titrai, pilnas `playthrough` e2e, #6–#12 gilinimas                                  | #16–#21     |
| 12-23 – 01-01 | Istorijos tekstai, šlifavimas, likusių trukdžių gilinimas, našumas silpname nešiojamajame                    | pasivijimas |
| **Š 01-02**   | **Funkcijų užšaldymas**: tik klaidų taisymai, dokumentai, ekrano nuotraukos                                  | –           |
| S 01-03       | Pilna regresija (visi 21 prakeiksmai kataloge, 2 pilni ėjimai, 3 naršyklės), README                          | –           |
| **Pr 01-04**  | Galutinė versija: žymė `v1.0.0` iki 20:00, po to tik rašybos taisymai; riba 23:59                            | –           |

Kasdienis ritmas 12-02 – 12-22: rytą trukdis (laiko riba, §5) → commit + push → likusi diena –
etapui. Ankstyvieji trukdžiai gali būti ploni ir pagilinti, kai atsiras branduolys; kiekvienas
gilinimas – atskiras commit'as (`feat(trukdis-NN): <pavadinimas> – pagilinta: …`).

**Pakeitimas 2026-12-04:** pirma žaidžiamas ciklas (tikslai → purtymas → prakeiksmai → palaiminimas
→ palangė), o pasaulio generatorius ir Rapier – po jo (12-10 – 12-13). Iki tol gaublys lieka
plokščias (`src/world/flatWorld.ts`), o simuliacija – be Rapier. Rapier lieka apimtyje.

---

## 12. Rizikos

| Rizika                                     | Tikimybė | Poveikis  | Mažinimas                                                                                                |
| ------------------------------------------ | -------- | --------- | -------------------------------------------------------------------------------------------------------- |
| Apimties augimas                           | Didelė   | Didelis   | Etapai su atsisakymais: palangės animacija, TiltShift, pultas, heightfield – nebūtini. Branduolys pirma  |
| Trukdis netinka idėjai                     | Vidutinė | Vidutinis | Rule API apima meta / UI / įvestį / kamerą; „Grinčo triuko“ atsarginis variantas; pirma pažodinė versija |
| Fizikos nestabilumas                       | Vidutinė | Didelis   | Fiksuotas žingsnis, nejudantis reljefas, kupolo žiedas, CCD, impulsų ribos, sugrąžinimas, testai         |
| Našumas silpname nešiojamajame             | Vidutinė | Didelis   | §9 biudžetas, kokybės lygiai su FPS bandymu, instancijos, Rapier miegas, pikselių riba                   |
| Naujas trukdis sugadina senus              | Didelė   | Didelis   | Izoliuoti aplankai, automatinis išvalymas, `allRules.test.ts`, testai visam laikui, e2e CI               |
| Užstrigimai dėl generavimo ar purtymų      | Vidutinė | Didelis   | Patikra + atsarginis išdėstymas, pakartotinė patikra, „Grįžti prie eglės“                                |
| Per daug prakeiksmų vienu metu             | Vidutinė | Didelis   | Aktyvių riba gaubliui, `conflicts`, visų kartu testas                                                    |
| Rapier WASM neįsikelia                     | Maža     | Didelis   | Įkėlimo ekranas su klaida ir „Bandyti dar kartą“; compat versija                                         |
| Praleistos dienos                          | Vidutinė | Vidutinis | Pasivijimas iki 01-04; plona versija ≤ 3 h                                                               |
| Perdegimas                                 | Vidutinė | Didelis   | 5 h riba trukdžiui, vienas laisvas vakaras per savaitę, užšaldymas 01-02                                 |
| Įrankių kaita (TS 7 ir typescript-eslint)  | Vidutinė | Mažas     | TS 6.0.x, užrakintos versijos, jokių atnaujinimų po 12-20                                                |
| Kito žmogaus PR sugadina istoriją ar kodą  | Maža     | Vidutinis | Šakos apsauga, privalomas CI, CodeRabbit, „squash“ su konvencija                                         |
| Intelektinė nuosavybė (Grinčas, ištekliai) | Maža     | Vidutinis | Sava Grinčo išvaizda, tik CC0 / CC-BY ar DI ištekliai, `ASSETS.md` patikra                               |

---

## 13. „Padaryta“ apibrėžimas

**Trukdis padarytas, kai:**

- [ ] Pažodinė užduotis įvykdyta ir patikrinta vienetų testu su tiksliais skaičiais.
- [ ] Tai `Rule` aplanke `src/disruptions/NN-pavadinimas/` su pavadinimu, aprašu, užduoties tekstu.
- [ ] Matomas kataloge ir žaidime, kai aktyvus (atrakinamas savo eile).
- [ ] Derinimo jungiklis veikia; išjungimo testas praeina.
- [ ] `allRules.test.ts`, visi testai, build ir e2e praeina (`pnpm check`).
- [ ] Sužaista ranka su prakeiksmu; senesni prakeiksmai veikia (regresijos sąrašas).
- [ ] Atnaujinti `TRUKDZIAI.md` ir README lentelė.
- [ ] Vienas commit'as `feat(trukdis-NN): <pavadinimas> – <kas>`, push, CI žalias, Pages atnaujinta.

**Galutinė versija paruošta, kai:**

- [ ] Visi 21 trukdžiai padaryti pagal apibrėžimą (arba trūkstami sąžiningai išvardyti).
- [ ] Pilnas ėjimas (meniu → 4 gaubliai → pabaiga → titrai) veikia Pages versijoje Chrome, Firefox
      ir dar vienoje Chromium naršyklėje be konsolės klaidų; `playthrough` e2e žalias.
- [ ] Jokio žinomo užstrigimo; „Grįžti prie eglės“ visada pasiekiama.
- [ ] README: kas tai, kaip žaisti internete, kaip paleisti lokaliai, valdymas, trukdžių lentelė su
      nuorodomis į commit'us, technologijos, autoriai ir licencijos; ekrano nuotraukos arba GIF.
- [ ] `ASSETS.md` pilnas; licencijų patikra praeina.
- [ ] Žymė `v1.0.0` iki 2027-01-04 23:59 Europe/Vilnius.

---

## 14. Atviri klausimai

1. **Elfo vardas** – nuspręsi vėliau.
2. **Aktyvių prakeiksmų riba** (3 / 4 / 5 / 6 per gaublį, seniausi „užmiega“) – mano prielaida;
   tinka?
3. **Tikslinis kompiuteris** – „5 3600“ supratau kaip Ryzen 5 3600 klasės CPU nešiojamajame su
   integruota grafika (pvz. Ryzen 5 3500U + Vega 8). Jei turėjai omenyje stalinį Ryzen 5 3600 su
   atskira vaizdo plokšte, biudžetą galima atlaisvinti.
4. **GitHub Pages ir CodeRabbit** reikia įjungti repozitorijos nustatymuose (žr. §8) – padarysi
   pats ar leisi man per `gh`?
