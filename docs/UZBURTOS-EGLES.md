# #15 „Užburtos eglės“ – miško proskynos specifikacija

**Būsena:** įgyvendinta 2026-12-22. [Originali užduotis ir trumpa santrauka](TRUKDZIAI.md#15--užburtos-eglės).

**Svarbiausias kriterijus:** per kiekvieną blyksnį žaidėjas iškart atpažįsta vieną užsidegusią eglę net be spalvų, garso ir švytėjimo efekto („Bloom“). Prieš spausdamas veiksmą jis mato, kurią eglę palies. Tikriname atmintį, ne regą, reakciją ar gebėjimą tiksliai pastatyti elfą.

Pirmą kartą sprendžiant be klaidų siekiama 30–60 s trukmės. Tai žaidimo bandymo orientyras, ne laiko limitas.

## Ką užrakina kerai

Pirmajame gaublyje už miško perėjos stovi vienas iš trijų esamų namų. Pro šakas matyti apšviesti langai ir stogo spalva. Užtvara užstoja taką, o ne nematomą plotą prie durų.

```text
          namas už miško
                │
    miškas ─ užtvara ─ miškas
                │
       ♥                 ★
           ❄         ☾
             proskyna
                │
             aikštė
```

- Kol kelias uždarytas, galima uždegti visus keturis žibintus, atlikti varpelių užduotį ir pristatyti dvi dovanas. Trečiojo namo durų negalima pasiekti nei apeinant, nei sąveikaujant per užtvarą. Todėl galima surinkti daugiausia 2 iš 3 šukių.
- Atvėrus kelią reikia pačiam pristatyti dovaną. Už egles atskiros šukės nėra. Šukė už dovanas atsiranda kaip įprasta prie paskutinio aptarnauto namo, nebūtinai to, kuris buvo užrakintas.
- Kerus galima nuimti ir prieš uždegant žibintus. Tai nekeičia įprastos užduočių tvarkos. Praėjimas lieka atviras iki šio gaublio žaidimo pabaigos.
- Generuojant rezervuoti vientisą proskyną su keturiomis eglėmis puslankiu, be pašalinių medžių ir kliūčių tarp jų. Visos pasiekiamos iš aikštės. Kitos užduotys, dovanos ir jų perkėlimo vietos neturi atsidurti už užtvaros. Netinkant išdėstymui parinkti kitą deterministiškai, nepraleisti galvosūkio.
- Tankus miškas ir matomos šakos turi paaiškinti, kur baigiasi takas. Užtvaros ir eglių kolizijos atitinka matomą pagrindą: elfas nelenda į egles, nekliūva už tuščio sniego ir gali patogiai prieiti prie kiekvienos eglės.

Užtvarą sudaro didelės susipynusios apsnigtos šakos. Tarp jų rusena žali kerai, o centre iš tolo matyti didelė šviečianti spyna su trimis kristalais. Net prieš atradimo sceną turi būti aišku, kad takas užrakintas.

## Nuo atradimo iki laisvo kelio

1. **Atradimas.** Pirmą kartą priėjus prie proskynos automatiškai rodoma praleidžiama ~6 s scena. Kamera parodo namo langus (0–1 s), nusileidžia prie susipynusių šakų (1–2 s), žaliai sužimba spyna (2–3 s), keturios kerų gijos sniegu nubėga iki eglių (3–4 s), atsiveria visa proskyna (4–5 s), grįžta valdymas (5–6 s). Šiaudinukas: „Kelias užkerėtas… Gal tos eglutės slepia atsakymą?“ Scena rodoma tik kartą per šio gaublio žaidimą, net jei praleista.
2. **Pasirengimas.** Vien priėjus seka nepradedama. Žaidėjas gali nueiti arba sąmoningai pradėti veiksmu. Kamera sklandžiai užima fiksuotą padėtį. Visos keturios eglės, jų viršūnės, elfas ir spyna matomi vienu metu. Rodymas prasideda tik kamerai sustojus.
3. **Rodymas ir atsakymas.** Kol rodoma seka, elfas stovi, sąveika išjungta. Atsakydamas žaidėjas pats vaikšto tarp eglių ir jas paliečia. Kamera nesisuka. Kiekvienas įveiktas ratas uždega vieną iš trijų spynos kristalų.
4. **Pasitraukimas.** Per rodymą ar atsakymą galima išeiti („Esc“ arba lietimo mygtukas). Grįžta įprasta kamera, valdymas ir pavojai. Sugrįžus pradedama nuo dviejų eglių, be atradimo scenos. Išėjimas nėra klaida.
5. **Pergalė.** Po trečio rato praleidžiama 4–5 s scena: visos eglės sužimba, keturi šviesos srautai susilieja spynoje, ši suskyla auksinėmis kibirkštimis. Šakos prasiskiria, kamera trumpai nuskrieja taku link nušvitusių langų. Praleidus sceną iškart pasiekiama ta pati galutinė būsena.
6. **Po pergalės.** Užtvaros kolizijos ir žalių kerų nebėra. Apsnigtos šakos lieka tako kraštuose, girliandos ramiai mirga. Grįžta įprasta kamera ir valdymas. Galvosūkis nebesiūlomas.

## Sekos taisyklės

Vieną kartą šiam gaublio žaidimui sėkliniu RNG sumaišyti keturias skirtingas egles. Kiekvieną ratą rodyti tos pačios sekos pradžią. Pavyzdys:

| Ratas | Rodoma seka                          | Kristalai įveikus |
| ----- | ------------------------------------ | ----------------- |
| 1     | širdis → snaigė                      | 1/3               |
| 2     | širdis → snaigė → žvaigždė           | 2/3               |
| 3     | širdis → snaigė → žvaigždė → mėnulis | 3/3               |

- „Įsimink seką!“ – pasiruošimas 1 s (60 žingsnių), kiekviena eglė šviečia 1 s (60), tarp blyksnių 0,4 s (24) tamsos. Vienu metu šviečia tik viena eglė. Pasibaigus rodymui nelieka atsakymą išduodančių žymių.
- „Pakartok seką · 0/3“ – rodyti tik įvestų žingsnių skaičių ir šio rato ilgį. Teisingą prisilietimą patvirtina trumpas tos eglės blyksnis ir nata. Laikas neribojamas.
- „Rodyti dar kartą“ – atsakant galima neribotai kartoti visą dabartinio rato demonstraciją („R“ arba lietimo mygtukas). Po jos atsakyti nuo pirmo šio rato žingsnio. Įveikti ratai ir kristalai išlieka.
- Suklydus tik paliesta eglė trumpai mirkteli raudonai, suskamba švelni klaidos nata, spyna pulsuoja, visi kristalai užgęsta. „Suklydai! Bandyk dar kartą.“ Po 2 s (120 žingsnių) vėl pradedamas pirmas ratas su **tomis pačiomis pirmomis dviem eglėmis**. Neprarandama nei širdžių, nei dovanos, nei kitų užduočių pažangos.

## Kaip atskirti blyksnį nuo pasirinkimo

„Blender“ sukurti keturias žaidimo stiliaus mažai poligonų turinčias egles: apsnigtos šakos, girliandos laidas, stiklinės lemputės, dekoratyviniai burbulai ir iš toli atpažįstama viršūnė. Spalvų ir simbolių poros pastovios: raudona širdis, auksinė žvaigždė, mėlyna snaigė, violetinis pusmėnulis. Kiekviena turi savą natą.

| Būsena              | Ką mato žaidėjas                                                                                                                                                                                       |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Neaktyvi            | Matomas simbolio siluetas ir spalvotas stiklas, bet lemputės pačios nešviečia.                                                                                                                         |
| Rodomas žingsnis    | Vienu metu ryškiai įsižiebia visa vienos eglės girlianda. Viršūnė padidėja ir nušvinta, sniegą apšviečia spalvota dėmė, nuo pagrindo sklinda banga. Kitos trys eglės pritemsta. Skamba tos eglės nata. |
| Pasirinkta atsakant | Stabili balta kontūro linija, žiedas ant sniego, virš eglės iškeltas simbolis ir „Paliesti“ su tuo pačiu simboliu. Girlianda nesužimba vien priėjus.                                                   |

**Silpniausiame įrenginyje** palikti ryškų lempučių šviesumo pokytį, didėjančią viršūnę ir aiškią šviesos dėmę ant sniego. Dėmei tinka pigi tekstūra. Įprastu grafikos režimu aplink lemputes švyti ryški aureolė, o įsižiebiant trumpam pasklinda magiškos dalelės. Šie efektai papildo signalą, bet jo nepakeičia. Blyksnio pabaigoje šviesa užgęsta iki kitos eglės įsižiebimo. Sniegas, dalelės, užrašai ir kitos eglės negali užstoti signalo.

## Valdymas ir kiti trukdžiai

- Judama įprastai. Veiksmas – tarpas, „Enter“ arba lietimo mygtukas. Eglių sąveikos zonos nepersidengia. Parinkimą ir veiksmą lemia tas pats taikinys. Prie „Paliesti“ rodyti veiksmo klavišą ir pasirinktos eglės simbolį, telefone – tą patį simbolį ant veiksmo mygtuko. Jei niekas nepažymėta, paspaudimas nėra klaida. Neparenkama tolima eglė.
- Laikomas klavišas, greitas dvigubas paspaudimas, scenos praleidimas ar pradžios veiksmas negali įvesti papildomo atsakymo. Po sėkmingo prisilietimo trumpai blokuoti pakartotinę įvestį. Rodymo metu paspaudimų nekaupti.
- Galima pradėti ir baigti nešant dovaną. Galvosūkio veiksmas jos neišmeta ir nepristato. Aktyvaus galvosūkio metu neleidžiama iš jo netyčia pereiti prie kitos sąveikos.
- Per abi scenas ir aktyvų galvosūkį šuo (#18) neartėja ir neatima bato, ledo adatos (#11) nepuola ir nesužeidžia, purtymai nepertraukia sprendimo. Įšaldyti, o ne išjungti ar iš naujo paleisti kitus trukdžius. Laukiant laisvame pasaulyje, išėjus ar laimėjus jie tęsiami be sukauptų atakų pliūpsnio. Keturios galvosūkio eglės nenaudojamos ledo atakoms.
- Lietimo mygtukai bent 44 px. Pradėti, paliesti, pakartoti, išeiti ir praleisti sceną galima be klaviatūros. Portretui ir gulsčiam ekranui atskirai pritaikyti kameros mastelį bei HUD.

## Įgyvendinimo ribos

- Pradėti nuo `src/disruptions/15-uzburtos-egles/` ir pirmojo gaublio generavimo bei pasiekiamumo patikrų. Išlaikyti `src/goals/globe1.ts` užduočių sutartį. Nekeisti kitų trukdžių aplankų. Jei trūksta bendrų kameros, įvesties ar pavojų pristabdymo kabliukų, juos pridėti atskirai su testais, be #15 sąlygų branduolyje.
- Būsenos ir laikas – deterministinėje simuliacijoje, 1/60 s žingsniais. Vaizdas ir garsas tik atvaizduoja būseną. Registruoti per `RuleContext`. Išjungus taisyklę nelieka užtvaros, veiksmų, indikatorių, kameros ar valdymo apribojimų.
- Naudoti projekto scenų ir dialogų priemones, jei jos jau sujungtos į pagrindinę šaką. Prieš įgyvendinant patikrinti naujausius prologo, šuns ir užtvaros pakeitimus. Žaidimo tekstai tik per `t()` ir `src/i18n/lt.ts`.
- Atnaujinti „Blender“ šaltinius, GLB, `ASSETS.md`, modelių ir scenų paviršių mirgėjimo patikras. Įgyvendinus atnaujinti `docs/TRUKDZIAI.md` ir README, o pasikeitus istorijai – `docs/ISTORIJA.md` bei `lore/` kartu.

## Priėmimo patikros

- [ ] Bent 100 sėklų: prieš atrakinant pasiekiamos visos keturios eglės, kiti du namai ir likusios užduotys. Tikrinamas tikras sąveikos nuotolis, ne vien tako centras. Atrakinus pasiekiamos trečio namo durys ir galima surinkti 3/3 šukių.
- [ ] Vienetų testai: keturios skirtingos eglės, tie patys 2 → 3 → 4 sekos pradžios elementai, tikslūs laikai, klaida paskutiniame žingsnyje, kartojimas įpusėjus atsakymui, išėjimas, vienkartinis atrakinimas ir išjungimo valymas.
- [ ] E2E kompiuteryje ir telefone: atradimas nepradeda sekos, abi scenas galima praleisti, ankstyvas atrakinimas, sprendimas su dovana, dvigubas paspaudimas, klaida, kartojimas, išėjimas, grįžimas ir pristatymas. Patikrinti #11 ir #18 prieš sprendimą, per jį ir po jo.
- [ ] **Privalomas vaizdo bandymas:** naršyklėje užfiksuoti po kadrą su kiekviena aktyvia egle, tamsią pauzę ir pasirinktą taikinį. Patikrinti kompiuteryje, 412 × 915 ir 915 × 412 ekranuose su silpniausia grafika, be „Bloom“. Nespalvotuose kadruose be garso, nežinant sekos, turi būti įmanoma teisingai nurodyti visas keturias aktyvias egles, atskirti pauzę nuo blyksnio ir pasirinkimą nuo demonstracijos. Jei ne – darbas nebaigtas.
- [ ] Ranka sužaisti visą gaublį, įvertinti pirmo bandymo trukmę, natų skirtumus, kameros perėjimus, kolizijas ir našumą telefone. Prieš įgyvendinimo commit’ą – `pnpm check`.
