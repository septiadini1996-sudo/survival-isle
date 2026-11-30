// EMBER ISLE — the castaway: movement, the third-person camera, and what the
// player can reach. Input handling lives in main.js; this file only moves things.
import { PLAYER, WORLD } from './config.js';
import { heightAt, isLand } from './world.js';

export function createPlayer() {
  return {
    x: 0,
    z: 4,
    y: heightAt(0, 4),
    yaw: Math.PI, // facing inland, away from the landing beach
    camYaw: Math.PI,
    camPitch: 0.42,
    camDist: 9,
    moving: false,
    sprinting: false,
    swingAt: 0, // seconds until the next chop may land
    eatAt: 0,
  };
}

// Third-person camera: orbits behind the player, never under the terrain.
export function cameraFor(player) {
  const cy = Math.cos(player.camPitch);
  const sy = Math.sin(player.camPitch);
  const eye = [
    player.x - Math.sin(player.camYaw) * cy * player.camDist,
    player.y + 1.6 + sy * player.camDist,
    player.z - Math.cos(player.camYaw) * cy * player.camDist,
  ];
  const ground = heightAt(eye[0], eye[2]) + 0.6;
  if (eye[1] < ground) eye[1] = ground;
  return { eye, center: [player.x, player.y + 1.6, player.z] };
}

// Move the player for one fixed step. `input` is {forward, strafe, sprint} in
// -1..1; the camera yaw decides which way "forward" is.
export function stepPlayer(player, input, dt) {
  const speed = input.sprint && input.forward > 0 ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
  const fx = Math.sin(player.camYaw);
  const fz = Math.cos(player.camYaw);
  const rx = Math.cos(player.camYaw);
  const rz = -Math.sin(player.camYaw);
  const mx = fx * input.forward + rx * input.strafe;
  const mz = fz * input.forward + rz * input.strafe;
  const len = Math.hypot(mx, mz);
  player.moving = len > 0.01;
  player.sprinting = input.sprint && input.forward > 0.1 && player.moving;
  if (player.moving) {
    const nx = player.x + (mx / len) * speed * dt;
    const nz = player.z + (mz / len) * speed * dt;
    // Stay on dry land: the sea pushes back.
    const r = Math.hypot(nx, nz);
    if (r < WORLD.shore + 1 && isLand(nx, nz)) {
      player.x = nx;
      player.z = nz;
    } else if (r < WORLD.shore + 1) {
      // Shallow water at the beach edge is walkable, the deep sea is not.
      if (heightAt(nx, nz) > -0.2) { player.x = nx; player.z = nz; }
    }
    player.yaw = Math.atan2(mx / len, mz / len);
  }
  player.y = heightAt(player.x, player.z);
  if (player.swingAt > 0) player.swingAt -= dt;
  if (player.eatAt > 0) player.eatAt -= dt;
}
