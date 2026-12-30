// What the page gets of all this, as one global.
import { Athlete, actOf, long, readPerson, standing } from './athlete';
import { CROWN } from './acts';

Object.assign(globalThis, { ATHLETE: { Athlete, actOf, long, readPerson, standing, CROWN } });
