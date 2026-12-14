import { goose } from './characters.mjs';
import { drawRig, prepareRig } from './rig.mjs';
import { wind } from './wind.mjs';

const canvasWidth = 811;
const turnMargin = 225;
const flockSize = 7;

function formation(facing, x, y, index) {
  const row = Math.ceil(index / 2);
  const side = index % 2 ? -1 : 1;
  return { x: x - facing * row * 42, y: y + side * row * 21 + Math.sin(index * 2) * 3 };
}

export function createFlock() {
  const leader = { x: 431, y: 235, vx: 11, vy: 0, facing: 1 };
  const members = Array.from({ length: flockSize }, (_, i) => ({
    ...formation(leader.facing, leader.x, leader.y, i),
    vx: leader.vx,
    vy: 0,
    phase: (i * 0.67) % 2.8,
    scale: 0.67 + 0.08 * Math.cos(i * 1.5),
    rig: prepareRig(goose),
  }));
  return { leader, members };
}

export function advanceFlock({ leader, members }, dt, time) {
  const { dir, strength } = wind(leader.x, time);
  const airspeed = 10.2 + 4.2 * leader.facing * dir * strength;
  const height = 228 + 19 * Math.sin(time * 0.13) + 7 * Math.sin(time * 0.37);
  const response = 1 - Math.exp(-dt * 2.2);
  leader.vx += (leader.facing * airspeed - leader.vx) * response;
  leader.vy += ((height - leader.y) * 0.8 - leader.vy) * response;
  leader.x += leader.vx * dt;
  leader.y += leader.vy * dt;

  if (leader.x > canvasWidth + turnMargin || leader.x < -turnMargin) {
    leader.facing *= -1;
    leader.vx *= -1;
    members.forEach((bird, i) => {
      Object.assign(bird, formation(leader.facing, leader.x, leader.y, i));
      bird.vx = leader.vx;
      bird.vy = leader.vy;
    });
  }

  const meanVX = members.reduce((sum, bird) => sum + bird.vx, 0) / flockSize;
  const meanVY = members.reduce((sum, bird) => sum + bird.vy, 0) / flockSize;
  members.forEach((bird, i) => {
    const goal = formation(leader.facing, leader.x, leader.y, i);
    const local = wind(bird.x, time);
    let vx = (meanVX + leader.vx) * 0.5 + (goal.x - bird.x) * 1.1 + local.dir * local.strength;
    let vy = (meanVY + leader.vy) * 0.5 + (goal.y - bird.y) * 1.1 + Math.sin(time * 1.25 + i * 1.4) * 2;
    for (const other of members) {
      if (other === bird) continue;
      const dx = bird.x - other.x;
      const dy = bird.y - other.y;
      const distance = Math.hypot(dx, dy);
      if (distance > 0 && distance < 34) {
        const push = (34 - distance) / distance;
        vx += push * dx;
        vy += push * dy;
      }
    }
    bird.vx += (vx - bird.vx) * response;
    bird.vy += (vy - bird.vy) * response;
  });
  for (const bird of members) {
    bird.x += bird.vx * dt;
    bird.y += bird.vy * dt;
  }
}

export function drawFlock(ctx, { leader, members }, time, joints) {
  members.forEach((bird, i) => {
    if (bird.x < -35 || bird.x > canvasWidth + 35) return;
    const local = wind(bird.x, time);
    const aligned = leader.facing * local.dir * local.strength;
    const tilt = Math.max(-5, Math.min(5, bird.vy * 0.55 + local.dir * local.strength * 1.7));
    // A passing tailwind lengthens the hold near a stretched-wing pose.
    const glide = Math.min(1, Math.max(0, Math.sin(time * 0.71 + i * 1.22) + aligned * 0.55 - 0.5) * 1.45);
    drawRig(ctx, bird.rig, 'fly', time + bird.phase, {
      x: bird.x, y: bird.y, scale: bird.scale, facing: leader.facing, tilt, opacity: 0.78,
    }, joints, (part, angle) => part.id === 'body' ? 0 : (3 - angle) * glide);
  });
}
