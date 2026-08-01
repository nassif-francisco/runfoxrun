export const CONFIG = {
  modelYOffset: 1.5,
  foxCollisionRadius: 0.65,
  silverFoxYOffset: 4,
  packCount: 30,
  packSpeed: 15.0
};

export const state = {
  isLocked: false,
  autoFollowPack: false,
  moveForward: false,
  moveBackward: false,
  moveLeft: false,
  moveRight: false,
  isRunning: false,
  cameraYaw: 0,
  cameraPitch: 0.25
};

export function rand(min, max) { 
  return Math.random() * (max - min) + min; 
}