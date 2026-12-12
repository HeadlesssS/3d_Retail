// ============================================================================
//  jewellery.js - "AURUM", a fine-jewellery boutique on floor 1, built in code.
//
//  Why code and not Blender? Your upper floors are empty shells, and the whole
//  boutique is just boxes + cylinders. What makes it feel premium is not the
//  shapes, it is five choices:
//    1. A DARK palette (graphite, walnut, black marble) so the light is the star.
//    2. BRASS accents everywhere (metalness 1) that catch the reflections.
//    3. WARM light pools: spotlights over each display case, glowing ceiling
//       strips, backlit wall niches. Pools of light with dark between = luxury.
//    4. A glossy floor (clearcoat) that reflects the environment.
//    5. EMPTINESS: few objects, wide aisles, every object lit on purpose.
//  Everything is built once, here. main.js only calls buildJewellery(...).
// ============================================================================
import * as THREE from 'three';

export function buildJewellery({ scene, floorY, solid, maxSpots = 8 }) {
  // ---- layout (world units). Your floor-1 slab covers about x 0..10, z -17..19.
  const FY = floorY + 0.2;                // top of OUR floor: above your slab (which tilts up to 10.55 in places) so they never flicker
  const X0 = 0.3, X1 = 9.7, CX = 5;       // room edges in x, and the centre line
  const Z0 = -16.5, Z1 = 18.5;            // north end (brand wall) and south end (lift)
  const W = X1 - X0, L = Z1 - Z0, CZ = (Z0 + Z1) / 2, H = 8.9;   // width, length, centre z, ceiling height
  const root = new THREE.Group();
  scene.add(root);
  const pieces = [];       // jewellery you can look at: { object }
  const liftMeshes = [];   // anything that works as a lift button

  // ---- materials ------------------------------------------------------------
  const std = (color, roughness = 0.7, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const M = {
    // clearcoat = a thin glossy layer on top, like polished stone
    floor: new THREE.MeshPhysicalMaterial({ color: 0x0b0b0e, roughness: 0.12, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.04 }),
    wall: std(0x17181c, 0.8), ceiling: std(0x0e0f12, 0.9), graphite: std(0x1d1e23, 0.45, 0.2),
    brass: new THREE.MeshStandardMaterial({ color: 0xb8925a, metalness: 1, roughness: 0.25 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x2b2d33, metalness: 0.9, roughness: 0.35 }),
    walnut: std(0x3a2517, 0.5), velvet: std(0x0e1d19, 0.95), marble: std(0xe7e3da, 0.18),
    // glass: very see-through, no depth writing so things behind it still draw
    glass: new THREE.MeshStandardMaterial({ color: 0xcfe8f0, transparent: true, opacity: 0.13, roughness: 0.04, metalness: 0.1, depthWrite: false }),
    glow: new THREE.MeshBasicMaterial({ color: 0xffd9a0 }),    // "Basic" = ignores light = always bright (strips, downlights)
    niche: new THREE.MeshBasicMaterial({ color: 0x9a7240 }),   // dimmer glow behind the wall niches
  };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  // An invisible but solid shape. Low furniture (a 0.9-high sofa) is lower than your step height
  // (1.5), so without this you would simply WALK UP onto it. A tall invisible blocker stops that.
  const INVISIBLE = new THREE.MeshBasicMaterial({ visible: false });
  // put(): make a mesh, place it, optionally make it SOLID (the player cannot walk through it).
  function put(geo, mat, x, y, z, { hard = false, ry = 0, parent = root } = {}) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z); mesh.rotation.y = ry;
    parent.add(mesh);
    if (hard) solid(mesh);
    return mesh;
  }
  // Text drawn on a canvas, used as a texture (signs). Letter spacing = the "luxury" look.
  function textTexture(text, { w = 512, h = 128, font = '700 64px Georgia, serif', color = '#e6c88a', spacing = 0 } = {}) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.font = font; g.fillStyle = color; g.textBaseline = 'middle';
    const chars = [...text], widths = chars.map((ch) => g.measureText(ch).width + spacing);
    let x = (w - (widths.reduce((a, b) => a + b, 0) - spacing)) / 2;
    chars.forEach((ch, i) => { g.fillText(ch, x, h / 2); x += widths[i]; });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  const sign = (text, w, h, opts, x, y, z, ry = 0) =>
    put(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: textTexture(text, opts), transparent: true, toneMapped: false }), x, y, z, { ry });
  const instanced = (geo, mat, list) => {   // many copies of one shape for the price of one draw call
    const im = new THREE.InstancedMesh(geo, mat, list.length), d = new THREE.Object3D();
    list.forEach((p, i) => { d.position.set(p[0], p[1], p[2]); d.updateMatrix(); im.setMatrixAt(i, d.matrix); });
    root.add(im); return im;
  };

  // ---- 1. the shell ----------------------------------------------------------
  put(box(W, 0.12, L), M.floor, CX, FY - 0.06, CZ, { hard: true });
  put(box(W, 0.2, L), M.ceiling, CX, FY + H + 0.1, CZ);
  put(box(W, H, 0.3), M.wall, CX, FY + H / 2, Z0 - 0.15, { hard: true });     // north
  put(box(W, H, 0.3), M.wall, CX, FY + H / 2, Z1 + 0.15, { hard: true });     // south
  put(box(0.3, H, L), M.wall, X1 + 0.15, FY + H / 2, CZ, { hard: true });     // east
  // West side of the boutique = a glass partition to the waiting lounge, with a doorway at z 13.3 .. 17.5.
  const DZ0 = 13.3, DZ1 = 17.5;
  put(box(0.06, H, DZ0 - Z0), M.glass, X0 - 0.03, FY + H / 2, (Z0 + DZ0) / 2, { hard: true });        // north part
  put(box(0.06, H, Z1 - DZ1), M.glass, X0 - 0.03, FY + H / 2, (DZ1 + Z1) / 2, { hard: true });        // south part
  put(box(0.06, H - 6.9, DZ1 - DZ0), M.glass, X0 - 0.03, FY + 6.9 + (H - 6.9) / 2, (DZ0 + DZ1) / 2);  // glass above the door
  for (let z = Z0; z <= Z1 + 0.01; z += 3.5) if (z < DZ0 - 0.2 || z > DZ1 + 0.2) put(box(0.12, H, 0.1), M.brass, X0 - 0.03, FY + H / 2, z);   // brass mullions
  for (const z of [DZ0, DZ1]) put(box(0.22, 6.9, 0.22), M.brass, X0 - 0.03, FY + 3.45, z);             // doorway posts
  put(box(0.22, 0.22, DZ1 - DZ0 + 0.22), M.brass, X0 - 0.03, FY + 6.9, (DZ0 + DZ1) / 2);              // doorway lintel

  // glowing ceiling strips along all four edges
  const strip = (w, d, x, z) => put(box(w, 0.1, d), M.glow, x, FY + H - 0.05, z);
  strip(W, 0.16, CX, Z0 + 0.1); strip(W, 0.16, CX, Z1 - 0.1); strip(0.16, L, X1 - 0.1, CZ); strip(0.16, L, X0 + 0.1, CZ);
  // small round downlights
  for (const x of [2.6, 7.4]) for (const z of [10, 3.4, -3.2]) put(new THREE.CylinderGeometry(0.22, 0.22, 0.04, 20), M.glow, x, FY + H - 0.02, z);
  for (const z of [16, 12, 6, 0, -6, -11]) put(new THREE.CylinderGeometry(0.22, 0.22, 0.04, 20), M.glow, CX, FY + H - 0.02, z);
  // thin brass lines inlaid in the floor
  put(box(W - 1, 0.012, 0.07), M.brass, CX, FY + 0.006, 15.4);
  put(box(0.07, 0.012, L - 1), M.brass, X0 + 0.7, FY + 0.006, CZ);
  put(box(0.07, 0.012, L - 1), M.brass, X1 - 0.7, FY + 0.006, CZ);

  // ---- 2. jewellery pieces ---------------------------------------------------
  const METALS = [['18k yellow gold', 0xd9b45a], ['18k rose gold', 0xc98a7c], ['platinum', 0xe3e6ea]];
  const STONES = [['Ruby', 0xc2002f], ['Sapphire', 0x1d3f9a], ['Emerald', 0x0d8a5a], ['Diamond', 0xf4fbff]];
  const KIND = { Ring: ['solitaire ring', 4800], Earrings: ['drop earrings', 3200], Bracelet: ['cuff bracelet', 5900],
                 Necklace: ['pendant necklace', 8600], Gems: ['loose gemstones', 12500] };
  const metalMat = (c) => new THREE.MeshStandardMaterial({ color: c, metalness: 1, roughness: 0.16 });
  const stone = (c, r) => {   // a gem = an 8-sided diamond shape that also glows a little
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(r, 0), new THREE.MeshStandardMaterial({ color: c, metalness: 0.2, roughness: 0.04, emissive: c, emissiveIntensity: 0.35 }));
    m.scale.y = 1.25; return m;
  };
  const torus = (R, r, m) => new THREE.Mesh(new THREE.TorusGeometry(R, r, 10, 36), m);
  // Each maker builds one piece standing on y = 0. Sizes are "display scale": bigger than life so you can see them.
  const makers = {
    Ring(m, c) {
      const g = new THREE.Group(), band = torus(0.2, 0.04, m); band.position.y = 0.24;
      const s = stone(c, 0.1); s.position.y = 0.5; g.add(band, s); return g;
    },
    Earrings(m, c) {
      const g = new THREE.Group();
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.8, 8), M.brass); rod.position.y = 0.4;
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.8, 8), M.brass); bar.rotation.z = Math.PI / 2; bar.position.y = 0.8;
      g.add(rod, bar);
      for (const sx of [-0.3, 0.3]) {
        const hoop = torus(0.09, 0.016, m); hoop.position.set(sx, 0.64, 0);
        const drop = stone(c, 0.06); drop.position.set(sx, 0.46, 0); g.add(hoop, drop);
      }
      return g;
    },
    Bracelet(m, c) {
      const g = new THREE.Group(), cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.3, 20), M.velvet); cuff.position.y = 0.15;
      const band = torus(0.22, 0.05, m); band.rotation.x = Math.PI / 2; band.position.y = 0.26;
      const s = stone(c, 0.07); s.position.set(0, 0.26, 0.27); g.add(cuff, band, s); return g;
    },
    Necklace(m, c) {   // jewellery bust: shoulders + neck in black velvet, chain draped on top
      const g = new THREE.Group();
      const sh = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 12), M.velvet); sh.scale.set(1, 0.4, 0.6); sh.position.y = 0.2;
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.5, 14), M.velvet); neck.position.y = 0.55;
      const chain = torus(0.2, 0.012, m); chain.rotation.x = Math.PI / 2 - 0.5; chain.position.set(0, 0.42, 0.04);
      const pendant = stone(c, 0.07); pendant.position.set(0, 0.3, 0.2);
      g.add(sh, neck, chain, pendant); return g;
    },
    Gems(m, c) {
      const g = new THREE.Group(), tray = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.06, 28), M.graphite); tray.position.y = 0.03;
      const cols = [c, STONES[(STONES.findIndex((s) => s[1] === c) + 1) % 4][1], STONES[(STONES.findIndex((s) => s[1] === c) + 2) % 4][1]];
      [[-0.2, 0, 0.1], [0.15, 0.1, 0.09], [0, -0.15, 0.08]].forEach(([x, z, r], i) => { const s = stone(cols[i], r); s.position.set(x, 0.06 + r * 1.2, z); g.add(s); });
      return g;
    },
  };
  let seed = 0;   // cycles through metals and stones so neighbours differ
  function piece(type, scale = 1) {
    const [metalName, metalColor] = METALS[seed % 3], [stoneName, stoneColor] = STONES[(seed >> 1) % 4];
    const g = makers[type](metalMat(metalColor), stoneColor);
    g.scale.setScalar(scale);
    g.userData.jewel = {   // what the HUD shows when you look at it
      name: type === 'Gems' ? 'Loose gemstones' : `${stoneName} ${KIND[type][0]}`,
      desc: type === 'Gems' ? 'certified, set of three' : metalName,
      price: Math.round((KIND[type][1] * (1 + (seed % 4) * 0.12)) / 50) * 50,
    };
    seed++;
    pieces.push({ object: g });
    return g;
  }

  // ---- 3. display cases (vitrines): 2 columns x 3 ---------------------------
  const spotSpots = [[2.6, 3.4], [7.4, 3.4], [2.6, 10], [7.4, 10], [2.6, -3.2], [7.4, -3.2], [3.2, 14.8], [6.8, 14.8]];
  const TYPES = ['Ring', 'Earrings', 'Bracelet', 'Necklace', 'Gems'];
  function vitrine(x, z, shift) {
    put(box(1.6, 2.6, 4.4), M.graphite, x, FY + 1.3, z, { hard: true });                  // base
    put(box(1.64, 0.08, 4.44), M.brass, x, FY + 0.04, z);                                 // brass plinth
    put(box(1.64, 0.06, 4.44), M.brass, x, FY + 2.6, z);                                  // brass top rim
    put(box(1.4, 0.08, 4.2), M.velvet, x, FY + 2.67, z);                                  // velvet tray
    put(box(1.5, 1.2, 4.3), M.glass, x, FY + 3.3, z);                                     // glass hood (not solid: you can lean over it)
    for (const sx of [-0.75, 0.75]) for (const sz of [-2.15, 2.15]) put(box(0.05, 1.2, 0.05), M.brass, x + sx, FY + 3.3, z + sz);   // corner posts
    put(box(1.52, 0.04, 4.32), M.brass, x, FY + 3.9, z);                                  // top frame
    [-1.7, -0.85, 0, 0.85, 1.7].forEach((off, i) => {
      const type = TYPES[(i + shift) % 5], p = piece(type, type === 'Necklace' ? 0.6 : 1);
      p.position.set(x, FY + 2.71, z + off); root.add(p);
    });
  }
  [[2.6, 10], [2.6, 3.4], [2.6, -3.2], [7.4, 10], [7.4, 3.4], [7.4, -3.2]].forEach(([x, z], i) => vitrine(x, z, i));

  // two hero pedestals by the entrance
  [3.2, 6.8].forEach((x, i) => {
    put(new THREE.CylinderGeometry(0.7, 0.8, 2.4, 32), M.marble, x, FY + 1.2, 14.8, { hard: true });
    put(new THREE.CylinderGeometry(0.76, 0.76, 0.07, 32), M.brass, x, FY + 2.4, 14.8);
    const p = piece(i ? 'Ring' : 'Necklace', 1.6); p.position.set(x, FY + 2.44, 14.8); root.add(p);
  });

  // ---- 4. east wall: fluted walnut with six backlit niches --------------------
  const flutes = []; for (let z = Z0 + 0.4; z < Z1 - 0.3; z += 0.5) flutes.push([X1 - 0.1, FY + H / 2, z]);
  instanced(box(0.1, H - 0.4, 0.16), M.walnut, flutes);
  const nicheTypes = ['Necklace', 'Ring', 'Bracelet', 'Necklace', 'Earrings', 'Ring'];
  [14, 9, 4, -1, -6, -11].forEach((z, i) => {
    const px = X1 - 0.2, cy = FY + 4.6;
    put(new THREE.PlaneGeometry(2.6, 4.2), M.niche, px, cy, z, { ry: -Math.PI / 2 });                 // glowing panel
    for (const dz of [-1.3, 1.3]) put(box(0.08, 4.28, 0.08), M.brass, px - 0.02, cy, z + dz);           // brass frame
    for (const dy of [-2.1, 2.1]) put(box(0.08, 0.08, 2.68), M.brass, px - 0.02, cy + dy, z);
    put(box(0.9, 0.12, 1.8), M.marble, X1 - 0.65, FY + 2.4, z);                                         // marble ledge
    const p = piece(nicheTypes[i], 1.3); p.position.set(X1 - 0.65, FY + 2.46, z); root.add(p);
  });

  // ---- 5. north wall: the brand wall + a lounge ------------------------------
  const slats = []; for (let x = X0 + 0.4; x < X1 - 0.3; x += 0.4) slats.push([x, FY + H / 2, Z0 + 0.1]);
  instanced(box(0.12, H - 0.3, 0.2), M.walnut, slats);
  sign('AURUM', 5.6, 1.4, { w: 1024, h: 256, font: '700 150px Georgia, "Times New Roman", serif', spacing: 40 }, CX, FY + 5.6, Z0 + 0.25);
  sign('FINE JEWELLERY', 3.6, 0.45, { w: 1024, h: 128, font: '500 46px Georgia, serif', spacing: 22 }, CX, FY + 4.5, Z0 + 0.25);

  function sofa(x, z, ry, w, color) {
    const g = new THREE.Group(), m = std(color, 0.95);
    g.position.set(x, FY, z); g.rotation.y = ry; root.add(g);
    put(box(w, 0.9, 1.3), m, 0, 0.45, 0, { parent: g });                       // seat
    put(box(w + 0.1, 2.2, 1.4), INVISIBLE, 0, 1.1, 0, { parent: g, hard: true });   // blocker (see INVISIBLE)
    put(box(w, 1.4, 0.3), m, 0, 1.1, -0.55, { parent: g });                    // back
    put(box(0.3, 1.1, 1.3), m, -w / 2 + 0.15, 0.8, 0, { parent: g });          // arms
    put(box(0.3, 1.1, 1.3), m, w / 2 - 0.15, 0.8, 0, { parent: g });
    put(box(w + 0.1, 0.08, 1.4), M.brass, 0, 0.04, 0, { parent: g });          // brass plinth
  }
  put(new THREE.CylinderGeometry(3.3, 3.3, 0.03, 48), std(0x1c1d22, 1), CX, FY + 0.015, -11.5);                  // rug
  const rugRing = new THREE.Mesh(new THREE.TorusGeometry(3.15, 0.03, 6, 64), M.brass);
  rugRing.rotation.x = Math.PI / 2; rugRing.position.set(CX, FY + 0.04, -11.5); root.add(rugRing);
  sofa(CX, -9.0, Math.PI, 3.4, 0x153a30);       // two sofas facing each other
  sofa(CX, -14.0, 0, 3.4, 0x153a30);
  sofa(2.0, -11.5, Math.PI / 2, 1.6, 0xd8cfc0); // two armchairs
  sofa(8.0, -11.5, -Math.PI / 2, 1.6, 0xd8cfc0);
  put(new THREE.CylinderGeometry(0.9, 0.9, 0.12, 36), M.marble, CX, FY + 1.3, -11.5);                            // low table
  put(new THREE.CylinderGeometry(1.0, 1.0, 2.2, 16), INVISIBLE, CX, FY + 1.1, -11.5, { hard: true });
  put(new THREE.CylinderGeometry(0.15, 0.2, 1.25, 16), M.brass, CX, FY + 0.65, -11.5);

  // ---- 6. THE WAITING LOUNGE (west half of the floor) + THE ELEVATOR ----------
  // Your updated model has floor only partly in this half (the old stair opening leaves
  // a big gap), so we lay our own floor over the whole half and cut the elevator shaft
  // out of it, in the north-west corner where the stairs were.
  const LX0 = -9.7, LX1 = X0, LW = LX1 - LX0, LCX = (LX0 + LX1) / 2;                       // lounge spans x -9.7 .. 0.3
  const SX0 = LX0, SX1 = LX0 + 4, SZ0 = Z0, SZ1 = Z0 + 4, SCX = (SX0 + SX1) / 2, SCZ = (SZ0 + SZ1) / 2;   // shaft: 4 x 4
  const TOP = FY + H;

  // floor in two pieces, so the shaft stays open
  put(box(LX1 - SX1, 0.12, L), M.floor, (SX1 + LX1) / 2, FY - 0.06, CZ, { hard: true });
  put(box(SX1 - SX0, 0.12, Z1 - SZ1), M.floor, (SX0 + SX1) / 2, FY - 0.06, (SZ1 + Z1) / 2, { hard: true });
  put(box(LW, 0.2, L), M.ceiling, LCX, FY + H + 0.1, CZ);                                   // ceiling (hides the tall atrium above)
  put(box(LW, H, 0.3), M.wall, LCX, FY + H / 2, Z0 - 0.15, { hard: true });                 // north
  put(box(LW, H, 0.3), M.wall, LCX, FY + H / 2, Z1 + 0.15, { hard: true });                 // south
  put(box(0.3, H, L), M.wall, LX0 - 0.15, FY + H / 2, CZ, { hard: true });                  // west (in front of the building wall)
  const wflutes = []; for (let z = SZ1 + 0.5; z < Z1 - 0.3; z += 0.5) wflutes.push([LX0 + 0.06, FY + H / 2, z]);
  instanced(box(0.1, H - 0.4, 0.16), M.walnut, wflutes);                                     // fluted walnut west wall
  strip(LW, 0.16, LCX, Z0 + 0.1); strip(LW, 0.16, LCX, Z1 - 0.1); strip(0.16, L, LX0 + 0.1, CZ);
  for (const x of [-8, -4.7, -1.4]) for (const z of [-8, -2, 4, 10, 16]) put(new THREE.CylinderGeometry(0.22, 0.22, 0.04, 20), M.glow, x, FY + H - 0.02, z);
  put(box(LW - 1, 0.012, 0.07), M.brass, LCX, FY + 0.006, 15.4);                             // brass runner leading to the boutique door

  // The two items you modelled in the lounge (a floating bookshelf and the premium podium) are
  // "furniture" nodes, so they are not solid. Add invisible blockers where they stand.
  put(box(1.7, 7, 1.4), INVISIBLE, -9.1, FY + 3.5, 2.03, { hard: true });                    // podium
  put(box(1.1, 4.6, 3.3), INVISIBLE, -9.47, FY + 5.3, -2.34, { hard: true });                // floating shelves

  // ---------- the elevator (a real moving car; main.js animates it) ----------
  const liftMeshes_ = liftMeshes;
  const liftPart = (m) => { m.userData.lift = true; liftMeshes_.push(m); return m; };
  const DH = 6.5, DW = 2.4;                                    // door height and width
  const pierW = (SX1 - SX0 - DW) / 2;
  put(box(SX1 - SX0, FY, 0.2), M.graphite, SCX, FY / 2, SZ0 - 0.1, { hard: true });          // ground-level north + west shaft walls
  put(box(0.2, FY, SZ1 - SZ0), M.graphite, SX0 - 0.1, FY / 2, SCZ, { hard: true });
  liftPart(put(box(0.05, TOP, SZ1 - SZ0), M.glass, SX1, TOP / 2, SCZ));                       // glass east wall, full height: watch the car travel
  for (const pz of [SZ0 + 0.07, SZ1 - 0.07]) put(box(0.14, TOP, 0.14), M.brass, SX1, TOP / 2, pz);
  for (const dx of [-1, 1]) liftPart(put(box(pierW, TOP, 0.2), M.graphite, SCX + dx * (DW / 2 + pierW / 2), TOP / 2, SZ1, { hard: true }));
  liftPart(put(box(DW, FY - DH, 0.2), M.graphite, SCX, (DH + FY) / 2, SZ1, { hard: true }));  // wall above the ground door
  liftPart(put(box(DW, H - DH, 0.2), M.graphite, SCX, FY + DH + (H - DH) / 2, SZ1, { hard: true }));   // wall above the floor-1 door
  const doors = [];                                            // one set of landing doors per level: [ground, floor 1]
  [0.05, FY].forEach((base) => {
    const panels = [-1, 1].map((sd) => liftPart(put(box(DW / 2, DH, 0.1), M.steel, SCX + sd * DW / 4, base + DH / 2, SZ1 + 0.12, { hard: true })));
    put(box(DW + 0.2, 0.14, 0.26), M.brass, SCX, base + DH + 0.07, SZ1 + 0.05);               // brass trim
    put(box(DW + 0.2, 0.05, 0.3), M.brass, SCX, base + 0.025, SZ1 + 0.05);
    doors.push({ panels, closedX: panels.map((p) => p.position.x), openX: [SCX - 1.5, SCX + 1.5] });   // doors slide outward 0.9
  });
  liftPart(sign('LEVEL 1  \u00B7  AURUM LOUNGE', 3.4, 0.6, { w: 768, h: 140, font: '700 54px Georgia, serif', spacing: 8 }, SCX, 8.2, SZ1 + 0.11));
  liftPart(sign('GROUND  \u25BC', 2.4, 0.5, { w: 512, h: 128, font: '600 56px Georgia, serif', spacing: 6 }, SCX, FY + DH + 1.2, SZ1 + 0.11));

  const car = new THREE.Group(); car.position.set(SCX, 0.05, SCZ); root.add(car);             // car origin = top of its floor
  const carPut = (geo, mat, x, y, z, hard = true) => liftPart(put(geo, mat, x, y, z, { parent: car, hard }));
  carPut(box(3.5, 0.2, 3.5), M.graphite, 0, -0.1, 0);                                         // floor
  carPut(box(3.5, 0.25, 3.5), M.graphite, 0, 7.0, 0);                                         // roof
  carPut(box(3.5, 7, 0.1), M.walnut, 0, 3.5, -1.7);                                           // back wall
  carPut(box(0.1, 7, 3.5), M.walnut, -1.7, 3.5, 0);                                           // west wall
  carPut(box(0.05, 7, 3.5), M.glass, 1.72, 3.5, 0, false);                                    // east wall: glass
  for (const [px, pz] of [[-1.74, -1.74], [1.74, -1.74], [1.74, 1.74], [-1.74, 1.74]]) carPut(box(0.1, 7, 0.1), M.brass, px, 3.5, pz, false);
  const rail = carPut(new THREE.CylinderGeometry(0.04, 0.04, 2.8, 10), M.brass, 0, 2.8, -1.55, false); rail.rotation.z = Math.PI / 2;
  carPut(box(0.5, 1.2, 0.04), M.brass, 1.0, 3.4, -1.62, false);                              // button panel with two glowing buttons
  for (const by of [3.7, 3.15]) { const bt = carPut(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 16), M.glow, 1.0, by, -1.58, false); bt.rotation.x = Math.PI / 2; }
  carPut(box(2.6, 0.04, 2.6), M.glow, 0, 6.85, 0, false);                                     // ceiling light panel

  // ---------- lounge furniture ----------
  const std2 = (c, r = 0.9) => std(c, r);
  function sofaL(x, z, ry, w, color) {        // same sofa as the boutique lounge, with a solid blocker
    const g = new THREE.Group(), m = std2(color, 0.95);
    g.position.set(x, FY, z); g.rotation.y = ry; root.add(g);
    put(box(w, 0.9, 1.3), m, 0, 0.45, 0, { parent: g });
    put(box(w + 0.1, 2.2, 1.4), INVISIBLE, 0, 1.1, 0, { parent: g, hard: true });
    put(box(w, 1.4, 0.3), m, 0, 1.1, -0.55, { parent: g });
    put(box(0.3, 1.1, 1.3), m, -w / 2 + 0.15, 0.8, 0, { parent: g }); put(box(0.3, 1.1, 1.3), m, w / 2 - 0.15, 0.8, 0, { parent: g });
    put(box(w + 0.1, 0.08, 1.4), M.brass, 0, 0.04, 0, { parent: g });
  }
  const PAMPH = [0xf2ecdf, 0x16171b, 0xb8925a, 0x1f4a3d, 0x7a2e3b];                              // leaflet cover colours
  const leaflet = (c) => new THREE.Mesh(box(0.5, 0.016, 0.7), std2(PAMPH[c % PAMPH.length], 0.7));
  function fan(x, y, z, n = 4, parent = root) {                                                  // a fanned stack of pamphlets
    for (let i = 0; i < n; i++) { const l = leaflet(i); l.position.set(x, y + 0.01 + i * 0.018, z); l.rotation.y = i * 0.35 - 0.5; parent.add(l); }
  }
  const catalogue = (x, y, z, ry = 0) => {                                                       // a hardback catalogue with a brass spine
    put(box(0.62, 0.08, 0.82), M.velvet, x, y + 0.04, z, { ry }); put(box(0.06, 0.09, 0.82), M.brass, x - 0.28 * Math.cos(ry), y + 0.045, z + 0.28 * Math.sin(ry), { ry });
  };
  function vase(x, y, z) {
    put(new THREE.CylinderGeometry(0.12, 0.09, 0.4, 16), M.marble, x, y + 0.2, z);
    for (let i = 0; i < 5; i++) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.11, 0), std2(i % 2 ? 0xf4f4ef : 0xd89aa3, 0.8)); b.position.set(x + Math.cos(i * 1.25) * 0.12, y + 0.55 + (i % 2) * 0.07, z + Math.sin(i * 1.25) * 0.12); root.add(b); }
  }
  function plant(x, z) {
    put(new THREE.CylinderGeometry(0.55, 0.45, 0.9, 18), M.graphite, x, FY + 0.45, z, { hard: true });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.03, 6, 24), M.brass); rim.rotation.x = Math.PI / 2; rim.position.set(x, FY + 0.9, z); root.add(rim);
    [[0, 1.5, 0, 0.7], [0.3, 2.2, 0.1, 0.55], [-0.25, 1.9, -0.2, 0.5], [0, 2.7, 0, 0.4]].forEach(([dx, dy, dz, r]) => {
      const l = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), std2(0x2f5a3a, 0.8)); l.position.set(x + dx, FY + dy, z + dz); root.add(l);
    });
  }
  function pendant(x, z) {
    put(new THREE.CylinderGeometry(0.02, 0.02, H - 6.1, 6), M.brass, x, FY + 6.1 + (H - 6.1) / 2, z);
    put(new THREE.SphereGeometry(0.38, 20, 14), M.glow, x, FY + 6.1, z);
    put(new THREE.CylinderGeometry(0.12, 0.12, 0.14, 12), M.brass, x, FY + 6.1 + 0.42, z);
  }
  // A "show table": low glass-topped display table with a floating, glowing base. Pieces inside.
  function showTable(x, z, shift) {
    put(box(2.2, 1.8, 1.2), M.graphite, x, FY + 0.15 + 0.9, z, { hard: true });                 // cabinet (raised a little)
    put(box(2.1, 0.05, 1.1), M.glow, x, FY + 0.1, z);                                            // glowing "floating" underside
    put(box(2.24, 0.06, 1.24), M.brass, x, FY + 2.0, z);                                        // brass top rim
    put(box(2.0, 0.07, 1.0), M.velvet, x, FY + 2.07, z);                                        // velvet tray
    put(box(2.1, 0.8, 1.1), M.glass, x, FY + 2.5, z);                                           // glass top hood
    for (const sx of [-1.05, 1.05]) for (const sz of [-0.55, 0.55]) put(box(0.05, 0.8, 0.05), M.brass, x + sx, FY + 2.5, z + sz);
    put(box(2.14, 0.04, 1.14), M.brass, x, FY + 2.92, z);
    [-0.65, 0, 0.65].forEach((dx, i) => {
      const t = TYPES[(i + shift) % 5], p = piece(t, t === 'Necklace' ? 0.5 : 0.8);
      p.position.set(x + dx, FY + 2.11, z); root.add(p);
    });
  }

  // --- seating group A: two sofas + two armchairs around a marble table (north-middle) ---
  put(box(8.2, 0.03, 7.4), std2(0x23242a, 1), -4.6, FY + 0.015, -4.9);                          // rug
  for (const [w, d, x, z] of [[8.2, 0.06, -4.6, -8.6], [8.2, 0.06, -4.6, -1.2], [0.06, 7.4, -8.7, -4.9], [0.06, 7.4, -0.5, -4.9]]) put(box(w, 0.05, d), M.brass, x, FY + 0.04, z);
  sofaL(-4.6, -7.3, 0, 3.6, 0x153a30); sofaL(-4.6, -2.5, Math.PI, 3.6, 0x153a30);
  sofaL(-8.0, -4.9, Math.PI / 2, 1.7, 0xd8cfc0); sofaL(-1.2, -4.9, -Math.PI / 2, 1.7, 0xd8cfc0);
  put(box(2.6, 0.15, 1.4), M.marble, -4.6, FY + 1.3, -4.9);                                    // coffee table
  for (const sx of [-1.1, 1.1]) for (const sz of [-0.55, 0.55]) put(new THREE.CylinderGeometry(0.06, 0.06, 1.25, 8), M.brass, -4.6 + sx, FY + 0.65, -4.9 + sz);
  put(box(2.8, 2.2, 1.6), INVISIBLE, -4.6, FY + 1.1, -4.9, { hard: true });
  catalogue(-5.2, FY + 1.375, -4.9, 0.2); fan(-4.2, FY + 1.375, -4.7, 4); fan(-3.7, FY + 1.375, -5.2, 3); vase(-4.6, FY + 1.375, -5.2);
  [-6.2, -4.6, -3.0].forEach((x) => pendant(x, -4.9));

  // --- four show tables (so people waiting can see the products) ---
  [[-6.4, 2.2], [-2.8, 2.2], [-6.4, 6.6], [-2.8, 6.6]].forEach(([x, z], i) => showTable(x, z, i + 1));

  // --- seating group B near the boutique door: two cognac armchairs + a side table ---
  put(new THREE.CylinderGeometry(2.8, 2.8, 0.03, 48), std2(0x23242a, 1), -4.4, FY + 0.015, 10.6);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(2.7, 0.03, 6, 64), M.brass); ring2.rotation.x = Math.PI / 2; ring2.position.set(-4.4, FY + 0.04, 10.6); root.add(ring2);
  sofaL(-6.5, 10.6, Math.PI / 2, 1.7, 0x6b3f26); sofaL(-2.3, 10.6, -Math.PI / 2, 1.7, 0x6b3f26);
  put(new THREE.CylinderGeometry(0.7, 0.7, 0.12, 32), M.marble, -4.4, FY + 1.5, 10.6, { hard: true });
  put(new THREE.CylinderGeometry(0.12, 0.2, 1.45, 12), M.brass, -4.4, FY + 0.75, 10.6);
  fan(-4.6, FY + 1.56, 10.4, 3); vase(-4.1, FY + 1.56, 10.8);

  // --- concierge desk and welcome sign (south wall) ---
  put(box(4.6, 3.1, 1.2), M.walnut, -5.8, FY + 1.55, 17.3, { hard: true });
  put(box(4.8, 0.12, 1.4), M.marble, -5.8, FY + 3.16, 17.3); put(box(4.84, 0.05, 1.44), M.brass, -5.8, FY + 3.1, 17.3);
  put(box(0.9, 0.55, 0.06), M.graphite, -6.9, FY + 3.5, 17.5, { ry: 0 });                      // monitor
  fan(-4.5, FY + 3.22, 17.2, 4); fan(-3.9, FY + 3.22, 17.5, 3); catalogue(-5.6, FY + 3.22, 17.2, 0.1);
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.brass); bell.position.set(-5.0, FY + 3.22, 17.0); root.add(bell);
  sign('WELCOME TO AURUM', 5.2, 0.8, { w: 1024, h: 160, font: '700 80px Georgia, serif', spacing: 18 }, -5.8, FY + 5.4, Z1 - 0.2, Math.PI);
  sign('PLEASE BE SEATED  \u00B7  A CONSULTANT WILL BE WITH YOU SHORTLY', 6.4, 0.4, { w: 1280, h: 80, font: '500 32px Georgia, serif', spacing: 6 }, -5.8, FY + 4.5, Z1 - 0.2, Math.PI);

  // --- refreshment console (west wall, south end) ---
  put(box(1.0, 2.6, 3.4), M.walnut, -9.1, FY + 1.3, 14.6, { hard: true });
  put(box(1.1, 0.1, 3.5), M.marble, -9.1, FY + 2.65, 14.6);
  put(box(0.8, 0.05, 1.3), M.brass, -9.0, FY + 2.73, 14.6);                                     // brass tray
  const pot = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 12), M.marble); pot.position.set(-9.0, FY + 3.0, 14.3); root.add(pot);
  for (let i = 0; i < 4; i++) put(new THREE.CylinderGeometry(0.12, 0.09, 0.14, 14), M.marble, -9.0 + (i % 2) * 0.28 - 0.14, FY + 2.82, 14.9 + Math.floor(i / 2) * 0.3);
  put(new THREE.CylinderGeometry(0.15, 0.2, 0.6, 14), std2(0x8bb8c2, 0.1), -9.3, FY + 3.0, 15.8);  // decanter
  put(new THREE.CylinderGeometry(0.06, 0.1, 0.35, 12), std2(0x8bb8c2, 0.1), -9.3, FY + 3.45, 15.8);

  // --- pamphlet wall rack (west wall) ---
  put(box(0.1, 3.4, 4.0), M.walnut, -9.62, FY + 3.5, 7.0);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
    const y = FY + 2.3 + r * 1.0, z = 5.5 + c * 1.0;
    put(box(0.26, 0.05, 0.7), M.brass, -9.48, y, z);
    const lf = new THREE.Mesh(box(0.03, 0.8, 0.55), std2(PAMPH[(r * 4 + c) % 5], 0.7)); lf.position.set(-9.52, y + 0.42, z); root.add(lf);
  }
  // --- two floor brochure stands (brass, tiered) ---
  function brochureStand(x, z) {
    put(new THREE.CylinderGeometry(0.45, 0.5, 0.08, 20), M.brass, x, FY + 0.04, z, { hard: true });
    put(new THREE.CylinderGeometry(0.04, 0.04, 2.6, 10), M.brass, x, FY + 1.3, z);
    [0.9, 1.55, 2.2].forEach((y, i) => {
      const tray = put(box(1.1, 0.05, 0.4), M.brass, x, FY + y, z + 0.25); tray.rotation.x = -0.3;
      for (let k = -1; k <= 1; k++) { const lf = new THREE.Mesh(box(0.3, 0.45, 0.02), std2(PAMPH[(i + k + 3) % 5], 0.7)); lf.position.set(x + k * 0.36, FY + y + 0.24, z + 0.33); lf.rotation.x = -0.3; root.add(lf); }
    });
  }
  brochureStand(-1.2, -0.2); brochureStand(-1.2, 8.6);

  // --- plants, and a large piece of artwork on the north wall ---
  plant(-9.0, -10.4); plant(-1.0, -10.4); plant(-1.0, 4.2); plant(-9.2, 17.6);
  const art = document.createElement('canvas'); art.width = 1024; art.height = 600;
  const ag = art.getContext('2d'), grad = ag.createLinearGradient(0, 0, 1024, 600);
  grad.addColorStop(0, '#0d0e12'); grad.addColorStop(0.55, '#2a2118'); grad.addColorStop(1, '#8a6a3a');
  ag.fillStyle = grad; ag.fillRect(0, 0, 1024, 600);
  ag.strokeStyle = '#e6c88a'; ag.lineWidth = 3;
  for (let i = 0; i < 9; i++) { ag.beginPath(); ag.arc(300 + i * 52, 300, 60 + i * 14, 0, Math.PI * 2); ag.stroke(); }   // overlapping rings = "eternity"
  ag.fillStyle = '#e6c88a'; ag.font = '700 54px Georgia, serif'; ag.textAlign = 'center'; ag.fillText('THE ETERNITY COLLECTION', 512, 540);
  const artTex = new THREE.CanvasTexture(art); artTex.colorSpace = THREE.SRGBColorSpace;
  put(new THREE.PlaneGeometry(4.4, 2.6), new THREE.MeshBasicMaterial({ map: artTex, toneMapped: false }), -2.9, FY + 4.7, Z0 + 0.2);
  for (const [w, h, x, y] of [[4.52, 0.08, -2.9, 6.04], [4.52, 0.08, -2.9, 3.36], [0.08, 2.76, -5.16, 4.7], [0.08, 2.76, -0.64, 4.7]]) put(box(w, h, 0.1), M.brass, x, FY + y, Z0 + 0.18);

  // ---- 7. lights --------------------------------------------------------------
  // One warm spotlight per display case. SpotLight(color, intensity, distance, angle, penumbra, decay).
  // penumbra 0.7 = soft edge. Fewer on phones (maxSpots) because every light costs speed.
  spotSpots.slice(0, maxSpots).forEach(([x, z]) => {
    const s = new THREE.SpotLight(0xffe2b8, 110, 16, 0.55, 0.7, 2);
    s.position.set(x, FY + H - 0.4, z); s.target.position.set(x, FY + 2.7, z);
    scene.add(s, s.target);
  });
  const westLights = maxSpots < 5 ? [[-4.6, -4.9]] : [[-4.6, -4.9], [-4.6, 6.5], [-4.4, 14]];   // fewer on phones
  for (const [x, z] of westLights) {   // soft warm glow over the waiting lounge
    const pl = new THREE.PointLight(0xffc98a, 55, 15, 2); pl.position.set(x, FY + 6.3, z); scene.add(pl);
  }
  const lounge = new THREE.PointLight(0xffc98a, 45, 14, 2);   // soft glow over the lounge
  lounge.position.set(CX, FY + 6.5, -11.5); scene.add(lounge);

  root.updateMatrixWorld(true);   // raycasts (collision) need correct positions right away

  return {
    pieces, liftMeshes,
    elevator: {   // everything main.js needs to run the lift
      car, doors, stops: [0.05, FY], cx: SCX, cz: SCZ, half: 1.7,
      arrival: [new THREE.Vector3(SCX, 0, SZ1 + 3.2), new THREE.Vector3(SCX, FY, SZ1 + 3.2)],   // where you step out, per level
    },
  };
}
