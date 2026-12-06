import type { Group, Object3D } from 'three';

export interface CharacterController {
  root: Object3D;
  pivots: Record<string, Group>;
  weaponMount: Group;
  setAction(action: 'idle' | 'walk' | 'shoot' | 'attack'): void;
  update(deltaSeconds: number): void;
  triggerShoot(): void;
  triggerPunch(side: 'left' | 'right'): boolean;
  consumePunchHits(): ('left' | 'right')[];
  triggerHurt(): void;
  triggerDeath(): void;
  setPaused(paused: boolean): void;
  reset(): void;
}

export function createCharacterController(root: Object3D, characterId: 'player' | 'player2' | 'zombie' | 'strong_zombie' | 'fast_zombie' | 'red_demon', widthScale?: number): CharacterController;
