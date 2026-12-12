// ============================================================================
//  STORE WALKTHROUGH - load a Blender .glb and walk around it in first person.
//  Read top to bottom: each numbered section builds on the one before it.
// ============================================================================
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildJewellery } from './jewellery.js';   // the floor-1 boutique lives in its own file

// ---------------------------------------------------------------------------
// 1. SETTINGS - everything you are likely to tweak lives here.
// ---------------------------------------------------------------------------
const MODEL_URL = './building.glb';

// I measured your file: floors are ~10.2 units apart, but a real shop floor is
// ~3.4 m. So your world is roughly 3x real size. Every human measurement below
// (in real metres) gets multiplied by worldScale. If walking feels too big or
// small, press [ or ] in the app instead of editing numbers.
let worldScale = 3;
const S = (metres) => metres * worldScale;

const EYE = 1.65;      // eye height above feet
const RADIUS = 0.3;    // how close you can get to a wall
const STEP = 0.5;      // tallest step you can walk up without jumping
const WALK = 1.6;      // metres per second
const RUN = 3.5;
const GRAVITY = 9.8;
const JUMP = 0.65;     // jump height in real metres (Space)
const TURN = 1.8;      // turn speed of the left/right arrow keys, radians per second
const START_WALLET = 50;   // fake money for the checkout and the vending machine

// Height (y) of each floor slab, taken from the model. Used for the 1-6 keys.
const FLOOR_Y = [0, 10.4, 20.6, 30.7, 40.9, 51.0];
const SPAWN = new THREE.Vector3(3, 0, 10);   // x, y, z where you start
// Leftovers of the old staircase (a pole and a bar) stand exactly where the elevator now is,
// so they are hidden (and not solid). Names in lowercase letters and digits only.
// Delete a name here if you want that object back.
const HIDE = ['cylinder002', 'cube059'];

// Furniture is NOT solid by default (you walk through it). Solid furniture
// means more raycasting work and the shelves have tight gaps; start simple.
const COLLIDE_WITH_FURNITURE = false;
// Top-level objects whose names start with these are treated as furniture.
const FURNITURE = ['check out', 'coda fridge', 'japan vending', 'wooden display', 'inoxz', 'floating shelf'];

// Glass using "transmission" makes the GPU render the scene twice. On a 6 GB
// laptop GPU that is costly, so swap it for plain see-through plastic.
const SIMPLIFY_GLASS = true;

// Shelf layout, measured from YOUR shelf model. Numbers are in the shelf's own
// units (before the x6 scale you applied in Blender): y of each board's top
// surface, and x of the 4 item slots on a board. The bottom compartment holds
// the drawers, so items start on the first board above them.
const SHELF_LEVELS = [0.414, 0.790, 1.165, 1.542];
const SHELF_COLS = [-0.36, -0.12, 0.12, 0.36];
const ITEMS_PER_SHELF = 11;               // of 16 slots, so there is room to move things
const CURRENCY = '$';                      // shown before prices
const SAVE_KEY = 'store-layout-v1';
// Phones and tablets report a "coarse" (finger) pointer; laptops with a mouse do not.
// On touch devices we show an on-screen joystick and buttons instead of keyboard hints.
const IS_TOUCH = matchMedia('(pointer: coarse)').matches;
const TOUCH_NAMES = { E: 'Use', F: 'Grab', Q: 'Drink', X: 'Put back' };
const press = (k) => (IS_TOUCH ? `tap ${TOUCH_NAMES[k]}` : `press ${k}`);   // hint text that fits the device       // layouts are saved in this browser (localStorage)

// ---------------------------------------------------------------------------
// 2. RENDERER, SCENE, CAMERA, LIGHT
// ---------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
// Cap pixel ratio: retina/high-DPI screens would otherwise render 4x the pixels.
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xbfd4e6);

const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 500);
camera.rotation.order = 'YXZ';   // turn left/right first, then look up/down (FPS style)

// Blender materials are "PBR": they need light coming from all directions.
// RoomEnvironment is a built-in fake room that gives them that, with no files.
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.add(new THREE.HemisphereLight(0xffffff, 0x778899, 0.6));
const sun = new THREE.DirectionalLight(0xffffff, 1.2);
sun.position.set(20, 60, 30);
scene.add(sun);
// (No shadows on purpose: they cost a lot of speed. Add later if you want them.)

// ---------------------------------------------------------------------------
// 3. LOAD THE MODEL
// ---------------------------------------------------------------------------
let model = null;
let jewel = null;   // the boutique (set after the model loads)
const collidables = [];   // meshes the player can stand on / bump into
const statusEl = document.getElementById('status');

const isFurniture = (name) => {
  // three.js swaps spaces for underscores in names, so undo that first.
  const n = name.replace(/[\s_]+/g, ' ').toLowerCase();
  return FURNITURE.some((prefix) => n.startsWith(prefix));
};

new GLTFLoader().load(
  MODEL_URL,
  (gltf) => {
    model = gltf.scene;
    scene.add(model);

    // Top-level children of the model = the objects in your Blender outliner.
    for (const child of model.children) {
      const key = child.name.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (HIDE.includes(key)) { child.visible = false; continue; }          // old stair leftovers
      if (!COLLIDE_WITH_FURNITURE && isFurniture(child.name)) continue;
      child.traverse((o) => { if (o.isMesh) collidables.push(o); });
    }

    // Raycasting is one-sided by default: a wall facing outward is "invisible"
    // to a ray hitting it from inside. DoubleSide makes walls solid both ways.
    for (const m of collidables) {
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      mats.forEach((mat) => { mat.side = THREE.DoubleSide; });
    }

    if (SIMPLIFY_GLASS) {
      model.traverse((o) => {
        if (!o.isMesh) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((mat) => {
          if (mat.transmission > 0) {
            mat.transmission = 0; mat.transparent = true;
            mat.opacity = 0.3; mat.depthWrite = false;
          }
        });
      });
    }

    model.updateMatrixWorld(true);   // raycasts need up-to-date positions
    buildShelves();                  // add the fake products (section 8)
    buildVending();                  // lights for the vending machines (section 11)
    jewel = buildJewellery({         // the floor-1 jewellery boutique (jewellery.js)
      scene, floorY: FLOOR_Y[1],
      solid: (mesh) => collidables.push(mesh),     // meshes the player cannot walk through
      maxSpots: IS_TOUCH ? 3 : 8,                  // fewer spotlights on phones
    });
    respawn();
    statusEl.textContent = `Ready - ${IS_TOUCH ? 'tap' : 'click'} anywhere to start`;
  },
  (e) => { if (e.lengthComputable) statusEl.textContent = `Loading model… ${Math.round(e.loaded / e.total * 100)}%`; },
  (err) => { statusEl.textContent = 'Could not load building.glb (see README)'; console.error(err); }
);

// ---------------------------------------------------------------------------
// 4. PLAYER + INPUT
// ---------------------------------------------------------------------------
// `pos` is the position of the player's FEET. The camera sits EYE above it.
const player = { pos: new THREE.Vector3(), vy: 0, yaw: 0, pitch: 0, onGround: false };

function respawn(floor = 0) {
  // Start a little above the floor and let gravity drop us onto it.
  const at = (floor === 1 && jewel) ? jewel.elevator.arrival[1] : SPAWN;   // floor 1 = in front of the elevator
  player.pos.set(at.x, FLOOR_Y[floor] + S(1), at.z);
  player.vy = 0;
  if (floor === 1 && jewel) player.yaw = Math.PI;   // face south, into the lounge
}

const keys = {};
// "Playing" means: mouse captured (desktop) OR the player tapped to start (touch).
// Browsers on phones do not support mouse capture ("pointer lock"), so touch skips it.
let touchStarted = false;
const active = () => !!document.pointerLockElement || touchStarted;
function lockMouse() {
  if (IS_TOUCH) return;
  const p = renderer.domElement.requestPointerLock();
  if (p && p.catch) p.catch(() => {});
}
addEventListener('keydown', (e) => {
  // Stop the page from scrolling when you press Space or the arrow keys while walking.
  if (mode === 'walk' && ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  keys[e.code] = true;
  // E: shelf editing or checkout (depends on what you look at). Esc leaves either.
  if (e.code === 'KeyE') {
    if (mode === 'edit') exitEdit();
    else if (mode === 'checkout') exitCheckout();
    else if (mode === 'vending') exitVending();
    else if (mode === 'walk' && active()) {
      scanLook();   // refresh what we are looking at right now
      if (targetShelf) enterEdit(shelves.find((s) => s.node === targetShelf));
      else if (targetCounter) enterCheckout();
      else if (targetVending) enterVending(targetVending);
      else if (targetLift) useElevator();
    }
  }
  if (e.code === 'Escape') { if (mode === 'edit') exitEdit(); else if (mode === 'checkout') exitCheckout(); else if (mode === 'vending') exitVending(); }
  if (mode !== 'walk') return;   // the keys below only make sense while walking
  if (e.code === 'KeyF') { scanLook(); if (targetCan >= 0) grabCan(targetCan); else if (targetItem >= 0) addToBasket(targetItem); }   // pick up
  if (e.code === 'KeyQ') drinkCan();                                                                  // drink a can you hold
  if (e.code === 'KeyX' && basket.length) returnToShelf(basket[basket.length - 1]);                   // put last one back
  if (e.code === 'KeyR') respawn();
  if (e.code.startsWith('Digit')) {
    const i = Number(e.code.slice(5)) - 1;
    if (i >= 0 && i < FLOOR_Y.length) respawn(i);
  }
  if (e.code === 'BracketLeft')  worldScale = Math.max(0.5, worldScale - 0.5);
  if (e.code === 'BracketRight') worldScale = Math.min(6, worldScale + 0.5);
});
addEventListener('keyup', (e) => { keys[e.code] = false; });

// Pointer lock = the browser hides the cursor and gives us raw mouse movement.
const overlay = document.getElementById('overlay');
overlay.addEventListener('click', () => {
  if (!IS_TOUCH) { renderer.domElement.requestPointerLock(); return; }
  touchStarted = true;                    // phones: no pointer lock, just start
  overlay.style.display = 'none';
  // Fullscreen hides the browser bars and, on Android, lets us lock to landscape. Both optional.
  try { document.documentElement.requestFullscreen().then(() => screen.orientation.lock('landscape')).catch(() => {}); } catch (e) { /* not supported */ }
});
// Show the "click to start" screen whenever the mouse is released, except while
// editing a shelf or at the checkout (there we WANT a free cursor, so no overlay).
document.addEventListener('pointerlockchange', () => {
  overlay.style.display = (active() || mode !== 'walk') ? 'none' : 'flex';
});
document.addEventListener('pointerlockerror', () => { if (mode === 'walk') overlay.style.display = 'flex'; });
document.addEventListener('mousemove', (e) => {
  if (!document.pointerLockElement) return;
  player.yaw   -= e.movementX * 0.0022;
  player.pitch -= e.movementY * 0.0022;
  player.pitch = Math.max(-1.5, Math.min(1.5, player.pitch));   // can't flip over
});

// ---------------------------------------------------------------------------
// 5. COLLISION - "raycasting": fire an invisible line, see what it hits first.
//    No physics engine; two simple questions are enough for walking:
//      a) Is there floor under my feet?   -> shoot a ray DOWN
//      b) Is there a wall where I'm going? -> shoot a ray FORWARD
// ---------------------------------------------------------------------------
const raycaster = new THREE.Raycaster();
const DOWN = new THREE.Vector3(0, -1, 0);
const _origin = new THREE.Vector3();
const _dir = new THREE.Vector3();

function castRay(origin, direction, far, objects = collidables, recursive = false) {
  raycaster.set(origin, direction);   // direction must be length 1
  raycaster.far = far;                // ignore anything farther than this
  return raycaster.intersectObjects(objects, recursive)[0];   // nearest hit, or undefined
}

// Try to move by (dx, dz). We call this once for X and once for Z, so if you
// walk diagonally into a wall you SLIDE along it instead of stopping dead.
// (Limit: sliding is along world axes, so slanted walls feel slightly sticky.)
function tryMove(dx, dz) {
  const dist = Math.hypot(dx, dz);
  if (dist === 0) return;
  _dir.set(dx / dist, 0, dz / dist);
  const clearance = S(RADIUS) + dist;
  // Two rays: one just above step height (so stairs don't count as walls),
  // one at head height (so you can't clip through upper walls).
  for (const h of [S(STEP) + 0.05, S(1.4)]) {
    _origin.set(player.pos.x, player.pos.y + h, player.pos.z);
    if (castRay(_origin, _dir, clearance)) return;   // wall in the way: don't move
  }
  player.pos.x += dx;
  player.pos.z += dz;
}

// ---------------------------------------------------------------------------
// 6. PER-FRAME UPDATE
// ---------------------------------------------------------------------------
function update(dt) {
  // --- walking -------------------------------------------------------------
  // Arrow keys work too: up/down walk, left/right TURN (A/D still strafe).
  const f = ((keys.KeyW || keys.ArrowUp) ? 1 : 0) - ((keys.KeyS || keys.ArrowDown) ? 1 : 0) + touchMove.y;   // forward / back (+ joystick)
  const r = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + touchMove.x;                           // right / left (+ joystick)
  player.yaw += ((keys.ArrowLeft ? 1 : 0) - (keys.ArrowRight ? 1 : 0)) * TURN * dt;
  if (f || r) {
    const sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
    // forward vector = (-sin, -cos), right vector = (cos, -sin), on the floor plane
    let vx = -sin * f + cos * r, vz = -cos * f - sin * r;
    const len = Math.hypot(vx, vz);                        // normalise so diagonals aren't faster
    // len < 1 happens with a half-pushed joystick: walk slower, in proportion.
    const step = S((keys.ShiftLeft || touchMove.run) ? RUN : WALK) * speedMul() * dt * Math.min(1, len);   // distance this frame
    tryMove((vx / len) * step, 0);
    tryMove(0, (vz / len) * step);
  }

  // --- gravity + floor (this is also how stairs work) -----------------------
  // Shoot down from step-height above the feet. A floor within reach = snap to
  // it (smoothly). No floor = fall.
  // Jump: only while standing on something. Launch speed v = sqrt(2 * g * height),
  // the physics formula for "how fast to leave the ground to reach this height".
  if (keys.Space && player.onGround) {
    player.vy = Math.sqrt(2 * S(GRAVITY) * S(JUMP) * jumpMul());
    player.onGround = false;
  }
  _origin.set(player.pos.x, player.pos.y + S(STEP), player.pos.z);
  const ground = castRay(_origin, DOWN, S(STEP) + S(0.15));
  if (ground && player.vy <= 0) {          // (only land when not moving upward)
    player.pos.y += (ground.point.y - player.pos.y) * Math.min(1, dt * 20);
    player.vy = 0;
    player.onGround = true;
  } else {
    player.onGround = false;
    player.vy -= S(GRAVITY) * dt;
    player.pos.y += player.vy * dt;
  }
  if (player.pos.y < -100) respawn();   // fell out of the world

  // --- camera follows the player's head -------------------------------------
  camera.position.set(player.pos.x, player.pos.y + S(EYE), player.pos.z);
  camera.rotation.set(player.pitch, player.yaw, 0);
}

// ---------------------------------------------------------------------------
// 7. HUD - which floor am I on, and what am I looking at?
//    The "looking at" ray is the same trick later used to pick a shelf to edit.
// ---------------------------------------------------------------------------
const floorEl = document.getElementById('floor');
const lookEl = document.getElementById('look');
let frame = 0;
let targetShelf = null;     // the shelf you are looking at, if close enough
let targetCounter = null;   // the checkout counter, if close enough
let targetItem = -1;        // index of the product under the crosshair, or -1
let targetVending = null;   // a vending machine, if close enough
let targetCan = -1;         // id of a dispensed can sitting in a tray, or -1
let targetLift = null;      // 'up' or 'down' if you look at a lift
let targetJewel = null;     // info of the jewellery piece you look at

function updateHud() {
  let nearest = 0;
  FLOOR_Y.forEach((y, i) => {
    if (Math.abs(player.pos.y - y) < Math.abs(player.pos.y - FLOOR_Y[nearest])) nearest = i;
  });
  floorEl.textContent = `Floor ${nearest}   (player size x${worldScale})`;

  if (mode !== 'walk') { lookEl.textContent = ''; return; }

  const name = scanLook();
  let text = name ? `Looking at: ${name}` : '';
  if (targetJewel) {
    text = `${targetJewel.name}   -   ${targetJewel.desc}   -   ${money(targetJewel.price)}`;
  } else if (targetLift) {
    text = elevatorHint();
  } else if (targetItem >= 0) {
    const d = items[targetItem].def;
    text = `${d.name}   ${money(d.price)}   -  ${press('F')} to add to basket   -  ${press('E')} to rearrange this shelf`;
  } else if (targetCan >= 0) {
    text = `${cans.find((c) => c.id === targetCan).d.name} can   -  ${press('F')} to grab it`;
  } else if (targetShelf) text += `   -  ${press('E')} to rearrange its items`;
  else if (targetCounter) text += `   -  ${press('E')} to check out`;
  else if (targetVending) text += `   -  ${press('E')} to use the vending machine`;
  lookEl.textContent = text;
}

// What is under the crosshair? Sets targetShelf / targetCounter / targetItem and
// returns the name of the top-level object. Also called the moment you press F or E.
function scanLook() {
  camera.updateMatrixWorld();
  camera.getWorldDirection(_dir);
  targetShelf = targetCounter = targetVending = null; targetItem = -1; targetCan = -1; targetLift = null; targetJewel = null;
  const hit = castRay(camera.position, _dir, S(15), [model], true);   // true = check every child mesh
  let name = '';
  if (hit) {
    let o = hit.object;
    while (o.parent && o.parent !== model) o = o.parent;   // climb up to the top-level object
    name = o.name.replace(/_/g, ' ');
    const n = name.toLowerCase();
    if (isShelfName(o.name) && hit.distance < S(6)) targetShelf = o;
    if (n.startsWith('check out') && hit.distance < S(7)) targetCounter = o;
    if (isVendingName(o.name) && hit.distance < S(7)) targetVending = o;
  }
  // Products are not part of `model`, so they get their own ray. A wall in between blocks it.
  const wall = castRay(camera.position, _dir, S(6), collidables);
  const ih = castRay(camera.position, _dir, S(6), items.filter((it) => it.mesh.visible).map((it) => it.mesh), true);
  if (ih && (!wall || ih.distance < wall.distance)) {
    let o = ih.object;
    while (o && o.userData.i === undefined) o = o.parent;
    if (o) {
      targetItem = o.userData.i;
      if (!targetShelf) targetShelf = shelves[items[targetItem].shelf].node;   // so E works on a shelf you look into
    }
  }
  // Cans waiting in a machine's tray.
  const trayCans = cans.filter((c) => c.state === 'tray').map((c) => c.mesh);
  if (trayCans.length) {
    const ch = castRay(camera.position, _dir, S(6), trayCans, true);
    if (ch && (!wall || ch.distance < wall.distance)) {
      let o = ch.object;
      while (o && o.userData.canId === undefined) o = o.parent;
      if (o) targetCan = o.userData.canId;
    }
  }
  if (jewel) {
    // Lift buttons. They are "solid" too, so allow an equal distance (a tiny margin) when comparing with walls.
    const lm = castRay(camera.position, _dir, S(8), jewel.liftMeshes, true);
    if (lm && (!wall || lm.distance <= wall.distance + 0.01)) targetLift = lm.object.userData.lift || null;
    // Jewellery pieces (inside glass cases; the glass is not solid so it does not block this ray).
    const jm = castRay(camera.position, _dir, S(9), jewel.pieces.map((q) => q.object), true);
    if (jm && (!wall || jm.distance < wall.distance)) {
      let o = jm.object;
      while (o && !o.userData.jewel) o = o.parent;
      if (o) targetJewel = o.userData.jewel;
    }
  }
  return name;
}

// ---------------------------------------------------------------------------
// 8. SHELF ITEMS - fake products on the shelf boards
//    The key idea is a tiny data model: two lists that point at each other.
//      slots[k] = { shelf, local, pos, item }   item = index into items, or -1 if empty
//      items[i] = { mesh, def, shelf, slot, target }
//    ONLY place() changes who sits where. Every frame the meshes glide toward
//    their `target`, so moves, swaps, shuffles and loading a save all animate free.
// ---------------------------------------------------------------------------
// Sizes are in world units (your shelves are scaled x6, so a 2.2-unit gap between
// boards is the maximum height). Box = w x h x d, cylinder = radius r x height h.
const PRODUCTS = [
  { name: 'Cereal box', price: 4.50,   shape: 'box', w: 1.0, h: 1.5, d: 0.6, color: 0xe4572e },
  { name: 'Olive oil', price: 8.90,    shape: 'cyl', r: 0.28, h: 1.7,        color: 0x6a994e },
  { name: 'Soda can', price: 1.20,     shape: 'cyl', r: 0.35, h: 0.9,        color: 0x2a9df4 },
  { name: 'Pasta box', price: 2.40,    shape: 'box', w: 0.8, h: 1.3, d: 0.5, color: 0xf2c14e },
  { name: 'Jam jar', price: 3.60,      shape: 'cyl', r: 0.4,  h: 0.8,        color: 0x9b2d5a },
  { name: 'Milk carton', price: 1.80,  shape: 'box', w: 0.8, h: 1.4, d: 0.8, color: 0xe9e9e2 },
  { name: 'Soup can', price: 2.10,     shape: 'cyl', r: 0.38, h: 1.0,        color: 0xd1495b },
  { name: 'Tea tin', price: 5.50,      shape: 'box', w: 1.2, h: 0.8, d: 0.8, color: 0x3d5a80 },
  { name: 'Water bottle', price: 1.00, shape: 'cyl', r: 0.3,  h: 1.6,        color: 0x7fc8f8 },
  { name: 'Biscuit pack', price: 2.80, shape: 'box', w: 1.1, h: 0.5, d: 0.7, color: 0xb5651d },
  { name: 'Detergent', price: 7.40,    shape: 'box', w: 1.2, h: 1.9, d: 0.6, color: 0x2fa84f },
  { name: 'Chips bag', price: 2.20,    shape: 'box', w: 1.1, h: 1.6, d: 0.3, color: 0xf08a24 },
];

const shelves = [];   // { node, quat, scale, slotIds, itemIds } - one per shelf in the model
const slots = [];
const items = [];
let defaultSlot = []; // where each item started, used by the Reset button
const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });

const isShelfName = (name) => name.replace(/[\s_]+/g, ' ').toLowerCase().startsWith('wooden display');

// Small seeded random generator. Same seed = same "random" layout on every load,
// which is what you want for a demo (Math.random would differ every time).
function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A product = coloured body + a slightly bigger white band as a fake label.
// Origin is the BOTTOM centre, so mesh.position is exactly where it stands.
function makeItem(def) {
  if (!def.parts) {   // build geometry once per product TYPE, then reuse (saves memory)
    const box = def.shape === 'box';
    def.parts = {
      body: box ? new THREE.BoxGeometry(def.w, def.h, def.d) : new THREE.CylinderGeometry(def.r, def.r, def.h, 24),
      band: box ? new THREE.BoxGeometry(def.w + 0.02, def.h * 0.3, def.d + 0.02)
                : new THREE.CylinderGeometry(def.r + 0.01, def.r + 0.01, def.h * 0.3, 24),
      mat: new THREE.MeshStandardMaterial({ color: def.color, roughness: 0.55 }),
    };
  }
  const g = new THREE.Group();
  const body = new THREE.Mesh(def.parts.body, def.parts.mat);
  const band = new THREE.Mesh(def.parts.band, whiteMat);
  body.position.y = band.position.y = def.h / 2;
  g.add(body, band);
  return g;
}

function place(i, k) {
  items[i].slot = k;
  items[i].home = k;   // remembered, so a product knows where to return to
  slots[k].item = i;
  items[i].target.copy(slots[k].pos);
}

function buildShelves() {
  const rand = mulberry32(1234);
  for (const node of model.children.filter((c) => isShelfName(c.name))) {
    const sh = { node, quat: node.getWorldQuaternion(new THREE.Quaternion()), scale: node.scale.x, slotIds: [], itemIds: [] };
    const shelfIndex = shelves.length;
    // 1) Slots: shelf-local position -> world position. Because we convert with the
    //    shelf's own transform, rotated shelves (like yours along the right wall) just work.
    for (const ly of SHELF_LEVELS) for (const lx of SHELF_COLS) {
      const local = new THREE.Vector3(lx, ly, 0);
      slots.push({ shelf: shelfIndex, local, pos: node.localToWorld(local.clone()), item: -1 });
      sh.slotIds.push(slots.length - 1);
    }
    shelves.push(sh);
    // 2) Items: random products on random slots (a quick shuffle is fine for fake data).
    const order = sh.slotIds.slice().sort(() => rand() - 0.5);
    for (let n = 0; n < ITEMS_PER_SHELF; n++) {
      const def = PRODUCTS[Math.floor(rand() * PRODUCTS.length)];
      const mesh = makeItem(def);
      mesh.quaternion.copy(sh.quat);        // turn the product to face the same way as the shelf
      mesh.userData.i = items.length;       // so a click on the mesh can find its item
      scene.add(mesh);
      items.push({ mesh, def, shelf: shelfIndex, slot: -1, target: new THREE.Vector3() });
      sh.itemIds.push(items.length - 1);
      place(items.length - 1, order[n]);
      mesh.position.copy(items[items.length - 1].target);
    }
  }
  defaultSlot = items.map((it) => it.slot);
  loadLayout();
}

// Save/load: just the list "which slot is each item in". Checked before use,
// so an old or broken save can never crash the app.
function saveLayout() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(items.map((it) => it.slot))); } catch (e) { /* storage blocked: ignore */ }
}
function loadLayout() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
    const used = saved.filter((k) => k >= 0);
    const ok = saved.length === items.length && new Set(used).size === used.length &&
               saved.every((k, i) => k < 0 || (slots[k] && slots[k].shelf === items[i].shelf));
    if (!ok) return;
    slots.forEach((s) => { s.item = -1; });
    saved.forEach((k, i) => { if (k >= 0) place(i, k); });
    // -1 = it was in the basket when saved. A refresh is a fresh shopping trip: back on its shelf.
    items.forEach((it, i) => { if (it.slot < 0) putOnShelf(i); });
    items.forEach((it) => it.mesh.position.copy(it.target));
  } catch (e) { /* no save yet */ }
}

// Put a product back on a free slot of ITS OWN shelf (its old slot if still free).
function putOnShelf(i) {
  const it = items[i];
  const homeOk = slots[it.home] && slots[it.home].item < 0 && slots[it.home].shelf === it.shelf;
  const k = homeOk ? it.home : shelves[it.shelf].slotIds.find((id) => slots[id].item < 0);
  if (k === undefined) return false;
  place(i, k);
  it.mesh.position.copy(it.target);
  it.mesh.visible = true;
  return true;
}

function animateItems(dt) {
  const k = 1 - Math.exp(-dt * 12);   // smoothing that behaves the same at any frame rate
  items.forEach((it, i) => {
    if (!it.mesh.visible) return;                          // in the basket or sold
    if (edit && edit.drag && edit.drag.i === i) return;   // the item in your hand follows the mouse
    it.mesh.position.lerp(it.target, k);
  });
}

// ---------------------------------------------------------------------------
// 9. EDIT MODE - press E at a shelf: the camera glides in front of it, the mouse
//    becomes a normal cursor, and you drag products between slots.
//    Walk mode and edit mode never run together: `mode` decides which one is live.
// ---------------------------------------------------------------------------
let mode = 'walk';   // 'walk' | 'edit' | 'checkout' | 'vending'
let edit = null;     // while editing: { sh, front, camPos, camQuat, plane, drag, hover }
const editPanel = document.getElementById('edit');
const editMsg = document.getElementById('editMsg');
const crosshair = document.getElementById('crosshair');
const msg = (t) => { editMsg.textContent = t; };

// Flat translucent rectangle that lights up the slot you are about to drop on.
const marker = new THREE.Mesh(
  new THREE.PlaneGeometry(1.3, 1.5),
  new THREE.MeshBasicMaterial({ color: 0x3ad1c0, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthTest: false })
);
marker.renderOrder = 10; marker.visible = false; scene.add(marker);
const flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));   // lay it on the board

function enterEdit(sh) {
  if (!sh) return;
  const sc = sh.scale;
  const centre = sh.node.localToWorld(new THREE.Vector3(0, 0.78, 0));
  // The shelf has two open sides. Use the one the player is standing on (sign of local z).
  const side = sh.node.worldToLocal(player.pos.clone()).z >= 0 ? 1 : -1;
  const front = new THREE.Vector3(0, 0, side).transformDirection(sh.node.matrixWorld);
  // Back the camera off just far enough that the whole shelf fits, tall or wide screen.
  const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const dist = Math.max((0.78 * sc * 1.18) / tanV, (0.54 * sc * 1.18) / (tanV * camera.aspect)) + 1.2;
  const camPos = centre.clone().addScaledVector(front, dist);
  const camQuat = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(camPos, centre, new THREE.Vector3(0, 1, 0)));
  // Dragged items slide on an invisible wall floating just in front of the shelf.
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(front, centre.clone().addScaledVector(front, 1.2));
  edit = { sh, front, camPos, camQuat, plane, drag: null, hover: -1 };
  mode = 'edit';
  document.exitPointerLock();
  crosshair.style.display = 'none';
  editPanel.style.display = 'flex';
  msg('Drag a product to an empty slot, or onto another to swap.');
}

function exitEdit() {
  mode = 'walk'; edit = null; marker.visible = false;
  editPanel.style.display = 'none';
  crosshair.style.display = '';
  lockMouse();   // back to walking
}

function updateEdit(dt) {
  const a = 1 - Math.exp(-dt * 6);   // glide the camera in front of the shelf
  camera.position.lerp(edit.camPos, a);
  camera.quaternion.slerp(edit.camQuat, a);
}

// --- mouse -> 3D: turn the cursor position into a ray, then ask what it hits ---
const ndc = new THREE.Vector2();
const _hit = new THREE.Vector3();
function aim(e) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  camera.updateMatrixWorld();
  raycaster.far = Infinity;   // castRay() earlier set a short range; undo that
  raycaster.setFromCamera(ndc, camera);
}
function pickItem() {   // which product (of the shelf being edited) is under the cursor?
  const hit = raycaster.intersectObjects(edit.sh.itemIds.filter((i) => items[i].slot >= 0).map((i) => items[i].mesh), true)[0];
  if (!hit) return -1;
  let o = hit.object;
  while (o && o.userData.i === undefined) o = o.parent;
  return o ? o.userData.i : -1;
}
const slotLabel = (k) => { const n = edit.sh.slotIds.indexOf(k); return `level ${Math.floor(n / SHELF_COLS.length) + 1}, slot ${(n % SHELF_COLS.length) + 1}`; };

const canvas = renderer.domElement;
canvas.addEventListener('pointerdown', (e) => {
  if (mode !== 'edit') return;
  aim(e);
  const i = pickItem();
  if (i < 0) return;
  raycaster.ray.intersectPlane(edit.plane, _hit);
  // Remember where inside the product you grabbed it, so it doesn't jump to the cursor.
  const off = items[i].mesh.position.clone().sub(_hit);
  off.addScaledVector(edit.front, -off.dot(edit.front));   // keep it on the floating wall
  edit.drag = { i, off };
  canvas.setPointerCapture(e.pointerId);
  canvas.style.cursor = 'grabbing';
});

canvas.addEventListener('pointermove', (e) => {
  if (mode !== 'edit') return;
  aim(e);
  const d = edit.drag;
  if (!d) { canvas.style.cursor = pickItem() >= 0 ? 'grab' : 'default'; return; }
  if (!raycaster.ray.intersectPlane(edit.plane, _hit)) return;
  const it = items[d.i];
  it.mesh.position.copy(_hit).add(d.off);
  // Nearest slot on THIS shelf, measured in shelf-local x/y (depth ignored), then x scale.
  const local = edit.sh.node.worldToLocal(it.mesh.position.clone());
  let best = -1, bestDist = 1.3;   // must be within 1.3 world units to count
  for (const k of edit.sh.slotIds) {
    const dist = Math.hypot((local.x - slots[k].local.x) * edit.sh.scale, (local.y - slots[k].local.y) * edit.sh.scale);
    if (dist < bestDist) { bestDist = dist; best = k; }
  }
  edit.hover = best;
  if (best >= 0) {
    marker.position.copy(slots[best].pos).y += 0.03;
    marker.quaternion.copy(edit.sh.quat).multiply(flat);
    marker.visible = true;
    const other = slots[best].item;
    msg(`${it.def.name} → ${slotLabel(best)}` + (other >= 0 && other !== d.i ? `  (swaps with ${items[other].def.name})` : ''));
  } else {
    marker.visible = false;
    msg(`${it.def.name}: drop on a slot, or let go to put it back.`);
  }
});

function endDrag() {
  if (!edit || !edit.drag) return;
  const i = edit.drag.i, from = items[i].slot;
  const to = edit.hover >= 0 ? edit.hover : from;   // dropped on no slot -> goes back
  if (to !== from) {
    const other = slots[to].item;
    if (other >= 0) place(other, from); else slots[from].item = -1;   // swap, or just leave the old slot empty
    place(i, to);
    saveLayout();
    msg(`${items[i].def.name} is now on ${slotLabel(to)}.`);
  } else {
    msg('Drag a product to an empty slot, or onto another to swap.');
  }
  edit.drag = null; edit.hover = -1; marker.visible = false;
  canvas.style.cursor = 'default';
}
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);

// Panel buttons. Both only touch the shelf being edited, then save.
// Only products currently ON this shelf take part (ones in the basket stay out).
const onShelf = (sh) => sh.itemIds.filter((i) => items[i].slot >= 0);
document.getElementById('shuffle').onclick = () => {
  if (!edit) return;
  const here = onShelf(edit.sh), ids = edit.sh.slotIds.slice().sort(() => Math.random() - 0.5);
  here.forEach((i) => { slots[items[i].slot].item = -1; });
  here.forEach((i, n) => place(i, ids[n]));
  saveLayout();
  msg('Shuffled. Drag products to fix it.');
};
document.getElementById('reset').onclick = () => {
  if (!edit) return;
  const here = onShelf(edit.sh);
  here.forEach((i) => { slots[items[i].slot].item = -1; });
  here.forEach((i) => place(i, defaultSlot[i]));
  saveLayout();
  msg('Shelf reset to its starting layout.');
};
document.getElementById('done').onclick = exitEdit;

// ---------------------------------------------------------------------------
// 10. SHOPPING - basket, picking things up, checkout
//    `basket` is just a list of item indices. Picking up an item frees its slot and
//    hides its mesh; putting it back is putOnShelf() from section 8. Nothing else.
// ---------------------------------------------------------------------------
let wallet = START_WALLET;
const basket = [];
const money = (n) => CURRENCY + n.toFixed(2);
const basketTotal = () => basket.reduce((sum, i) => sum + items[i].def.price, 0);
const basketInfo = document.getElementById('basketInfo');
let receipts = 0;

// The basket you hold lives in a SECOND scene that is drawn on top of the world
// (after clearing the depth buffer). That way it never sinks into a wall when you
// walk up to one. It is a child of the camera, so it follows your view.
const hudScene = new THREE.Scene();
hudScene.environment = scene.environment;
hudScene.add(new THREE.HemisphereLight(0xffffff, 0x778899, 0.9));
const hudSun = new THREE.DirectionalLight(0xffffff, 1.0);
hudSun.position.set(1, 2, 1);
hudScene.add(hudSun, camera);

const basketGroup = new THREE.Group();
const basketItems = new THREE.Group();   // little copies of what you picked up
const plastic = new THREE.MeshStandardMaterial({ color: 0xd64545, roughness: 0.5 });
const addBox = (w, h, d, x, y, z) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), plastic);
  m.position.set(x, y, z); basketGroup.add(m);
};
addBox(1.6, 0.06, 1.1, 0, 0, 0);                                    // bottom
addBox(1.6, 0.5, 0.05, 0, 0.25, -0.55); addBox(1.6, 0.5, 0.05, 0, 0.25, 0.55);   // front/back
addBox(0.05, 0.5, 1.1, -0.8, 0.25, 0); addBox(0.05, 0.5, 1.1, 0.8, 0.25, 0);    // sides
const handle = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.04, 8, 32, Math.PI), plastic);
handle.scale.y = 0.4; handle.position.y = 0.5; basketGroup.add(handle);
basketGroup.add(basketItems);
basketGroup.rotation.set(0.2, -0.4, 0);
camera.add(basketGroup);

// Keep the basket on screen on tall (phone-shaped) windows too.
function placeBasket() {
  const halfW = 2.8 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
  basketGroup.position.set(Math.min(1.55, halfW - 0.9), -1.15, -2.8);
}
placeBasket();

function refreshBasket() {
  basketItems.clear();
  basket.slice(0, 12).forEach((i, n) => {          // show up to 12 miniatures inside
    const g = makeItem(items[i].def);
    g.scale.setScalar(0.35);
    g.position.set(-0.57 + (n % 4) * 0.38, 0.03, -0.36 + Math.floor(n / 4) * 0.36);
    basketItems.add(g);
  });
  const n = basket.length;
  basketInfo.textContent = `Basket: ${n} item${n === 1 ? '' : 's'}  -  ${money(basketTotal())}      Wallet: ${money(wallet)}      ${IS_TOUCH ? 'Grab: pick up  -  Put back  -  Use at the counter to pay' : 'F pick up  -  X put back  -  E at the counter to pay'}`;
}

function addToBasket(i) {
  const it = items[i];
  if (it.slot < 0) return;
  slots[it.slot].item = -1;      // the shelf slot is free again
  it.slot = -1;                  // (it.home still remembers where it came from)
  it.mesh.visible = false;
  basket.push(i);
  refreshBasket();
}
function returnToShelf(i) {
  const n = basket.indexOf(i);
  if (n >= 0) basket.splice(n, 1);
  putOnShelf(i);
  refreshBasket();
}

// --- checkout: a panel that acts as the cashier screen ---
const coPanel = document.getElementById('checkout');
const coList = document.getElementById('coList');
const coTotal = document.getElementById('coTotal');
const coMsg = document.getElementById('coMsg');
const coPay = document.getElementById('coPay');

function enterCheckout() {
  mode = 'checkout';
  document.exitPointerLock();
  crosshair.style.display = 'none';
  coPanel.style.display = 'block';
  coMsg.textContent = basket.length ? 'Remove anything you do not want, then pay.' : '';
  renderCheckout();
}
function exitCheckout() {
  mode = 'walk';
  coPanel.style.display = 'none';
  crosshair.style.display = '';
  lockMouse();   // back to walking
}
function renderCheckout() {
  coList.replaceChildren();   // build the list with DOM calls (no innerHTML needed)
  basket.forEach((i) => {
    const d = items[i].def;
    const li = document.createElement('li');
    const dot = document.createElement('span');
    dot.className = 'dot'; dot.style.background = '#' + d.color.toString(16).padStart(6, '0');
    const name = document.createElement('span'); name.className = 'nm'; name.textContent = d.name;
    const price = document.createElement('span'); price.textContent = money(d.price);
    const rm = document.createElement('button'); rm.textContent = 'Take out';
    rm.onclick = () => { returnToShelf(i); renderCheckout(); coMsg.textContent = `${d.name} went back to its shelf.`; };
    li.append(dot, name, price, rm);
    coList.appendChild(li);
  });
  if (!basket.length) { const li = document.createElement('li'); li.textContent = 'Your basket is empty.'; coList.appendChild(li); }
  coTotal.textContent = `Total: ${money(basketTotal())}`;
  coPay.disabled = basket.length === 0;
}
coPay.onclick = () => {
  const n = basket.length, total = basketTotal();
  if (total > wallet) { coMsg.textContent = `Not enough money (wallet ${money(wallet)}, total ${money(total)}). Take something out.`; return; }
  wallet -= total;
  basket.length = 0;   // bought items simply stay off the shelves (hidden, no slot)
  refreshBasket(); renderCheckout();
  receipts++;
  coMsg.textContent = `Paid ${money(total)} for ${n} item${n === 1 ? '' : 's'}. Receipt #${1000 + receipts}. Wallet left: ${money(wallet)}.`;
};
document.getElementById('coBack').onclick = exitCheckout;
document.getElementById('coRestock').onclick = () => {   // full reset: every product back where it started
  basket.length = 0; wallet = START_WALLET;
  slots.forEach((s) => { s.item = -1; });
  items.forEach((it, i) => { place(i, defaultSlot[i]); it.mesh.position.copy(it.target); it.mesh.visible = true; });
  saveLayout(); refreshBasket(); renderCheckout();
  coMsg.textContent = 'Store restocked.';
};
refreshBasket();

// ---------------------------------------------------------------------------
// 11. VENDING MACHINE - buy a drink, watch the can drop, grab it, drink it.
//     Drinks give short power-ups (speed / jump). It reuses the same ideas as the
//     rest: a mode (`vending`), a DOM panel, and a small list of objects (`cans`).
// ---------------------------------------------------------------------------
const DRINKS = [
  { name: 'Cola',         price: 1.5, color: 0xb22222, fx: { speed: 1.6 },             secs: 20, desc: 'Sprint boost: speed x1.6 for 20 s' },
  { name: 'Iced coffee',  price: 2.0, color: 0x7b4a2d, fx: { speed: 2.0 },             secs: 12, desc: 'Caffeine rush: speed x2 for 12 s' },
  { name: 'Orange juice', price: 1.8, color: 0xf59e0b, fx: { jump: 4.0 },              secs: 25, desc: 'Moon jump: jump 4x higher for 25 s' },
  { name: 'Energy drink', price: 3.0, color: 0x22c55e, fx: { speed: 1.6, jump: 2.5 },  secs: 20, desc: 'Speed x1.6 and jump x2.5 for 20 s' },
  { name: 'Mystery can',  price: 2.5, color: 0x8b5cf6, fx: null,                       secs: 20, desc: 'A random power-up from the others' },
];

// Positions INSIDE the machine model, in the machine's own units (before its x2.97
// scale). I read them from your file: 12 drink columns on two rows. If a can lands
// in the wrong spot, tweak VM_TRAY (x, y up, z toward the front) first.
const VM_COLS = [-0.457, -0.384, -0.309, -0.236, -0.162, -0.088, -0.012, 0.062, 0.138, 0.210, 0.283, 0.360];
const VM_ROWS = [1.355, 1.555];
const VM_TRAY = new THREE.Vector3(0.0, 0.32, 0.27);
const GLOW = 25;   // brightness of the light each machine gives off

const isVendingName = (name) => name.replace(/[\s_]+/g, ' ').toLowerCase().startsWith('japan vending');
const machines = [];      // { node, light, pulse }
let activeMachine = null;
const cans = [];          // dispensed cans: { id, mesh, d, state: 'falling' | 'tray', ... }
const pocket = [];        // cans you are carrying (Q drinks the oldest)
const buff = { speed: { mul: 1, until: 0 }, jump: { mul: 1, until: 0 } };
const now = () => performance.now() / 1000;
const speedMul = () => (now() < buff.speed.until ? buff.speed.mul : 1);
const jumpMul = () => (now() < buff.jump.until ? buff.jump.mul : 1);
let canCounter = 0;

// --- tiny sound effects made in code (no audio files needed) ---
let audio = null;
function beep(freq = 880, dur = 0.08, type = 'square', vol = 0.05, delay = 0) {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();   // created on a click, as browsers require
    if (audio.state === 'suspended') audio.resume();
    const t = audio.currentTime + delay, o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + dur);
  } catch (e) { /* no audio: fine */ }
}
const clunk = () => { beep(140, 0.18, 'triangle', 0.15); beep(90, 0.25, 'sine', 0.12, 0.02); };

const toastEl = document.getElementById('toast');
let toastTimer = 0;
function toast(text, ms = 2500) {
  toastEl.textContent = text; toastEl.style.display = 'block';
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { toastEl.style.display = 'none'; }, ms);
}

// Each machine gets a soft blue-white light so it glows like a real one at night.
function buildVending() {
  for (const node of model.children.filter((c) => isVendingName(c.name))) {
    const light = new THREE.PointLight(0xa8dcff, GLOW, 30, 2);
    light.position.copy(node.localToWorld(new THREE.Vector3(0, 1.1, 0.9)));   // just in front of the glass
    scene.add(light);
    machines.push({ node, light, pulse: 0 });
  }
}

// --- the buy panel ---
const vmPanel = document.getElementById('vending');
const vmList = document.getElementById('vmList');
const vmWallet = document.getElementById('vmWallet');
const vmMsg = document.getElementById('vmMsg');
DRINKS.forEach((d, i) => {   // built once, from the DRINKS list above
  const li = document.createElement('li');
  const dot = document.createElement('span'); dot.className = 'dot'; dot.style.background = '#' + d.color.toString(16).padStart(6, '0');
  const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = d.name;
  const small = document.createElement('small'); small.textContent = d.desc; nm.appendChild(small);
  const price = document.createElement('span'); price.textContent = money(d.price);
  const buy = document.createElement('button'); buy.textContent = 'Buy'; buy.onclick = () => buyDrink(i);
  li.append(dot, nm, price, buy); vmList.appendChild(li);
});
function enterVending(node) {
  activeMachine = machines.find((m) => m.node === node);
  if (!activeMachine) return;
  mode = 'vending';
  document.exitPointerLock();
  crosshair.style.display = 'none';
  vmPanel.style.display = 'block';
  vmWallet.textContent = `Wallet: ${money(wallet)}`; vmMsg.textContent = '';
}
function exitVending() {
  mode = 'walk';
  vmPanel.style.display = 'none';
  crosshair.style.display = '';
  lockMouse();   // back to walking
}
document.getElementById('vmClose').onclick = exitVending;

function buyDrink(i) {
  const d = DRINKS[i];
  if (wallet < d.price) { vmMsg.textContent = 'Not enough money.'; beep(180, 0.25, 'sawtooth', 0.06); return; }
  wallet -= d.price;
  refreshBasket();
  beep(880, 0.07); beep(1320, 0.09, 'square', 0.05, 0.08);   // "ding-ding"
  dispense(i);
  exitVending();   // close the panel so you can watch it drop
  toast(`${d.name}: dispensing...`);
}

// A can = coloured cylinder + white band, sized like the drinks inside the machine.
function makeCan(color) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.55, 20), new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.3 }));
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.17, 20), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }));
  body.position.y = band.position.y = 0.275;
  g.add(body, band);
  return g;
}

function dispense(i) {
  const m = activeMachine, node = m.node;
  const col = VM_COLS[1 + i * 2], row = VM_ROWS[i % 2];
  const mesh = makeCan(DRINKS[i].color);
  const start = node.localToWorld(new THREE.Vector3(col, row, 0.062));         // where that drink sits
  const tray = node.localToWorld(VM_TRAY.clone());                              // where it ends up
  mesh.position.copy(start); mesh.visible = false;
  mesh.userData.canId = ++canCounter;
  scene.add(mesh);
  cans.push({ id: canCounter, mesh, d: DRINKS[i], start, tray, vy: 0, delay: 0.7, state: 'falling' });
  m.pulse = 1;   // flash the machine light
}

// Gravity for dispensed cans. The can slides sideways toward the tray while it falls
// (like a chute), then bounces a couple of times and settles.
function updateCans(dt) {
  for (const c of cans) {
    if (c.state !== 'falling') continue;
    if (c.delay > 0) { c.delay -= dt; continue; }   // short pause: the machine "thinks"
    c.mesh.visible = true;
    c.vy -= S(GRAVITY) * dt;
    c.mesh.position.y += c.vy * dt;
    const k = THREE.MathUtils.clamp((c.start.y - c.mesh.position.y) / (c.start.y - c.tray.y), 0, 1);
    c.mesh.position.x = THREE.MathUtils.lerp(c.start.x, c.tray.x, k);
    c.mesh.position.z = THREE.MathUtils.lerp(c.start.z, c.tray.z, k);
    if (c.mesh.position.y <= c.tray.y) {
      c.mesh.position.y = c.tray.y;
      if (Math.abs(c.vy) > S(1.5)) { c.vy = -c.vy * 0.35; clunk(); }   // bounce, losing 65% of the speed
      else { c.vy = 0; c.state = 'tray'; toast(`Your drink is in the tray: look at it and ${press('F')}`, 3500); }
    }
  }
}

function grabCan(id) {
  const n = cans.findIndex((c) => c.id === id);
  if (n < 0) return;
  scene.remove(cans[n].mesh);
  pocket.push(cans[n].d);
  cans.splice(n, 1);
  beep(660, 0.06, 'triangle', 0.08);
  toast(`Got it. ${press('Q')} to drink it.`);
}

function drinkCan() {
  if (!pocket.length) return;
  const d = pocket.shift();
  const fx = d.fx || DRINKS[Math.floor(Math.random() * 4)].fx;   // Mystery can picks one of the first four
  if (fx.speed) buff.speed = { mul: fx.speed, until: now() + d.secs };
  if (fx.jump) buff.jump = { mul: fx.jump, until: now() + d.secs };
  [520, 660, 880].forEach((f, n) => beep(f, 0.08, 'triangle', 0.07, n * 0.07));   // little "power-up" arpeggio
  const parts = [fx.speed && `speed x${fx.speed}`, fx.jump && `jump x${fx.jump}`].filter(Boolean);
  toast(`Glug! ${parts.join(' and ')} for ${d.secs} s`, 3000);
}

function updateMachines(dt) {
  for (const m of machines) {
    m.pulse = Math.max(0, m.pulse - dt);   // pulse is 1 right after a purchase, fades to 0 in a second
    m.light.intensity = GLOW * (1 + 0.04 * Math.sin(now() * 37)) + GLOW * 5 * m.pulse;   // slight flicker + flash
  }
}

const buffEl = document.getElementById('buffInfo');
function updateBuffHud() {
  const parts = [];
  if (pocket.length) parts.push(`Cans: ${pocket.length} (${press('Q')})`);
  if (now() < buff.speed.until) parts.push(`Speed x${buff.speed.mul}  ${Math.ceil(buff.speed.until - now())}s`);
  if (now() < buff.jump.until) parts.push(`Jump x${buff.jump.mul}  ${Math.ceil(buff.jump.until - now())}s`);
  buffEl.textContent = parts.join('   -   ');
}

// ---------------------------------------------------------------------------
// 12. TOUCH CONTROLS - for phones and tablets.
//     Left circle = joystick (move). Drag anywhere else = look around.
//     Right buttons = the same actions as the keyboard keys.
//     Design choice: the buttons just "press" the matching key (tapKey), so there is
//     only ONE copy of the game logic, and touch can never behave differently.
// ---------------------------------------------------------------------------
const touchUi = document.getElementById('touch');
const joy = document.getElementById('joy');
const stick = document.getElementById('stick');
const touchMove = { x: 0, y: 0, run: false };   // read by update() in section 6
let touchShown = false;

if (IS_TOUCH) {   // swap the keyboard instructions for touch ones
  document.querySelectorAll('.kb').forEach((el) => { el.style.display = 'none'; });
  document.getElementById('touchHelp').style.display = 'block';
}

// --- joystick ---
const JOY_R = 50;      // how far (pixels) the knob can move from the centre
let joyId = null;      // which finger is on the joystick
function joyMove(e) {
  const r = joy.getBoundingClientRect();
  let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
  const len = Math.hypot(dx, dy);
  if (len > JOY_R) { dx = (dx / len) * JOY_R; dy = (dy / len) * JOY_R; }   // keep the knob inside the circle
  stick.style.transform = `translate(${dx}px, ${dy}px)`;
  let x = dx / JOY_R, y = -dy / JOY_R;   // screen y points DOWN, movement "forward" is up, so flip y
  if (Math.hypot(x, y) < 0.12) x = y = 0;   // small dead zone so a resting thumb does not drift
  touchMove.x = x; touchMove.y = y;
  touchMove.run = Math.hypot(x, y) > 0.92;  // push to the very edge = run
}
function joyEnd() { joyId = null; stick.style.transform = ''; touchMove.x = touchMove.y = 0; touchMove.run = false; }
joy.addEventListener('pointerdown', (e) => { joyId = e.pointerId; joy.setPointerCapture(e.pointerId); joyMove(e); });
joy.addEventListener('pointermove', (e) => { if (e.pointerId === joyId) joyMove(e); });
joy.addEventListener('pointerup', joyEnd);
joy.addEventListener('pointercancel', joyEnd);

// --- drag the screen to look (a second finger, anywhere that is not a button) ---
let lookId = null, lookX = 0, lookY = 0;
canvas.addEventListener('pointerdown', (e) => {
  if (!(IS_TOUCH && touchStarted && mode === 'walk') || e.pointerType !== 'touch') return;
  lookId = e.pointerId; lookX = e.clientX; lookY = e.clientY;
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerId !== lookId) return;
  player.yaw   -= (e.clientX - lookX) * 0.005;
  player.pitch -= (e.clientY - lookY) * 0.005;
  player.pitch = Math.max(-1.5, Math.min(1.5, player.pitch));
  lookX = e.clientX; lookY = e.clientY;
});
const endLook = (e) => { if (e.pointerId === lookId) lookId = null; };
canvas.addEventListener('pointerup', endLook);
canvas.addEventListener('pointercancel', endLook);

// --- buttons ---
function tapKey(code) {   // pretend the key was pressed and released
  dispatchEvent(new KeyboardEvent('keydown', { code }));
  dispatchEvent(new KeyboardEvent('keyup', { code }));
}
document.querySelectorAll('#touch [data-key]').forEach((b) => {
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); tapKey(b.dataset.key); });
});
const jumpBtn = document.getElementById('jump');   // jump is "held", like holding Space
jumpBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); keys.Space = true; });
['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => jumpBtn.addEventListener(ev, () => { keys.Space = false; }));

// Show the touch controls only while walking (the panels have their own buttons).
function syncTouchUi() {
  const want = IS_TOUCH && touchStarted && mode === 'walk';
  if (want === touchShown) return;
  touchShown = want;
  touchUi.style.display = want ? 'block' : 'none';
  if (!want) joyEnd();
}

// ---------------------------------------------------------------------------
// 13. THE ELEVATOR - a real moving car in the old stair gap (north-west corner).
//     Look at it and press E:
//       outside, car elsewhere -> "call": the car comes to you, doors open
//       outside, car here      -> open the doors (then step inside)
//       inside the car         -> doors close, the car carries you to the other floor
//     jewellery.js builds the car and doors; this section only animates them.
// ---------------------------------------------------------------------------
// A tiny animation helper: tween(seconds, fn) calls fn(0..1) every frame and returns a
// promise that finishes at the end, so a sequence reads top to bottom with `await`.
const tweens = [];
function tween(seconds, fn) { return new Promise((resolve) => tweens.push({ t: 0, dur: seconds, fn, resolve })); }
function updateTweens(dt) {
  for (const w of tweens.slice()) {
    w.t += dt;
    const k = Math.min(1, w.t / w.dur);
    w.fn(k);
    if (k >= 1) { tweens.splice(tweens.indexOf(w), 1); w.resolve(); }
  }
}
const ease = (k) => k * k * (3 - 2 * k);   // "smoothstep": starts and stops gently instead of abruptly
const elev = { level: 0, busy: false, open: [0, 0] };   // floor the car is on; how open the doors are (0..1) on each floor

function setDoors(level, open) {
  const d = jewel.elevator.doors[level], from = elev.open[level], to = open ? 1 : 0;
  return tween(0.8, (k) => {
    const o = from + (to - from) * ease(k);
    elev.open[level] = o;
    d.panels.forEach((p, i) => { p.position.x = THREE.MathUtils.lerp(d.closedX[i], d.openX[i], o); p.updateMatrixWorld(true); });
  });
}
function moveCar(toLevel, carryPlayer) {
  const E = jewel.elevator, y0 = E.car.position.y, y1 = E.stops[toLevel];
  return tween(Math.max(1.5, Math.abs(y1 - y0) * 0.3), (k) => {   // about 3 seconds for a full floor
    E.car.position.y = THREE.MathUtils.lerp(y0, y1, ease(k));
    E.car.updateMatrixWorld(true);                                 // collision uses the car's current position
    if (carryPlayer) { player.pos.y = E.car.position.y; camera.position.y = player.pos.y + S(EYE); }   // the player rides along
  }).then(() => { elev.level = toLevel; });
}
const levelOf = () => (player.pos.y > FLOOR_Y[1] - 5 ? 1 : 0);   // which floor am I on? (0 = ground, 1 = lounge)
function insideCar() {
  const E = jewel.elevator;
  return Math.abs(player.pos.x - E.cx) < E.half && Math.abs(player.pos.z - E.cz) < E.half && Math.abs(player.pos.y - E.car.position.y) < 1.5;
}
function elevatorHint() {   // the line shown when you look at the lift
  const me = levelOf();
  if (insideCar()) return `${press('E')} to ride to ${me === 0 ? 'Level 1: the Aurum lounge' : 'the ground floor'}`;
  if (elev.level !== me) return `${press('E')} to call the lift`;
  return elev.open[me] > 0.5 ? `step inside, then ${press('E')} to travel` : `${press('E')} to open the lift doors`;
}
async function useElevator() {
  if (!jewel || elev.busy || mode !== 'walk') return;   // ignore presses while it is already moving
  elev.busy = true;
  const me = levelOf();
  try {
    if (insideCar()) {                                   // ride to the other floor
      const to = 1 - me;
      mode = 'ride';                                     // freeze walking while the car moves
      await setDoors(me, false);
      beep(988, 0.2, 'sine', 0.07);
      await moveCar(to, true);
      beep(988, 0.25, 'sine', 0.08); beep(1318, 0.35, 'sine', 0.07, 0.15);   // arrival "ding"
      await setDoors(to, true);
      toast(to === 1 ? 'Level 1  -  Aurum Lounge' : 'Ground floor', 2500);
    } else if (elev.level === me) {                      // the car is here
      if (elev.open[me] < 0.5) await setDoors(me, true); else toast('Step inside, then press E again');
    } else {                                             // the car is on the other floor: call it
      toast('The lift is on its way...', 2500);
      if (elev.open[elev.level] > 0) await setDoors(elev.level, false);
      await moveCar(me, false);
      beep(988, 0.25, 'sine', 0.08);
      await setDoors(me, true);
    }
  } finally {
    elev.busy = false;
    if (mode === 'ride') mode = 'walk';                  // always hand control back
  }
}

// ---------------------------------------------------------------------------
// 14. MAIN LOOP
// ---------------------------------------------------------------------------
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  placeBasket();
});

renderer.autoClear = false;            // we clear by hand, because we draw two scenes per frame
renderer.setClearColor(0xbfd4e6);
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);   // cap dt so a lag spike can't launch you through a wall
  if (model) {
    if (mode === 'walk') update(dt);
    else if (mode === 'edit') updateEdit(dt);    // (checkout / vending: the camera just stays put)
    animateItems(dt);
    updateTweens(dt);
    updateCans(dt);
    updateMachines(dt);
    if (++frame % 8 === 0) { updateHud(); updateBuffHud(); }   // not every frame: saves work
    syncTouchUi();
  }
  camera.updateMatrixWorld(true);                // the camera lives inside hudScene, so update it by hand
  renderer.clear();
  renderer.render(scene, camera);                // 1) the world
  if (mode === 'walk') {
    renderer.clearDepth();                       // 2) the basket, always in front
    renderer.render(hudScene, camera);
  }
});
