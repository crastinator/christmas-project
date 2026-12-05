# Supurtytos Kalėdos

Izometrinis, procedūriškai generuojamas kalėdinis žaidimas, kuris vyksta **sniego gaublio
viduje**. Grinčas sudaužė Kelrodę žvaigždę į 12 šukių ir paslepė jas keturiuose užburtuose sniego
gaubliuose ant Kalėdų Senelio kabineto palangės. Tu – elfas Šiaudinukas: įšok į kiekvieną gaublį,
surink šukes ir ištverk Grinčo pyktį – kai džiaugsmo pasidaro per daug, jis **supurto gaublį**, ir
pasaulis viduje pasikeičia. Kiekvienas kasdienis Grinčo trukdis žaidime virsta nauju prakeiksmu.
Spiėk iki Kūčių vidurnakčio – ir sužinok, ką Kalėdų Senelis padarė prieš 50 metų.

Žaidimas kuriamas lietuviškam kalėdiniam žaidimų kūrimo iššūkiui (2026-12-01 – 2027-01-04).

**Būsena:** kuriama.

## Paleidimas

Žaisti naršyklėje per GitHub Pages bus galima netrukus (nuoroda atsiras čia).

Savo kompiuteryje (reikia [Node.js](https://nodejs.org/) 24+ ir [pnpm](https://pnpm.io/) 12):

```sh
pnpm install
pnpm dev        # atidaryk adresą, kurį parodys Vite
pnpm dev:tunnel # tas pats + viešas https adresas telefonui (reikia cloudflared)
```

Kitos komandos: `pnpm build` (versija `dist/` aplanke), `pnpm test` (testai), `pnpm check`
(visos patikros). Žaidimo adresui galima pridėti `?seed=123`, kad pasaulis būtų visada tas pats.

## Valdymas

| Klavišas    | Veiksmas                                            |
| ----------- | --------------------------------------------------- |
| WASD / ↑←↓→ | Judėti                                              |
| Q / E       | Sukti kamerą                                        |
| Tab         | Grinčo prakeiksmų aprašai (suskleisti / išskleisti) |
| Esc / ⏸     | Pauzė („Tęsti“, „Grįžti prie eglės“, sėkla)         |

Telefone: vilk pirštu bet kur ekrane – elfas eina; ⟲ ⟳ mygtukai suka kamerą, ⏸ – pauzė.
Perjungus kortelę ar programėlę žaidimas pats sustoja.

Meniu garsas įsijungia po pirmo veiksmo. Slankiklis „Garsas“ iš pradžių nustatytas ties 25 %,
o ties 0 % garsas išjungtas. Pasirinktas garsumas įsimenamas. Telefone meniu „Vibracija“ galima
išjungti vibraciją arba paspausti „Išbandyti vibraciją“. Jei komanda priimta, bet nieko nepajutai, telefono nustatymuose
įjunk lietimo vibraciją („Haptic feedback“; „Xiaomi“ / „Redmi“ – skiltyje „Garsas ir vibracija“).
„Firefox“ sistemoje „Android“ ir „Safari“ telefone svetainių vibracija neveikia. Ten daiktai vis
tiek reaguoja garsu ir judesiu.

## Grinčo trukdžiai

Visas trukdžių žurnalas su interpretacijomis: [docs/TRUKDZIAI.md](docs/TRUKDZIAI.md).

| #   | Data       | Pavadinimas      | Kas žaidime                                                                       | Būsena          |
| --- | ---------- | ---------------- | --------------------------------------------------------------------------------- | --------------- |
| 1   | 2026-12-02 | Klampios pusnys  | Ant kelių supustytos pusnys, kuriose elfas juda perpus lėčiau                     | gilinama        |
| 2   | 2026-12-03 | Varvekliai       | Priėjus prie uolos varveklis sudreba ir po sekundės nukrenta; pataikęs apsvaigina | atlikta (plona) |
| 3   | 2026-12-04 | Anglių lietus    | Grinčas mėto anglis; šalia sudužusi anglis pakelia dūmus ir ekranas 3 s aptemsta  | atlikta (plona) |
| 4   | 2026-12-05 | Apversti ženklai | Užlipus ant apversto kelio ženklo kairė ir dešinė 5 s susikeičia                  | atlikta (plona) |

## Technologijos

Three.js, TypeScript, Vite, Rapier (fizika). Išsamiau – netrukus.
Projekto planas: [docs/PLAN.md](docs/PLAN.md).

## Licencija

Kodas – [MIT](LICENSE). Naudotų išteklių licencijos bus surašytos faile `ASSETS.md`.
