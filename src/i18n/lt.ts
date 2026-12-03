export const lt = {
  'game.title': 'Supurtytos Kalėdos',
  'game.tagline':
    'Grinčas sudaužė Kelrodę žvaigždę ir paslėpė jos šukes sniego gaubliuose. Surink jas iki Kūčių vidurnakčio!',
  'menu.play': 'Žaisti',
  'menu.curses': 'Grinčo trukdžiai',
  'menu.cursesIntro':
    'Kiekvieną rytą Grinčas sugalvoja naują išdaigą. Purtydamas gaublį jis paleidžia ją į pasaulį.',
  'menu.taskSignature': '{task} – G.',
  'menu.about': 'Apie',
  'menu.close': 'Uždaryti',
  'menu.sound': 'Garsas',
  'menu.soundPercent': '{percent} %',
  'menu.vibration': 'Vibracija',
  'menu.vibrationTest': 'Išbandyti vibraciją',
  'menu.vibrationHint':
    'Jeigu nieko nepajutai, telefono garso ir vibracijos nustatymuose įjunk lietimo vibraciją („Haptic feedback“) ir išjunk režimą „Netrukdyti“.',
  'menu.vibrationFirefox':
    '„Firefox“ sistemoje „Android“ svetainių vibracija neveikia. Jei nori ją išbandyti, atverk žaidimą tiesiogiai „Chrome“ naršyklėje.',
  'menu.vibrationUnsupported':
    'Ši naršyklė nepalaiko svetainių vibracijos. Garsas ir animacija veikia ir toliau.',
  'menu.vibrationRequested': 'Naršyklė priėmė komandą. Ar pajutai vibraciją?',
  'menu.vibrationRefused':
    'Naršyklė atmetė komandą. Atverk žaidimą tiesiogiai „Chrome“ skirtuke ir bandyk dar kartą.',
  'menu.vibrationInactive': 'Atverk žaidimo skirtuką ir bakstelėk bandymo mygtuką.',
  'menu.vibrationDisabled': 'Norėdamas išbandyti, pirma įjunk vibraciją čia.',
  'menu.globeHint': '…arba paspausk švytintį gaublį ant palangės.',
  'about.story':
    'Gruodžio 23-iosios naktį užgeso Kelrodė žvaigždė. Grinčas ją sudaužė į dvylika šukių ir užbūrė jas į sniego gaublius. Tu – elfas Šiaudinukas: įšok į kiekvieną gaublį ir surink šukes, kol Grinčas purto stiklą.',
  'about.challenge':
    'Žaidimas kuriamas TECHIN „Kalėdų vibe coding 2026“ iššūkiui: kasdien – naujas Grinčo trukdis.',
  'about.tech':
    'Three.js ir TypeScript. Kambarys sumodeliuotas Blender iš kodo. Išteklių licencijos – ASSETS.md repozitorijoje.',
  'globe.forest': 'Užburtas eglių miškas',
  'globe.lakes': 'Užšalę ežerai',
  'globe.bridges': 'Griūvantys ledo tiltai',
  'globe.cave': 'Grinčo ola',
  'room.globePlay': '{name} – spausk ir įšok!',
  'room.globeLocked': '{name} – dar užburta',
  'room.clock': 'Kūčių naktis, {hour}:00. Iki vidurnakčio liko {left} val.',
  'room.map': 'Grinčo žemėlapis – jo trukdžiai',
  'menu.controls': 'WASD / rodyklės – judėti · Q / E – sukti kamerą',
  'menu.controlsTouch': 'Vilk pirštu bet kur – judėti · ⟲ ⟳ – sukti kamerą',
  'fullscreen.enter': 'Visu ekranu',
  'fullscreen.exit': 'Išeiti iš viso ekrano',
  'touch.rotateLeft': 'Sukti kamerą į kairę',
  'touch.rotateRight': 'Sukti kamerą į dešinę',
  'menu.noWebgl': 'Tavo naršyklė nepalaiko WebGL, todėl žaidimo paleisti nepavyko.',
  'menu.startFailed': 'Žaidimo paleisti nepavyko. Pabandyk perkrauti puslapį arba kitą sėklą.',
  'hud.curses': 'Grinčo prakeiksmai',
  'hud.noCurses': 'Kol kas jokių',
  'hud.drift': 'Klampu! ×0,5',
  'rules.trukdis01.name': 'Klampios pusnys',
  'rules.trukdis01.description': 'Ant kelių supustytos pusnys: jose elfas juda perpus lėčiau.',
  'rules.trukdis01.task':
    'Grinčas supustė sniegą ant kelių. Užduotis: sukurti zonas, kuriose veikėjas juda dvigubai lėčiau.',
} as const;

export type StringKey = keyof typeof lt;
