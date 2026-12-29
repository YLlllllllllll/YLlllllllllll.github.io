/* High-Precision Procedural 3D Asset Factory (GPT-Ada Scene-Graph Craftsmanship)
   Multi-part PBR geometry for:
   - Sculpted Autonomous EV Coupe + 360° spinning LiDAR + Traffic Sedans/SUVs/Semi-Trucks + Gantries
   - ISS-grade Orbital Docking Station (Titanium modules, Kapton Gold MLI, Solar Wings, IDA Latches) + Crew Capsule
   - Hexagon NPU Core Drone + Armored Silicon Enemies + Multi-Plate Destructible Wave Boss */

import * as THREE from "./vendor/three/three.module.min.js";
import { RoundedBoxGeometry } from "./vendor/three/geometries/RoundedBoxGeometry.js";

/* ---------------------------------------------------------------------------
   Shared Volumetric Beam Material (Headlight Cones & RCS Ion Plumes)
   --------------------------------------------------------------------------- */
export function createVolumetricConeMat(colorHex, opacity = 0.24) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormalV = normalize(normalMatrix * normal);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      void main() {
        float edge = pow(abs(dot(normalize(vNormalV), normalize(vViewDir))), 1.45);
        float along = smoothstep(0.0, 0.22, vUv.y) * pow(1.0 - vUv.y, 1.45);
        float a = edge * along * uOpacity;
        gl_FragColor = vec4(uColor * 1.4, a);
      }
    `,
  });
}

/* ---------------------------------------------------------------------------
   Shared Material Palette Builder
   --------------------------------------------------------------------------- */
export function createMaterialLibrary(maps) {
  return {
    egoBody: new THREE.MeshPhysicalMaterial({
      color: 0x9fb0c8,
      metalness: 0.86,
      roughness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.07,
      normalMap: maps.titanium.normalMap,
      normalScale: new THREE.Vector2(0.08, 0.08),
    }),
    carbon: new THREE.MeshPhysicalMaterial({
      map: maps.carbon.map,
      normalMap: maps.carbon.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      metalness: 0.25,
      roughness: 0.34,
      clearcoat: 0.8,
      clearcoatRoughness: 0.14,
    }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0x091322,
      metalness: 0.15,
      roughness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      reflectivity: 1.0,
    }),
    tire: new THREE.MeshStandardMaterial({
      color: 0x161920,
      metalness: 0.05,
      roughness: 0.88,
    }),
    alloy: new THREE.MeshStandardMaterial({
      color: 0x9aa9be,
      metalness: 0.92,
      roughness: 0.2,
    }),
    titanium: new THREE.MeshStandardMaterial({
      map: maps.titanium.map,
      roughnessMap: maps.titanium.roughnessMap,
      normalMap: maps.titanium.normalMap,
      normalScale: new THREE.Vector2(0.65, 0.65),
      metalness: 0.84,
      roughness: 0.52,
    }),
    titaniumDark: new THREE.MeshStandardMaterial({
      color: 0x455264,
      map: maps.titanium.map,
      roughnessMap: maps.titanium.roughnessMap,
      normalMap: maps.titanium.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      metalness: 0.88,
      roughness: 0.46,
    }),
    goldFoil: maps.goldFoil
      ? new THREE.MeshStandardMaterial({
          map: maps.goldFoil.map,
          normalMap: maps.goldFoil.normalMap,
          normalScale: new THREE.Vector2(1.15, 1.15),
          metalness: 0.95,
          roughness: 0.24,
        })
      : null,
    solar: maps.solar
      ? new THREE.MeshPhysicalMaterial({
          map: maps.solar.map,
          normalMap: maps.solar.normalMap,
          normalScale: new THREE.Vector2(0.4, 0.4),
          metalness: 0.45,
          roughness: 0.16,
          clearcoat: 0.9,
          clearcoatRoughness: 0.08,
        })
      : null,
    whiteThermal: new THREE.MeshStandardMaterial({
      color: 0xd8e0eb,
      metalness: 0.18,
      roughness: 0.42,
      normalMap: maps.titanium.normalMap,
      normalScale: new THREE.Vector2(0.25, 0.25),
    }),
    copper: new THREE.MeshStandardMaterial({
      color: 0xd98a4c,
      metalness: 0.92,
      roughness: 0.26,
    }),
    goldTrim: new THREE.MeshStandardMaterial({
      color: 0xf0c14b,
      metalness: 0.92,
      roughness: 0.22,
    }),
    cyanHDR: new THREE.MeshStandardMaterial({
      color: 0x9cf7e9,
      emissive: 0x5ae8d4,
      emissiveIntensity: 1.85,
      roughness: 0.2,
      metalness: 0.1,
    }),
    goldHDR: new THREE.MeshStandardMaterial({
      color: 0xffe49e,
      emissive: 0xeeb038,
      emissiveIntensity: 2.0,
      roughness: 0.2,
      metalness: 0.1,
    }),
    headlightHDR: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xe6f2ff,
      emissiveIntensity: 2.6,
      roughness: 0.1,
    }),
    taillightHDR: new THREE.MeshStandardMaterial({
      color: 0xff463a,
      emissive: 0xff2820,
      emissiveIntensity: 2.2,
      roughness: 0.15,
    }),
    crimsonHDR: new THREE.MeshStandardMaterial({
      color: 0xff6b59,
      emissive: 0xff3b2d,
      emissiveIntensity: 2.1,
      roughness: 0.2,
    }),
    greenHDR: new THREE.MeshStandardMaterial({
      color: 0x9effc8,
      emissive: 0x45f298,
      emissiveIntensity: 1.9,
      roughness: 0.2,
    }),
    concrete: new THREE.MeshStandardMaterial({
      color: 0x353c48,
      metalness: 0.08,
      roughness: 0.86,
      normalMap: maps.titanium.normalMap,
      normalScale: new THREE.Vector2(0.2, 0.2),
    }),
  };
}

function makeWheel(radius, width, mats) {
  const g = new THREE.Group();
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 24), mats.tire);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  g.add(tire);

  const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.66, radius * 0.66, width * 1.03, 18), mats.alloy);
  rim.rotation.z = Math.PI / 2;
  g.add(rim);

  // 5 alloy spokes
  for (let s = 0; s < 5; s++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(width * 1.05, radius * 1.15, radius * 0.14), mats.titaniumDark);
    spoke.rotation.x = (s / 5) * Math.PI;
    g.add(spoke);
  }
  // Brake caliper accent
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.22, radius * 0.22, width * 1.08, 12), mats.goldTrim);
  cap.rotation.z = Math.PI / 2;
  g.add(cap);
  return g;
}

/* ===========================================================================
   1. SCULPTED FASTBACK AUTONOMOUS EV SUPERCAR (Extruded Aerodynamic Profile)
   =========================================================================== */
export function buildAutonomousCoupe(mats) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // Sculpted aerodynamic side-profile wedge extruded with chamfered bevels!
  const carShape = new THREE.Shape();
  carShape.moveTo(-2.32, 0.34);     // low front nose tip
  carShape.lineTo(-2.22, 0.56);     // front bumper brow
  carShape.quadraticCurveTo(-1.55, 0.72, -0.95, 0.78); // low sculpted hood
  carShape.lineTo(-0.35, 1.14);     // aggressively raked windshield
  carShape.quadraticCurveTo(0.25, 1.24, 0.92, 1.12);   // fastback roof crown
  carShape.lineTo(1.92, 0.84);      // sleek sloping rear deck
  carShape.lineTo(2.26, 0.80);      // Kammback rear lip
  carShape.lineTo(2.28, 0.44);      // vertical rear diffuser face
  carShape.lineTo(1.85, 0.30);      // rear undertray
  carShape.lineTo(-1.92, 0.30);     // flat floorpan
  carShape.closePath();

  const extrudeGeo = new THREE.ExtrudeGeometry(carShape, {
    depth: 1.54,
    bevelEnabled: true,
    bevelSegments: 5,
    steps: 1,
    bevelSize: 0.18,
    bevelThickness: 0.22,
  });
  // Map shape X (front -2.3 -> rear +2.3) onto Z axis, center width on X
  extrudeGeo.translate(0, 0, -0.77);
  extrudeGeo.rotateY(-Math.PI / 2);
  const mainBody = new THREE.Mesh(extrudeGeo, mats.egoBody);
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  body.add(mainBody);

  // Muscular flared widebody fender haunches (front + rear)
  for (const sx of [-0.94, 0.94]) {
    const archF = new THREE.Mesh(new RoundedBoxGeometry(0.26, 0.42, 1.22, 4, 0.12), mats.egoBody);
    archF.position.set(sx, 0.56, -1.32);
    body.add(archF);
    const archR = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.50, 1.38, 4, 0.14), mats.egoBody);
    archR.position.set(sx, 0.62, 1.28);
    body.add(archR);
    // Side intake scallop accent
    const intake = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.24, 0.95, 2, 0.04), mats.carbon);
    intake.position.set(sx * 1.02, 0.54, 0.32);
    body.add(intake);
  }

  // Wrap-around smoked sapphire cockpit canopy (windshield + fastback glass)
  const canopyShape = new THREE.Shape();
  canopyShape.moveTo(-0.92, 0.78);
  canopyShape.lineTo(-0.32, 1.15);
  canopyShape.quadraticCurveTo(0.25, 1.24, 0.94, 1.11);
  canopyShape.lineTo(1.72, 0.85);
  canopyShape.lineTo(-0.92, 0.76);
  const canopyGeo = new THREE.ExtrudeGeometry(canopyShape, {
    depth: 1.32,
    bevelEnabled: true,
    bevelSegments: 4,
    bevelSize: 0.06,
    bevelThickness: 0.12,
  });
  canopyGeo.translate(0, 0, -0.66);
  canopyGeo.rotateY(-Math.PI / 2);
  const cabin = new THREE.Mesh(canopyGeo, mats.glass);
  cabin.position.y = 0.02;
  body.add(cabin);

  // Recessed black rear louver panel (outside extrude bevel z≈2.46)
  const louver = new THREE.Mesh(new RoundedBoxGeometry(1.78, 0.34, 0.1, 2, 0.03), mats.carbon);
  louver.position.set(0, 0.64, 2.44);
  body.add(louver);

  // Carbon-fiber front aero splitter + side skirts + rear diffuser + swan-neck GT wing
  const splitter = new THREE.Mesh(new RoundedBoxGeometry(2.14, 0.07, 0.56, 2, 0.025), mats.carbon);
  splitter.position.set(0, 0.25, -2.22);
  body.add(splitter);

  for (const sx of [-1.02, 1.02]) {
    const skirt = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.12, 2.45, 2, 0.03), mats.carbon);
    skirt.position.set(sx, 0.27, 0);
    body.add(skirt);
  }

  const diffuser = new THREE.Mesh(new RoundedBoxGeometry(1.94, 0.22, 0.36, 2, 0.04), mats.carbon);
  diffuser.position.set(0, 0.32, 2.26);
  body.add(diffuser);
  for (let fin = -2; fin <= 2; fin++) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.21, 0.38), mats.carbon);
    f.position.set(fin * 0.34, 0.32, 2.34);
    body.add(f);
  }

  // Swan-neck active aero carbon rear wing with endplates
  const wing = new THREE.Mesh(new RoundedBoxGeometry(2.04, 0.055, 0.32, 2, 0.02), mats.carbon);
  wing.position.set(0, 1.02, 2.12);
  wing.rotation.x = 0.09;
  wing.castShadow = true;
  body.add(wing);
  for (const sx of [-1.02, 1.02]) {
    const endplate = new THREE.Mesh(new RoundedBoxGeometry(0.04, 0.22, 0.42, 2, 0.01), mats.carbon);
    endplate.position.set(sx, 1.0, 2.12);
    body.add(endplate);
  }
  for (const sx of [-0.52, 0.52]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.16), mats.titaniumDark);
    strut.position.set(sx, 0.90, 2.08);
    body.add(strut);
  }

  // Sculpted side mirrors
  for (const sx of [-1.06, 1.06]) {
    const mir = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.09, 0.22, 2, 0.035), mats.carbon);
    mir.position.set(sx, 0.88, -0.56);
    body.add(mir);
  }

  // Razor-thin full-width crimson LED taillight blade cleanly proud of rear fascia
  const tailMat = mats.taillightHDR.clone();
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.056, 0.06), tailMat);
  tailBar.position.set(0, 0.72, 2.50);
  body.add(tailBar);

  // Subtle cyan autonomous status line
  const autoStrip = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.026, 0.05), mats.cyanHDR);
  autoStrip.position.set(0, 0.56, 2.50);
  body.add(autoStrip);

  // Twin Xenon HDR headlights + subtle Volumetric light cones
  const coneMat = createVolumetricConeMat(0xd4ecff, 0.14);
  for (const sx of [-0.68, 0.68]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.065, 0.08), mats.headlightHDR);
    hl.position.set(sx, 0.54, -2.42);
    body.add(hl);

    const coneGeo = new THREE.ConeGeometry(1.85, 13.0, 24, 1, true);
    coneGeo.translate(0, -6.5, 0);
    coneGeo.rotateX(Math.PI / 2 - 0.05);
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.set(sx, 0.52, -2.4);
    body.add(cone);
  }

  // Low-profile Roof-mounted 360° Spinning Hesai-style LiDAR Pod
  const lidarGroup = new THREE.Group();
  lidarGroup.position.set(0, 1.24, -0.15);
  const lidarBase = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 0.09, 20), mats.carbon);
  lidarGroup.add(lidarBase);
  const lidarRotor = new THREE.Group();
  const lidarPuck = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.11, 24), mats.glass);
  lidarPuck.position.y = 0.09;
  lidarRotor.add(lidarPuck);
  const lidarRing = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.011, 8, 28), mats.cyanHDR);
  lidarRing.rotation.x = Math.PI / 2;
  lidarRing.position.y = 0.09;
  lidarRotor.add(lidarRing);
  const lidarCap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.03, 20), mats.titanium);
  lidarCap.position.y = 0.155;
  lidarRotor.add(lidarCap);
  lidarGroup.add(lidarRotor);
  body.add(lidarGroup);

  // 4 Rotating Wide Alloy Wheels
  const wheels = [];
  const wheelCoords = [
    [-0.98, 0.36, -1.32], [0.98, 0.36, -1.32],
    [-1.02, 0.38, 1.28], [1.02, 0.38, 1.28],
  ];
  for (const [wx, wy, wz] of wheelCoords) {
    const w = makeWheel(wy, 0.3, mats);
    w.position.set(wx, wy, wz);
    root.add(w);
    wheels.push(w);
  }

  // Controlled headlight ground spill + soft low rear asphalt bounce
  const roadLight = new THREE.PointLight(0xeef6ff, 6.5, 19, 1.6);
  roadLight.position.set(0, 1.15, -7.8);
  body.add(roadLight);

  const rearGlow = new THREE.PointLight(0xff382c, 1.5, 5.5, 2.0);
  rearGlow.position.set(0, 0.38, 3.6);
  body.add(rearGlow);

  return { root, body, wheels, lidarRotor, tailMat, autoStrip };
}

/* ===========================================================================
   2. TRAFFIC VEHICLES (Sedan / SUV / Articulated Freight Semi) + 3D BEV Cage
   =========================================================================== */
export function buildTrafficVehicle(kind, mats) {
  const root = new THREE.Group();
  const hull = new THREE.Group();
  root.add(hull);

  const paintPalette = [0x2a3548, 0x3b2c35, 0x1f3640, 0x454e5d, 0x262b34, 0x5c362e];
  const bodyPaint = new THREE.MeshPhysicalMaterial({
    color: paintPalette[Math.floor(Math.random() * paintPalette.length)],
    metalness: 0.72,
    roughness: 0.26,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
  });

  let boxW = 2.05, boxH = 1.48, boxL = 4.6;

  if (kind === "semi") {
    boxW = 2.55; boxH = 3.55; boxL = 9.4;
    // Ribbed brushed-aluminum freight trailer
    const trailer = new THREE.Mesh(new RoundedBoxGeometry(2.48, 2.75, 6.9, 3, 0.08), mats.titanium);
    trailer.position.set(0, 2.08, 1.15);
    trailer.castShadow = true;
    trailer.receiveShadow = true;
    hull.add(trailer);

    // Tractor cab
    const cab = new THREE.Mesh(new RoundedBoxGeometry(2.35, 2.1, 2.25, 3, 0.14), bodyPaint);
    cab.position.set(0, 1.55, -3.55);
    cab.castShadow = true;
    hull.add(cab);
    const wind = new THREE.Mesh(new RoundedBoxGeometry(2.1, 0.72, 0.14, 2, 0.04), mats.glass);
    wind.position.set(0, 2.05, -4.64);
    hull.add(wind);

    // Chrome vertical exhaust stacks
    for (const sx of [-1.22, 1.22]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 10), mats.alloy);
      pipe.position.set(sx, 2.2, -2.55);
      hull.add(pipe);
    }

    // Rear bumper + crimson tail lamps + top amber clearance markers
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.22, 0.18), mats.titaniumDark);
    bumper.position.set(0, 0.56, 4.6);
    hull.add(bumper);
    for (const sx of [-0.95, 0.95]) {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.08), mats.taillightHDR);
      tl.position.set(sx, 0.84, 4.63);
      hull.add(tl);
    }
    for (let m = -2; m <= 2; m++) {
      const mk = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.08), mats.taillightHDR);
      mk.position.set(m * 0.48, 3.35, 4.63);
      hull.add(mk);
    }
    for (const wz of [-3.9, -2.4, 2.4, 3.6]) {
      for (const sx of [-1.18, 1.18]) {
        const w = makeWheel(0.46, 0.32, mats);
        w.position.set(sx, 0.46, wz);
        hull.add(w);
      }
    }
  } else if (kind === "suv") {
    boxW = 2.15; boxH = 1.78; boxL = 4.95;
    const lower = new THREE.Mesh(new RoundedBoxGeometry(2.08, 0.72, 4.82, 4, 0.14), bodyPaint);
    lower.position.set(0, 0.68, 0);
    lower.castShadow = true;
    hull.add(lower);
    const upper = new THREE.Mesh(new RoundedBoxGeometry(1.86, 0.66, 3.05, 4, 0.14), mats.glass);
    upper.position.set(0, 1.32, 0.22);
    upper.castShadow = true;
    hull.add(upper);
    const roof = new THREE.Mesh(new RoundedBoxGeometry(1.76, 0.1, 2.75, 2, 0.04), bodyPaint);
    roof.position.set(0, 1.66, 0.24);
    hull.add(roof);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.11, 0.08), mats.taillightHDR);
    tail.position.set(0, 0.88, 2.43);
    hull.add(tail);
    for (const sx of [-0.72, 0.72]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.08), mats.headlightHDR);
      hl.position.set(sx, 0.76, -2.43);
      hull.add(hl);
    }
    for (const [wx, wz] of [[-1.02, -1.45], [1.02, -1.45], [-1.02, 1.45], [1.02, 1.45]]) {
      const w = makeWheel(0.4, 0.28, mats);
      w.position.set(wx, 0.4, wz);
      hull.add(w);
    }
  } else {
    // Sleek sedan
    const lower = new THREE.Mesh(new RoundedBoxGeometry(1.94, 0.56, 4.46, 4, 0.15), bodyPaint);
    lower.position.set(0, 0.58, 0);
    lower.castShadow = true;
    hull.add(lower);
    const upper = new THREE.Mesh(new RoundedBoxGeometry(1.58, 0.5, 2.25, 4, 0.16), mats.glass);
    upper.position.set(0, 1.02, 0.15);
    hull.add(upper);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.09, 0.08), mats.taillightHDR);
    tail.position.set(0, 0.72, 2.24);
    hull.add(tail);
    for (const sx of [-0.66, 0.66]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.09, 0.08), mats.headlightHDR);
      hl.position.set(sx, 0.62, -2.24);
      hull.add(hl);
    }
    for (const [wx, wz] of [[-0.95, -1.32], [0.95, -1.32], [-0.95, 1.32], [0.95, 1.32]]) {
      const w = makeWheel(0.36, 0.25, mats);
      w.position.set(wx, 0.36, wz);
      hull.add(w);
    }
  }

  // 3D Sparse-4D Perception Bounding-Box Wireframe (shifts in 62ms Lag Mode!)
  const cageGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(boxW + 0.22, boxH + 0.16, boxL + 0.25));
  const cageMat = new THREE.LineBasicMaterial({ color: 0x7ce6d4, transparent: true, opacity: 0.62 });
  const cage = new THREE.LineSegments(cageGeo, cageMat);
  cage.position.set(0, boxH * 0.5 + 0.08, 0);
  root.add(cage);

  return { root, hull, cage, cageMat, halfLen: boxL * 0.5, halfWid: boxW * 0.5 };
}

/* ===========================================================================
   3. HIGHWAY OVERHEAD GANTRY & STREETLIGHTS
   =========================================================================== */
export function buildHighwayGantry(mats) {
  const g = new THREE.Group();
  const span = 15.8;
  const h = 7.4;

  // Dual steel truss towers
  for (const sx of [-span * 0.5, span * 0.5]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, h, 10), mats.titaniumDark);
    post.position.set(sx, h * 0.5, 0);
    g.add(post);

    // Streetlight overhang lamp
    const arm = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 0.14), mats.titaniumDark);
    arm.position.set(sx - Math.sign(sx) * 1.2, h - 0.6, 0);
    g.add(arm);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.08, 0.26), mats.goldHDR);
    bulb.position.set(sx - Math.sign(sx) * 2.1, h - 0.68, 0);
    g.add(bulb);
  }

  // Overhead horizontal truss beams
  for (const by of [h - 0.3, h - 1.1]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(span + 0.6, 0.18, 0.28), mats.titaniumDark);
    beam.position.set(0, by, 0);
    g.add(beam);
  }

  // Illuminated overhead telemetry board
  const signFrame = new THREE.Mesh(new RoundedBoxGeometry(6.8, 1.35, 0.24, 2, 0.04), mats.carbon);
  signFrame.position.set(0, h - 0.68, 0.22);
  g.add(signFrame);

  const ledTop = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.09, 0.05), mats.cyanHDR);
  ledTop.position.set(0, h - 0.28, 0.36);
  g.add(ledTop);
  const ledBot = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.07, 0.05), mats.goldHDR);
  ledBot.position.set(0, h - 0.98, 0.36);
  g.add(ledBot);

  return g;
}

/* ===========================================================================
   4. HIGH-PRECISION ORBITAL DOCKING STATION (ISS / Gateway Grade)
   =========================================================================== */
export function buildDockingStation(mats) {
  const station = new THREE.Group();

  // Main Harmony pressurized titanium habitation cylinder
  const hab = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 5.4, 32), mats.titanium);
  hab.rotation.x = Math.PI / 2;
  hab.position.z = -2.2;
  hab.castShadow = true;
  hab.receiveShadow = true;
  station.add(hab);

  // Structural stiffening ribs along cylinder
  for (let i = 0; i < 6; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(1.8, 0.065, 12, 36), mats.titaniumDark);
    rib.position.z = -4.5 + i * 0.92;
    station.add(rib);
  }

  // Crinkled Gold Kapton MLI Aft Service Module
  const aft = new THREE.Mesh(new THREE.CylinderGeometry(1.92, 1.68, 2.4, 24), mats.goldFoil);
  aft.rotation.x = Math.PI / 2;
  aft.position.z = -6.0;
  aft.castShadow = true;
  station.add(aft);

  // Side pressurized lab nodes with titanium structural ribs, gold Kapton MLI rings & portholes
  for (const sx of [-3.0, 3.0]) {
    const node = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 2.8, 28), mats.titanium);
    node.rotation.z = Math.PI / 2;
    node.position.set(sx, 0, -2.5);
    node.castShadow = true;
    node.receiveShadow = true;
    station.add(node);
    // Gold MLI collar & structural stiffening rings
    const mliRing = new THREE.Mesh(new THREE.CylinderGeometry(1.19, 1.19, 0.65, 24), mats.goldFoil);
    mliRing.rotation.z = Math.PI / 2;
    mliRing.position.set(sx - Math.sign(sx) * 0.65, 0, -2.5);
    station.add(mliRing);
    for (const rx of [-0.95, 0, 0.95]) {
      const nRib = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.045, 10, 28), mats.titaniumDark);
      nRib.rotation.y = Math.PI / 2;
      nRib.position.set(sx + rx, 0, -2.5);
      station.add(nRib);
    }
    // Recessed cupola porthole windows facing camera
    for (const wx of [-0.28, 0.28]) {
      const portRim = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.03, 8, 18), mats.titaniumDark);
      portRim.position.set(sx + wx, 0.18, -1.34);
      station.add(portRim);
      const portGlass = new THREE.Mesh(new THREE.CircleGeometry(0.14, 16), mats.glass);
      portGlass.position.set(sx + wx, 0.18, -1.35);
      station.add(portGlass);
    }
    const cap = new THREE.Mesh(new THREE.SphereGeometry(1.14, 20, 14), mats.titaniumDark);
    cap.scale.set(0.45, 1, 1);
    cap.position.set(sx + Math.sign(sx) * 1.4, 0, -2.5);
    station.add(cap);
  }

  // Integrated Truss Backbone + 4 Huge Articulated Photovoltaic Solar Wings
  const truss = new THREE.Mesh(new THREE.BoxGeometry(19.5, 0.36, 0.36), mats.titaniumDark);
  truss.position.set(0, 0, -4.2);
  station.add(truss);

  const solarWings = [];
  for (const sx of [-6.8, -9.4, 6.8, 9.4]) {
    const wingPivot = new THREE.Group();
    wingPivot.position.set(sx, 0, -4.2);
    for (const sy of [-3.4, 3.4]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(2.05, 5.8, 0.06), mats.solar);
      panel.position.y = sy;
      panel.castShadow = true;
      panel.receiveShadow = true;
      wingPivot.add(panel);
      // Aluminum perimeter frame
      const mast = new THREE.Mesh(new THREE.BoxGeometry(0.12, 6.0, 0.1), mats.titanium);
      mast.position.y = sy;
      wingPivot.add(mast);
    }
    wingPivot.rotation.x = 0.32;
    station.add(wingPivot);
    solarWings.push(wingPivot);
  }

  // Thermal rejection radiator arrays (crisp matte white)
  for (const sx of [-4.2, 4.2]) {
    const rad = new THREE.Mesh(new THREE.BoxGeometry(1.3, 3.2, 0.05), mats.whiteThermal);
    rad.position.set(sx, -2.1, -4.4);
    rad.rotation.y = 0.25 * Math.sign(sx);
    station.add(rad);
  }

  // Forward Pressurized Mating Adapter (PMA) Cone + IDA Docking Ring (at Z = +2.1)
  const pma = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.62, 1.55, 32), mats.titaniumDark);
  pma.rotation.x = Math.PI / 2;
  pma.position.z = 1.15;
  station.add(pma);

  // Outer IDA docking collar with 12 radial capture petals
  const collar = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.14, 16, 40), mats.titanium);
  collar.position.z = 2.02;
  station.add(collar);

  const ringGlowMat = mats.cyanHDR.clone();
  const guideRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.032, 10, 40), ringGlowMat);
  guideRing.position.z = 2.12;
  station.add(guideRing);

  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    const petal = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.26, 0.22, 2, 0.03), mats.titaniumDark);
    petal.position.set(Math.cos(ang) * 1.12, Math.sin(ang) * 1.12, 2.12);
    petal.rotation.z = ang;
    station.add(petal);
  }

  // SpaceX Crew Dragon-style 3D Optical Alignment Target Cross inside the port!
  const recess = new THREE.Mesh(new THREE.CircleGeometry(0.92, 32), mats.carbon);
  recess.position.z = 1.98;
  station.add(recess);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.035, 0.03), mats.greenHDR);
  crossH.position.z = 2.05;
  station.add(crossH);
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1.1, 0.03), mats.greenHDR);
  crossV.position.z = 2.05;
  station.add(crossV);
  // 3D depth standoff pin (lets player visually judge lateral parallax!)
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 10), mats.goldHDR);
  pin.rotation.x = Math.PI / 2;
  pin.position.z = 2.3;
  station.add(pin);

  // Rotating High-Gain Comms Dish + Aviation Strobes
  const dishPivot = new THREE.Group();
  dishPivot.position.set(0, 2.1, -1.6);
  const dishPts = [new THREE.Vector2(0, 0), new THREE.Vector2(0.45, 0.08), new THREE.Vector2(0.82, 0.34)];
  const dish = new THREE.Mesh(new THREE.LatheGeometry(dishPts, 24), mats.whiteThermal);
  dish.rotation.x = Math.PI / 3;
  dishPivot.add(dish);
  station.add(dishPivot);

  const strobeL = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), mats.crimsonHDR);
  strobeL.position.set(-10.4, 0, -4.2);
  station.add(strobeL);
  const strobeR = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), mats.greenHDR);
  strobeR.position.set(10.4, 0, -4.2);
  station.add(strobeR);

  return { station, solarWings, dishPivot, ringGlowMat, strobeL, strobeR };
}

/* ===========================================================================
   5. PLAYABLE CREW SPACECRAFT CAPSULE (with 8 Volumetric Draco RCS Jets)
   =========================================================================== */
export function buildCrewCapsule(mats) {
  const craft = new THREE.Group();

  // Aerodynamic Crew Dragon lathe profile
  const pts = [
    new THREE.Vector2(0.01, 1.55),
    new THREE.Vector2(0.52, 1.48),
    new THREE.Vector2(0.76, 1.05),
    new THREE.Vector2(1.12, 0.25),
    new THREE.Vector2(1.24, -0.55),
    new THREE.Vector2(1.18, -0.82),
    new THREE.Vector2(0.01, -0.82),
  ];
  const hullGeo = new THREE.LatheGeometry(pts, 36);
  hullGeo.rotateX(-Math.PI / 2); // nose toward -Z (facing station)
  const hull = new THREE.Mesh(hullGeo, mats.whiteThermal);
  hull.castShadow = true;
  hull.receiveShadow = true;
  craft.add(hull);

  // Dark carbon thermal heatshield ring + service trunk
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.24, 1.05, 32), mats.carbon);
  trunk.rotation.x = Math.PI / 2;
  trunk.position.z = 1.32;
  craft.add(trunk);

  // Solar cells mounted on upper trunk half
  const trunkSolar = new THREE.Mesh(new THREE.CylinderGeometry(1.255, 1.265, 0.85, 24, 1, true, -Math.PI * 0.4, Math.PI * 0.8), mats.solar);
  trunkSolar.rotation.x = Math.PI / 2;
  trunkSolar.position.z = 1.32;
  craft.add(trunkSolar);

  // Forward titanium docking nose ring
  const noseCollar = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.06, 12, 28), mats.titanium);
  noseCollar.position.z = -1.52;
  craft.add(noseCollar);

  // Recessed Crew Windows
  for (const sx of [-0.62, 0, 0.62]) {
    const win = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.18, 0.08, 2, 0.03), mats.glass);
    win.position.set(sx, 0.56 - Math.abs(sx) * 0.18, -0.52);
    win.rotation.x = -0.42;
    win.rotation.y = sx * 0.55;
    craft.add(win);
  }

  // Aft titanium heatshield bulkhead, main gimballed engine bell & glowing telemetry ring
  const aftPlate = new THREE.Mesh(new THREE.CylinderGeometry(1.14, 1.2, 0.14, 28), mats.titanium);
  aftPlate.rotation.x = Math.PI / 2;
  aftPlate.position.z = 1.84;
  craft.add(aftPlate);
  const aftRim = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.055, 10, 32), mats.goldFoil);
  aftRim.position.z = 1.85;
  craft.add(aftRim);
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.44, 0.52, 20, 1, true), mats.titaniumDark);
  bell.rotation.x = Math.PI / 2;
  bell.position.z = 2.08;
  craft.add(bell);
  const aftNav = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.025, 8, 28), mats.cyanHDR);
  aftNav.position.z = 1.92;
  craft.add(aftNav);

  // Rear stabilizer fins
  for (let f = 0; f < 4; f++) {
    const ang = (f / 4) * Math.PI * 2 + Math.PI / 4;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.9), mats.titaniumDark);
    fin.position.set(Math.cos(ang) * 1.32, Math.sin(ang) * 1.32, 1.35);
    fin.rotation.z = ang + Math.PI / 2;
    craft.add(fin);
  }

  // Volumetric Draco RCS Cold-Gas Plumes keyed by direction
  const plumeMat = createVolumetricConeMat(0x88f4ff, 0.72);
  const makePlume = (pos, dir) => {
    const g = new THREE.Group();
    g.position.copy(pos);
    const coneGeo = new THREE.ConeGeometry(0.24, 1.55, 14, 1, true);
    coneGeo.translate(0, 0.78, 0);
    const mesh = new THREE.Mesh(coneGeo, plumeMat);
    g.add(mesh);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    g.quaternion.copy(q);
    g.visible = false;
    craft.add(g);
    return g;
  };

  const plumes = {
    fwd: [
      makePlume(new THREE.Vector3(-0.92, 0.55, 0.8), new THREE.Vector3(0, 0, 1)),
      makePlume(new THREE.Vector3(0.92, 0.55, 0.8), new THREE.Vector3(0, 0, 1)),
      makePlume(new THREE.Vector3(-0.92, -0.55, 0.8), new THREE.Vector3(0, 0, 1)),
      makePlume(new THREE.Vector3(0.92, -0.55, 0.8), new THREE.Vector3(0, 0, 1)),
    ],
    back: [
      makePlume(new THREE.Vector3(-0.78, 0.45, -0.65), new THREE.Vector3(0, 0, -1)),
      makePlume(new THREE.Vector3(0.78, 0.45, -0.65), new THREE.Vector3(0, 0, -1)),
    ],
    left: [makePlume(new THREE.Vector3(1.15, 0, 0.1), new THREE.Vector3(1, 0, 0))],
    right: [makePlume(new THREE.Vector3(-1.15, 0, 0.1), new THREE.Vector3(-1, 0, 0))],
    up: [makePlume(new THREE.Vector3(0, -1.12, 0.1), new THREE.Vector3(0, -1, 0))],
    down: [makePlume(new THREE.Vector3(0, 1.12, 0.1), new THREE.Vector3(0, 1, 0))],
  };

  const rcsLight = new THREE.PointLight(0x7ce6d4, 0, 6.5, 2);
  rcsLight.position.set(0, 0, 1.6);
  craft.add(rcsLight);

  return { craft, plumes, rcsLight };
}

/* ===========================================================================
   6. GOTHIC-ARCANE ROGUELIKE HERO, MONSTER BESTIARY & CATHEDRAL ARENA PROPS
      (Vampire Survivors × Hades × Brotato Aesthetic)
   =========================================================================== */
export function buildNpuDrone(mats) {
  const root = new THREE.Group();

  // Layered dark-obsidian & brushed-titanium armored core hull
  const lowerHull = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.08, 0.28, 6), mats.titaniumDark);
  lowerHull.castShadow = true;
  lowerHull.receiveShadow = true;
  root.add(lowerHull);

  const upperArmor = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.92, 0.26, 6), mats.titanium);
  upperArmor.position.y = 0.24;
  upperArmor.castShadow = true;
  root.add(upperArmor);

  // Antique gold crown collar + 4 swept energy-valkyrie mantle fins
  const goldCollar = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.075, 10, 6), mats.goldTrim);
  goldCollar.rotation.x = Math.PI / 2;
  goldCollar.position.y = 0.08;
  root.add(goldCollar);

  for (const [fx, fz, rotY] of [[-0.95, 0.45, -0.45], [0.95, 0.45, 0.45], [-0.72, 0.85, -0.8], [0.72, 0.85, 0.8]]) {
    const fin = new THREE.Mesh(new RoundedBoxGeometry(0.55, 0.1, 0.88, 2, 0.03), mats.carbon);
    fin.position.set(fx, 0.14, fz);
    fin.rotation.y = rotY;
    fin.castShadow = true;
    root.add(fin);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.57, 0.035, 0.16), mats.goldTrim);
    trim.position.set(fx, 0.19, fz + 0.3);
    trim.rotation.y = rotY;
    root.add(trim);
  }

  // Spinning golden astrolabe gyroscope & radiant arcane eye core
  const gyroA = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.055, 10, 28), mats.goldTrim);
  gyroA.position.y = 0.48;
  root.add(gyroA);

  const subtleCyan = mats.cyanHDR.clone();
  subtleCyan.emissiveIntensity = 1.25;
  const gyroB = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.04, 10, 24), subtleCyan);
  gyroB.position.y = 0.48;
  root.add(gyroB);

  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 1), subtleCyan);
  core.position.y = 0.48;
  root.add(core);

  // Hover ground rune-aura ring under hero
  const hoverRing = new THREE.Mesh(
    new THREE.RingGeometry(1.12, 1.26, 32),
    new THREE.MeshBasicMaterial({ color: 0x6ecfc2, transparent: true, opacity: 0.42, side: THREE.DoubleSide })
  );
  hoverRing.rotation.x = -Math.PI / 2;
  hoverRing.position.y = -0.62;
  root.add(hoverRing);

  // Orbiting 3D Weapon Hardpoint Ring (Brotato-style visible equipped weapons!)
  const weaponRing = new THREE.Group();
  weaponRing.position.y = 0.25;
  root.add(weaponRing);

  const glow = new THREE.PointLight(0x88e6d8, 4.5, 11.5, 1.7);
  glow.position.y = 1.15;
  root.add(glow);

  return { root, gyroA, gyroB, core, weaponRing };
}

export function buildWeaponPodModel(weaponId, tier, mats) {
  const pod = new THREE.Group();
  const accent = tier >= 4 ? mats.goldHDR : tier >= 3 ? mats.crimsonHDR : mats.cyanHDR;

  if (weaponId === "flamer") {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.46, 8), mats.copper);
    tank.rotation.x = Math.PI / 2;
    pod.add(tank);
    const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.34, 8), mats.goldHDR);
    nozzle.rotation.x = -Math.PI / 2;
    nozzle.position.z = -0.34;
    pod.add(nozzle);
  } else if (weaponId === "boomerang") {
    const disc = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.055, 8, 16), accent);
    disc.rotation.x = Math.PI / 2;
    pod.add(disc);
  } else if (weaponId === "laser" || weaponId === "chain") {
    const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.15, 0.65, 8), mats.titaniumDark);
    coil.rotation.x = Math.PI / 2;
    pod.add(coil);
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.17, 0), accent);
    crystal.position.z = -0.38;
    pod.add(crystal);
  } else if (weaponId === "missile" || weaponId === "vortex" || weaponId === "nova") {
    const launcher = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.24, 0.52, 2, 0.04), mats.titaniumDark);
    pod.add(launcher);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), accent);
    cap.position.z = -0.28;
    pod.add(cap);
  } else {
    // Railgun / Scattergun / Turret / Orbit pod
    const body = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.16, 0.56, 2, 0.03), mats.titanium);
    pod.add(body);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.5, 8), accent);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.z = -0.36;
    pod.add(barrel);
  }
  return pod;
}

export function buildSiliconEnemy(kind, mats) {
  const g = new THREE.Group();
  let spinPart = null;
  let wingL = null;
  let wingR = null;

  if (kind === "boss") {
    // Abyssal Dread Warden — multi-tier gothic citadel with 4 destructible shield monoliths!
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.22, 1), mats.crimsonHDR);
    core.position.y = 0.6;
    g.add(core);

    const spire = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 2.55, 1.35, 8), mats.titaniumDark);
    spire.castShadow = true;
    g.add(spire);

    const crown = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.15, 10, 8), mats.goldFoil);
    crown.rotation.x = Math.PI / 2;
    crown.position.y = 0.95;
    g.add(crown);

    // 4 towering obsidian crown horns
    for (let h = 0; h < 4; h++) {
      const a = (h / 4) * Math.PI * 2 + Math.PI / 4;
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.45, 6), mats.carbon);
      horn.position.set(Math.cos(a) * 1.6, 1.4, Math.sin(a) * 1.6);
      horn.rotation.z = -Math.cos(a) * 0.25;
      horn.rotation.x = Math.sin(a) * 0.25;
      g.add(horn);
    }

    const armorPlates = [];
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2;
      const plate = new THREE.Mesh(new RoundedBoxGeometry(1.65, 1.25, 0.34, 2, 0.06), mats.titanium);
      plate.position.set(Math.cos(ang) * 2.45, 0.45, Math.sin(ang) * 2.45);
      plate.rotation.y = -ang + Math.PI / 2;
      plate.castShadow = true;
      g.add(plate);
      const rune = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.12, 0.38), mats.goldHDR);
      plate.add(rune);
      armorPlates.push(plate);
    }
    const bossLight = new THREE.PointLight(0xff4232, 16, 16, 1.6);
    bossLight.position.y = 1.6;
    g.add(bossLight);
    return { root: g, spinPart: crown, armorPlates, core, wingL: null, wingR: null };
  }

  if (kind === "heavy") {
    // Obsidian Dread Golem — hulking armored sentinel with broad pauldrons & glowing molten heart
    const torso = new THREE.Mesh(new RoundedBoxGeometry(1.15, 1.15, 0.95, 2, 0.12), mats.titaniumDark);
    torso.position.y = 0.22;
    torso.castShadow = true;
    g.add(torso);
    const chestCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), mats.goldHDR);
    chestCore.position.set(0, 0.3, 0.44);
    g.add(chestCore);
    for (const sx of [-0.74, 0.74]) {
      const pauldron = new THREE.Mesh(new RoundedBoxGeometry(0.48, 0.56, 0.76, 2, 0.08), mats.carbon);
      pauldron.position.set(sx, 0.56, 0);
      pauldron.castShadow = true;
      g.add(pauldron);
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.45, 6), mats.goldTrim);
      spike.position.set(sx * 1.08, 0.95, 0);
      g.add(spike);
    }
    const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 0.42, 6), mats.titanium);
    helm.position.y = 0.98;
    g.add(helm);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.06, 8, 6), mats.goldTrim);
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.05;
    g.add(band);
    spinPart = band;
  } else if (kind === "sniper") {
    // Void Arcane Cultist — floating hooded monolith + orbiting occult sigil rings + golden eye
    const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.56, 1.48, 6), mats.carbon);
    cloak.position.y = 0.25;
    cloak.castShadow = true;
    g.add(cloak);
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), mats.titaniumDark);
    hood.position.y = 0.95;
    g.add(hood);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), mats.goldHDR);
    eye.position.set(0, 0.95, 0.26);
    g.add(eye);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.055, 8, 20), mats.crimsonHDR);
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 0.72;
    g.add(halo);
    spinPart = halo;
  } else if (kind === "charger") {
    // Crimson Hellhound Ravager — hunched dark beast hull with twin blazing curved horns
    const hull = new THREE.Mesh(new RoundedBoxGeometry(1.05, 0.68, 1.48, 2, 0.12), mats.carbon);
    hull.castShadow = true;
    g.add(hull);
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 1.15), mats.crimsonHDR);
    ridge.position.y = 0.38;
    g.add(ridge);
    for (const sx of [-0.46, 0.46]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.92, 7), mats.goldHDR);
      horn.rotation.x = Math.PI / 2.2;
      horn.position.set(sx, 0.16, 0.96);
      g.add(horn);
    }
  } else if (kind === "splitter") {
    // Abyssal Crystal Slime — pulsing cyan gem surrounded by 4 faceted orbiting crystal shards
    const cluster = new THREE.Group();
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 0), mats.cyanHDR);
    cluster.add(core);
    for (let k = 0; k < 4; k++) {
      const ang = (k / 4) * Math.PI * 2;
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), mats.titanium);
      shard.scale.set(0.85, 1.4, 0.85);
      shard.position.set(Math.cos(ang) * 0.62, 0.08, Math.sin(ang) * 0.62);
      shard.castShadow = true;
      cluster.add(shard);
    }
    g.add(cluster);
    spinPart = cluster;
  } else if (kind === "mini") {
    // Fast Soul Wisp Shard
    const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), mats.cyanHDR);
    shard.scale.set(0.95, 1.25, 0.95);
    g.add(shard);
    spinPart = shard;
  } else {
    // Nightwing Wraith-Bat (Classic Vampire Survivors Swarm Enemy with Flapping Wings!)
    const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), mats.carbon);
    body.scale.set(0.95, 0.72, 1.28);
    body.castShadow = true;
    g.add(body);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), mats.crimsonHDR);
    eye.position.set(0, 0.12, 0.34);
    g.add(eye);

    const wingGeo = new THREE.BoxGeometry(0.76, 0.05, 0.44);
    wingL = new THREE.Group();
    wingL.position.set(-0.3, 0.08, 0);
    const wlMesh = new THREE.Mesh(wingGeo, mats.titaniumDark);
    wlMesh.position.x = -0.34;
    const wlEdge = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.04, 0.08), mats.crimsonHDR);
    wlEdge.position.set(-0.34, 0, -0.2);
    wingL.add(wlMesh, wlEdge);
    g.add(wingL);

    wingR = new THREE.Group();
    wingR.position.set(0.3, 0.08, 0);
    const wrMesh = new THREE.Mesh(wingGeo, mats.titaniumDark);
    wrMesh.position.x = 0.34;
    const wrEdge = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.04, 0.08), mats.crimsonHDR);
    wrEdge.position.set(0.34, 0, -0.2);
    wingR.add(wrMesh, wrEdge);
    g.add(wingR);
  }
  return { root: g, spinPart, armorPlates: [], wingL, wingR };
}

/* Carved Gothic-Tech Cathedral Column with Flickering Animated Torch Brazier */
export function buildGothicPillar(mats, withBrazier = true) {
  const g = new THREE.Group();
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.82, 0.75, 8), mats.titaniumDark);
  plinth.position.y = 0.38;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  g.add(plinth);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 1.24, 4.4, 8), mats.carbon);
  shaft.position.y = 2.85;
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  g.add(shaft);

  for (const ry of [0.95, 2.75, 4.75]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.085, 8, 8), mats.goldTrim);
    band.rotation.x = Math.PI / 2;
    band.position.y = ry;
    g.add(band);
  }

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.52, 1.16, 0.62, 8), mats.titaniumDark);
  cap.position.y = 5.25;
  cap.castShadow = true;
  g.add(cap);

  let flameOuter = null;
  let flameInner = null;
  if (withBrazier) {
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.45, 0.42, 8), mats.copper);
    bowl.position.y = 5.72;
    g.add(bowl);

    const flameMat = new THREE.MeshBasicMaterial({ color: 0xff8b38, transparent: true, opacity: 0.88 });
    flameOuter = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.45, 7), flameMat);
    flameOuter.position.y = 6.45;
    g.add(flameOuter);

    const coreMat = new THREE.MeshBasicMaterial({ color: 0xfff0b2 });
    flameInner = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.92, 6), coreMat);
    flameInner.position.y = 6.25;
    g.add(flameInner);
  }
  return { root: g, flameOuter, flameInner };
}

/* Interactive Runic Map Shrine (Stand inside ring for 2.2s to claim Overdrive Buff!) */
export function buildMapShrine(kind, mats) {
  const palette = {
    frenzy: 0xff8b44,
    midas: 0xe8c266,
    frost: 0x6ecfc2,
    aegis: 0x69d89f,
  };
  const col = palette[kind] || 0x6ecfc2;
  const g = new THREE.Group();

  const dais = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 2.05, 0.45, 8), mats.titaniumDark);
  dais.position.y = 0.22;
  dais.receiveShadow = true;
  g.add(dais);

  const obeliskMat = new THREE.MeshStandardMaterial({
    color: col,
    emissive: col,
    emissiveIntensity: 1.4,
    roughness: 0.25,
    metalness: 0.35,
  });
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), obeliskMat);
  crystal.scale.set(0.85, 1.75, 0.85);
  crystal.position.y = 2.05;
  g.add(crystal);

  const ringMat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
  const zoneRing = new THREE.Mesh(new THREE.RingGeometry(4.2, 4.5, 40), ringMat);
  zoneRing.rotation.x = -Math.PI / 2;
  zoneRing.position.y = 0.08;
  g.add(zoneRing);

  const progMat = new THREE.MeshBasicMaterial({ color: 0xfff4c8, transparent: true, opacity: 0.25, side: THREE.DoubleSide });
  const progDisc = new THREE.Mesh(new THREE.CircleGeometry(4.2, 36), progMat);
  progDisc.rotation.x = -Math.PI / 2;
  progDisc.position.y = 0.06;
  progDisc.scale.setScalar(0.01);
  g.add(progDisc);

  return { root: g, crystal, obeliskMat, zoneRing, ringMat, progDisc, progMat, color: col };
}

/* Destructible Vampire Survivors Gothic Candelabra / Brazier Stand */
export function buildBrazierProp(mats) {
  const g = new THREE.Group();
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.46, 1.25, 6), mats.titaniumDark);
  stand.position.y = 0.62;
  stand.castShadow = true;
  g.add(stand);

  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.22, 0.32, 6), mats.goldTrim);
  bowl.position.y = 1.32;
  g.add(bowl);

  const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), mats.goldHDR);
  flame.scale.set(0.85, 1.35, 0.85);
  flame.position.y = 1.72;
  g.add(flame);

  return { root: g, cap: flame };
}

/* Ornate Vampire Survivors Reliquary Treasure Chest with Vertical Golden Beacon */
export function buildTreasureChest(mats) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new RoundedBoxGeometry(0.95, 0.55, 0.66, 2, 0.06), mats.copper);
  base.position.y = 0.28;
  base.castShadow = true;
  g.add(base);

  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.96, 10, 1, false, 0, Math.PI), mats.goldFoil);
  lid.rotation.z = Math.PI / 2;
  lid.position.y = 0.55;
  g.add(lid);

  const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.7), mats.goldHDR);
  clasp.position.y = 0.48;
  g.add(clasp);

  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.55, 7.5, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xf2c95e, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false })
  );
  beacon.position.y = 3.85;
  g.add(beacon);

  return g;
}
