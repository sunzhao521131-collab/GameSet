import { Group } from 'three';

const CHARACTER_DIMENSIONS = {
  player: [0.37, 0.14],
  player2: [0.37, 0.14],
  zombie: [0.37, 0.14],
  strong_zombie: [0.47, 0.16],
  fast_zombie: [0.31, 0.12],
  red_demon: [0.37, 0.14],
};

const SHAMBLER_IDS = new Set(['zombie', 'strong_zombie', 'fast_zombie', 'red_demon']);
const lerp = (a, b, t) => a + (b - a) * t;

const PARTS = {
  head: ['head', 'hair', 'left_eye', 'right_eye', 'left_pupil', 'right_pupil', 'mouth', 'left_horn', 'right_horn', 'left_fang', 'right_fang', 'visor_left', 'visor_right', 'collar'],
  torso: ['torso', 'belt', 'vest', 'shirt_patch', 'chest', 'vest_back', 'strap_left', 'strap_right', 'chest_v_left', 'chest_v_right', 'chest_v_back_left', 'chest_v_back_right'],
  leftArm: ['left_upper_arm', 'left_shoulder_joint', 'left_arm'],
  rightArm: ['right_upper_arm', 'right_shoulder_joint', 'right_arm'],
  leftElbow: ['left_forearm', 'left_hand'],
  rightElbow: ['right_forearm', 'right_hand'],
  leftLeg: ['left_leg', 'left_boot'],
  rightLeg: ['right_leg', 'right_boot'],
};

/**
 * Rig a GLTFLoader scene in place. Supported IDs: player, player2, zombie,
 * strong_zombie, fast_zombie, red_demon. The scene must be an unrigged,
 * untransformed asset root; apply game positioning/scaling to an outer parent.
 * Part names refer to negative/positive X, and the character faces +Z.
 *
 * Returns { root, pivots, weaponMount, setAction, update, setPaused, reset,
 * triggerShoot, triggerPunch, consumePunchHits, triggerHurt, triggerDeath }.
 * triggerPunch('left' | 'right') returns true when started, false when paused,
 * dead, or another one-shot is active. Each completed strike queues its side
 * when the arm reaches full extension; consumePunchHits() returns and clears
 * the queued sides, even if update crossed the entire animation in one frame.
 * Hurt and death cancel an active punch; reset also clears queued events.
 * These events signal timing only, not collision or damage. Add root to your scene and call
 * update(deltaSeconds) once per frame. setAction accepts 'idle', 'walk', 'shoot',
 * or 'attack'; shoot and attack loop while selected. triggerShoot holds a
 * sustained firing pose and adds a recoil kick, so repeated calls while the
 * trigger is down keep the gun arm extended. triggerHurt plays a one-shot reaction and restores the selected
 * action. triggerDeath takes precedence until reset and holds the fallen pose.
 * setPaused(boolean) freezes playback; reset restores the bind pose, selects
 * idle and resumes playback.
 *
 * weaponMount is a child of the positive-X hand. Add a weapon GLB scene to it;
 * its default rotation maps the weapons' +X muzzle direction to character +Z.
 * Adjust the weapon's local transform for the individual model if needed.
 * The mount and pivots remain available after reset. No geometry is disposed.
 * Throws on unknown IDs, missing required parts, or repeated rigging.
 *
 * @param {import('three').Object3D} root GLTF scene
 * @param {keyof typeof CHARACTER_DIMENSIONS} characterId asset file name
 */
export function createCharacterController(root, characterId, widthScale = 1) {
  const dimensions = CHARACTER_DIMENSIONS[characterId];
  if (!dimensions) throw new Error(`Unknown character: ${characterId}`);
  if (!root?.isObject3D) throw new TypeError('Expected a Three.js character root');
  if (root.userData.boxheadRigged) throw new Error('Character is already rigged');
  const shambler = SHAMBLER_IDS.has(characterId);
  // Player assets split each arm into upper/forearm; the older zombie assets use
  // one combined left_arm/right_arm mesh plus a separate hand.
  const required = shambler
    ? ['head', 'torso', 'left_arm', 'right_arm', 'left_hand', 'right_hand', 'left_leg', 'right_leg', 'left_boot', 'right_boot']
    : ['head', 'torso', 'left_upper_arm', 'right_upper_arm', 'left_forearm', 'right_forearm', 'left_hand', 'right_hand', 'left_leg', 'right_leg', 'left_boot', 'right_boot'];
  const nodes = {};
  for (const names of Object.values(PARTS)) {
    for (const name of names) nodes[name] = root.getObjectByName(name);
  }
  for (const name of required) {
    if (!nodes[name]) throw new Error(`Character ${characterId} is missing part: ${name}`);
  }
  const [baseShoulder, baseHip] = dimensions;
  const shoulder = baseShoulder * widthScale;
  const hip = baseHip * widthScale;
  const positions = {
    head: [0, 0.95, 0], torso: [0, 0.72, 0],
    leftArm: [-shoulder, 0.945, 0], rightArm: [shoulder, 0.945, 0],
    leftLeg: [-hip, 0.45, 0], rightLeg: [hip, 0.45, 0],
  };
  const elbowParent = { leftElbow: 'leftArm', rightElbow: 'rightArm' };
  const elbowLocalY = -0.195;
  const pivots = {};
  root.updateWorldMatrix(true, true);
  const bodyPivot = new Group();
  bodyPivot.name = 'boxhead_body_pivot';
  root.add(bodyPivot);
  for (const [name, parts] of Object.entries(PARTS)) {
    const pivot = new Group();
    pivot.name = `boxhead_${name}_pivot`;
    const parent = elbowParent[name];
    if (parent) {
      pivots[parent].add(pivot);
      pivot.position.set(0, elbowLocalY, 0);
    } else {
      pivot.position.set(...positions[name]);
      bodyPivot.add(pivot);
    }
    pivot.updateWorldMatrix(true, false);
    for (const part of parts) if (nodes[part]) pivot.attach(nodes[part]);
    pivots[name] = pivot;
  }
  // Counter the model's oversized block head without moving the neck joint.
  pivots.head.scale.setScalar(0.95);
  const weaponMount = new Group();
  weaponMount.name = 'boxhead_weapon_mount';
  weaponMount.position.set(0, 0.46 - 0.75, 0);
  weaponMount.rotation.y = -Math.PI / 2;
  pivots.rightElbow.add(weaponMount);
  root.userData.boxheadRigged = true;

  // Zombies shamble: a slow, asymmetric cycle that lingers at full extension
  // instead of swinging smoothly. Players keep the quicker, springier gait.
  const gait = shambler
    ? { strideRate: 4.4, blendRate: 3.2, legSwing: 0.36, rightLeg: 0.82, armSwing: 0, armDrop: 0, armOut: 0.09, idleRate: 1.1, armForward: 1.5 }
    : { strideRate: 8, blendRate: 5, legSwing: 0.55, rightLeg: 1, armSwing: 0.4, armDrop: 0, armOut: 0, idleRate: 2.4, armForward: 0 };

  let time = 0;
  let selectedAction = 'idle';
  let walkBlend = 0;
  let shootBlend = 0;
  let shootHold = 0;
  let shootKick = 0;
  let paused = false;
  let action = null;
  let actionTime = 0;
  let dead = false;
  let deathTime = 0;
  let punchSide = null;
  let punchHits = [];
  const punchWindup = 0.03;
  const punchImpact = 0.075;
  const punchHoldEnd = 0.16;
  const shootHoldTime = 0.4;
  const shootKickTime = 0.12;
  const durations = { shoot: 0.3, attack: 0.55, hurt: 0.45, death: 0.8, punch: 0.34 };

  function update(deltaSeconds) {
    if (!Number.isFinite(deltaSeconds) || deltaSeconds < 0) throw new RangeError('deltaSeconds must be a finite non-negative number');
    if (paused) return;
    if (dead) {
      deathTime = Math.min(durations.death, deathTime + deltaSeconds);
      const progress = deathTime / durations.death;
      const eased = progress * progress * (3 - 2 * progress);
      bodyPivot.rotation.x = -Math.PI / 2 * eased;
      return;
    }
    time += deltaSeconds;
    shootHold = Math.max(0, shootHold - deltaSeconds);
    shootKick = Math.max(0, shootKick - deltaSeconds);
    // Keep the gun arm extended while the trigger is held; repeated shots only
    // refresh the hold and add recoil instead of restarting a raise-and-lower cycle.
    const shootTarget = selectedAction === 'shoot' || shootHold > 0 ? 1 : 0;
    const shootStep = deltaSeconds * 12;
    shootBlend = shootTarget > shootBlend
      ? Math.min(shootTarget, shootBlend + shootStep)
      : Math.max(shootTarget, shootBlend - shootStep);
    bodyPivot.position.z = 0;
    bodyPivot.rotation.y = 0;
    const target = selectedAction === 'walk' ? 1 : 0;
    const step = deltaSeconds * gait.blendRate;
    walkBlend = target > walkBlend ? Math.min(target, walkBlend + step) : Math.max(target, walkBlend - step);
    if (action) {
      const previousActionTime = actionTime;
      actionTime += deltaSeconds;
      if (action === 'punch' && previousActionTime < punchImpact && actionTime >= punchImpact) {
        punchHits.push(punchSide);
      }
      if (actionTime >= durations[action]) {
        action = null;
        punchSide = null;
      }
    }
    let stride = Math.sin(time * gait.strideRate) * walkBlend;
    if (shambler) {
      // Flatten the sine so the legs snap to the ends of each step and hold
      // there, producing a stiff dragging shamble rather than a smooth stride.
      stride = Math.sign(stride) * Math.pow(Math.abs(stride), 0.72);
    }
    const idle = Math.sin(time * gait.idleRate);
    const activeAction = action || (selectedAction === 'shoot' || selectedAction === 'attack' ? selectedAction : null);
    const pulse = action ? Math.sin(Math.PI * actionTime / durations[action]) : activeAction ? Math.sin(Math.PI * ((time % durations[activeAction]) / durations[activeAction])) : 0;
    pivots.leftLeg.rotation.x = stride * gait.legSwing;
    pivots.rightLeg.rotation.x = -stride * gait.legSwing * gait.rightLeg;
    const armBob = shambler ? Math.sin(time * 0.9) * 0.02 : 0;
    pivots.leftArm.rotation.x = -stride * gait.armSwing - gait.armForward - gait.armDrop + armBob;
    pivots.rightArm.rotation.x = stride * gait.armSwing - gait.armForward - gait.armDrop * 0.72 + armBob;
    pivots.leftArm.rotation.z = -gait.armOut;
    pivots.rightArm.rotation.z = gait.armOut;
    // Elbows make the hand, forearm and upper arm read as separate regions.
    const elbowBase = shambler ? 0.16 : -0.2;
    pivots.leftElbow.rotation.x = elbowBase - (shambler ? 0 : Math.max(0, stride) * 0.1) + armBob * 0.5;
    pivots.rightElbow.rotation.x = elbowBase - (shambler ? 0 : Math.max(0, -stride) * 0.1) + armBob * 0.5;
    if (shambler) {
      // Hunched torso, lolling head and a slow sideways sway sell the decay.
      pivots.head.rotation.set(0.07 + idle * 0.02, 0.12 + Math.sin(time * 0.55) * 0.03, Math.sin(time * 0.7) * 0.05);
      pivots.torso.rotation.set(0.1 + idle * 0.012, Math.sin(time * 0.6) * 0.035, stride * 0.02);
    } else {
      pivots.head.rotation.set(idle * 0.025, 0, Math.sin(time * 1.7) * 0.025);
      pivots.torso.rotation.set(idle * 0.015, 0, stride * 0.035);
    }
    if (shootBlend > 0.001 && activeAction !== 'hurt' && activeAction !== 'punch') {
      const kick = shootKick > 0 ? Math.sin(Math.PI * (1 - shootKick / shootKickTime)) : 0;
      pivots.rightArm.rotation.x = lerp(pivots.rightArm.rotation.x, -1.45 + 0.16 * kick, shootBlend);
      pivots.rightElbow.rotation.x = lerp(pivots.rightElbow.rotation.x, -0.08, shootBlend);
      pivots.torso.rotation.x -= 0.035 * kick * shootBlend;
    }
    if (activeAction === 'hurt') {
      pivots.torso.rotation.x -= 0.35 * pulse;
      pivots.head.rotation.x -= 0.2 * pulse;
      pivots.leftArm.rotation.x += 0.3 * pulse;
      pivots.rightArm.rotation.x += 0.3 * pulse;
    } else if (activeAction === 'punch') {
      // Fast cross punch: tiny coil, explosive extension, impact hold, snap back.
      const side = punchSide === 'left' ? -1 : 1;
      const arm = punchSide === 'left' ? pivots.leftArm : pivots.rightArm;
      const off = punchSide === 'left' ? pivots.rightArm : pivots.leftArm;
      let weight;
      if (actionTime < punchWindup) weight = actionTime / punchWindup;
      else if (actionTime < punchHoldEnd) weight = 1;
      else weight = Math.pow(Math.max(0, 1 - (actionTime - punchHoldEnd) / (durations.punch - punchHoldEnd)), 1.6);
      let poseX, poseZ, offX, twist, lean, lunge, poseElbow;
      if (actionTime < punchWindup) {
        const t = actionTime / punchWindup;
        poseX = lerp(0, 0.35, t);
        poseZ = lerp(0, -side * 0.25, t);
        offX = lerp(0, -0.2, t);
        twist = lerp(0, -side * 0.2, t);
        lean = lerp(0, 0.04, t);
        lunge = 0;
        poseElbow = -0.55;
      } else if (actionTime < punchImpact) {
        const t = (actionTime - punchWindup) / (punchImpact - punchWindup);
        const eased = 1 - Math.pow(1 - t, 5);
        poseX = lerp(0.35, -1.0, eased);
        poseZ = lerp(-side * 0.25, side * 0.55, eased);
        offX = lerp(-0.2, 0.35, eased);
        twist = lerp(-side * 0.2, side * 0.4, eased);
        lean = lerp(0.04, 0.1, eased);
        lunge = 0.08 * eased;
        poseElbow = lerp(-0.55, -0.06, eased);
      } else if (actionTime < punchHoldEnd) {
        const t = (actionTime - punchImpact) / (punchHoldEnd - punchImpact);
        const recoil = Math.sin(Math.PI * t) * 0.06;
        poseX = -1.0 + recoil;
        poseZ = side * (0.55 - recoil * 0.45);
        offX = 0.35;
        twist = side * (0.4 - recoil * 0.45);
        lean = 0.1;
        lunge = 0.08;
        poseElbow = -0.06 + recoil * 0.25;
      } else {
        poseX = -1.0;
        poseZ = side * 0.55;
        offX = 0.35;
        twist = side * 0.4;
        lean = 0.1;
        lunge = 0.08;
        poseElbow = -0.06;
      }
      arm.rotation.x = lerp(arm.rotation.x, poseX, weight);
      arm.rotation.z = lerp(arm.rotation.z, poseZ, weight);
      const punchElbow = punchSide === 'left' ? pivots.leftElbow : pivots.rightElbow;
      punchElbow.rotation.x = lerp(punchElbow.rotation.x, poseElbow, weight);
      off.rotation.x = lerp(off.rotation.x, offX, weight);
      off.rotation.z = lerp(off.rotation.z, -side * 0.08, weight);
      pivots.torso.rotation.y = lerp(pivots.torso.rotation.y, twist, weight);
      pivots.torso.rotation.x = lerp(pivots.torso.rotation.x, lean, weight);
      // Turn the whole body into the punch so the outward hook lines up with
      // the target; the head counter-rotates to keep facing it.
      bodyPivot.rotation.y = -side * 0.35 * weight;
      pivots.head.rotation.y += side * 0.35 * weight;
      bodyPivot.position.z = lunge * weight;
    } else if (activeAction === 'attack') {
      if (shambler) {
        // Reach further with the already outstretched arms instead of raising them.
        pivots.rightArm.rotation.x -= 0.35 * pulse;
        pivots.leftArm.rotation.x -= 0.2 * pulse;
        pivots.rightElbow.rotation.x -= 0.12 * pulse;
        pivots.leftElbow.rotation.x -= 0.08 * pulse;
        pivots.torso.rotation.x += 0.08 * pulse;
        pivots.torso.rotation.y = 0.18 * pulse;
      } else {
        pivots.rightArm.rotation.x -= 1.8 * pulse;
        pivots.leftArm.rotation.x -= 1.1 * pulse;
        pivots.torso.rotation.y = 0.22 * pulse;
      }
    }
  }
  function reset() {
    time = 0;
    selectedAction = 'idle';
    walkBlend = 0;
    shootBlend = 0;
    shootHold = 0;
    shootKick = 0;
    paused = false;
    action = null;
    actionTime = 0;
    dead = false;
    deathTime = 0;
    punchSide = null;
    punchHits = [];
    bodyPivot.rotation.set(0, 0, 0);
    bodyPivot.position.set(0, 0, 0);
    for (const pivot of Object.values(pivots)) pivot.rotation.set(0, 0, 0);
  }
  return {
    root, pivots, weaponMount, update,
    setAction(name) {
      if (!['idle', 'walk', 'shoot', 'attack'].includes(name)) throw new RangeError(`Unknown action: ${name}`);
      if (!dead) selectedAction = name;
    },
    triggerShoot() {
      if (dead || action === 'hurt' || action === 'punch') return;
      shootHold = shootHoldTime;
      shootKick = shootKickTime;
    },
    triggerPunch(side) {
      if (side !== 'left' && side !== 'right') throw new RangeError(`Unknown punch side: ${side}`);
      if (paused || dead || action) return false;
      action = 'punch';
      actionTime = 0;
      punchSide = side;
      return true;
    },
    consumePunchHits() {
      const hits = punchHits;
      punchHits = [];
      return hits;
    },
    triggerHurt() { if (!dead) { action = 'hurt'; actionTime = 0; punchSide = null; } },
    triggerDeath() {
      if (dead) return;
      dead = true;
      deathTime = 0;
      action = null;
      punchSide = null;
      bodyPivot.rotation.set(0, 0, 0);
      bodyPivot.position.set(0, 0, 0);
      for (const pivot of Object.values(pivots)) pivot.rotation.set(0, 0, 0);
    },
    setPaused(value) { paused = Boolean(value); },
    reset,
  };
}
