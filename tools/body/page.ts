// The page the picture tools open. It draws what it is told on one canvas and hands back the picture.
import * as THREE from "three";
import { GARMENTS, SKIN_BONES, Source, boneMatrices, poseAt, posed, restOf, type About, type Clock, type Cut, type Person, type Piece, type Skeleton } from "@taal/body";
import type { Card } from "@taal/cards";

export interface Cell { person: Person; pose?: Parameters<typeof posed>[0]; hands?: "open" | "fist" | "grip" | "mudra"; card?: string; clock?: Clock; view: string; label?: string; look?: [number, number, number]; /** Look at this bone, and this much above it. */ at?: string; up?: number; size?: number; bare?: boolean }
interface Spec { cells: Cell[]; across: number; w: number; h: number; smooth?: number; cards?: Record<string, Card> }

const NIGHT = 0x090b0e;
const COLOURS: Record<string, [number, number]> = { body: [0xb98263, 0.68], eyes: [0xe9e4dc, 0.25], teeth: [0xe8e2d8, 0.4], tongue: [0xa3554c, 0.6], lashes: [0x17120f, 0.9], hair: [0x17120f, 0.8], top: [0x9fb4b8, 0.95], bottom: [0x2c3540, 0.95], tights: [0x5a6a72, 0.95] };
let source: Source;

async function load() {
  const [bin, about] = await Promise.all([fetch("person.bin").then((r) => r.arrayBuffer()), fetch("person.json").then((r) => r.json() as Promise<About>)]);
  source = new Source(bin, about);
}

const kept = new Map<string, THREE.BufferGeometry[]>();
function cutsFor(cell: Cell): Cut[] {
  const wear = cell.bare ? [] : [GARMENTS.tshirt, GARMENTS.shorts];
  const cuts: Cut[] = [{ name: "body", group: "body", under: wear }, { name: "eyes", group: "eyes" }, { name: "teeth", group: "teeth" }, { name: "lashes", group: "lashes" }];
  for (const w of wear) cuts.push({ name: w.name, group: w.shell, edges: w.edges, push: w.push });
  return cuts;
}
function geometry(p: Piece) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(p.positions, 3)); g.setAttribute("normal", new THREE.BufferAttribute(p.normals, 3)); g.setAttribute("uv", new THREE.BufferAttribute(p.uv, 2));
  g.setAttribute("skinIndex", new THREE.Uint8BufferAttribute(p.joints, 4)); g.setAttribute("skinWeight", new THREE.Uint8BufferAttribute(p.weights, 4, true));
  g.setIndex(new THREE.BufferAttribute(p.indices, 1)); g.name = p.name;
  return g;
}
function figure(cell: Cell, smooth: number) {
  const key = JSON.stringify([cell.person, cell.bare, smooth]);
  let parts = kept.get(key);
  if (!parts) { const points = source.points(cell.person); parts = cutsFor(cell).map((c) => geometry(source.piece(c, cell.person, points, smooth))); kept.set(key, parts); }
  return parts;
}

function dress(parts: THREE.BufferGeometry[], person: Person, bones: Skeleton) {
  const skeleton = new THREE.Skeleton(SKIN_BONES.map(() => new THREE.Bone())), group = new THREE.Group();
  skeleton.update = () => { boneMatrices(person, bones, skeleton.boneMatrices as Float32Array<ArrayBuffer>); if (skeleton.boneTexture) skeleton.boneTexture.needsUpdate = true; };
  for (const g of parts) {
    const [color, roughness] = COLOURS[g.name] ?? COLOURS.body;
    const m = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial({ color, roughness, side: g.name === "body" || g.name === "eyes" ? THREE.FrontSide : THREE.DoubleSide }));
    m.bind(skeleton, new THREE.Matrix4()); m.frustumCulled = false; m.castShadow = m.receiveShadow = true;
    group.add(m);
  }
  return group;
}

const WAYS: Record<string, [number, number, number]> = { front: [0, 0.06, 1], side: [1, 0.06, 0], back: [0, 0.06, -1], three_quarter: [0.72, 0.16, 0.9], right: [-1, 0.06, 0], above: [0, 1, 0.01], back_three_quarter: [0.72, 0.16, -0.9], low: [0.5, -0.1, 1] };

function draw(spec: Spec): string {
  const { across, w, h, cells } = spec, down = Math.ceil(cells.length / across), canvas = document.createElement("canvas");
  canvas.width = across * w; canvas.height = down * h;
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(w, h); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  const pen = canvas.getContext("2d")!;
  cells.forEach((cell, i) => {
    const scene = new THREE.Scene(); scene.background = new THREE.Color(NIGHT);
    const rest = restOf(cell.person), bones = cell.card ? poseAt(spec.cards![cell.card], cell.clock!, cell.person) : posed(cell.pose ?? {}, cell.person, cell.hands);
    scene.add(dress(figure(cell, spec.smooth ?? 1), cell.person, bones));
    const floor = new THREE.Mesh(new THREE.CircleGeometry(3, 64), new THREE.MeshStandardMaterial({ color: 0x14181d, roughness: 0.95 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
    // The light keeps its place beside the camera, upper left, so every view is lit alike.
    const round = Math.atan2(WAYS[cell.view][0], WAYS[cell.view][2]), beside = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), round);
    const key = new THREE.DirectionalLight(0xffe6cf, 3.1); key.position.copy(beside(-2.4, 3.8, 3)); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.012;
    Object.assign(key.shadow.camera, { left: -1.6, right: 1.6, top: 1.8, bottom: -1.6, near: 0.5, far: 10 }); scene.add(key);
    const back = new THREE.DirectionalLight(0xbcd0ea, 1.0); back.position.copy(beside(2.5, 2.5, -3)); scene.add(back, new THREE.HemisphereLight(0xaab8c8, 0x2a2420, 0.75));
    const mid = new THREE.Vector3(...(cell.look ?? (cell.at ? bones[cell.at].at : middle(bones)))).add(new THREE.Vector3(0, cell.up ?? 0, 0)), tall = cell.size ?? Math.max(1.95, rest.size * 1.95), way = new THREE.Vector3(...WAYS[cell.view]).normalize();
    const camera = new THREE.PerspectiveCamera(22, w / h, 0.05, 40), away = tall / 2 / Math.tan((11 * Math.PI) / 180);
    camera.position.copy(mid).addScaledVector(way, away); camera.lookAt(mid);
    renderer.render(scene, camera);
    const x = (i % across) * w, y = Math.floor(i / across) * h;
    pen.drawImage(renderer.domElement, x, y);
    if (cell.label) { pen.fillStyle = "#cfd6dd"; pen.font = "15px Helvetica"; pen.fillText(cell.label, x + 12, y + 24); }
  });
  renderer.dispose();
  return canvas.toDataURL("image/jpeg", 0.92);
}
function middle(bones: Skeleton): [number, number, number] {
  const all = Object.entries(bones).filter(([b]) => b !== "Root").map(([, b]) => b.at), of = (a: number) => { const v = all.map((p) => p[a]); return (Math.min(...v) + Math.max(...v)) / 2; };
  return [of(0), of(1), of(2)];
}
Object.assign(window, { load, draw });
