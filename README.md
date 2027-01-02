# Supurtytos Kalėdos

Izometrinis, procedūriškai generuojamas kalėdinis žaidimas, kuris vyksta **sniego gaublio
viduje**. Grinčas sudaužė Kelrodę žvaigždę į 12 šukių ir paslepė jas keturiuose užburtuose sniego
gaubliuose ant Kalėdų Senelio kabineto palangės. Tu – elfas Šiaudinukas: įšok į kiekvieną gaublį,
surink šukes ir ištverk Grinčo pyktį – kai džiaugsmo pasidaro per daug, jis **supurto gaublį**, ir
pasaulis viduje pasikeičia. Kiekvienas kasdienis Grinčo trukdis žaidime virsta nauju prakeiksmu.
Spiėk iki Kūčių vidurnakčio – ir sužinok, ką Kalėdų Senelis padarė prieš 50 metų.

Žaidimas kuriamas lietuviškam kalėdiniam žaidimų kūrimo iššūkiui (2026-12-01 – 2027-01-04).

**Būsena:** kuriama. Žaidžiami keturi gaubliai: **Užburtas eglių miškas**, **Užšalę ežerai**,
**Griūvantys ledo tiltai** ir **Grinčo ola**. Kitą gaublį atrakina surinktos trys šukės. Ežeruose
įsibėgėk ant ledo, tiltuose pataisyk taką ir pereik trapų ledą nesustodamas, o ant Ledinio kalno
užnešk žariją keliu aplink kalną iki didžiojo žibinto ir užeik į Grinčo olą. Pirmą kartą paspaudus
„Žaisti“, rodomas prologas – kat-scena kambaryje apie tai, kaip užgeso žvaigždė (praleisti galima
mygtuku „Praleisti“ arba Esc). Matytas scenas galima peržiūrėti meniu skiltyje „Istorija“.
Pirmą kartą įveikus kiekvieną iš pirmųjų trijų gaublių, kat-scena parodo prisiminimą iš laikų prieš
50 metų.
Įveikus Grinčo olą, finalas užbaigia istoriją: žvaigždė vėl susideda, o Grinčas pasirodo visas.
Po finalo rodomi titrai su kūrėjų „GitHub“ nuorodomis ir Grinčo trukdžių sąrašu.
Jei įjungtas sumažintas judesys, titrus slink pats. Pasiekus pabaigą žaidimas grįžta į meniu.
Anksčiau grįši paspaudęs „Praleisti“ arba Esc.

## Paleidimas

Žaisti naršyklėje per GitHub Pages bus galima netrukus (nuoroda atsiras čia).

Savo kompiuteryje (reikia [Node.js](https://nodejs.org/) 24+ ir [pnpm](https://pnpm.io/) 12):

```sh
pnpm install
pnpm dev        # atidaryk adresą, kurį parodys Vite
pnpm dev:tunnel # tas pats + viešas https adresas telefonui (reikia cloudflared)
```

Kitos komandos: `pnpm build` (versija `dist/` aplanke), `pnpm test` (testai), `pnpm check`
(visos patikros). Žaidimo adresui galima pridėti `?seed=123`, kad pasaulis būtų visada tas pats, o
`?debug=1&curse=trukdis-02` – kad 1-asis gaublys būtų tik su tuo Grinčo trukdžiu (meniu kataloge
tam yra mygtukas „Išbandyti“). Su `?debug=1&globe=3` galima iškart išbandyti tiltų gaublį
(neišsaugant progreso), o `&curse=trukdis-04` palieka tik pasirinktą prakeiksmą.

## Valdymas

| Klavišas       | Veiksmas                                            |
| -------------- | --------------------------------------------------- |
| Tarpas / Enter | Paimti, pakloti, uždegti arba kita sąveika          |
| WASD / ↑←↓→    | Judėti                                              |
| Q / E          | Sukti kamerą                                        |
| Tab            | Grinčo prakeiksmų aprašai (suskleisti / išskleisti) |
| Esc / ⏸        | Pauzė („Tęsti“, „Grįžti prie eglės / laužo“, sėkla) |

Telefone: vilk pirštu bet kur ekrane – elfas eina; ⟲ ⟳ mygtukai suka kamerą, ⏸ – pauzė.
Perjungus kortelę ar programėlę žaidimas pats sustoja.

Gaublyje paspausk žibintą užduoties lapelyje, kad pamatytum užuominą, arba pašto ženklus dešinėje, kad
perskaitytum prakeiksmų aprašus. Meniu skiltyje „Istorija“ galima peržiūrėti atrastas scenas.

Meniu garsas įsijungia po pirmo veiksmo. Viršuje kairėje atverk „Nustatymai“ – čia yra valdymo
atmintinė, grafikos ir garso parinktys. Slankiklis „Garsas“ iš pradžių nustatytas ties 25 %,
o ties 0 % garsas išjungtas. Pasirinktas garsumas įsimenamas. Telefone meniu „Vibracija“ galima
išjungti vibraciją arba paspausti „Išbandyti vibraciją“. Jei komanda priimta, bet nieko nepajutai, telefono nustatymuose
įjunk lietimo vibraciją („Haptic feedback“; „Xiaomi“ / „Redmi“ – skiltyje „Garsas ir vibracija“).
„Firefox“ sistemoje „Android“ ir „Safari“ telefone svetainių vibracija neveikia. Ten daiktai vis
tiek reaguoja garsu ir judesiu.

## Grinčo trukdžiai

**2026-12-22:** žaidime veikia 13 iš 21 trukdžio, #16 įgyvendintas iš dalies,
7 dar neįgyvendinti. Neįgyvendintų trukdžių eilutėse nurodyta, ko reikalauja užduotis.

[Originalios žinutės](docs/ISSUKIS.md#žinučių-žurnalas) · [Įgyvendinimas, spragos ir testai](docs/TRUKDZIAI.md#suvestinė)

| #   | Data       | Pavadinimas                                                                              | Kas žaidime arba ko dar trūksta                                                                                                                 | Būsena          |
| --- | ---------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| 1   | 2026-12-02 | Klampios pusnys                                                                          | Ant kelių supustytos pusnys, kuriose elfas juda perpus lėčiau. 2 ir 3 gaubliuose.                                                               | gilinama        |
| 2   | 2026-12-03 | Varvekliai                                                                               | Grinčo oloje (nuo 4-ojo gaublio) priėjus prie uolos varveklis sudreba ir po sekundės nukrenta; pataikęs apsvaigina                              | atlikta (plona) |
| 3   | 2026-12-04 | Anglių lietus                                                                            | Grinčas mėto anglis; šalia sudužusi anglis pakelia dūmus ir ekranas 3 s aptemsta. 3 gaublyje.                                                   | atlikta (plona) |
| 4   | 2026-12-05 | Apversti ženklai                                                                         | Užlipus ant apversto kelio ženklo kairė ir dešinė 5 s susikeičia. 2 ir 3 gaubliuose.                                                            | atlikta (plona) |
| 5   | 2026-12-06 | [Trys rakto dalys](docs/TRUKDZIAI.md#5--trys-rakto-dalys)                                | Surink tris paslėptas dalis ir atrakink vartus. Nuo 3-iojo gaublio arba per „Išbandyti“.                                                        | atlikta (plona) |
| 6   | 2026-12-07 | [Žali pėdsakai](docs/TRUKDZIAI.md#6--žali-pėdsakai)                                      | Tik žali pėdsakai saugūs, kitur ledas lūžta.                                                                                                    | neįgyvendinta   |
| 7   | 2026-12-08 | [Netikra šukė](docs/TRUKDZIAI.md#7--netikra-šukė)                                        | Netikra šukė virsta anglimi, pasirodo raštelis.                                                                                                 | neįgyvendinta   |
| 8   | 2026-12-09 | [Pūga](docs/TRUKDZIAI.md#8--pūga)                                                        | Pūgos metu ant kelių išauga sniego kauburiai – priėjęs juos peršok. 2 ir 4 gaubliuose arba per „Išbandyti“.                                     | atlikta (plona) |
| 9   | 2026-12-10 | [Žalias rūkas](docs/TRUKDZIAI.md#9--žalias-rūkas)                                        | Žalio rūko debesys slenka per gaublį; užėjęs į juos elfas atsiduria pradžioje. Nuo 4-ojo gaublio arba per „Išbandyti“.                          | atlikta (plona) |
| 10  | 2026-12-11 | [Šviesos bijantys šikšnosparniai](docs/TRUKDZIAI.md#10--šviesos-bijantys-šikšnosparniai) | Šikšnosparnius išbaido tik laikinai degantis žibintas.                                                                                          | neįgyvendinta   |
| 11  | 2026-12-12 | [Ledo kerai](docs/TRUKDZIAI.md#11--ledo-kerai)                                           | Užkerėtos eglės prie takų sustingsta į ledą ir šauna ledo adatas – pasitrauk į šoną. 1-ajame gaublyje.                                          | atlikta         |
| 12  | 2026-12-13 | [Sniego seniai sargai](docs/TRUKDZIAI.md#12--sniego-seniai-sargai)                       | Sniego seniai užtveria kelią ir klausia apie Kalėdas: teisingai – pasitraukia, neteisingai – atgal į pradžią. 2-ajame gaublyje.                 | atlikta (plona) |
| 13  | 2026-12-14 | [Pikti pingvinai](docs/TRUKDZIAI.md#13--pikti-pingvinai)                                 | Pingvinai puola, kol gauna dalį taškų.                                                                                                          | neįgyvendinta   |
| 14  | 2026-12-15 | [Grinčo juokas](docs/TRUKDZIAI.md#14--grinčo-juokas)                                     | Grinčas kvatoja, iš dangaus krenta raidės „CHA CHA CHA“ – išsisuk, jos 10 s užstoja kelią. 4-ajame gaublyje.                                    | atlikta (plona) |
| 15  | 2026-12-16 | [Užburtos eglės](docs/TRUKDZIAI.md#15--užburtos-eglės)                                   | Keturios užburtos eglės sužimba tam tikra tvarka – paliesk jas ta pačia seka ir atverk užrakintą kelią prie namelio už miško. 1-ajame gaublyje. | atlikta         |
| 16  | 2026-12-17 | [Sugadintos dovanos](docs/TRUKDZIAI.md#16--sugadintos-dovanos)                           | 3 gaublyje dovana kas 4 s sunkėja ir lėtina elfą. Ją galima įteikti prie rogių, bet gaublį galima baigti ir be jos.                             | iš dalies       |
| 17  | 2026-12-18 | [Lavina](docs/TRUKDZIAI.md#17--lavina)                                                   | Nuo šlaito virš elfo rieda eglutės žaisliukai, atšoka nuo kliūčių; pataikęs sudūžta ir atima vieną iš 3 gyvybių. 4-ajame gaublyje.              | atlikta (plona) |
| 18  | 2026-12-19 | [Grinčo šuo](docs/TRUKDZIAI.md#18--grinčo-šuo)                                           | Šuo uodžia pėdsakus; stovinčiam 3 s nuneša batą, be jo – 80 % greičio; atgavus 90 s ramybės. 1-ajame gaublyje.                                  | pagilinta       |
| 19  | 2026-12-20 | [Užburtas laikrodis](docs/TRUKDZIAI.md#19--užburtas-laikrodis)                           | Laikas bėga dvigubai greičiau, laikrodyje paslėpta nuotrauka.                                                                                   | neįgyvendinta   |
| 20  | 2026-12-21 | [Pavogta šukė](docs/TRUKDZIAI.md#20--pavogta-šukė)                                       | Šešėlis pagrobia šukę, pasivijus paaiškėja, kad tai elfas.                                                                                      | neįgyvendinta   |
| 21  | 2026-12-22 | [Grinčo olos finalas](docs/TRUKDZIAI.md#21--grinčo-olos-finalas)                         | Kovą dėl dvyliktos šukės užbaigia nuotrauka, atsiveria laiško dėžutė.                                                                           | neįgyvendinta   |

## Technologijos

Three.js, TypeScript, Vite, Rapier (fizika). Išsamiau – netrukus.
Projekto planas: [docs/PLAN.md](docs/PLAN.md).

## Licencija

Kodas – [MIT](LICENSE). Naudotų išteklių licencijos bus surašytos faile `ASSETS.md`.
