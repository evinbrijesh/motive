import { Component, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import type { Exercise, ExerciseId, Lang, Side } from "../types";
import { EXERCISE_ANATOMY, type RedZone } from "../data/anatomy";
import { DemoFigure } from "./DemoFigure";

// ============================================================================
//  Motive Real-Life Sculpted Monochrome + Crimson-Red 3D Anatomy Engine
//
//  Loads /models/ecorche-hd-rigged.glb (sculpted anatomical ecorche with 23-bone
//  Mixamo biped armature), renders the entire musculature in museum monochrome
//  while highlighting the exact working & expected-soreness muscles in striated
//  crimson red via a bind-pose vertex-position shader mask, paired with
//  grounded clinical props (mat, chair, bolster, squeeze pillow, wrist table).
//
//  Pacing follows Maheshwari Essential Orthopaedics 7th Ed. (Ch. 12, p. 81):
//  slow, controlled active or isometric motion (~10.5s/rep at 1x clinical speed,
//  ~21s/rep at 0.5x ultra-slow speed).
// ============================================================================

const MODEL_URL = "/models/ecorche-hd-rigged.glb";

let cachedModelPromise: Promise<THREE.Group> | null = null;
function loadEcorcheModel(): Promise<THREE.Group> {
  if (!cachedModelPromise) {
    const attempt = (retriesLeft: number): Promise<THREE.Group> =>
      new Promise((resolve, reject) => {
        const loader = new GLTFLoader();
        loader.load(
          MODEL_URL,
          (gltf) => {
            gltf.scene.updateMatrixWorld(true);
            resolve(gltf.scene);
          },
          undefined,
          (err) => {
            if (retriesLeft > 0) {
              setTimeout(() => {
                attempt(retriesLeft - 1).then(resolve, reject);
              }, 1200);
            } else {
              console.error("[Motive Demo3D] Failed to load 3D model:", err);
              cachedModelPromise = null;
              reject(err);
            }
          }
        );
      });
    cachedModelPromise = attempt(2);
  }
  return cachedModelPromise;
}

export type CyclePhase = "lift" | "hold" | "lower" | "rest";

export interface CycleState {
  /** Normalized activation/progress 0..1 */
  s: number;
  phase: CyclePhase;
}

/**
 * Calm, clearly visible clinical demo repetition curve (Maheshwari Ch. 12 p.81):
 * Smooth 2.2 s lift -> crisp 1.4–1.8 s peak hold -> 2.2 s return -> 0.85 s monochrome rest
 * (~6.8 s/rep at 1x, ~13.6 s/rep at 0.5x ultra-slow) so motion is obvious immediately
 * without ever looking frozen during holds.
 */
export function clinicalCycle(t: number, holdSeconds: number): CycleState {
  const lift = 2.2;
  const hold = holdSeconds >= 4 ? 1.8 : 1.4;
  const lower = 2.2;
  const rest = 0.85;
  const period = lift + hold + lower + rest;
  const u = ((t % period) + period) % period;
  if (u < lift) {
    const x = u / lift;
    return { s: x * x * (3 - 2 * x), phase: "lift" };
  }
  if (u < lift + hold) return { s: 1, phase: "hold" };
  if (u < lift + hold + lower) {
    const x = 1 - (u - lift - hold) / lower;
    return { s: x * x * (3 - 2 * x), phase: "lower" };
  }
  return { s: 0, phase: "rest" };
}

type Posture = "standing" | "seated" | "supine" | "side";
type JointDriver =
  | "knee"
  | "hipAbd"
  | "ankle"
  | "sitToStand"
  | "elbow"
  | "shoulderAbd"
  | "wrist";

interface MotionConfig {
  posture: Posture;
  joint: JointDriver;
  isometric?: boolean;
  /** Focus bone suffix after mixamorigRight / mixamorigLeft */
  focusPart: string;
  focusOffset: [number, number, number];
}

export const MOTION: Record<ExerciseId, MotionConfig> = {
  ankle_pump: {
    posture: "supine",
    joint: "ankle",
    focusPart: "Foot",
    focusOffset: [0, 0.04, 0.02],
  },
  quad_set: {
    posture: "supine",
    joint: "knee",
    isometric: true,
    focusPart: "UpLeg",
    focusOffset: [0, 0.12, 0.03],
  },
  isometric_adduction: {
    posture: "supine",
    joint: "hipAbd",
    isometric: true,
    focusPart: "UpLeg",
    focusOffset: [-0.02, 0.10, 0.04],
  },
  heel_slide: {
    posture: "supine",
    joint: "knee",
    focusPart: "Leg",
    focusOffset: [0, 0.04, 0.02],
  },
  terminal_knee_extension: {
    posture: "supine",
    joint: "knee",
    focusPart: "Leg",
    focusOffset: [0, 0.02, 0.02],
  },
  seated_knee_extension: {
    posture: "seated",
    joint: "knee",
    focusPart: "Leg",
    focusOffset: [0, 0.06, 0.04],
  },
  sit_to_stand: {
    posture: "standing",
    joint: "sitToStand",
    focusPart: "UpLeg",
    focusOffset: [0, 0.05, 0.02],
  },
  side_lying_hip_abduction: {
    posture: "side",
    joint: "hipAbd",
    focusPart: "UpLeg",
    focusOffset: [0.02, 0.08, 0.02],
  },
  standing_hip_abduction: {
    posture: "standing",
    joint: "hipAbd",
    focusPart: "UpLeg",
    focusOffset: [0.02, 0.04, 0],
  },
  heel_raise: {
    posture: "standing",
    joint: "ankle",
    focusPart: "Leg",
    focusOffset: [0, 0.01, -0.02],
  },
  elbow_flexion: {
    posture: "standing",
    joint: "elbow",
    focusPart: "Arm",
    focusOffset: [0.0, 0.09, 0.04],
  },
  shoulder_abduction: {
    posture: "standing",
    joint: "shoulderAbd",
    focusPart: "Arm",
    focusOffset: [0, 0.06, 0],
  },
  wrist_extension: {
    posture: "seated",
    joint: "wrist",
    focusPart: "ForeArm",
    focusOffset: [0, 0.08, 0.02],
  },
};

interface ShaderUniforms {
  uActivation: { value: number };
  uPulse: { value: number };
  uSideSign: { value: number };
  uZ0Center: { value: THREE.Vector3 };
  uZ0Radius: { value: THREE.Vector3 };
  uZ0Weight: { value: number };
  uZ1Center: { value: THREE.Vector3 };
  uZ1Radius: { value: THREE.Vector3 };
  uZ1Weight: { value: number };
}

/**
 * Patches the sculpted ecorché PBR material in-place so the full body renders
 * in crisp museum monochrome while bind-pose ellipsoids light up the exact
 * working / expected-soreness muscles in rich, striated crimson red.
 */
function createMonochromeRedMaterial(
  baseMat: THREE.MeshStandardMaterial,
  zones: RedZone[],
  side: Side,
  maxAnisotropy: number
): { material: THREE.MeshPhysicalMaterial; uniforms: ShaderUniforms } {
  // Upgrade to MeshPhysicalMaterial preserving the 5.6 MB compressed GLB's PBR maps
  // (normal map + albedo + metallic-roughness) with crisp studio relief.
  const mat = new THREE.MeshPhysicalMaterial({
    map: baseMat.map,
    normalMap: baseMat.normalMap,
    normalScale: new THREE.Vector2(2.15, 2.15),
    roughnessMap: baseMat.roughnessMap,
    metalnessMap: baseMat.metalnessMap,
    roughness: 0.58,
    metalness: 0.05,
    clearcoat: 0.14,
    clearcoatRoughness: 0.44,
    sheen: 0.28,
    sheenRoughness: 0.58,
    sheenColor: new THREE.Color("#CBD5E1"),
    envMapIntensity: 1.35,
    side: THREE.FrontSide,
  });

  // Unlock maximum crispness on the embedded 4K normal, albedo & roughness maps
  for (const tex of [mat.map, mat.normalMap, mat.roughnessMap, mat.metalnessMap]) {
    if (tex) {
      tex.anisotropy = Math.min(16, Math.max(1, maxAnisotropy));
      tex.needsUpdate = true;
    }
  }

  const z0 = zones[0] ?? { center: [0, -10, 0], radius: [0.01, 0.01, 0.01], weight: 0 };
  const z1 = zones[1] ?? { center: [0, -10, 0], radius: [0.01, 0.01, 0.01], weight: 0 };

  const uniforms: ShaderUniforms = {
    uActivation: { value: 0.0 },
    uPulse: { value: 0 },
    uSideSign: { value: side === "left" ? -1.0 : 1.0 },
    uZ0Center: { value: new THREE.Vector3(...z0.center) },
    uZ0Radius: { value: new THREE.Vector3(...z0.radius) },
    uZ0Weight: { value: z0.weight },
    uZ1Center: { value: new THREE.Vector3(...z1.center) },
    uZ1Radius: { value: new THREE.Vector3(...z1.radius) },
    uZ1Weight: { value: z1.weight },
  };

  mat.customProgramCacheKey = () => "motive-ecorche-mono-red-v5-bulge";
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vBindPos;
        uniform float uActivation;
        uniform float uPulse;
        uniform float uSideSign;
        uniform vec3 uZ0Center;
        uniform vec3 uZ0Radius;
        uniform float uZ0Weight;
        uniform vec3 uZ1Center;
        uniform vec3 uZ1Radius;
        uniform float uZ1Weight;

        float vMotiveZone(vec3 p, vec3 c, vec3 r, float w) {
          if (w <= 0.001) return 0.0;
          float zMid = -0.010;
          vec3 pm = vec3(p.x, p.y, (p.z - zMid) * uSideSign + zMid);
          vec3 d = (pm - c) / max(r, vec3(0.001));
          return w * (1.0 - smoothstep(0.15, 1.15, dot(d, d)));
        }`
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vBindPos = position;
        // Physical 3D muscle-belly swelling during contraction (makes isometric & active work visibly tense)
        float vGate = smoothstep(0.10, 0.85, uActivation);
        if (vGate > 0.001) {
          float vm0 = vMotiveZone(position, uZ0Center, uZ0Radius, uZ0Weight);
          float vm1 = vMotiveZone(position, uZ1Center, uZ1Radius, uZ1Weight);
          float vMask = clamp(max(vm0, vm1), 0.0, 1.0);
          float bulge = vMask * vGate * (0.0082 + 0.0014 * uPulse);
          transformed += normalize(objectNormal) * bulge;
        }`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vBindPos;
        uniform float uActivation;
        uniform float uPulse;
        uniform float uSideSign;
        uniform vec3 uZ0Center;
        uniform vec3 uZ0Radius;
        uniform float uZ0Weight;
        uniform vec3 uZ1Center;
        uniform vec3 uZ1Radius;
        uniform float uZ1Weight;

        float motiveMoveGate() {
          // Pure monochrome at rest (uActivation <= 0.12); crimson appears ONLY as the movement is made
          return smoothstep(0.12, 0.84, uActivation);
        }

        float motiveZoneMask(vec3 p, vec3 c, vec3 r, float w, float gate) {
          if (w <= 0.001 || gate <= 0.001) return 0.0;
          // Mirror around exact anatomical midline of ecorche-hd-rigged.glb (z = -0.010)
          float zMid = -0.010;
          vec3 pm = vec3(p.x, p.y, (p.z - zMid) * uSideSign + zMid);
          // Progressive muscle-belly recruitment: expands smoothly from core belly as contraction deepens
          vec3 activeRadius = max(r * mix(0.45, 1.0, gate), vec3(0.001));
          vec3 d = (pm - c) / activeRadius;
          float dist2 = dot(d, d);
          // Ascending edges only (GLSL ES smoothstep is undefined when edge0 >= edge1)
          return w * (1.0 - smoothstep(0.20, 1.22, dist2));
        }`
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        float luma = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        // Deep anatomical cavity sculpting: darken muscle-bundle grooves, lift tendinous highlights
        float contrast = clamp((luma - 0.48) * 1.62 + 0.52, 0.08, 0.96);
        float cavity = mix(contrast * contrast * 1.15, contrast, 0.55);
        float sculpted = clamp(cavity, 0.08, 0.96);
        vec3 monoColor = vec3(sculpted * 0.93, sculpted * 0.95, sculpted * 1.00);

        float moveGate = motiveMoveGate();
        float m0 = motiveZoneMask(vBindPos, uZ0Center, uZ0Radius, uZ0Weight, moveGate);
        float m1 = motiveZoneMask(vBindPos, uZ1Center, uZ1Radius, uZ1Weight, moveGate);
        float redMask = clamp(max(m0, m1), 0.0, 1.0);

        // Preserve dark muscle striation grooves inside the crimson highlight
        float fiberShade = smoothstep(0.06, 0.90, sculpted);
        vec3 deepCrimson = vec3(0.22, 0.015, 0.025);
        vec3 vividCrimson = vec3(0.98, 0.10, 0.14);
        vec3 redMuscle = mix(deepCrimson, vividCrimson, fiberShade);

        diffuseColor.rgb = mix(monoColor, redMuscle, redMask * moveGate);`
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        float emGate = motiveMoveGate();
        float em0 = motiveZoneMask(vBindPos, uZ0Center, uZ0Radius, uZ0Weight, emGate);
        float em1 = motiveZoneMask(vBindPos, uZ1Center, uZ1Radius, uZ1Weight, emGate);
        float emMask = clamp(max(em0, em1), 0.0, 1.0);
        float glow = emMask * emGate * (0.48 + 0.10 * uPulse);
        totalEmissiveRadiance += vec3(0.94, 0.06, 0.08) * glow;`
      );
  };

  mat.needsUpdate = true;
  return { material: mat, uniforms };
}

// Reusable scratch math objects (zero allocations inside useFrame)
const _qBody = new THREE.Quaternion();
const _qStep = new THREE.Quaternion();
const _qLocalDelta = new THREE.Quaternion();
// Exact anatomical bind-pose body axes in ecorche-hd-rigged.glb raw space:
// +X = Anterior (front), +Y = Superior (up), +Z = Anatomical Right
const BODY_FRONT = new THREE.Vector3(1, 0, 0);
const BODY_UP = new THREE.Vector3(0, 1, 0);
const BODY_RIGHT = new THREE.Vector3(0, 0, 1);
const _focusWorld = new THREE.Vector3();
const _camTarget = new THREE.Vector3();

interface BoneRestBasis {
  localQ: THREE.Quaternion;
  worldQ: THREE.Quaternion;
  worldQInv: THREE.Quaternion;
}

/**
 * Applies one or more rotations defined in the GLB's fixed anatomical T-pose body
 * space (+X front, +Y up, +Z right) and converts them into the bone's exact local
 * quaternion basis via `localQ * (worldQInv * qBody * worldQ)`.
 *
 * Steps compose extrinsically in array order (step[0] first, then step[1] around
 * the fixed body axis: equivalently step[1] first then step[0] around the carried
 * limb axis). This guarantees 100% identical anatomical motion on both Left and
 * Right limbs regardless of Mixamo's mirrored per-bone local axes.
 */
function setBodyRotations(
  bone: THREE.Object3D | undefined,
  restBasis: Map<string, BoneRestBasis>,
  steps: ReadonlyArray<readonly [THREE.Vector3, number]>
) {
  if (!bone) return;
  const base = restBasis.get(bone.name.replace(/:/g, ""));
  if (!base) return;
  _qBody.identity();
  let any = false;
  for (let i = 0; i < steps.length; i++) {
    const deg = steps[i][1];
    if (!deg) continue;
    _qStep.setFromAxisAngle(steps[i][0], THREE.MathUtils.degToRad(deg));
    _qBody.premultiply(_qStep);
    any = true;
  }
  if (!any) {
    bone.quaternion.copy(base.localQ);
    return;
  }
  _qLocalDelta.copy(base.worldQInv).multiply(_qBody).multiply(base.worldQ);
  bone.quaternion.copy(base.localQ).multiply(_qLocalDelta);
}

/**
 * Clinical 3D environment & props tailored to the active exercise posture.
 * Grounded dark studio aesthetic so the monochrome + crimson musculature pops.
 */
function ClinicalProps({
  exerciseId,
  posture,
  side,
  activationRef,
}: {
  exerciseId: ExerciseId;
  posture: Posture;
  side: Side;
  activationRef: React.MutableRefObject<number>;
}) {
  const pillowRef = useRef<THREE.Mesh>(null);
  const quadTowelRef = useRef<THREE.Mesh>(null);
  const quadArrowRef = useRef<THREE.Group>(null);
  const addLeftArrowRef = useRef<THREE.Group>(null);
  const addRightArrowRef = useRef<THREE.Group>(null);
  const sideSign = side === "left" ? -1 : 1;

  useFrame(() => {
    const act = activationRef.current;
    const arrowVis = THREE.MathUtils.smoothstep(act, 0.08, 0.35);
    if (pillowRef.current && exerciseId === "isometric_adduction") {
      // Clear 35% ball compression as inner thighs squeeze inward
      const squash = 1 - 0.35 * act;
      pillowRef.current.scale.set(squash, 1 + 0.14 * act, 1 + 0.10 * act);
    }
    if (addLeftArrowRef.current && addRightArrowRef.current && exerciseId === "isometric_adduction") {
      const push = 0.028 * act;
      addLeftArrowRef.current.position.x = -0.145 + push;
      addRightArrowRef.current.position.x = 0.145 - push;
      addLeftArrowRef.current.scale.setScalar(arrowVis);
      addRightArrowRef.current.scale.setScalar(arrowVis);
      addLeftArrowRef.current.visible = arrowVis > 0.01;
      addRightArrowRef.current.visible = arrowVis > 0.01;
    }
    if (quadTowelRef.current && exerciseId === "quad_set") {
      // Folded towel under the knee visibly flattens as the quadriceps press the knee down
      quadTowelRef.current.scale.set(1 + 0.12 * act, 1 - 0.42 * act, 1 + 0.08 * act);
    }
    if (quadArrowRef.current && exerciseId === "quad_set") {
      // Animated downward-press cue hovering right above the active patella (appears only during contraction)
      quadArrowRef.current.position.y = 0.088 - 0.036 * act;
      quadArrowRef.current.scale.setScalar(arrowVis);
      quadArrowRef.current.visible = arrowVis > 0.01;
    }
  });

  // Floor Y depends on posture so every scene sits cleanly on a solid plane
  const floorY = posture === "supine" ? -0.132 : posture === "side" ? -0.176 : -0.495;

  return (
    <group>
      {/* Subtle studio floor & reference circle */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, floorY, 0]} receiveShadow>
        <circleGeometry args={[1.35, 48]} />
        <meshStandardMaterial color="#12161E" roughness={0.92} metalness={0.05} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, floorY + 0.001, 0]}>
        <ringGeometry args={[0.42, 0.426, 48]} />
        <meshBasicMaterial color="#FFFFFF" transparent opacity={0.07} />
      </mesh>

      {/* Padded therapy mat for supine & side-lying exercises */}
      {(posture === "supine" || posture === "side") && (
        <group position={[0, posture === "supine" ? -0.113 : -0.158, posture === "supine" ? 0.04 : 0.02]}>
          <mesh receiveShadow castShadow>
            <boxGeometry
              args={posture === "side" ? [1.08, 0.036, 0.48] : [0.50, 0.036, 1.12]}
            />
            <meshStandardMaterial color="#1D2432" roughness={0.86} metalness={0.04} />
          </mesh>
          {/* Head pillow on the mat (follows head X side for both Left & Right side-lying) */}
          <mesh
            position={posture === "side" ? [0.38 * sideSign, 0.034, 0.0] : [0, 0.034, -0.36]}
            receiveShadow
          >
            <boxGeometry args={posture === "side" ? [0.16, 0.035, 0.22] : [0.22, 0.035, 0.14]} />
            <meshStandardMaterial color="#273142" roughness={0.85} />
          </mesh>
        </group>
      )}

      {/* Rolled towel / bolster beneath the knee for terminal knee extension */}
      {exerciseId === "terminal_knee_extension" && (
        <mesh
          position={[-0.048 * sideSign, -0.053, 0.213]}
          rotation={[0, 0, Math.PI / 2]}
          castShadow
          receiveShadow
        >
          <cylinderGeometry args={[0.042, 0.042, 0.18, 24]} />
          <meshStandardMaterial color="#2A3649" roughness={0.82} />
        </mesh>
      )}

      {/* Compressible folded press-towel + animated downward press arrow for isometric Quad Set */}
      {exerciseId === "quad_set" && (
        <>
          <mesh
            ref={quadTowelRef}
            position={[-0.048 * sideSign, -0.072, 0.213]}
            rotation={[0, 0, Math.PI / 2]}
            castShadow
            receiveShadow
          >
            <cylinderGeometry args={[0.026, 0.026, 0.16, 20]} />
            <meshStandardMaterial color="#3B4963" roughness={0.8} />
          </mesh>
          <group ref={quadArrowRef} position={[-0.078 * sideSign, 0.088, 0.213]} visible={false}>
            <mesh position={[0, 0.022, 0]}>
              <cylinderGeometry args={[0.006, 0.006, 0.042, 12]} />
              <meshStandardMaterial color="#EF4444" emissive="#DC2626" emissiveIntensity={0.8} roughness={0.3} />
            </mesh>
            <mesh position={[0, -0.006, 0]} rotation={[Math.PI, 0, 0]}>
              <coneGeometry args={[0.017, 0.028, 16]} />
              <meshStandardMaterial color="#EF4444" emissive="#DC2626" emissiveIntensity={0.8} roughness={0.3} />
            </mesh>
          </group>
        </>
      )}

      {/* Soft rounded therapy squeeze ball between knees for isometric hip adduction */}
      {exerciseId === "isometric_adduction" && (
        <>
          <mesh
            ref={pillowRef}
            position={[0.0, 0.095, 0.155]}
            castShadow
            receiveShadow
          >
            <sphereGeometry args={[0.052, 24, 20]} />
            <meshStandardMaterial color="#3B4963" roughness={0.74} metalness={0.08} />
          </mesh>
          {/* Inward squeeze cue arrows on outer knees (appear only during squeeze) */}
          <group ref={addLeftArrowRef} position={[-0.145, 0.115, 0.155]} rotation={[0, 0, -Math.PI / 2]} visible={false}>
            <mesh position={[0, -0.016, 0]}>
              <cylinderGeometry args={[0.005, 0.005, 0.032, 12]} />
              <meshStandardMaterial color="#EF4444" emissive="#DC2626" emissiveIntensity={0.8} roughness={0.3} />
            </mesh>
            <mesh position={[0, 0.008, 0]}>
              <coneGeometry args={[0.015, 0.024, 16]} />
              <meshStandardMaterial color="#EF4444" emissive="#DC2626" emissiveIntensity={0.8} roughness={0.3} />
            </mesh>
          </group>
          <group ref={addRightArrowRef} position={[0.145, 0.115, 0.155]} rotation={[0, 0, Math.PI / 2]} visible={false}>
            <mesh position={[0, -0.016, 0]}>
              <cylinderGeometry args={[0.005, 0.005, 0.032, 12]} />
              <meshStandardMaterial color="#EF4444" emissive="#DC2626" emissiveIntensity={0.8} roughness={0.3} />
            </mesh>
            <mesh position={[0, 0.008, 0]}>
              <coneGeometry args={[0.015, 0.024, 16]} />
              <meshStandardMaterial color="#EF4444" emissive="#DC2626" emissiveIntensity={0.8} roughness={0.3} />
            </mesh>
          </group>
        </>
      )}

      {/* Minimalist rehab chair for seated & sit-to-stand exercises */}
      {(posture === "seated" || exerciseId === "sit_to_stand") && (
        <group position={[0, 0, exerciseId === "sit_to_stand" ? -0.22 : -0.09]}>
          {/* Seat cushion */}
          <mesh position={[0, -0.268, 0.04]} castShadow receiveShadow>
            <boxGeometry args={[0.32, 0.032, 0.30]} />
            <meshStandardMaterial color="#232B3B" roughness={0.78} metalness={0.08} />
          </mesh>
          {/* Backrest */}
          <mesh position={[0, -0.085, -0.10]} castShadow receiveShadow>
            <boxGeometry args={[0.30, 0.28, 0.028]} />
            <meshStandardMaterial color="#1E2533" roughness={0.82} />
          </mesh>
          {/* Four slim chair legs to floor (-0.495) */}
          {[
            [-0.13, -0.38, -0.08],
            [0.13, -0.38, -0.08],
            [-0.13, -0.38, 0.16],
            [0.13, -0.38, 0.16],
          ].map(([lx, ly, lz], idx) => (
            <mesh key={idx} position={[lx, ly, lz]} castShadow>
              <cylinderGeometry args={[0.011, 0.011, 0.23, 12]} />
              <meshStandardMaterial color="#374151" roughness={0.5} metalness={0.4} />
            </mesh>
          ))}
        </group>
      )}

      {/* Forearm support table for Colles' wrist extension (calibrated to seated forearm height y=-0.101, edge at wrist crease z=0.135) */}
      {exerciseId === "wrist_extension" && (
        <group position={[-0.108 * sideSign, 0, 0.055]}>
          {/* Table top ending right at the wrist crease (Z=0.135) so hand extends cleanly off edge */}
          <mesh position={[0, -0.112, 0.0]} castShadow receiveShadow>
            <boxGeometry args={[0.18, 0.022, 0.16]} />
            <meshStandardMaterial color="#253041" roughness={0.72} metalness={0.1} />
          </mesh>
          {/* Table support post down to floor (-0.495) */}
          <mesh position={[0, -0.305, -0.02]} castShadow>
            <cylinderGeometry args={[0.014, 0.016, 0.38, 14]} />
            <meshStandardMaterial color="#374151" roughness={0.45} metalness={0.45} />
          </mesh>
        </group>
      )}

      {/* Support rail / table edge for standing balance exercises */}
      {(exerciseId === "standing_hip_abduction" || exerciseId === "heel_raise") && (
        <group position={[0.22 * sideSign, 0, 0.04]}>
          <mesh position={[0, -0.03, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.014, 0.014, 0.26, 12]} />
            <meshStandardMaterial color="#475569" roughness={0.4} metalness={0.5} />
          </mesh>
          <mesh position={[0, -0.26, 0]} castShadow>
            <cylinderGeometry args={[0.012, 0.014, 0.47, 12]} />
            <meshStandardMaterial color="#334155" roughness={0.5} metalness={0.4} />
          </mesh>
        </group>
      )}
    </group>
  );
}

/**
 * Shared studio lighting for the monochrome + crimson anatomy stage.
 */
/**
 * Synthesizes a dark medical photography studio HDRI/PMREM environment map
 * (overhead softbox + cool left/right rim strips + warm key bounce) so the
 * MeshPhysicalMaterial and 4K normal map catch crisp specular muscle relief.
 */
function StudioEnvironment() {
  const { gl, scene } = useThree();

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color("#0B0F17");

    const addPanel = (
      pos: [number, number, number],
      rot: [number, number, number],
      size: [number, number],
      color: string,
      intensity: number
    ) => {
      const geo = new THREE.PlaneGeometry(size[0], size[1]);
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(color).multiplyScalar(intensity),
        side: THREE.DoubleSide,
      });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(...pos);
      m.rotation.set(...rot);
      envScene.add(m);
    };

    // Overhead main studio softbox
    addPanel([0, 4.5, 0.8], [Math.PI / 2, 0, 0], [4.5, 3.2], "#F8FAFC", 2.8);
    // Front-right key strip
    addPanel([3.8, 1.8, 3.2], [0, -Math.PI / 4, 0], [2.4, 4.0], "#FFFFFF", 2.4);
    // Back-left crisp cool rim light strip (defines muscle silhouettes)
    addPanel([-3.8, 1.4, -2.6], [0, (3 * Math.PI) / 4, 0], [1.8, 4.5], "#CFE0F5", 2.6);
    // Back-right subtle rim accent
    addPanel([3.4, 1.2, -3.2], [0, -(3 * Math.PI) / 4, 0], [1.6, 3.8], "#DCE7F5", 1.8);
    // Soft floor bounce
    addPanel([0, -3.2, 0], [-Math.PI / 2, 0, 0], [6.0, 6.0], "#334155", 0.55);

    const rt = pmrem.fromScene(envScene, 0.035);
    scene.environment = rt.texture;

    return () => {
      scene.environment = null;
      rt.dispose();
      pmrem.dispose();
      envScene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          (m.material as THREE.Material).dispose();
        }
      });
    };
  }, [gl, scene]);

  return null;
}

function isCoarsePointerDevice(): boolean {
  return (
    typeof window !== "undefined" &&
    Boolean(window.matchMedia?.("(pointer: coarse)").matches)
  );
}

function WebGLContextGuard({ onLost }: { onLost: () => void }) {
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    const canvas = gl.domElement;
    const handleLost = (e: Event) => {
      e.preventDefault();
      onLost();
    };
    canvas.addEventListener("webglcontextlost", handleLost);
    return () => canvas.removeEventListener("webglcontextlost", handleLost);
  }, [gl, onLost]);
  return null;
}

export function SceneLighting({ shadowSize = 2048 }: { shadowSize?: number }) {
  return (
    <>
      <color attach="background" args={["#0A0C0F"]} />
      <StudioEnvironment />
      <ambientLight intensity={0.32} color="#E2E8F0" />
      <hemisphereLight args={["#F8FAFC", "#111827", 0.65]} />
      <directionalLight
        position={[1.8, 2.6, 2.2]}
        intensity={2.4}
        color="#FFFFFF"
        castShadow
        shadow-mapSize-width={shadowSize}
        shadow-mapSize-height={shadowSize}
        shadow-bias={-0.0004}
        shadow-normalBias={0.015}
        shadow-camera-left={-1.2}
        shadow-camera-right={1.2}
        shadow-camera-top={1.2}
        shadow-camera-bottom={-1.2}
        shadow-camera-near={0.5}
        shadow-camera-far={7.5}
      />
      <directionalLight position={[-2.4, 1.6, -1.8]} intensity={1.45} color="#CBD5E1" />
      <directionalLight position={[0.2, 0.9, -2.6]} intensity={0.95} color="#E2E8F0" />
      <directionalLight position={[0.4, -1.5, 1.4]} intensity={0.35} color="#94A3B8" />
    </>
  );
}

/**
 * Rigged sculpted human anatomical scene driven by real Mixamo bones.
 */
export function SculptedEcorcheRig({
  exercise,
  playing,
  tempo,
  phase,
  orbit,
  onHud,
  onReady,
  onError,
}: {
  exercise: Exercise;
  playing: boolean;
  tempo: number;
  phase?: number;
  orbit: React.MutableRefObject<{ az: number; el: number; dist: number; userMoved: boolean }>;
  onHud: (angle: number, activation: number, cyclePhase: CyclePhase) => void;
  onReady: () => void;
  onError?: () => void;
}) {
  const { camera, gl } = useThree();
  const wrapperRef = useRef<THREE.Group>(null);
  const elapsedRef = useRef(0);
  const camInitRef = useRef(false);
  const activationRef = useRef(0);

  const [clonedScene, setClonedScene] = useState<THREE.Object3D | null>(null);
  const bonesRef = useRef<Record<string, THREE.Object3D>>({});
  const restBasisRef = useRef<Map<string, BoneRestBasis>>(new Map());
  const uniformsRef = useRef<ShaderUniforms | null>(null);

  const anatomy = EXERCISE_ANATOMY[exercise.id];
  const motion = MOTION[exercise.id];
  const sideSign = exercise.side === "left" ? -1 : 1;

  // Reset camera & elapsed when switching exercises or affected side
  useEffect(() => {
    orbit.current.az = anatomy.camera.azimuth * sideSign;
    orbit.current.el = anatomy.camera.elevation;
    orbit.current.dist = anatomy.camera.distance;
    orbit.current.userMoved = false;
    camInitRef.current = false;
    elapsedRef.current = 0;
  }, [exercise.id, sideSign, anatomy, orbit]);

  // Load and clone GLB once per mount
  useEffect(() => {
    let alive = true;
    let createdMat: THREE.MeshPhysicalMaterial | null = null;

    loadEcorcheModel()
      .then((template) => {
        if (!alive) return;
        const clone = SkeletonUtils.clone(template);
        clone.updateMatrixWorld(true);
        const bones: Record<string, THREE.Object3D> = {};
        const restBasis = new Map<string, BoneRestBasis>();

        clone.traverse((obj) => {
          const key = obj.name.replace(/:/g, "");
          if ((obj as THREE.Bone).isBone || key.startsWith("mixamorig") || key === "Root") {
            bones[key] = obj;
            const wq = new THREE.Quaternion();
            obj.getWorldQuaternion(wq);
            restBasis.set(key, {
              localQ: obj.quaternion.clone(),
              worldQ: wq.clone(),
              worldQInv: wq.clone().invert(),
            });
          }
          if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
            const mesh = obj as THREE.SkinnedMesh;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            mesh.frustumCulled = false;
            const origMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
            if (origMat instanceof THREE.MeshStandardMaterial) {
              const { material, uniforms } = createMonochromeRedMaterial(
                origMat,
                anatomy.redZones,
                exercise.side,
                gl.capabilities.getMaxAnisotropy()
              );
              createdMat = material;
              uniformsRef.current = uniforms;
              mesh.material = material;
            }
          }
        });

        bonesRef.current = bones;
        restBasisRef.current = restBasis;
        setClonedScene(clone);
        onReady();
      })
      .catch(() => {
        if (!alive) return;
        onError?.();
        onReady();
      });

    return () => {
      alive = false;
      if (createdMat) createdMat.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update crimson red muscle-zone shader uniforms immediately whenever exercise or side changes
  useEffect(() => {
    const u = uniformsRef.current;
    if (!u) return;
    const z0 = anatomy.redZones[0] ?? { center: [0, -10, 0], radius: [0.01, 0.01, 0.01], weight: 0 };
    const z1 = anatomy.redZones[1] ?? { center: [0, -10, 0], radius: [0.01, 0.01, 0.01], weight: 0 };
    u.uSideSign.value = sideSign;
    u.uZ0Center.value.set(...z0.center);
    u.uZ0Radius.value.set(...z0.radius);
    u.uZ0Weight.value = z0.weight;
    u.uZ1Center.value.set(...z1.center);
    u.uZ1Radius.value.set(...z1.radius);
    u.uZ1Weight.value = z1.weight;
  }, [anatomy.redZones, sideSign]);

  // Body posture orientation
  const postureRot = useMemo<[number, number, number]>(() => {
    if (motion.posture === "supine") return [-Math.PI / 2, 0, 0];
    if (motion.posture === "side") {
      // Right hip on top: -90° Z; Left hip on top: +90° Z
      return [0, 0, exercise.side === "left" ? Math.PI / 2 : -Math.PI / 2];
    }
    return [0, 0, 0];
  }, [motion.posture, exercise.side]);

  useFrame((_, delta) => {
    if (!clonedScene) return;
    if (playing && phase === undefined) {
      elapsedRef.current += Math.min(delta, 0.05) * tempo;
    }

    const cyc: CycleState =
      phase !== undefined
        ? { s: THREE.MathUtils.clamp(phase, 0, 1), phase: phase > 0.85 ? "hold" : "lift" }
        : clinicalCycle(elapsedRef.current, exercise.angle.holdSeconds);

    const s = cyc.s;
    activationRef.current = s;
    const rest = exercise.angle.restAngle;
    const target = exercise.angle.targetAngle;
    const angle = rest + (target - rest) * s;

    const bones = bonesRef.current;
    const rb = restBasisRef.current;

    // 1. Reset every bone cleanly to bind T-pose before applying posture & movement
    for (const [name, bone] of Object.entries(bones)) {
      const basis = rb.get(name);
      if (basis) bone.quaternion.copy(basis.localQ);
    }

    // 2. Active vs Support side parameters (supports both left & right affected sides)
    let actArmAbd = 10;
    let actArmFlex = 0;
    let actElbowFlex = 14;
    let actForearmPronate = 0;
    let actWristExt = 0;

    let supArmAbd = 10;
    let supArmFlex = 0;
    let supElbowFlex = 14;
    let supForearmPronate = 0;

    let actHipFlex = 0;
    let actHipAbd = 2;
    let actKneeFlex = 2;
    let actAnkleDorsi = 0;
    let actToeDorsi = 0;

    let supHipFlex = 0;
    let supHipAbd = 2;
    let supKneeFlex = 2;
    let supAnkleDorsi = 0;
    let supToeDorsi = 0;

    let spineFlex = 0;
    let offsetY = 0;
    let offsetZ = 0;

    // 3. Clinically grounded joint kinematics per exercise
    if (motion.joint === "elbow") {
      actArmAbd = 10;
      actArmFlex = 8;
      actElbowFlex = angle;
    } else if (motion.joint === "shoulderAbd") {
      actArmAbd = Math.max(8, angle);
      actElbowFlex = 10;
    } else if (motion.joint === "wrist") {
      // Seated at support table, forearm horizontal & pronated palm-down, hand extends off edge
      actHipFlex = 88;
      supHipFlex = 88;
      actKneeFlex = 88;
      supKneeFlex = 88;
      offsetY = -0.22;
      actArmAbd = 12;
      actArmFlex = 18;
      actElbowFlex = 72;
      actForearmPronate = 180; // full anatomical pronation from supinated palm-up to palm-down on table
      // Start from a natural relaxed -12° droop off the table edge -> crisp +48° dorsal extension
      actWristExt = -12 + s * 60;
      supArmAbd = 14;
      supElbowFlex = 58;
    } else if (motion.isometric) {
      if (exercise.id === "quad_set") {
        // Clearly visible press-down onto folded towel: slightly relaxed knee (16°) locks straight (0°)
        // while toes pull firmly back toward the shin (+22°) and the quadriceps belly bulges in 3D
        actHipFlex = 7 * (1 - s);
        actKneeFlex = 16 * (1 - s);
        actAnkleDorsi = -10 + 32 * s;
      } else if (exercise.id === "isometric_adduction") {
        actHipFlex = 36;
        supHipFlex = 36;
        actKneeFlex = 66;
        supKneeFlex = 66;
        // Both knees visibly draw inward from 14° -> 1° to compress the therapy ball
        actHipAbd = 1 + 13 * (1 - s);
        supHipAbd = 1 + 13 * (1 - s);
      }
    } else if (motion.joint === "knee") {
      if (motion.posture === "seated") {
        offsetY = -0.22;
        actHipFlex = 88;
        supHipFlex = 88;
        supKneeFlex = 86;
        actKneeFlex = angle; // 90° -> 5° seated knee extension
        actAnkleDorsi = 6 * s;
        actArmAbd = 16;
        actElbowFlex = 58;
        actForearmPronate = 150;
        supArmAbd = 16;
        supElbowFlex = 58;
        supForearmPronate = 150;
      } else if (exercise.id === "heel_slide") {
        actKneeFlex = angle;
        actHipFlex = angle * 0.5;
        actAnkleDorsi = -4;
      } else {
        // Terminal knee extension over bolster: clear 28° -> 0° arc lifting heel cleanly off mat
        actHipFlex = 22;
        actKneeFlex = 28 * (1 - s);
        actAnkleDorsi = -6 + 20 * s;
      }
    } else if (motion.joint === "hipAbd") {
      // Clear coronal hip abduction lift (0° -> max(target, 32°)) so the lateral lift reads immediately
      actHipAbd = Math.max(angle, 32 * s);
      if (motion.posture === "side") {
        // Bottom arm tucked cleanly up toward the pillow; bottom leg slightly flexed for pelvic stability
        supHipFlex = 16;
        supKneeFlex = 28;
        supArmAbd = 112;
        supArmFlex = 22;
        supElbowFlex = 70;
        actArmAbd = 14;
        actArmFlex = 26;
        actElbowFlex = 56;
        actForearmPronate = 140;
      }
    } else if (motion.joint === "ankle") {
      if (exercise.id === "ankle_pump") {
        // Full unmistakable ankle pump arc: -28° plantarflexion -> +24° dorsiflexion
        actAnkleDorsi = -28 + s * 52;
      } else {
        // Standing heel raise: toes stay planted while heel + whole body lift cleanly
        const plantar = Math.max(angle * 2.4, 30 * s);
        actAnkleDorsi = -plantar;
        supAnkleDorsi = -plantar;
        actToeDorsi = plantar;
        supToeDorsi = plantar;
        offsetY = 0.082 * Math.sin(THREE.MathUtils.degToRad(plantar));
      }
    } else if (motion.joint === "sitToStand") {
      // Closed-chain sit-to-stand: feet remain planted on floor (-0.495) via trig hip height
      actHipFlex = angle;
      supHipFlex = angle;
      actKneeFlex = angle;
      supKneeFlex = angle;
      actAnkleDorsi = angle * 0.22;
      supAnkleDorsi = angle * 0.22;
      spineFlex = angle * 0.14;
      actArmFlex = angle * 0.25;
      supArmFlex = angle * 0.25;
      actElbowFlex = 28 + angle * 0.35;
      supElbowFlex = 28 + angle * 0.35;

      const rad = THREE.MathUtils.degToRad(angle);
      const refRad = THREE.MathUtils.degToRad(6);
      offsetY = -0.238 * (Math.cos(refRad) - Math.cos(rad));
      offsetZ = -0.20 * (Math.sin(rad) - Math.sin(refRad));
    }

    // 4. Map active vs support parameters to physical Right / Left Mixamo bones
    const isLeft = exercise.side === "left";
    const rArmAbd = isLeft ? supArmAbd : actArmAbd;
    const rArmFlex = isLeft ? supArmFlex : actArmFlex;
    const rElbowFlex = isLeft ? supElbowFlex : actElbowFlex;
    const rForearmPronate = isLeft ? supForearmPronate : actForearmPronate;
    const rWristExt = isLeft ? 0 : actWristExt;

    const lArmAbd = isLeft ? actArmAbd : supArmAbd;
    const lArmFlex = isLeft ? actArmFlex : supArmFlex;
    const lElbowFlex = isLeft ? actElbowFlex : supElbowFlex;
    const lForearmPronate = isLeft ? actForearmPronate : supForearmPronate;
    const lWristExt = isLeft ? actWristExt : 0;

    const rHipFlex = isLeft ? supHipFlex : actHipFlex;
    const rHipAbd = isLeft ? supHipAbd : actHipAbd;
    const rKneeFlex = isLeft ? supKneeFlex : actKneeFlex;
    const rAnkleDorsi = isLeft ? supAnkleDorsi : actAnkleDorsi;
    const rToeDorsi = isLeft ? supToeDorsi : actToeDorsi;

    const lHipFlex = isLeft ? actHipFlex : supHipFlex;
    const lHipAbd = isLeft ? actHipAbd : supHipAbd;
    const lKneeFlex = isLeft ? actKneeFlex : supKneeFlex;
    const lAnkleDorsi = isLeft ? actAnkleDorsi : supAnkleDorsi;
    const lToeDorsi = isLeft ? actToeDorsi : supToeDorsi;

    // 5. Write exact body-axis anatomical rotations (100% mirror-exact on Right & Left)
    //    Right Upper Limb (sgn = +1)
    setBodyRotations(bones["mixamorigRightArm"], rb, [
      [BODY_FRONT, 90 - rArmAbd],
      [BODY_RIGHT, rArmFlex],
    ]);
    setBodyRotations(bones["mixamorigRightForeArm"], rb, [
      [BODY_RIGHT, rForearmPronate],
      [BODY_UP, rElbowFlex],
    ]);
    setBodyRotations(bones["mixamorigRightHand"], rb, [[BODY_UP, -rWristExt]]);

    //    Left Upper Limb (sgn = -1)
    setBodyRotations(bones["mixamorigLeftArm"], rb, [
      [BODY_FRONT, -(90 - lArmAbd)],
      [BODY_RIGHT, lArmFlex],
    ]);
    setBodyRotations(bones["mixamorigLeftForeArm"], rb, [
      [BODY_RIGHT, lForearmPronate],
      [BODY_UP, -lElbowFlex],
    ]);
    setBodyRotations(bones["mixamorigLeftHand"], rb, [[BODY_UP, lWristExt]]);

    //    Spine forward trunk lean (-BODY_RIGHT tilts +Y torso forward toward +X front)
    if (spineFlex) {
      setBodyRotations(bones["mixamorigSpine"], rb, [[BODY_RIGHT, -spineFlex * 0.5]]);
      setBodyRotations(bones["mixamorigSpine1"], rb, [[BODY_RIGHT, -spineFlex * 0.5]]);
    }

    //    Right Lower Limb (sgn = +1)
    setBodyRotations(bones["mixamorigRightUpLeg"], rb, [
      [BODY_FRONT, -rHipAbd],
      [BODY_RIGHT, rHipFlex],
    ]);
    setBodyRotations(bones["mixamorigRightLeg"], rb, [[BODY_RIGHT, -rKneeFlex]]);
    setBodyRotations(bones["mixamorigRightFoot"], rb, [[BODY_RIGHT, rAnkleDorsi]]);
    setBodyRotations(bones["mixamorigRightToeBase"], rb, [[BODY_RIGHT, rToeDorsi]]);

    //    Left Lower Limb (sgn = -1)
    setBodyRotations(bones["mixamorigLeftUpLeg"], rb, [
      [BODY_FRONT, lHipAbd],
      [BODY_RIGHT, lHipFlex],
    ]);
    setBodyRotations(bones["mixamorigLeftLeg"], rb, [[BODY_RIGHT, -lKneeFlex]]);
    setBodyRotations(bones["mixamorigLeftFoot"], rb, [[BODY_RIGHT, lAnkleDorsi]]);
    setBodyRotations(bones["mixamorigLeftToeBase"], rb, [[BODY_RIGHT, lToeDorsi]]);

    // 6. Apply grounded wrapper translation (keeps feet on floor during sit-to-stand & heel raise)
    const wrapper = wrapperRef.current;
    if (wrapper) {
      wrapper.position.set(0, offsetY, offsetZ);
      wrapper.updateMatrixWorld(true);
    }

    // 7. Update monochrome + crimson-red muscle shader uniforms
    if (uniformsRef.current) {
      uniformsRef.current.uActivation.value = s;
      uniformsRef.current.uPulse.value = 0.5 + 0.5 * Math.sin(elapsedRef.current * 3.2);
    }

    // 8. Frame camera tightly on the active anatomical joint / working muscle
    if (wrapper) {
      const boneKey = `mixamorig${isLeft ? "Left" : "Right"}${motion.focusPart}`;
      const focusObj = bones[boneKey] || bones["mixamorigHips"];
      if (focusObj) {
        _focusWorld.set(
          motion.focusOffset[0] * sideSign,
          motion.focusOffset[1],
          motion.focusOffset[2]
        );
        focusObj.localToWorld(_focusWorld);
        if (!camInitRef.current) {
          _camTarget.copy(_focusWorld);
          camInitRef.current = true;
        } else {
          _camTarget.lerp(_focusWorld, 0.14);
        }

        const sway =
          orbit.current.userMoved || phase !== undefined
            ? 0
            : Math.sin(elapsedRef.current * 0.25) * 0.09;
        const az = orbit.current.az + sway;
        const el = orbit.current.el;
        const d = orbit.current.dist;
        camera.position.set(
          _camTarget.x + d * Math.cos(el) * Math.sin(az),
          _camTarget.y + d * Math.sin(el),
          _camTarget.z + d * Math.cos(el) * Math.cos(az)
        );
        camera.lookAt(_camTarget);
      }
    }

    onHud(angle, s, cyc.phase);
  });

  if (!clonedScene) return null;

  return (
    <group>
      <ClinicalProps
        exerciseId={exercise.id}
        posture={motion.posture}
        side={exercise.side}
        activationRef={activationRef}
      />
      <group ref={wrapperRef} rotation={postureRot}>
        {/* Rotate -90° Y so model's +X anterior face aligns with +Z front */}
        <group rotation={[0, -Math.PI / 2, 0]} position={[0, -0.5, 0]}>
          <primitive object={clonedScene} />
        </group>
      </group>
    </group>
  );
}

class CanvasErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(error: unknown) {
    console.error("[Motive Demo3D ErrorBoundary]", error);
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

const PHASE_COPY: Record<CyclePhase, { ml: string; en: string }> = {
  lift: { ml: "പതുക്കെ ഉയർത്തുക", en: "Lift slowly" },
  hold: { ml: "പിടിച്ചു നിർത്തുക", en: "Hold steady" },
  lower: { ml: "പതുക്കെ താഴ്ത്തുക", en: "Lower slowly" },
  rest: { ml: "വിശ്രമിക്കുക", en: "Relax" },
};

export function Demo3D({
  exercise,
  playing: initialPlaying = true,
  height = 340,
  phase,
  lang = "ml",
  compact = false,
}: {
  exercise: Exercise;
  playing?: boolean;
  height?: number;
  phase?: number;
  lang?: Lang;
  compact?: boolean;
}) {
  const [playing, setPlaying] = useState(initialPlaying);
  const [tempo, setTempo] = useState<0.5 | 1>(1);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const handleContextLost = useCallback(() => setFailed(true), []);
  const mobileGpu = useMemo(() => isCoarsePointerDevice(), []);

  const anatomy = EXERCISE_ANATOMY[exercise.id];
  const sideSign = exercise.side === "left" ? -1 : 1;
  const angleTextRef = useRef<HTMLSpanElement>(null);
  const phaseTextRef = useRef<HTMLSpanElement>(null);
  const phaseDotRef = useRef<HTMLSpanElement>(null);
  const muscleDotRef = useRef<HTMLSpanElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const pctRef = useRef<HTMLSpanElement>(null);

  const orbitRef = useRef({
    az: anatomy.camera.azimuth * sideSign,
    el: anatomy.camera.elevation,
    dist: anatomy.camera.distance,
    userMoved: false,
  });
  const dragRef = useRef<{ x: number; y: number } | null>(null);

  const onHud = useMemo(
    () => (angle: number, activation: number, cyclePhase: CyclePhase) => {
      const active = activation > 0.12;
      const isIso = exercise.id === "quad_set" || exercise.id === "isometric_adduction";
      if (angleTextRef.current) {
        angleTextRef.current.textContent = isIso
          ? exercise.id === "isometric_adduction"
            ? lang === "ml"
              ? `ഇറുക്കി പിടിക്കുക · ${exercise.angle.holdSeconds}s`
              : `Squeeze · ${exercise.angle.holdSeconds}s`
            : lang === "ml"
            ? `അമർത്തി പിടിക്കുക · ${exercise.angle.holdSeconds}s`
            : `Press & Hold · ${exercise.angle.holdSeconds}s`
          : `${Math.round(angle)}° / ${exercise.angle.targetAngle}°`;
      }
      if (phaseTextRef.current) {
        phaseTextRef.current.textContent = PHASE_COPY[cyclePhase][lang];
      }
      if (phaseDotRef.current) {
        phaseDotRef.current.style.backgroundColor = active ? "#E11D2E" : "#94A3B8";
      }
      if (muscleDotRef.current) {
        muscleDotRef.current.style.backgroundColor = active ? "#E11D2E" : "#94A3B8";
      }
      if (barRef.current) {
        barRef.current.style.width = `${Math.round(activation * 100)}%`;
      }
      if (pctRef.current) {
        pctRef.current.textContent = `${Math.round(activation * 100)}%`;
      }
    },
    [exercise.id, exercise.angle.targetAngle, exercise.angle.holdSeconds, lang]
  );

  const resetOrbit = () => {
    orbitRef.current.az = anatomy.camera.azimuth * sideSign;
    orbitRef.current.el = anatomy.camera.elevation;
    orbitRef.current.dist = anatomy.camera.distance;
    orbitRef.current.userMoved = false;
  };

  const fallbackView = (
    <div
      className="flex flex-col items-center justify-center rounded-2xl border border-line bg-white p-3"
      style={{ height }}
    >
      <DemoFigure exercise={exercise} playing={playing} size={Math.min(height - 32, 240)} />
    </div>
  );

  if (failed) return fallbackView;

  return (
    <div
      className="relative overflow-hidden rounded-2xl border border-line bg-[#11161A] select-none touch-none"
      style={{ height }}
      aria-label={`3D monochrome anatomical visualization of ${exercise.name.en}`}
      onPointerDown={(e) => {
        dragRef.current = { x: e.clientX, y: e.clientY };
        (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!dragRef.current) return;
        const dx = e.clientX - dragRef.current.x;
        const dy = e.clientY - dragRef.current.y;
        dragRef.current = { x: e.clientX, y: e.clientY };
        orbitRef.current.az -= dx * 0.011;
        orbitRef.current.el = THREE.MathUtils.clamp(
          orbitRef.current.el + dy * 0.009,
          -0.65,
          1.15
        );
        orbitRef.current.userMoved = true;
      }}
      onPointerUp={() => {
        dragRef.current = null;
      }}
      onPointerCancel={() => {
        dragRef.current = null;
      }}
    >
      <CanvasErrorBoundary fallback={fallbackView}>
        <Canvas
          shadows
          dpr={mobileGpu ? [1, 1.5] : [1, 2]}
          camera={{ fov: 32, near: 0.03, far: 12, position: [0, 0.25, 0.7] }}
          gl={{
            antialias: true,
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.18,
          }}
        >
          <WebGLContextGuard onLost={handleContextLost} />
          <SceneLighting shadowSize={mobileGpu ? 1024 : 2048} />
          <SculptedEcorcheRig
            exercise={exercise}
            playing={playing}
            tempo={tempo}
            phase={phase}
            orbit={orbitRef}
            onHud={onHud}
            onReady={() => setReady(true)}
            onError={() => setFailed(true)}
          />
        </Canvas>
      </CanvasErrorBoundary>

      {/* Loading state while 5.6 MB sculpted GLB loads into WebGL */}
      {!ready && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#11161A]/95 text-white">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-white/25 border-t-[#C81E1E]" />
          <span className="text-xs font-medium">
            {lang === "ml" ? "3D ശരീരഘടന ലോഡ് ചെയ്യുന്നു..." : "Loading 3D anatomy..."}
          </span>
        </div>
      )}

      {/* Top HUD: Live phase status + Region + Tempo & Pause controls */}
      <div className="pointer-events-none absolute inset-x-3 top-3 flex items-start justify-between gap-2">
        <div className="flex flex-col gap-1.5">
          <div className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-black/80 px-2.5 py-1.5 text-xs font-semibold text-white">
            <span ref={phaseDotRef} className="h-2 w-2 rounded-full bg-[#94A3B8] transition-colors" aria-hidden="true" />
            <span ref={phaseTextRef}>{PHASE_COPY.lift[lang]}</span>
          </div>
          {!compact && (
            <span className="inline-flex w-fit rounded-lg border border-white/12 bg-black/70 px-2.5 py-1 text-[11px] font-medium text-white/85">
              {anatomy.regionLabel[lang]}
            </span>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setTempo((t) => (t === 1 ? 0.5 : 1));
            }}
            className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
              tempo === 0.5
                ? "border-[#C81E1E] bg-[#C81E1E] text-white"
                : "border-white/20 bg-black/75 text-white hover:bg-black"
            }`}
            title={lang === "ml" ? "വേഗത മാറ്റുക" : "Toggle clinical speed"}
          >
            {tempo === 0.5 ? "0.5×" : "1×"}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              resetOrbit();
            }}
            className="rounded-lg border border-white/20 bg-black/75 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-black"
            title={lang === "ml" ? "ക്യാമറ പുനഃസജ്ജമാക്കുക" : "Reset 3D angle"}
          >
            360°
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setPlaying((p) => !p);
            }}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 bg-black/75 text-white hover:bg-black"
            aria-label={playing ? "Pause 3D animation" : "Play 3D animation"}
          >
            {playing ? (
              <svg width="11" height="11" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
                <rect x="2" y="1.5" width="3" height="9" rx="1" />
                <rect x="7" y="1.5" width="3" height="9" rx="1" />
              </svg>
            ) : (
              <svg width="11" height="11" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
                <path d="M3 1.8v8.4L10.2 6 3 1.8z" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Bottom HUD: Crimson muscle activation meter + joint ROM */}
      <div className="pointer-events-none absolute inset-x-3 bottom-3 rounded-xl border border-white/15 bg-black/80 px-3.5 py-2.5">
        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="flex min-w-0 items-center gap-2">
            <span ref={muscleDotRef} className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#94A3B8] transition-colors" aria-hidden="true" />
            <span className="truncate font-semibold text-white">
              {anatomy.activeSummary[lang]}
            </span>
          </div>
          <span
            ref={angleTextRef}
            className="shrink-0 font-mono text-xs font-bold tabular-nums text-white"
          >
            {exercise.id === "quad_set" || exercise.id === "isometric_adduction"
              ? exercise.id === "isometric_adduction"
                ? lang === "ml"
                  ? `ഇറുക്കി പിടിക്കുക · ${exercise.angle.holdSeconds}s`
                  : `Squeeze · ${exercise.angle.holdSeconds}s`
                : lang === "ml"
                ? `അമർത്തി പിടിക്കുക · ${exercise.angle.holdSeconds}s`
                : `Press & Hold · ${exercise.angle.holdSeconds}s`
              : `${exercise.angle.restAngle}° / ${exercise.angle.targetAngle}°`}
          </span>
        </div>

        <div className="mt-2 flex items-center gap-2">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/20">
            <div
              ref={barRef}
              className="h-full rounded-full bg-[#C81E1E] transition-[width] duration-75"
              style={{ width: "0%" }}
            />
          </div>
          <span
            ref={pctRef}
            className="w-8 text-right font-mono text-[11px] font-semibold tabular-nums text-white/90"
          >
            0%
          </span>
        </div>

        {!compact && (
          <p className="mt-1.5 text-xs leading-snug text-white/85">
            {anatomy.painWorkNote[lang]}
          </p>
        )}
      </div>
    </div>
  );
}
