# Ištekliai

Kiekvienas `public/` failas turi būti šioje lentelėje (tikrina `src/assets.test.ts`). Leidžiami
tik CC0 / CC-BY arba savi / DI sugeneruoti ištekliai (įrankis ir užklausa nurodomi).

| Failas                   | Šaltinis                                                                                           | Autorius                 | Licencija      | Pakeitimai                                                                                                             |
| ------------------------ | -------------------------------------------------------------------------------------------------- | ------------------------ | -------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `models/room.glb`        | Savas: sugeneruotas `art/blender/room.py` (Blender 5.3)                                            | Projekto kūrėjai (su DI) | Kaip projektas | Eksportuota iš skripto: `blender -b --factory-startup --python art/blender/room.py -- --export public/models/room.glb` |
| `audio/music-box.mp3`    | Sava muzikinės dėžutės melodija, `art/audio/room.py`                                               | Projekto kūrėjai (su DI) | CC0            | Sintezė ir MP3 kodavimas                                                                                               |
| `audio/fire-crackle.mp3` | [„Fire - Chimney / Stove“](https://freesound.org/people/Vrymaa/sounds/770108/) (Freesound)         | Vrymaa                   | CC0            | Peržiūros ištrauka: dažnių filtras, galų suliejimas, mono MP3                                                          |
| `audio/fire-ignite.mp3`  | Savi įsiliepsnojančių malkų spragtelėjimai, `art/audio/room.py`                                    | Projekto kūrėjai (su DI) | CC0            | Sintezė ir MP3 kodavimas                                                                                               |
| `audio/fire-embers.mp3`  | Savas žarijų byrėjimas, `art/audio/room.py`                                                        | Projekto kūrėjai (su DI) | CC0            | Sintezė ir MP3 kodavimas                                                                                               |
| `audio/tick.mp3`         | Savas laikrodžio tiksėjimas, `art/audio/room.py`                                                   | Projekto kūrėjai (su DI) | CC0            | Sintezė ir MP3 kodavimas                                                                                               |
| `audio/clock-push.mp3`   | Savas laikrodžio stumtelėjimo garsas, `art/audio/room.py`                                          | Projekto kūrėjai (su DI) | CC0            | Sintezė ir MP3 kodavimas                                                                                               |
| `audio/curtains.mp3`     | Savas užuolaidų šnaresys, `art/audio/room.py`                                                      | Projekto kūrėjai (su DI) | CC0            | Sintezė ir MP3 kodavimas                                                                                               |
| `audio/window-knock.mp3` | [„hit - glass - window 01.wav“](https://freesound.org/people/Anthousai/sounds/406261/) (Freesound) | Anthousai                | CC0            | 0,34 s ištrauka iš aukštos kokybės peržiūros, mono, dažnių filtras ir užtildyta pabaiga                                |
| `audio/grinch-sting.mp3` | Savas Grinčo pasirodymo akordas, `art/audio/room.py`                                               | Projekto kūrėjai (su DI) | CC0            | Sintezė ir MP3 kodavimas                                                                                               |
| `audio/globe-enter.mp3`  | Savas gaublio įskridimo skambesys, `art/audio/room.py`                                             | Projekto kūrėjai (su DI) | CC0            | Sintezė ir MP3 kodavimas                                                                                               |

Sintezuotus meniu garsus atkuria `python3 art/audio/room.py` (su FFmpeg). Užklausa: jauki muzikinė
dėžutė, įsiliepsnojančių malkų spragtelėjimai, byrančios žarijos, laikrodžio tiksėjimas ir
stuktelėjimas, užuolaidų šnaresys, truputį šiurpus Grinčo akordas ir gaublio skambesys.
Lango beldimas – tikro stiklo įrašas: naudojamos pirmos 0,34 s, 85–7500 Hz dažnių filtras ir
palaipsnis nutildymas nuo 0,24 s. Židinio traškesys – 2–20,45 s įrašo ištrauka: 180–7500 Hz
filtras, 0,45 s galų suliejimas, 18 s ciklas.
