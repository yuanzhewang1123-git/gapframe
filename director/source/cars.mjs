import * as T from 'three';
import SF from './models/sf26.car.gz';
import W from './models/w17.car.gz';
import MC from './models/mcl40.car.gz';
import Neutral from './models/neutral.car.gz';
const files = { sf26: SF, w17: W, mcl40: MC, neutral0: Neutral, neutral1: Neutral };
const palette = {
  'Livery / editable': [0x387db9, 0.27, 0.26],
  'Livery / secondary': [0x143c67, 0.48, 0.28],
  'Glazed carbon': [0x23242b, 0.42, 0.24],
  Titanium: [0x808894, 0.8, 0.21],
  Cavity: [0x050607, 0.08, 0.64],
  'Satin carbon': [0x171921, 0.41, 0.37],
  Rosso: [0xd30908, 0.32, 0.26],
  Pearl: [0xe2e3e1, 0.54, 0.2],
  Signal: [0xff3108, 0.2, 0.18],
  'Scuderia / collar': [0xf4f3ef, 0.23, 0.22],
  'Satin aluminium': [0x434957, 0.68, 0.29],
  Visor: [0x152637, 0.8, 0.095],
  'White graphics': [0xfffef8, 0.165, 0.26],
  'Visor tint': [0x8ab1cd, 0.58, 0.14],
  'Embossed rubber': [0x2a2a2e, 0.025, 0.46],
  'Soft slick': [0x1c1c20, 0.035, 0.52],
  Yellow: [0xffd315, 0.15, 0.28],
  'Gloss black': [0x101017, 0.25, 0.19],
  Turquoise: [0x03d6b9, 0.22, 0.19],
  'Blue enamel': [0x1269ba, 0.21, 0.22],
  'Brackley / cockpit': [0xe8e8e5, 0.47, 0.22],
  'Brushed silver': [0xe4e5e4, 0.46, 0.22],
  Anthracite: [0x22242b, 0.42, 0.29],
  Papaya: [0xff7200, 0.2, 0.29],
  'Woking / slash': [0x24252b, 0.28, 0.24],
  'Woking / undercut': [0xff7400, 0.23, 0.26],
};
const cut = {
  'Scuderia / collar':
    'float a=min(xx-(-1.535+zz*1.29+(1.-yy)*.882),.957-zz*.427-xx);float r=min(a,min(yy-.49,.391-zz));if(r<0.||(r>.026&&r<.041)) diffuseColor.rgb=vec3(.73,.005,.004);',
  'Brackley / cockpit': 'if(xx<.42)diffuseColor.rgb=vec3(.007,.008,.011);',
  'Woking / slash': 'if(xx+.96*yy<-.504)diffuseColor.rgb=vec3(1.,.20,.001);',
  'Woking / undercut': 'if(yy<.313-xx*.064)diffuseColor.rgb=vec3(.015,.016,.022);',
};
function paint(name) {
  let [color, metalness, roughness] = palette[name] || [0x191b1f, 0.2, 0.34];
  const m = new T.MeshStandardMaterial({
    color,
    metalness,
    roughness,
    side: T.DoubleSide,
    envMapIntensity: 1.12,
  });
  if (name === 'Signal') {
    m.emissive.set(0xee3004);
    m.emissiveIntensity = 1.32;
  }
  {
    m.customProgramCacheKey = () => cut[name] || 'body';
    m.onBeforeCompile = (sh) => {
      sh.vertexShader =
        'varying vec3 loc;\n' +
        sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n loc=position;');
      sh.fragmentShader =
        'varying vec3 loc;\n' +
        sh.fragmentShader.replace(
          '#include <color_fragment>',
          '#include <color_fragment>\n float xx=loc.x; float yy=loc.y; float zz=abs(loc.z);\n' +
            (cut[name] || '')
        );
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <opaque_fragment>',
        '#include <opaque_fragment>\n gl_FragColor.a=0.;'
      );
    };
  }
  m.name = name;
  return m;
}
function shadow() {
  const c = document.createElement('canvas');
  c.width = 384;
  c.height = 196;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(0,0,0,.83)';
  g.filter = 'blur(12px)';
  g.fillRect(48, 62, 267, 72);
  for (let x of [85, 274])
    for (let y of [53, 142]) {
      g.fillStyle = '#000';
      g.fillRect(x - 27, y - 17, 54, 34);
    }
  g.filter = 'blur(5px)';
  g.fillStyle = 'rgba(0,0,0,.65)';
  g.fillRect(78, 71, 173, 54);
  let mesh = new T.Mesh(
    new T.PlaneGeometry(6.9, 3.65),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(c),
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.012;
  return mesh;
}
async function unpack(blob) {
  const encoded = Uint8Array.from(atob(blob), (ch) => ch.charCodeAt(0));
  const buffer = await new Response(
    new Blob([encoded]).stream().pipeThrough(new DecompressionStream('gzip'))
  ).arrayBuffer();
  const len = new DataView(buffer).getUint32(0, true),
    header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, len)));
  let off = 4 + len;
  const items = header.paints.map(paint);
  const root = new T.Group(),
    wheels = [];
  for (let b of header.batches) {
    const read = (Tp, n) => {
      const bytes = n * Tp.BYTES_PER_ELEMENT;
      const out = new Tp(buffer.slice(off, off + bytes));
      off += bytes;
      return out;
    };
    const pos = read(Int16Array, b.v * 3),
      n = read(Int8Array, b.v * 3),
      idx = read(b.v >= 65536 ? Uint32Array : Uint16Array, b.i);
    const p = new Float32Array(b.v * 3),
      normal = new Float32Array(b.v * 3);
    for (let j = 0; j < b.v; j++)
      for (let k = 0; k < 3; k++) {
        p[3 * j + k] = pos[j + b.v * k] / 10000;
        normal[3 * j + k] = n[j + b.v * k] / 127;
      }
    const geom = new T.BufferGeometry();
    geom.setAttribute('position', new T.BufferAttribute(p, 3));
    geom.setAttribute('normal', new T.BufferAttribute(normal, 3));
    geom.setIndex(new T.BufferAttribute(idx, 1));
    let skip = 0;
    for (let [m, count] of b.groups) {
      geom.addGroup(skip, count, m);
      skip += count;
    }
    const mesh = new T.Mesh(geom, items);
    mesh.position.set(...b.pivot);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.rotation.order = 'YXZ';
    root.add(mesh);
    if (b.pivot[1] > 0) wheels.push(mesh);
  }
  if (off !== buffer.byteLength || wheels.length !== 4) throw Error('Invalid car data');
  root.add(shadow());
  root.visible = false;
  const model = { root, wheels, items, header };
  return model;
}
export async function loadCars(scene) {
  let collection = {};
  await Promise.all(
    Object.keys(files).map(async (key) => {
      const model = await unpack(files[key]);
      scene.add(model.root);
      collection[key] = model;
    })
  );
  return collection;
}
export function pose(car, pos, R) {
  const group = car.root;
  group.visible = true;
  group.position.set(pos.wx, 0.02, pos.wz);
  group.rotation.y = -pos.angle;
  for (const wheel of car.wheels) {
    wheel.rotation.z = -pos.travel / 0.361;
    wheel.rotation.y = wheel.position.x > 0 ? -(pos.yaw * 1.28 + (R ? 3.44 / R : 0)) : 0;
  }
}

// Neutral geometry is shared across teams, with an independent material
// palette per car. It carries no team branding from the three example cars.
export function teamPaint(cars, s) {
  for (const i of [0, 1]) {
    if (!s.neutral?.[i] || !s.colors?.[i]) continue;
    const model = cars['neutral' + i],
      shade = s.colors[i];
    if (!model || model.teamShade === shade) continue;
    model.teamShade = shade;
    for (const m of model.items) {
      if (m.name === 'Livery / editable') m.color.set(shade);
      if (m.name === 'Livery / secondary') m.color.set(shade).multiplyScalar(0.38);
    }
  }
}
