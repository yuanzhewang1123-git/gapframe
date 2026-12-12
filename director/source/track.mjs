import * as T from 'three';
import { arc } from './motion.mjs';
function rng(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
const lit = (c, br = 1) =>
  new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(br), side: T.DoubleSide });
export function environment(renderer, day) {
  const w = 768,
    h = 384,
    b = new Float32Array(w * h * 4);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const u = i / w,
        v = j / h;
      let lum = day ? (v > 0.51 ? 1.0 + v * 0.44 : 0.092) : v > 0.5 ? 0.095 : 0.019;
      const strip = (x, y, sx, sy, a) => {
        let dx = Math.abs(u - x);
        return a * Math.exp(-Math.pow(Math.min(dx, 1 - dx) / sx, 10) - Math.pow((v - y) / sy, 8));
      };
      lum +=
        strip(0.27, 0.717, 0.18, 0.029, 4.9) +
        strip(0.78, 0.638, 0.113, 0.018, 5.9) +
        strip(0.244, 0.548, 0.176, 0.007, 3.7) +
        strip(0.72, 0.554, 0.19, 0.005, 7) +
        strip(0.55, 0.802, 0.17, 0.026, 4.1) +
        strip(0.488, 0.528, 0.073, 0.032, 3.2) +
        strip(0.035, 0.55, 0.066, 0.1, 3.2);
      const r = strip(0.23, 0.478, 0.25, 0.017, 1.23),
        g = strip(0.71, 0.526, 0.115, 0.015, 1.04),
        idx = 4 * (j * w + i);
      b[idx] = lum * (day ? 1.06 : 0.96) + r;
      b[idx + 1] = lum + g * 0.74;
      b[idx + 2] = lum * (day ? 0.99 : 1.15) + g;
      b[idx + 3] = 1;
    }
  const tex = new T.DataTexture(b, w, h, T.RGBAFormat, T.FloatType);
  tex.mapping = T.EquirectangularReflectionMapping;
  tex.needsUpdate = true;
  const gen = new T.PMREMGenerator(renderer),
    rt = gen.fromEquirectangular(tex);
  gen.dispose();
  tex.dispose();
  return rt.texture;
}
function grit() {
  const rand = rng(98),
    size = 512,
    arr = new Uint8Array(size * size * 4);
  for (let j = 0; j < arr.length; j += 4) {
    arr[j] = 255 * rand();
    arr[j + 1] = 255 * rand();
    arr[j + 2] = 255 * rand();
    arr[j + 3] = 255;
  }
  let t = new T.DataTexture(arr, size, size, T.RGBAFormat);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.needsUpdate = true;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.magFilter = T.LinearFilter;
  t.generateMipmaps = true;
  return t;
}
function trackGround(scene, R, day) {
  const road = new T.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.63,
    metalness: 0.075,
    side: T.DoubleSide,
  });
  let uniforms = {
    uGrit: { value: grit() },
    uOffset: { value: 0 },
    uMark: { value: 0 },
    uDay: { value: day ? 1 : 0 },
    uBlur: { value: 0 },
    uStart: { value: 0 },
  };
  road.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader =
      'varying vec2 roadway;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n roadway=uv;');
    sh.fragmentShader =
      'varying vec2 roadway;\nuniform sampler2D uGrit;uniform float uDay,uOffset,uMark,uStart,uBlur;\nfloat lineMark(float x,float r){float fw=clamp(fwidth(x),.003,.11);return 1.-smoothstep(r-fw,r+fw,abs(x));}\n' +
      sh.fragmentShader.replace('#include <color_fragment>', roadShader);
  };
  road.customProgramCacheKey = () => 'GF track';
  const a = R ? 61 : 121,
    N = R ? 176 : 4;
  const gp = [],
    uv = [],
    idx = [];
  for (let i = 0; i <= N; i++) {
    const d = -a + (2 * a * i) / N;
    for (let z of [-19, 19]) {
      const [x, y] = arc(d, z, R);
      gp.push(x, 0, y);
      uv.push(d, z);
    }
    if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
  }
  const geom = new T.BufferGeometry();
  geom.setAttribute('position', new T.Float32BufferAttribute(gp, 3));
  geom.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geom.setIndex(idx);
  geom.computeVertexNormals();
  const plane = new T.Mesh(geom, road);
  plane.receiveShadow = true;
  scene.add(plane);
  return uniforms;
}
const roadShader =
  '#include <color_fragment>\n' +
  [
    'float rx=roadway.x+uOffset;float rz=roadway.y;float az=abs(rz);',
    'vec2 ruv=vec2(rx,rz);vec3 noiseA=texture2D(uGrit,ruv*.19).rgb;',
    'float dust=texture2D(uGrit,ruv*.044).b-.5;',
    'float stain=texture2D(uGrit,ruv*vec2(.0012,.13)).r-.5;',
    'float ca=mix(.038,.108,uDay)+.016*dust+.015*stain;',
    'ca+=(noiseA.r+noiseA.g+noiseA.b-1.5)*.016*(1.-uBlur*.83);',
    'ca+=.012*(texture2D(uGrit,vec2(rx*.009,rz*.139)).g-.5);',
    'vec3 ash=vec3(ca)*mix(vec3(.53,.64,.82),vec3(.98,.975,1.),uDay);',
    'float stripe1=abs(abs(rz+.06*sin(rx*.25))-1.63);',
    'float skid=lineMark(stripe1-.84,.175)+lineMark(stripe1-.8,.38);ash*=1.-skid*.08;',
    'ash*=1.-lineMark(fract((rz+.8)/2.9)-.5,.0015)*.31;',
    'vec3 white=vec3(.70,.69,.675)*(1.+.22*dust+.18*stain);',
    'vec3 red=vec3(.84,.041,.018);',
    'if(az>5.63)ash=mix(vec3(.055,.12,.139),vec3(.024,.223,.165),uDay)*(1.+dust*.19);',
    'if(az>6.93)ash=vec3(.055,.06,.075)*(1.+dust*.24);',
    'if(az>5.77&&az<6.66){ash=mix(red,white,step(.5,fract(rx/3.9)))*(.81+.105*sin(28.*az));}',
    'ash=mix(ash,white,lineMark(az-5.58,.078));',
    'float spotX=mod(rx+step(0.,rz)*4.+2.,12.)-2.;float wall=abs(az-3.38);',
    'float boxMark=max(lineMark(spotX,.032)*step(wall,1.25),lineMark(wall-1.25,.032)*step(-1.42,spotX)*step(spotX,0.));',
    'if(uStart<.5)ash=mix(ash,white*.53,boxMark*.24*(1.-uBlur*.58));',
    'if(uStart>.5){float gx=mod(rx-2.75+6.,9.)-6.;float w=abs(az-1.62);ash=mix(ash,white,max(lineMark(gx,.048)*step(w,1.2),lineMark(w-1.2,.05)*step(-4.9,gx)*step(gx,0.)));}',
    'if(uMark>.5){if(abs(rx+.15)<.15&&az<5.64)ash=mix(white,vec3(.009),mod(floor(rz/.15)+floor(rx/.15),2.));',
    'if(az<5.58){ash=mix(ash,white,lineMark(rx,.042));ash=mix(ash,white,lineMark(rx+.30,.032));}}',
    'if(uDay<.5){float d=cos(rx*.243+.6);ash*=.61+.30*d;ash+=vec3(.021,.028,.044)*pow(max(0.,d),6.)*(.48+.4*sin(rz*1.75));ash+=vec3(.09,.008,.003)*pow(az/6.,4.)*max(.07,.5-.5*d);}',
    'diffuseColor.rgb=ash;',
  ].join('\n');
function banner(day) {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 112;
  const g = c.getContext('2d');
  g.fillStyle = day ? '#343a38' : '#111625';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = day ? '#dd3022' : '#f54f37';
  g.fillRect(0, 101, 2048, 8);
  for (let i = 0; i < 1; i++) {
    const x = i * 512 + 56;
    g.fillStyle = '#ff573c';
    for (let n = 0; n < 3; n++) {
      g.save();
      g.translate(x + 17 * n, 30);
      g.transform(1, 0, -0.3, 1, 0, 0);
      g.fillRect(0, 0, 12, 47 - n * 11);
      g.restore();
    }
    g.fillStyle = '#b7bdc8';
    g.font = '800 48px Helvetica Neue,Arial';
    g.fillText('G A P F R A M E', x + 69, 69);
  }
  g.fillStyle = day ? '#434949' : '#222838';
  for (let i = 0; i < 27; i++) {
    let x = 710 + i * 37;
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x + 22, 0);
    g.lineTo(x - 16, 110);
    g.lineTo(x - 38, 110);
    g.fill();
  }
  g.fillStyle = day ? '#bc3d28' : '#f7472b';
  g.fillRect(1730, 13, 140, 12);
  g.fillRect(1880, 13, 57, 12);
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 8;
  t.colorSpace = T.SRGBColorSpace;
  return t;
}
function ribbon(parent, r, z, low, high, material, depth = 0.36) {
  const pos = [],
    uv = [],
    idx = [],
    n = r ? 174 : 6,
    span = r ? 59 : 118;
  for (let i = 0; i <= n; i++) {
    const s = span * ((2 * i) / n - 1),
      [x, zz] = arc(s, z, r);
    pos.push(x, low, zz, x, high, zz);
    uv.push(s / depth, 0, s / depth, 1);
    if (i < n) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  }
  const geom = new T.BufferGeometry();
  geom.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geom.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geom.setIndex(idx);
  geom.computeVertexNormals();
  parent.add(new T.Mesh(geom, material));
}
function perimeter(shell, R, day) {
  let parent,
    sides = [];
  const sets = [],
    rand = rng(37);
  const add = (z, y, size, mat, off = 0, step = 24, heightJitter = 0) => {
    const n = R ? 4 : Math.ceil(125 / step);
    const im = new T.InstancedMesh(new T.BoxGeometry(...size), mat, 2 * n + 1);
    const noise = Array.from({ length: 2 * n + 1 }, () => rand() * heightJitter);
    im.frustumCulled = false;
    parent.add(im);
    sets.push({ im, z, y, off, step, n, noise });
  };
  const mat = (c) =>
    new T.MeshStandardMaterial({ color: c, roughness: 0.61, metalness: 0.3, side: T.DoubleSide });
  const steel = mat(day ? 0x323744 : 0x191d28),
    metal = mat(0x939aa4),
    lower = mat(day ? 0x38404c : 0x141823),
    glass = mat(day ? 0x2a3441 : 0x0e1322);
  const boards = banner(day),
    second = boards.clone();
  second.repeat.x = -1;
  second.needsUpdate = true;
  const warm = lit(day ? 0xe0e1d6 : 0xfff0ce, day ? 1 : 1.9),
    stripe = lit(0xff2e13, 1.15),
    cool = lit(0xd8f1ff, day ? 1 : 2.2);
  for (let dir of [-1, 1]) {
    parent = new T.Group();
    shell.add(parent);
    sides.push(parent);
    ribbon(
      parent,
      R,
      dir * 7.82,
      0,
      1.17,
      new T.MeshBasicMaterial({ map: dir > 0 ? second : boards, side: T.DoubleSide, toneMapped: false }),
      26
    );
    ribbon(parent, R, dir * 7.85, 1.17, 1.28, metal);
    ribbon(parent, R, dir * 8.4, 2.83, 2.87, steel);
    ribbon(parent, R, dir * 8.4, 3.41, 3.45, steel);
    ribbon(parent, R, dir * 13.35, 0, 4.42, lower);
    ribbon(parent, R, dir * 13.31, 1.9, 3.83, glass);
    ribbon(parent, R, dir * 13.14, 2.57, 2.63, warm);
    ribbon(parent, R, dir * 13.03, 3.01, 3.06, day ? metal : cool);
    ribbon(parent, R, dir * 13.02, 3.09, 3.15, day ? metal : cool);
    ribbon(parent, R, dir * 13.06, 2.0, 2.05, steel);
    ribbon(parent, R, dir * 13.22, 3.38, 3.41, cool);
    ribbon(parent, R, dir * 13.17, 4.21, 4.31, dir < 0 ? stripe : cool);
    ribbon(parent, R, dir * 13, 4.32, 4.79, steel);
    ribbon(parent, R, dir * 14.3, 4.8, 7.56, glass);
    ribbon(parent, R, dir * 14.15, 6.89, 6.96, warm);
    ribbon(parent, R, dir * 13.46, 7.55, 7.9, steel);
    add(dir * 8.37, 2.23, [0.066, 2.62, 0.094], steel, 0, 4);
    add(dir * 12.8, 3.1, [0.37, 5.4, 0.44], steel, 0, 6);
    add(dir * 12.8, 5.08, [8.8, 0.11, 0.28], day ? metal : warm, 2, 12);
    add(dir * 12.94, 5.43, [5, 0.26, 0.24], day ? metal : cool, 2, 10);
    add(dir * 12.81, 2.89, [3, 0.92, 0.38], lower, 2, 8);
    add(dir * 12.84, 4.24, [0.36, 0.65, 0.38], steel, 0, 5);
    add(dir * 12.86, 2, [3.6, 0.17, 0.39], stripe, 2, 12);
    add(dir * 12.8, 5.48, [0.065, 3.1, 0.06], lower, 0, 2);
    add(dir * 10.05, 5.4, [0.19, 10.86, 0.22], steel, 0, 24);
    add(dir * 10, 10.7, [3.45, 0.83, 0.21], lower, 0, 24);
    for (let j = -2; j <= 2; j++) add(dir * 9.71, 10.7, [0.53, 0.49, 0.075], cool, 0.657 * j, 24);
    add(dir * 27, 5, [12, 14, 4], steel, 0, 16, 5.5);
  }
  const ob = new T.Object3D();
  return (offset, eyeZ) => {
    sides[0].visible = eyeZ > -6.85;
    sides[1].visible = eyeZ < 6.85;
    boards.offset.x = offset / 26;
    second.offset.x = -offset / 26;
    for (const { im, z, y, off, step, n, noise } of sets) {
      for (let i = 0; i < 2 * n + 1; i++) {
        const s = (i - n) * step - (offset % step) + off,
          [x, zz] = arc(s, z, R);
        ob.position.set(x, y + noise[i], zz);
        ob.rotation.y = R ? -s / R : 0;
        ob.updateMatrix();
        im.setMatrixAt(i, ob.matrix);
      }
      im.instanceMatrix.needsUpdate = true;
    }
  };
}
export function makeTrack(scene, R, day) {
  const root = new T.Group();
  scene.add(root);
  const u = trackGround(root, R, day),
    slide = perimeter(root, R, day);
  return {
    root,
    update(st, s, lens) {
      u.uOffset.value = st.scroll;
      u.uMark.value = +(s.kind === 'finish');
      u.uBlur.value = s.kind === 'finish' ? 0.05 : s.kind === 'start' && st.scroll < 1 ? 0 : 0.74;
      u.uStart.value = +(s.kind === 'start');
      slide(st.scroll, lens.eye[2]);
    },
  };
}
