import { Component, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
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
//  Loads /models/ecorche-rigged.glb (sculpted anatomical ecorché with 23-bone
//  Mixamo biped armature), renders the entire musculature in museum monochrome
//  while highlighting the exact working & expected-soreness muscles in striated
//  crimson red via a bind-pose vertex-position shader mask, paired with
//  grounded clinical props (mat, chair, bolster, squeeze pillow, wrist table).
//
//  Pacing follows Maheshwari Essential Orthopaedics 7th Ed. (Ch. 12, p. 81):
//  slow, controlled active or isometric motion (~10.5s/rep at 1x clinical speed,
//  ~21s/rep at 0.5x ultra-slow speed).
// ============================================================================

const MODEL_URL = "/models/ecorche-rigged.glb";

let cachedModelPromise: Promise<THREE.Group> | null = null;
function loadEcorcheModel(): Promise<THREE.Group> {
  if (!cachedModelPromise) {
    cachedModelPromise = new Promise((resolve, reject) => {
      const loader = new GLTFLoader();
      loader.load(
        MODEL_URL,
        (gltf) => {
          gltf.scene.updateMatrixWorld(true);
          resolve(gltf.scene);
        },
        undefined,
        (err) => {
          cachedModelPromise = null;
          reject(err);
        }
      );
    });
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
 * Calm clinical physiotherapy repetition curve (Maheshwari Ch. 12 p.81):
 * Slow 3.6 s smoothstep lift -> gentle hold (2.6 s..holdSeconds) -> slow 3.6 s return -> 1.4 s rest.
 */
export function clinicalCycle(t: number, holdSeconds: number): CycleState {
  const lift = 3.6;
  const hold = Math.max(2.6, Math.min(5.0, holdSeconds));
  const lower = 3.6;
  const rest = 1.4;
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
    focusOffset: [0, -0.02, 0.04],
  },
  quad_set: {
    posture: "supine",
    joint: "knee",
    isometric: true,
    focusPart: "UpLeg",
    focusOffset: [0, 0.14, 0.04],
  },
  isometric_adduction: {
    posture: "supine",
    joint: "hipAbd",
    isometric: true,
    focusPart: "UpLeg",
    focusOffset: [-0.03, 0.12, 0.02],
  },
  heel_slide: {
    posture: "supine",
    joint: "knee",
    focusPart: "Leg",
    focusOffset: [0, 0.02, 0],
  },
  terminal_knee_extension: {
    posture: "supine",
    joint: "knee",
    focusPart: "Leg",
    focusOffset: [0, -0.03, 0.02],
  },
  seated_knee_extension: {
    posture: "seated",
    joint: "knee",
    focusPart: "Leg",
    focusOffset: [0, 0.02, 0.03],
  },
  sit_to_stand: {
    posture: "standing",
    joint: "sitToStand",
    focusPart: "UpLeg",
    focusOffset: [0, 0.08, 0.03],
  },
  side_lying_hip_abduction: {
    posture: "side",
    joint: "hipAbd",
    focusPart: "UpLeg",
    focusOffset: [0.03, 0.06, 0],
  },
  standing_hip_abduction: {
    posture: "standing",
    joint: "hipAbd",
    focusPart: "UpLeg",
    focusOffset: [0.03, 0.06, 0],
  },
  heel_raise: {
    posture: "standing",
    joint: "ankle",
    focusPart: "Leg",
    focusOffset: [0, 0.14, -0.02],
  },
  elbow_flexion: {
    posture: "standing",
    joint: "elbow",
    focusPart: "ForeArm",
    focusOffset: [0.02, -0.03, 0.02],
  },
  shoulder_abduction: {
    posture: "standing",
    joint: "shoulderAbd",
    focusPart: "Arm",
    focusOffset: [0, 0.03, 0],
  },
  wrist_extension: {
    posture: "seated",
    joint: "wrist",
    focusPart: "ForeArm",
    focusOffset: [0, 0.09, 0],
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
  side: Side
): { material: THREE.MeshStandardMaterial; uniforms: ShaderUniforms } {
  const mat = baseMat.clone();
  mat.roughness = 0.48;
  mat.metalness = 0.08;
  mat.side = THREE.FrontSide;

  const z0 = zones[0] ?? { center: [0, -10, 0], radius: [0.01, 0.01, 0.01], weight: 0 };
  const z1 = zones[1] ?? { center: [0, -10, 0], radius: [0.01, 0.01, 0.01], weight: 0 };

  const uniforms: ShaderUniforms = {
    uActivation: { value: 0.3 },
    uPulse: { value: 0 },
    uSideSign: { value: side === "left" ? -1.0 : 1.0 },
    uZ0Center: { value: new THREE.Vector3(...z0.center) },
    uZ0Radius: { value: new THREE.Vector3(...z0.radius) },
    uZ0Weight: { value: z0.weight },
    uZ1Center: { value: new THREE.Vector3(...z1.center) },
    uZ1Radius: { value: new THREE.Vector3(...z1.radius) },
    uZ1Weight: { value: z1.weight },
  };

  mat.customProgramCacheKey = () => "motive-ecorche-mono-red-v2";
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vBindPos;`
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vBindPos = position;`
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

        float motiveZoneMask(vec3 p, vec3 c, vec3 r, float w) {
          if (w <= 0.001) return 0.0;
          vec3 pm = vec3(p.x, p.y, p.z * uSideSign);
          vec3 d = (pm - c) / max(r, vec3(0.001));
          float dist2 = dot(d, d);
          // Ascending edges only (GLSL ES smoothstep is undefined when edge0 >= edge1)
          return w * (1.0 - smoothstep(0.22, 1.25, dist2));
        }`
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        float luma = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        // Sculpted museum monochrome: boost striation contrast while keeping silvery tendons bright
        float sculpted = clamp((luma - 0.42) * 1.28 + 0.50, 0.10, 0.94);
        vec3 monoColor = vec3(sculpted * 0.95, sculpted * 0.96, sculpted * 1.00);

        float m0 = motiveZoneMask(vBindPos, uZ0Center, uZ0Radius, uZ0Weight);
        float m1 = motiveZoneMask(vBindPos, uZ1Center, uZ1Radius, uZ1Weight);
        float redMask = clamp(max(m0, m1), 0.0, 1.0);

        // Preserve dark muscle striation grooves inside the crimson highlight
        float fiberShade = smoothstep(0.08, 0.92, sculpted);
        float liveStrength = mix(0.38, 1.0, uActivation);
        vec3 deepCrimson = vec3(0.26, 0.02, 0.03);
        vec3 vividCrimson = vec3(0.96, 0.11, 0.15);
        vec3 redMuscle = mix(deepCrimson, vividCrimson, fiberShade);

        diffuseColor.rgb = mix(monoColor, redMuscle, redMask * liveStrength);`
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        float em0 = motiveZoneMask(vBindPos, uZ0Center, uZ0Radius, uZ0Weight);
        float em1 = motiveZoneMask(vBindPos, uZ1Center, uZ1Radius, uZ1Weight);
        float emMask = clamp(max(em0, em1), 0.0, 1.0);
        float glow = emMask * (0.08 + 0.44 * uActivation + 0.08 * uPulse * uActivation);
        totalEmissiveRadiance += vec3(0.92, 0.07, 0.09) * glow;`
      );
  };

  mat.needsUpdate = true;
  return { material: mat, uniforms };
}

// Reusable scratch math objects (zero allocations inside useFrame)
const _qDelta = new THREE.Quaternion();
const _qExtra = new THREE.Quaternion();
const _axisX = new THREE.Vector3(1, 0, 0);
const _axisY = new THREE.Vector3(0, 1, 0);
const _axisZ = new THREE.Vector3(0, 0, 1);
const _focusWorld = new THREE.Vector3();
const _camTarget = new THREE.Vector3();

function applyLocalEuler(
  bone: THREE.Object3D | undefined,
  restQ: Map<string, THREE.Quaternion>,
  rxDeg = 0,
  ryDeg = 0,
  rzDeg = 0
) {
  if (!bone) return;
  const base = restQ.get(bone.name.replace(/:/g, ""));
  if (!base) return;
  bone.quaternion.copy(base);
  const d = THREE.MathUtils.degToRad;
  if (rxDeg) {
    _qDelta.setFromAxisAngle(_axisX, d(rxDeg));
    bone.quaternion.multiply(_qDelta);
  }
  if (ryDeg) {
    _qExtra.setFromAxisAngle(_axisY, d(ryDeg));
    bone.quaternion.multiply(_qExtra);
  }
  if (rzDeg) {
    _qDelta.setFromAxisAngle(_axisZ, d(rzDeg));
    bone.quaternion.multiply(_qDelta);
  }
}

/**
 * Forearm needs elbow flexion (Z) applied BEFORE axial pronation/supination (Y),
 * otherwise pronation rotates the elbow hinge axis sideways across the torso.
 */
function applyForearmEuler(
  bone: THREE.Object3D | undefined,
  restQ: Map<string, THREE.Quaternion>,
  elbowFlexDeg: number,
  pronateDeg: number
) {
  if (!bone) return;
  const base = restQ.get(bone.name.replace(/:/g, ""));
  if (!base) return;
  bone.quaternion.copy(base);
  const d = THREE.MathUtils.degToRad;
  if (elbowFlexDeg) {
    _qDelta.setFromAxisAngle(_axisZ, d(elbowFlexDeg));
    bone.quaternion.multiply(_qDelta);
  }
  if (pronateDeg) {
    _qExtra.setFromAxisAngle(_axisY, d(pronateDeg));
    bone.quaternion.multiply(_qExtra);
  }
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
  const sideSign = side === "left" ? -1 : 1;

  useFrame(() => {
    if (pillowRef.current && exerciseId === "isometric_adduction") {
      // Subtle pillow compression as inner thighs squeeze inward
      const squash = 1 - 0.16 * activationRef.current;
      pillowRef.current.scale.set(squash, 1 + 0.06 * activationRef.current, 1);
    }
  });

  // Floor Y depends on posture so every scene sits cleanly on a solid plane
  const floorY = posture === "supine" ? -0.105 : posture === "side" ? -0.175 : -0.495;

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
        <group position={[0, posture === "supine" ? -0.082 : -0.152, posture === "supine" ? 0.06 : 0.02]}>
          <mesh receiveShadow castShadow>
            <boxGeometry
              args={posture === "side" ? [1.05, 0.036, 0.48] : [0.46, 0.036, 1.08]}
            />
            <meshStandardMaterial color="#1D2432" roughness={0.86} metalness={0.04} />
          </mesh>
          {/* Head pillow on the mat */}
          <mesh
            position={posture === "side" ? [0.34, 0.032, 0.01] : [0, 0.032, -0.34]}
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
          position={[-0.052 * sideSign, -0.025, 0.22]}
          rotation={[0, 0, Math.PI / 2]}
          castShadow
          receiveShadow
        >
          <cylinderGeometry args={[0.04, 0.04, 0.18, 24]} />
          <meshStandardMaterial color="#2A3649" roughness={0.82} />
        </mesh>
      )}

      {/* Squeeze pillow between knees for isometric hip adduction */}
      {exerciseId === "isometric_adduction" && (
        <mesh
          ref={pillowRef}
          position={[0.0, 0.14, 0.20]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[0.095, 0.11, 0.13]} />
          <meshStandardMaterial color="#334155" roughness={0.82} />
        </mesh>
      )}

      {/* Minimalist rehab chair for seated & sit-to-stand exercises */}
      {(posture === "seated" || exerciseId === "sit_to_stand") && (
        <group position={[0, 0, -0.09]}>
          {/* Seat cushion */}
          <mesh position={[0, -0.265, 0.04]} castShadow receiveShadow>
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

      {/* Forearm support table for Colles' wrist extension */}
      {exerciseId === "wrist_extension" && (
        <group position={[-0.12 * sideSign, 0, 0.08]}>
          {/* Table top ending right at the wrist crease (Z=0.185) so hand extends off edge */}
          <mesh position={[0, 0.092, 0.0]} castShadow receiveShadow>
            <boxGeometry args={[0.20, 0.022, 0.21]} />
            <meshStandardMaterial color="#253041" roughness={0.72} metalness={0.1} />
          </mesh>
          {/* Table support post */}
          <mesh position={[0, -0.20, -0.05]} castShadow>
            <cylinderGeometry args={[0.016, 0.018, 0.59, 14]} />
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
export function SceneLighting() {
  return (
    <>
      <color attach="background" args={["#0A0C0F"]} />
      <ambientLight intensity={0.75} color="#EEF2F6" />
      <hemisphereLight args={["#F8FAFC", "#1C212A", 0.95]} />
      <directionalLight position={[1.8, 2.6, 2.2]} intensity={2.4} color="#FFFFFF" castShadow />
      <directionalLight position={[-2.2, 1.4, -1.8]} intensity={1.15} color="#CBD5E1" />
      <directionalLight position={[0.4, -1.6, 1.4]} intensity={0.45} color="#94A3B8" />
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
  const { camera } = useThree();
  const wrapperRef = useRef<THREE.Group>(null);
  const elapsedRef = useRef(0);
  const camInitRef = useRef(false);
  const activationRef = useRef(0);

  const [clonedScene, setClonedScene] = useState<THREE.Object3D | null>(null);
  const bonesRef = useRef<Record<string, THREE.Object3D>>({});
  const restQRef = useRef<Map<string, THREE.Quaternion>>(new Map());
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
    let createdMat: THREE.MeshStandardMaterial | null = null;

    loadEcorcheModel()
      .then((template) => {
        if (!alive) return;
        const clone = SkeletonUtils.clone(template);
        const bones: Record<string, THREE.Object3D> = {};
        const restQ = new Map<string, THREE.Quaternion>();

        clone.traverse((obj) => {
          const key = obj.name.replace(/:/g, "");
          if ((obj as THREE.Bone).isBone || key.startsWith("mixamorig") || key === "Root") {
            bones[key] = obj;
            restQ.set(key, obj.quaternion.clone());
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
                exercise.side
              );
              createdMat = material;
              uniformsRef.current = uniforms;
              mesh.material = material;
            }
          }
        });

        bonesRef.current = bones;
        restQRef.current = restQ;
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
    const rq = restQRef.current;

    // 1. Reset every bone cleanly to bind T-pose before applying posture & movement
    for (const [name, bone] of Object.entries(bones)) {
      const q = rq.get(name);
      if (q) bone.quaternion.copy(q);
    }

    // 2. Active vs Support side parameters (supports both left & right affected sides)
    let actArmAbd = 6;
    let actArmFlex = 0;
    let actElbowFlex = 10;
    let actForearmPronate = 0;
    let actWristExt = 0;

    let supArmAbd = 8;
    let supArmFlex = 0;
    let supElbowFlex = 10;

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
      actArmAbd = 8;
      actArmFlex = 8;
      actElbowFlex = angle;
    } else if (motion.joint === "shoulderAbd") {
      actArmAbd = Math.max(8, angle);
      actElbowFlex = 12;
    } else if (motion.joint === "wrist") {
      // Seated at support table, forearm horizontal & pronated palm-down, hand extends off edge
      actHipFlex = 88;
      supHipFlex = 88;
      actKneeFlex = 88;
      supKneeFlex = 88;
      offsetY = -0.22;
      actArmAbd = 12;
      actArmFlex = 18;
      actElbowFlex = 74;
      actForearmPronate = -90;
      actWristExt = angle; // dorsal extension 0 -> 45°
      supArmAbd = 14;
      supElbowFlex = 58;
    } else if (motion.isometric) {
      if (exercise.id === "quad_set") {
        actKneeFlex = 7 * (1 - s);
        actAnkleDorsi = 8 * s;
      } else if (exercise.id === "isometric_adduction") {
        actHipFlex = 36;
        supHipFlex = 36;
        actKneeFlex = 66;
        supKneeFlex = 66;
        actHipAbd = 7 * (1 - s);
        supHipAbd = 7 * (1 - s);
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
        supArmAbd = 16;
        supElbowFlex = 58;
      } else if (exercise.id === "heel_slide") {
        actKneeFlex = angle;
        actHipFlex = angle * 0.5;
        actAnkleDorsi = -4;
      } else {
        // Terminal knee extension over bolster
        actHipFlex = 16;
        actKneeFlex = angle;
        actAnkleDorsi = 10 * s;
      }
    } else if (motion.joint === "hipAbd") {
      actHipAbd = angle;
      if (motion.posture === "side") {
        // Bottom arm tucked forward onto the mat; bottom leg slightly flexed for pelvic stability
        supHipFlex = 16;
        supKneeFlex = 28;
        supArmAbd = 35;
        supArmFlex = 52;
        supElbowFlex = 70;
        actArmAbd = 20;
        actArmFlex = 18;
        actElbowFlex = 42;
      }
    } else if (motion.joint === "ankle") {
      if (exercise.id === "ankle_pump") {
        actAnkleDorsi = -16 + s * 36;
      } else {
        // Standing heel raise: toes stay planted while heel + whole body lift cleanly
        const plantar = angle * 1.45;
        actAnkleDorsi = -plantar;
        supAnkleDorsi = -plantar;
        actToeDorsi = plantar;
        supToeDorsi = plantar;
        offsetY = 0.055 * Math.sin(THREE.MathUtils.degToRad(plantar));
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
    const rForearmPronate = isLeft ? 0 : actForearmPronate;
    const rWristExt = isLeft ? 0 : actWristExt;

    const lArmAbd = isLeft ? actArmAbd : supArmAbd;
    const lArmFlex = isLeft ? actArmFlex : supArmFlex;
    const lElbowFlex = isLeft ? actElbowFlex : supElbowFlex;
    const lForearmPronate = isLeft ? -actForearmPronate : 0;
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

    // 5. Write verified Mixamo local-axis rotations
    //    RightArm: +X lowers, -Z flexes forward
    applyLocalEuler(bones["mixamorigRightArm"], rq, 90 - rArmAbd, 0, -rArmFlex);
    applyForearmEuler(bones["mixamorigRightForeArm"], rq, -rElbowFlex, rForearmPronate);
    applyLocalEuler(bones["mixamorigRightHand"], rq, -rWristExt, 0, 0);

    //    LeftArm: +X lowers, +Z flexes forward
    applyLocalEuler(bones["mixamorigLeftArm"], rq, 90 - lArmAbd, 0, lArmFlex);
    applyForearmEuler(bones["mixamorigLeftForeArm"], rq, lElbowFlex, lForearmPronate);
    applyLocalEuler(bones["mixamorigLeftHand"], rq, -lWristExt, 0, 0);

    //    Spine forward trunk lean (+X tilts head forward toward +Z_scene)
    if (spineFlex) {
      applyLocalEuler(bones["mixamorigSpine"], rq, spineFlex * 0.5, 0, 0);
      applyLocalEuler(bones["mixamorigSpine1"], rq, spineFlex * 0.5, 0, 0);
    }

    //    RightLeg: +X hip flex, -Z hip abd, -X knee flex, +X ankle dorsiflexion
    applyLocalEuler(bones["mixamorigRightUpLeg"], rq, rHipFlex, 0, -rHipAbd);
    applyLocalEuler(bones["mixamorigRightLeg"], rq, -rKneeFlex, 0, 0);
    applyLocalEuler(bones["mixamorigRightFoot"], rq, rAnkleDorsi, 0, 0);
    applyLocalEuler(bones["mixamorigRightToeBase"], rq, rToeDorsi, 0, 0);

    //    LeftLeg: +X hip flex, +Z hip abd, -X knee flex, +X ankle dorsiflexion
    applyLocalEuler(bones["mixamorigLeftUpLeg"], rq, lHipFlex, 0, lHipAbd);
    applyLocalEuler(bones["mixamorigLeftLeg"], rq, -lKneeFlex, 0, 0);
    applyLocalEuler(bones["mixamorigLeftFoot"], rq, lAnkleDorsi, 0, 0);
    applyLocalEuler(bones["mixamorigLeftToeBase"], rq, lToeDorsi, 0, 0);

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

  const anatomy = EXERCISE_ANATOMY[exercise.id];
  const sideSign = exercise.side === "left" ? -1 : 1;
  const angleTextRef = useRef<HTMLSpanElement>(null);
  const phaseTextRef = useRef<HTMLSpanElement>(null);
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
      if (angleTextRef.current) {
        angleTextRef.current.textContent = `${Math.round(angle)}° / ${exercise.angle.targetAngle}°`;
      }
      if (phaseTextRef.current) {
        phaseTextRef.current.textContent = PHASE_COPY[cyclePhase][lang];
      }
      if (barRef.current) {
        barRef.current.style.width = `${Math.round(activation * 100)}%`;
      }
      if (pctRef.current) {
        pctRef.current.textContent = `${Math.round(activation * 100)}%`;
      }
    },
    [exercise.angle.targetAngle, lang]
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
          dpr={[1, 2]}
          camera={{ fov: 32, near: 0.03, far: 12, position: [0, 0.25, 0.7] }}
          gl={{
            antialias: true,
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.18,
          }}
        >
          <SceneLighting />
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

      {/* Loading state while 12MB sculpted GLB loads into WebGL */}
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
            <span className="h-2 w-2 rounded-full bg-[#C81E1E]" aria-hidden="true" />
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
            <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#C81E1E]" aria-hidden="true" />
            <span className="truncate font-semibold text-white">
              {anatomy.activeSummary[lang]}
            </span>
          </div>
          <span
            ref={angleTextRef}
            className="shrink-0 font-mono text-xs font-bold tabular-nums text-white"
          >
            {exercise.angle.restAngle}° / {exercise.angle.targetAngle}°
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
