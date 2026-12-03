# src/events/ – įvykių magistralė, ShakeDirector, CurseDirector, purtymo įvykiai

Tipizuota `mitt` magistralė (`bus.ts`), tvarkinga atšaukiama `HookBus` (`hooks.ts`),
`ShakeDirector`, `CurseDirector` ir bendri purtymo įvykiai (`general/`). Projektas:
`docs/PLAN.md` §3.5 ir §3.14. Įgyvendinta (12-03): `bus.ts` (`EventBus`, `Events`, `Hooks`) ir
`hooks.ts` (`HookBus`); `ShakeDirector`, `CurseDirector` ir `general/` – planas 12-07.

## Sutartis

- `Events` ir `Hooks` tipų žemėlapiai `bus.ts` apibrėžia visus įvykių pavadinimus. Naują įvykį
  pridėk ten su tipizuotu turiniu; niekada neskleisk netipizuotų eilučių.
- `ShakeDirector.request(source, strength)` → kabliukas `shake:before` (atšaukti / keisti) →
  pertrauka (`shake.cooldown` stat'as) → `GlobeShaker.kick` + valdymo užraktas → viršūnėje
  `CurseDirector.unlockNext(1–2)` ir vienas `ShakeEventDef` (filtrai `condition`, `minGlobe`,
  `cooldownShakes`; svorinis pasirinkimas su `rng.fork('shake')`) → `apply` → `shake:peak` →
  nurimus – valymas → `shake:settled`.
- `CurseDirector` atrakina prakeiksmus dienų tvarka, laikosi aktyvių ribos gaubliui ir `conflicts`.
- `registerEvent` / `registerTrigger` grąžina atšaukimo funkcijas; taisyklės juos kviečia per
  `RuleContext`.
- `force(eventId)` – derinimo skydeliui ir testams.

## Invariantai

- Simuliacijos įvykiai kaupiami žingsnio metu ir išsiunčiami jo gale, ta pačia tvarka. Apdorotojai
  niekada nevykdomi sistemos viduryje.
- Vienu metu – tik vienas purtymas; prašymai purtymo metu atmetami arba sujungiami, niekada
  nekaupiami be galo.
- Įvykio pasirinkimas deterministinis pagal gaublio sėklą ir purtymų istoriją.
- Purtymo įvykiai niekada nejudina reljefo kolaiderių. Tinklelio pakeitimai – tik per tinklelio
  API su pakartotine pasiekiamumo patikra.
- Klausytojas, kabliukas ar žingsnio kabliukas, pašalintas to paties išsiuntimo metu (pvz. kita
  taisyklė jį išjungė), nebevykdomas. Išjungtos taisyklės `RuleContext` nebepriima naujų registracijų
  (meta klaidą), todėl niekas jos neperžengia.
- Kiekvienas `apply` grąžintas valymas įvykdomas nurimus arba išjungiant taisyklę (kas anksčiau).

## Spąstai

- To paties įvykio skleidimas jo apdorotojuje → ciklas; žingsnio eilė to neleidžia – taip ir palik.
- Svoriai, visiems grąžinantys 0: pasirinkimas turi susitvarkyti su tuščiu rinkiniu (įvykio nėra,
  purtymas vis tiek įvyksta).
- Klausytojai, pridėti ne per `RuleContext`, „nuteka“ tarp gaublių; naudok `ctx` arba laikyk
  atšaukimo funkciją.
