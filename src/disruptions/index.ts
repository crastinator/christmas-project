import type { RuleDef } from '../rules/rule';
import klampiosPusnys from './01-klampios-pusnys';
import varvekliai from './02-varvekliai';
import angliuLietus from './03-angliu-lietus';
import apverstiZenklai from './04-apversti-zenklai';
import raktoDalys from './05-rakto-dalys';
import puga from './08-puga';
import zaliasRukas from './09-zalias-rukas';
import ledoKerai from './11-ledo-kerai';
import sniegoSeniai from './12-sniego-seniai';
import piktiPingvinai from './13-pikti-pingvinai';
import grincoJuokas from './14-grinco-juokas';
import uzburtosEgles from './15-uzburtos-egles';
import sugadintosDovanos from './16-sugadintos-dovanos';
import lavina from './17-lavina';
import grincoSuo from './18-grinco-suo';

/** Every Grinch disruption, in day order. */
export const DISRUPTIONS: readonly RuleDef[] = [
  klampiosPusnys,
  varvekliai,
  angliuLietus,
  apverstiZenklai,
  raktoDalys,
  puga,
  zaliasRukas,
  ledoKerai,
  sniegoSeniai,
  piktiPingvinai,
  grincoJuokas,
  uzburtosEgles,
  sugadintosDovanos,
  lavina,
  grincoSuo,
];
