# 2. Užšalę ežerai

Antras gaublys, atsirakina įveikus mišką. Melsva prieblanda, pašvaistė po kupolu, blizgus ledas.
Čia Šiaudinukas išmoksta **slysti**: ant ledo jis įsibėgėja lėtai, paleidus valdymą dar
pačiuožia 2–3 m, o posūkiai platūs. Sniege ir prie kliūčių sustoja iškart.

- **Muzika:** celesta.
- **Šukės:** 3.
- **Prisiminimas II:** mažasis žaliasis vaikas parašo laišką Kalėdų Seneliui ir paleidžia jį su
  vėju (žr. [Paslaptis](../Paslaptis%20%2850%20met%C5%B3%29.md)).

## Išdėstymas (generatorius, 12-06)

Kiekviena sėkla – kitoks išdėstymas, bet tos pačios vietos:

- **Didysis ežeras** viduryje: ant jo – Kelrodės žvaigždės raštas ir vėjo nešamas laiškas.
- **Du ežerėliai** šonuose, vienas prie pradžios: juose įšalę trys ledo luitai su dovanomis.
- **Pastogė su laužu** ant kranto – čia elfas pradeda ir čia grįžta („Grįžti prie laužo“).
- Takai aplink ledą (ant jų Grinčas kloja pusnis), uolos, nendrės, įšalusi
  valtis. Aplink, link stiklo, – kalvos su eglėmis, ant jų elfas nelipa.

## Šukės (užduotys)

1. **Įšalusios dovanos** (pirma, ledo pamoka) – trys luitai. Įsibėgėjęs ir trenkęsis bent 70 %
   greičio luitą sudaužai; lėtas smūgis tik „tuk“ ir suskaldo. Paskutinis luitas paleidžia šukę.
2. **Čiuožimo raštas** – šviečia tik kitas taškas; pačiūžų pėdsakas brėžia penkiakampę Kelrodę
   žvaigždę. Užsidarius raštui šukė pakyla iš jo vidurio.
3. **Laiškas vėjyje** – kas kelias sekundes vėjas nuneša seną laišką 3–5 m, prie elfo jis
   nuslysta. Užvažiavus ant jo – ištrauka „Brangus Kalėdų Seneli, ar galėtum vieną kartą…“ ir šukė.

## Purtymas čia

Per vieną purtymą įvyksta tik vienas iš tuo metu galimų įvykių:

- Jei dar liko nesudaužytų luitų, jie gali nuslysti į kitas vietas (įtrūkimai lieka).
- Jei pradėtas, bet nebaigtas žvaigždės raštas jau turi bent vieną liniją, paskutinė gali ištirpti.
- Jei laiško užduotis aktyvi, o laiškas dar nesugautas, vėjas gali jį nupūsti į kitą ežero galą.
- Elfas gali nusiristi; ant ledo jis nuslysta toliau.

## Pikti pingvinai (13-asis trukdis, 12-26)

Po sniegu miegojo trys pingvinai, kuriuos Kalėdų Senelis per Kalėdas pamiršo – kaip kadaise pamiršo
vieną žalią vaiką. Grinčo purtymas juos pažadina, ir jie puola pirmą sutiktą Senelio elfą. Vadas nešasi
lentelę **„O MES?“**. Gavę dovaną jie nebepyksta: lentelėje atsiranda širdelė, ir visi trys lieka
čiuožinėti aplink Šiaudinuką. Tai mažas viso finalo atspindys: pikti jie ne iš blogumo, o todėl, kad
niekas jų neprisiminė.

## Plonas ledas

Idėja „kai kurios ledo vietos traška ir įlūžta, jei ant jų stovi per ilgai“ nuo 12-08 yra
**branduolio mechanika** – trapus ledas (`src/sim/fragile.ts`): pastovėjus 0,8 s ledas įtrūksta,
nuo užlipimo praėjus 1,2 s lūžta (elfas įkrenta ir po 1,2 s grįžta į saugią vietą), o po lūžio
praėjus 6 s vėl užšąla. Ją naudoja
tiltų gaublys, o būsimas 6-asis Grinčo trukdis („saugu eiti tik žaliais Grinčo pėdsakais, o kitur
ledas lūžta“) ežeruose ledą padarys trapų zonomis `fragile`, o pėdsakus – saugius (`fragile-safe`),
branduolio nekeisdamas.
