import { accent } from './type.mjs';
import { stopsFor } from './service.mjs';
import * as T from 'three';
import { boxZ, wheelPositions } from './pit-motion.mjs';

function asphalt(root) {
  let seed = 8342;
  const data = new Uint8Array(512 * 512 * 4);
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    data[i] = seed >>> 24;
  }
  const noise = new T.DataTexture(data, 512, 512, T.RGBAFormat);
  noise.wrapS = noise.wrapT = T.RepeatWrapping;
  noise.magFilter = T.LinearFilter;
  noise.minFilter = T.LinearMipmapLinearFilter;
  noise.generateMipmaps = true;
  noise.needsUpdate = true;
  const mat = new T.MeshStandardMaterial({ color: 0xffffff, metalness: 0.08, roughness: 0.57 });
  const day = { value: 0 };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uNoise: { value: noise }, uDay: day });
    sh.vertexShader =
      'varying vec2 road;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n road=vec2(position.x,-position.y);'
      );
    sh.fragmentShader =
      `
      varying vec2 road; uniform sampler2D uNoise; uniform float uDay;
      float line(float dist,float width){
        float fw=clamp(fwidth(dist)*.7,.002,.12);
        return 1.-smoothstep(width-fw,width+fw,abs(dist));
      }
    ` + sh.fragmentShader.replace('#include <color_fragment>', roadSurface);
  };
  mat.customProgramCacheKey = () => 'pit asphalt';
  const floor = new T.Mesh(new T.PlaneGeometry(500, 42), mat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  root.add(floor);
  return day;
}

const roadSurface = `
  float x=road.x, z=road.y;
  vec3 grit=texture2D(uNoise,road*.225).rgb;
  float grain=dot(grit-.5,vec3(.42,.33,.25));
  float wear=texture2D(uNoise,road*vec2(.0028,.082)).g-.5;
  float grout=texture2D(uNoise,road*.028).b-.5;
  float rubber=texture2D(uNoise,road*vec2(.0007,.32)).r-.5;
  float track=mix(.046,.077,uDay);
  vec3 base=track*mix(vec3(.58,.74,.99),vec3(.92,.96,1.),uDay);
  vec3 white=vec3(.68,.70,.74),yellow=vec3(.93,.62,.085),red=vec3(.81,.036,.018);
  float pad=z+6.95, box=mod(x+9.,18.)-9.;
  float pits=smoothstep(-111.,-85.,x)*(1.-smoothstep(49.,83.,x));
  float route=1.-smoothstep(41.,66.,x);
  float drift=.12*sin(.17*x);
  float groove=abs(abs(z-mix(1.5,2.11,route)+drift)-.83);
  float lower=abs(abs(z-mix(-1.5,-2.8,route)+drift)-.83);
  float lines=(1.-smoothstep(.04,.45,min(groove,lower)))*.18;
  base*=1.-lines+rubber*.16;
  base*=1.-.31*line(mod(z+1.15,3.7)-1.85,.007);
  if(z< -4.32 && pits>0.) {
    float glaze=.86+.14*cos(x*1.396);
    vec3 slab=vec3(.137,.16,.2)*glaze;
    slab*=1.-.4*line(mod(x+2.25,4.5)-2.25,.015);
    slab*=1.-.27*line(mod(z+1.,2.9)-1.45,.009);
    slab*=1.-.36*line(abs(pad)-.84,.18)*(1.-smoothstep(3.,6.,abs(box)));
    float drain=line(z+9.96,.11);
    slab=mix(slab,vec3(.046,.053,.069)*(.75+.34*sin(71.*x)),drain);
    slab*=1.-.5*line(z+10.91,.56);
    slab*=1.-.43*line(abs(pad)-1.86,.54)*line(abs(x)-1.7,1.46);
    float front=step(abs(box),3.14);
    if (x<42. && x> -77.) {
    slab=mix(slab,yellow,line(abs(pad)-1.35,.067)*front);
    slab=mix(slab,white,line(abs(box)-3.1,.07)*step(.65,abs(pad))*step(abs(pad),1.36));
    slab=mix(slab,yellow,line(box-1.636,.079)*step(abs(pad),1.54));
    slab=mix(slab,white,line(pad,.04)*step(abs(box),4.5));
    float target=line(abs(box)-1.7,.45)*line(abs(pad)-1.16,.045);
    slab=mix(slab,white,target);
    }
    base=mix(base,slab,pits);
  }
  // Striped tarmac on either side of the divider and a tapered exit line.
  float island=smoothstep(-95.,-72.,x)*(1.-smoothstep(48.,70.,x));
  float split=smoothstep(-97.,-94.,x)*(1.-smoothstep(76.,79.,x));
  float bound=.3-1.37*island;
  float hatched=step(bound,z)*step(z,.3)*island;
  float taper=mod(x+1.2*abs(z+.39),1.5)-.75;
  base=mix(base,white*.64,line(taper,.163)*hatched);
  base=mix(base,white,.95*line(z-.3,.069)*split);
  base=mix(base,white,.9*line(z-bound,.065)*split);
  base=mix(base,yellow,line(z+4.31,.076)*pits);
  base=mix(base,white,.74*line(z+4.52,.048)*pits);
  float end=max(1.-smoothstep(1.,18.,x+111.),smoothstep(65.,88.,x));
  float edge=mix(4.44,5.9,pits);
  float farEdge=4.47+.7*(1.-end);
  float shoulder=z>0.?z-edge:-z-farEdge;
  float outside=z>0.?1.:end;
  if(shoulder>0. && outside>0.) {
    float stripe=step(.5,fract(x/4.32));
    vec3 paint=mix(red,white,stripe)*(.8+.09*sin(shoulder*34.));
    paint=mix(paint,vec3(.023,.135,.145),smoothstep(.8,.88,shoulder));
    base=mix(base,paint,outside);
  }
  base=mix(base,white,line(shoulder,.079)*outside);
  // Radial pools from the stadium lighting plus long, worn rubber marks.
  float lum=.5+.5*cos(.285*x+.64*z);
  float gloss=pow(lum,5.)*(1.+.45*wear);
  base*=1.+.47*grain+.37*wear+.21*grout;
  base*=mix(.61+.48*lum,1.,uDay);
  base+=vec3(.011,.016,.027)*gloss*(1.-uDay)*(.63+.35*cos(4.2*z));
  base+=vec3(.04,.003,.001)*line(shoulder+.11,.3)*outside*(1.-uDay);
  diffuseColor.rgb=base;
`;

function lampGlow(parent) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d'),
    r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [i, v] of [
    [0, 0.87],
    [0.22, 0.38],
    [0.52, 0.11],
    [1, 0],
  ])
    r.addColorStop(i, 'rgba(255,255,255,' + v + ')');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  const tex = new T.CanvasTexture(c);
  const halo = (color, x, y, z, w, h) => {
    const material = new T.SpriteMaterial({
      map: tex,
      color,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    });
    const sprite = new T.Sprite(material);
    sprite.position.set(x, y, z);
    sprite.scale.set(w, h, 1);
    parent.add(sprite);
    return material;
  };
  const lamps = [-1, 0, 1].map((i) => halo(0xffffff, 2.68 + 0.3 * i, 1.72, -9.32, 0.93, 0.93));
  const strips = [-1, 1].map((i) => halo(0x95d4ff, i * 4.07, 1.55, -10.34, 1.56, 5.18));
  return (color, day) => {
    for (const m of lamps) m.color.copy(color).multiplyScalar(day ? 0.18 : 0.56);
    for (const m of strips) m.opacity = day ? 0.04 : 0.15;
  };
}

// Static infrastructure is batched by material. Timing lamps and the
// tyre-carrier rails are separate, since they move with service.
function structures(parent) {
  const matte = new T.MeshStandardMaterial({ roughness: 0.62, metalness: 0.27 }),
    glass = new T.MeshStandardMaterial({ roughness: 0.14, metalness: 0.71 }),
    light = new T.MeshBasicMaterial(),
    team = new T.MeshBasicMaterial(),
    lamp = new T.MeshBasicMaterial(),
    cube = new T.BoxGeometry(),
    cylinder = new T.CylinderGeometry(0.5, 0.5, 1, 24);
  const group = () => {
    const g = new T.Group();
    parent.add(g);
    return g;
  };
  const wall = group(),
    box = group(),
    near = group(),
    racks = group(),
    building = group(),
    arms = [group(), group()];
  const batches = [],
    transform = new T.Object3D();
  function add(g, mat, color, x, y, z, w, h, d, rx = 0, rz = 0, shape = cube) {
    let batch = batches.find((b) => b.g === g && b.mat === mat && b.shape === shape);
    if (!batch) {
      batch = { g, mat, shape, entries: [] };
      batches.push(batch);
    }
    transform.position.set(x, y, z);
    transform.rotation.set(rx, 0, rz);
    transform.scale.set(w, h, d);
    transform.updateMatrix();
    batch.entries.push([transform.matrix.clone(), new T.Color(color)]);
  }
  const dark = 0x131923,
    steel = 0x384151,
    grey = 0x7a8590,
    blue = 0xa7dcff,
    warm = 0xffdeb2;
  const bright = new T.Color(0xc9edff).multiplyScalar(3.7);
  const stripe = (g, x, y, z, w, h, d, c = bright) => add(g, light, c, x, y, z, w, h, d);
  const beam = (g, x, y, z, w, h, d, c = steel) => add(g, matte, c, x, y, z, w, h, d);

  // Recessed garages, lit service benches and the glazed level above.
  for (let j = -8; j <= 4; j++) {
    const x = j * 9,
      tint = j % 3 === 0 ? 0x7f8da7 : j % 3 === 1 ? 0xb8663e : 0x486081;
    beam(building, x, 1.78, -16, 9, 3.56, 0.5, dark);
    beam(building, x, 3.39, -13.8, 9, 0.32, 7, grey);
    beam(building, x, 3.47, -10.23, 9, 0.79, 0.28, dark);
    beam(building, x, 4.06, -10.94, 9, 0.44, 2.7, steel);
    add(building, glass, 0x24303e, x, 5.46, -11.18, 9, 2.36, 0.88);
    beam(building, x, 6.84, -11.4, 9, 0.44, 3.1, grey);
    beam(building, x + 4.34, 3.3, -10.73, 0.32, 6.6, 0.8, dark);
    for (let k = -3; k <= 3; k += 1.5) beam(building, x + k, 5.5, -10.69, 0.065, 2.47, 0.085);
    for (let k = 0; k < 4; k++)
      stripe(building, x, 4.43 + 0.48 * k, -10.71, 8.84, 0.025, 0.023, k === 3 ? warm : steel);
    stripe(building, x, 6.61, -9.91, 8.85, 0.069, 0.08, j % 2 ? warm : blue);
    stripe(building, x, 3.06, -10.04, 8.46, 0.055, 0.15);
    add(building, j === 0 ? team : light, j === 0 ? 0xffffff : tint, x, 3.59, -10.06, 8.8, 0.13, 0.045);
    beam(building, x, 1.46, -15.63, 8.65, 2.8, 0.08, steel);
    for (let k = -3; k <= 3; k++) {
      beam(building, x + k, 1.32, -15.52, 0.94, 2.5, 0.08, k % 3 === 0 ? grey : dark);
      stripe(building, x + k, 2.62, -15.4, 0.98, 0.055, 0.06, k === j ? warm : bright);
      stripe(building, x + k, 3.15, -12.5, 0.08, 0.085, 3.8);
      beam(building, x + k, 1.62, -15.42, 0.67, 0.36, 0.18, dark);
      stripe(building, x + k, 1.65, -15.308, 0.56, 0.21, 0.04, 0x355c76);
    }
    beam(building, x, 0.54, -14.63, 7.92, 1.08, 1.38, dark);
    beam(building, x, 1.12, -14.63, 8.04, 0.075, 1.53, grey);
    for (const side of [-1, 1]) {
      const u = x + 3.29 * side;
      beam(building, u, 0.72, -11.95, 1.67, 1.35, 1.15, dark);
      beam(building, u, 1.45, -11.95, 1.73, 0.09, 1.23, grey);
      for (let m = 0; m < 6; m++) beam(building, u, 0.21 + m * 0.195, -11.35, 1.52, 0.04, 0.064, grey);
      add(
        building,
        j === 0 ? team : light,
        j === 0 ? 0xffffff : tint,
        u,
        1.35,
        -11.33,
        1.49,
        0.078,
        0.03
      );
      stripe(building, x + side * 4.07, 1.49, -10.51, 0.056, 2.82, 0.07, bright);
      beam(building, x + side * 2.08, 0.67, -12.4, 0.09, 1.34, 0.75, steel);
      for (let k = 0; k < 3; k++)
        add(
          building,
          matte,
          0x1c2026,
          x + side * 2.08,
          0.21 + k * 0.39,
          -12.4,
          0.735,
          0.365,
          0.735,
          0,
          0,
          cylinder
        );
    }
  }
  // Concrete divider, steel cap and lamps at the pit exit.
  beam(wall, -13, 0.5, -0.31, 122, 1, 0.55, 0x8b9197);
  beam(wall, -13, 0.52, -0.018, 122, 0.81, 0.055, 0x182234);
  beam(wall, -13, 1.015, -0.31, 122, 0.075, 0.62, dark);
  stripe(wall, -13, 1.054, -0.27, 121.93, 0.021, 0.24, 0xa7b8c7);
  stripe(wall, -13, 0.135, 0.019, 121.92, 0.068, 0.015, 0xf15e39);
  for (let x = -73; x < 46; x += 3) {
    beam(wall, x, 0.56, -0.313, 0.052, 1.12, 0.68, steel);
    stripe(wall, x + 0.32, 0.98, 0.016, 0.32, 0.037, 0.027, 0xf8b530);
    if (x > 40 || x < -68)
      for (let i = 0; i < 4; i++)
        add(wall, light, 0xf6ab25, x + 0.5 + 0.66 * i, 0.51, 0.02, 0.32, 0.69, 0.04, 0, -0.41);
  }
  beam(wall, 46.8, 1.16, -0.26, 0.14, 0.27, 0.14, dark);
  beam(wall, 46.8, 1.33, -0.26, 0.67, 0.34, 0.41, dark);
  for (let i = 0; i < 2; i++)
    stripe(
      wall,
      46.62 + i * 0.35,
      1.33,
      -0.26,
      0.21,
      0.2,
      0.44,
      i === 0 ? new T.Color(0x42ff9f).multiplyScalar(3) : 0x521913
    );
  for (const side of [-1, 1]) {
    const g = side > 0 ? near : building;
    for (let x = -213; x < 220; x += 12) {
      const z = side * (side < 0 && x >= -90 && x <= 75 ? 17 : 7.75);
      beam(g, x, 0.64, z, 12, 1.28, 0.39, dark);
      beam(g, x, 1.31, z, 12, 0.079, 0.43, grey);
      for (const y of [1.49, 2.21, 3.07, 3.72]) beam(g, x, y, z + 0.26 * side, 12, 0.035, 0.032, steel);
      for (const dx of [-6, -2, 2]) beam(g, x + dx, 2.36, z + 0.26 * side, 0.071, 2.82, 0.07, grey);
      stripe(g, x, 0.17, z - 0.202 * side, 11.93, 0.071, 0.04, 0xf34833);
      stripe(g, x + 2.8, 0.84, z - 0.203 * side, 4.36, 0.062, 0.038, 0x8392a9);
      beam(g, x, 3, z + side * 6, 12, 6, 3, 0x1b2432);
      for (let i = 0; i < 5; i++) {
        const base = x - 4 + i * 2;
        beam(g, base, 3.82, z + side * 4.31, 1.89, 2.45, 0.41, dark);
        stripe(g, base, 3.12 + (i % 3) * 0.13, z + side * 4, 1.75, 0.1, 0.068, i % 2 ? blue : warm);
        stripe(g, base, 4.49, z + side * 4, 1.87, 0.067, 0.063, blue);
      }
      if ((x + 213) % 24 === 0) {
        beam(g, x, 5.65, z + side * 2, 0.22, 11.3, 0.22, steel);
        beam(g, x, 11.17, z + side * 2, 3.6, 0.82, 0.3, dark);
        for (let j = -2; j <= 2; j++)
          stripe(g, x + j * 0.69, 11.18, z + side * 1.78, 0.578, 0.57, 0.13, bright);
      }
    }
  }
  // A small stop/go light and four recessed tyre carriers beside the box.
  beam(box, 2.68, 0.84, -9.53, 0.095, 1.68, 0.095, grey);
  beam(box, 2.68, 1.72, -9.53, 1.03, 0.34, 0.24, dark);
  for (const i of [-1, 0, 1])
    add(box, lamp, 0xffffff, 2.68 + 0.3 * i, 1.72, -9.39, 0.198, 0.06, 0.198, Math.PI / 2, 0, cylinder);
  for (const side of [-1, 1])
    for (const x of [-1.798, 1.636]) {
      const z = boxZ + side * 1.88;
      const arm = arms[side === 1 ? 1 : 0];
      beam(arm, x, 0, -side * 0.5, 0.39, 0.044, 1, grey);
      beam(arm, x, 0.021, -side * 0.5, 0.29, 0.014, 0.99, dark);
      for (const dx of [-1, -0.5, 0, 0.5, 1]) {
        beam(racks, x + dx, 0.033, z, 0.034, 0.016, 0.48, grey);
      }
      beam(box, x, 0.015, z, 2.78, 0.03, 0.83, dark);
      beam(racks, x, 0.014, z, 2.69, 0.031, 0.63, steel);
      for (const b of [-1, 1]) {
        beam(racks, x, 0.049, z + b * 0.284, 2.69, 0.071, 0.065, grey);
        add(racks, team, 0xffffff, x, 0.061, z + b * 0.32, 2.61, 0.035, 0.018);
      }
      for (const dx of [-1.26, 1.26]) beam(racks, x + dx, 0.09, z, 0.11, 0.15, 0.65, dark);
    }
  const task = new T.PointLight(0xc2e5ff, 31, 8.5, 2);
  task.position.set(0.42, 3.18, -9.74);
  parent.add(task);
  const glow = lampGlow(box);
  for (const { g, mat, shape, entries } of batches) {
    const inst = new T.InstancedMesh(shape, mat, entries.length);
    for (let i = 0; i < entries.length; i++) {
      inst.setMatrixAt(i, entries[i][0]);
      inst.setColorAt(i, entries[i][1]);
    }
    inst.receiveShadow = mat === matte;
    inst.castShadow = g === box || g === racks || g === wall;
    g.add(inst);
  }
  return (st, s, lens) => {
    const i = st.cars[0].i;
    near.visible = lens.eye[2] < 7.2;
    wall.visible = !st.service || lens.eye[2] < -0.5;
    box.visible = racks.visible = !!st.service;
    racks.position.y = (st.service?.lift || 0) - 0.009;
    for (const [index, arm] of arms.entries()) {
      arm.visible = st.service?.arm > 0.001;
      if (!arm.visible) continue;
      arm.position.set(0, st.service.lift - 0.007, boxZ + (index ? 1 : -1) * 1.88);
      arm.scale.z = st.service.arm;
    }
    lamp.color.set(st.service?.go ? 0x16ff72 : 0xff1904).multiplyScalar(2.4);
    team.color.set(s.colors?.[i] || accent(s, i)).multiplyScalar(1.23);
    task.intensity = s.style === 'day' ? 8 : 31;
    glow(lamp.color, s.style === 'day');
  };
}

export function makePitLane(scene) {
  const root = new T.Group();
  scene.add(root);
  const day = asphalt(root),
    update = structures(root);
  return {
    root,
    update(st, s, lens) {
      update(st, s, lens);
      root.position.x = -st.scroll;
      day.value = s.style === 'day' ? 1 : 0;
    },
  };
}

// Geometry and paint are shared with the regular cars. Only the transform
// nodes are independent so a seek out of a wheel change cannot leak a pose.
export function makePitCars(scene, models) {
  const root = new T.Group(),
    bay = new T.Group();
  scene.add(root);
  root.add(bay);
  const stripe = new T.TorusGeometry(0.309, 0.011, 6, 64);
  const drum = new T.CylinderGeometry(1, 1, 1, 36);
  const alloy = new T.MeshStandardMaterial({ color: 0x6e7883, metalness: 0.72, roughness: 0.29 });
  const carbon = new T.MeshStandardMaterial({ color: 0x1f222a, metalness: 0.47, roughness: 0.31 });
  const brass = new T.MeshStandardMaterial({ color: 0xd49b57, metalness: 0.62, roughness: 0.29 });
  const compounds = {
    SOFT: 0xff3524,
    MEDIUM: 0xffcf15,
    HARD: 0xf6f6f3,
    INTERMEDIATE: 0x42d439,
    WET: 0x249eff,
  };
  const cars = {};
  for (const [key, model] of Object.entries(models)) {
    const body = model.root.clone(),
      wheels = model.wheels.map((w) => body.children[model.root.children.indexOf(w)]),
      shadow = body.children.find((n) => n.material?.transparent),
      mounted = new T.MeshStandardMaterial({ roughness: 0.48 }),
      parked = mounted.clone(),
      replacements = new T.Group();
    // Match the car paint's blur mask even when the wheel stripe is bright.
    for (const material of [mounted, parked])
      material.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          '#include <opaque_fragment>\n gl_FragColor.a=0.;'
        );
      };
    root.add(body);
    bay.add(replacements);
    const setup = wheels.map((w) => {
      const pivot = w.position.clone(),
        side = Math.sign(pivot.z);
      const hub = new T.Group();
      hub.position.copy(pivot);
      body.add(hub);
      for (const [r, depth, offset, mat] of [
        [0.176, 0.13, -0.142, carbon],
        [0.154, 0.034, -0.063, alloy],
        [0.109, 0.042, -0.028, carbon],
        [0.062, 0.093, 0.015, brass],
        [0.029, 0.029, 0.06, carbon],
      ]) {
        const disk = new T.Mesh(drum, mat);
        disk.rotation.x = Math.PI / 2;
        disk.position.z = offset * side;
        disk.scale.set(r, depth, r);
        hub.add(disk);
      }
      const spare = w.clone();
      const ring = new T.Mesh(stripe, mounted);
      ring.position.z = side * (pivot.x > 0 ? 0.173 : 0.2045);
      const line = ring.clone();
      line.material = parked;
      w.add(ring);
      spare.add(line);
      replacements.add(spare);
      return { w, spare, pivot, side, hub };
    });
    cars[key] = {
      root: body,
      wheels,
      replacements,
      update(c, service, stop) {
        const lift = service?.lift || 0;
        if (shadow) shadow.position.y = 0.012 - lift;

        const col = [stop?.before, stop?.after].map((comp) => compounds[comp] || 0xb9bec6);
        mounted.color.set(col[+c.fresh]);
        parked.color.set(col[+!c.fresh]);
        const positions = service && wheelPositions(service);
        replacements.visible = !!service;
        for (const { w, spare, pivot, side, hub } of setup) {
          w.position.copy(pivot);
          hub.visible = service?.off > 0.16;
          if (!service) continue;
          const on = positions[+c.fresh],
            off = positions[+!c.fresh];
          w.position.x += on.x;
          w.position.z += on.z * side;
          spare.position.set(pivot.x + off.x, pivot.y + 0.02 + lift, pivot.z + off.z * side);
        }
      },
    };
  }
  return {
    root,
    cars,
    update(st, s) {
      for (const car of Object.values(cars)) {
        car.root.visible = false;
        car.replacements.visible = false;
      }
      bay.visible = !!st.service;
      bay.position.set(-st.scroll, 0, boxZ);
      const stops = stopsFor(s);
      for (const c of st.cars) cars[s.skins[c.i]].update(c, st.service, stops[c.i]);
    },
  };
}
