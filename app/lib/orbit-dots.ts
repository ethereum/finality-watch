// The picture of an attesting set: a core that stays, inside an orbit that is
// drawn again every epoch. Shared by the page and its social preview.
import { CORE_SIZE, seededRandom } from "./pq-orbit.ts";

export const DOTS_SIZE = 300;
export const LIT_RADIUS = 5.6;
export const WAITING_RADIUS = 2.6;

// Lit dots are to scale: 35 core and 5 orbit dots each stand for as many
// attesters. The validators waiting outside are only hinted at.
const CORE_COUNT = 35;
const DRAWN_COUNT = 5;
export const ATTESTERS_PER_DOT = Math.round(CORE_SIZE / CORE_COUNT);

// One sunflower spiral holds every dot, with a gap between core and the rest.
function spiralDots(from: number, to: number) {
  return Array.from({ length: to - from }, (_, offset) => {
    const index = from + offset;
    const distance = 8.6 * Math.sqrt(index + 0.5);
    const angle = index * Math.PI * (3 - Math.sqrt(5));
    // Rounded, so the server and every browser render the same markup.
    return {
      x: (DOTS_SIZE / 2 + distance * Math.cos(angle)).toFixed(2),
      y: (DOTS_SIZE / 2 + distance * Math.sin(angle)).toFixed(2),
    };
  });
}

export const CORE_DOTS = spiralDots(0, CORE_COUNT);
export const OUTSIDE_DOTS = spiralDots(78, 272);

// Which of the outside dots are in the orbit of an epoch.
export function drawOrbit(epoch: number) {
  const random = seededRandom(epoch * 7_919 + 1);
  const drawn = new Set<number>();
  while (drawn.size < DRAWN_COUNT) {
    drawn.add(Math.floor(random() * OUTSIDE_DOTS.length));
  }
  return drawn;
}
