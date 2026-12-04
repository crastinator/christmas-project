import type { RuleDef } from '../rules/rule';
import klampiosPusnys from './01-klampios-pusnys';
import varvekliai from './02-varvekliai';
import angliuLietus from './03-angliu-lietus';

/** Every Grinch disruption, in day order. */
export const DISRUPTIONS: readonly RuleDef[] = [klampiosPusnys, varvekliai, angliuLietus];
