import type { Object3D, Vector3 } from 'three';

export interface CombatFeedback {
  initAudio(): Promise<boolean>;
  setMuted(value: boolean): void;
  playSwing(options?: { variant?: number }): void;
  /** Play a synthesized gunshot. */
  playShot(options?: { variant?: number }): void;
  /** Play a guttural zombie growl. */
  playZombieGrowl(options?: { variant?: number }): void;
  /** Play a deep explosion boom. */
  playExplosion(): void;
  triggerHit(position: Vector3, options?: { normal?: Vector3; variant?: number; silent?: boolean }): void;
  update(deltaSeconds: number): void;
  dispose(): Promise<void>;
}

export function createCombatFeedback(scene: Object3D, options?: { poolSize?: number; muted?: boolean }): CombatFeedback;
