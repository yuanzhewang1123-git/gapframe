import * as T from 'three';
import { loadCars, pose, teamPaint } from './cars.mjs';
import { makeTrack, environment } from './track.mjs';
import { animState, camAt } from './motion.mjs';
import { pitState, pitLens } from './pit-motion.mjs';
import { makePitLane, makePitCars } from './pit-scene.mjs';
import { hudLens } from './hud.mjs';
// Keep both cars in the safe area when switching aspect ratios. Reframe
// the same 3D projection instead of stretching the landscape output.
function compose(camera, st, lens, tall) {
  if (lens.ortho) return;
  camera.updateMatrixWorld(true);
  const objects = lens.mode === 'hero' ? [st.cars[0]] : st.cars;
  const v = new T.Vector3();
  let x0 = Infinity,
    x1 = -Infinity,
    y0 = Infinity,
    y1 = -Infinity;
  const bay = st.service?.focus || 0;
  for (const c of objects) {
    const co = Math.cos(c.angle),
      si = Math.sin(c.angle);
    for (const x of [-2.56 - 0.52 * bay, 2.78 + 0.2 * bay])
      for (const z of [-1.02 - 0.98 * bay, 1.02 + 0.98 * bay])
        for (const y of [0.07, 1.06]) {
          v.set(c.wx + co * x - si * z, y, c.wz + si * x + co * z).project(camera);
          x0 = Math.min(v.x, x0);
          x1 = Math.max(v.x, x1);
          y0 = Math.min(v.y, y0);
          y1 = Math.max(v.y, y1);
        }
  }
  const [cx, cy, safeX, safeY] = lens.frame || [0.5, 0.5, tall ? 0.878 : 0.906, tall ? 0.65 : 0.654];
  const zoom = Math.min(1, (2 * safeX) / (x1 - x0), (2 * safeY) / (y1 - y0));
  const trim = (a, b, r) => Math.min(a * zoom + r, Math.max(b * zoom - r, 0));
  const dx = lens.frame ? ((x0 + x1) * zoom) / 2 - (2 * cx - 1) : trim(x0, x1, safeX),
    dy = lens.frame ? ((y0 + y1) * zoom) / 2 - (1 - 2 * cy) : trim(y0, y1, safeY);
  const m = camera.projectionMatrix.elements;
  m[0] *= zoom;
  m[5] *= zoom;
  m[8] += dx;
  m[9] += dy;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}
export async function makeWorld() {
  const canvas = document.createElement('canvas');
  const attributes = {
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
  };
  const context = canvas.getContext('webgl2', attributes);
  if (!context || !context.getExtension('EXT_color_buffer_float'))
    throw Error('WebGL 2 with floating-point colour buffers is unavailable.');
  const renderer = new T.WebGLRenderer({ canvas, context, ...attributes });
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene(),
    bg = new T.Color(0x2a313e),
    pc = new T.PerspectiveCamera(35, 1, 0.12, 200),
    oc = new T.OrthographicCamera(-10, 10, 9, -9, 0.1, 160);
  const sun = new T.DirectionalLight(0xfff0da, 2.4);
  sun.position.set(6, 14, 6);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -15, right: 15, bottom: -12, top: 12, near: 0.55, far: 40 });
  sun.shadow.mapSize.setScalar(1536);
  sun.shadow.bias = -0.00028;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 3;
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(sun, sun.target);
  const back = new T.DirectionalLight(0xd6e5ff, 1.38);
  back.position.set(-3, 6, -7);
  scene.add(back);
  const sky = new T.HemisphereLight(0xf7f7ff, 0x363948, 0.47);
  scene.add(sky);
  const nightEnv = environment(renderer, false),
    dayEnv = environment(renderer, true);
  const cars = await loadCars(scene),
    tracks = {};
  scene.background = bg;
  scene.fog = new T.FogExp2(0x343d50, 0.017);
  let current = null,
    pitCars;
  const target = new T.WebGLRenderTarget(4, 4, {
    type: T.HalfFloatType,
    samples: 4,
    depthBuffer: true,
    stencilBuffer: false,
  });
  const postScene = new T.Scene(),
    qcam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2);
  const shader = new T.ShaderMaterial({
    uniforms: {
      picture: { value: target.texture },
      pan: { value: 0 },
      side: { value: 0 },
      dolly: { value: new T.Vector4(0, 0, 0, 0) },
      lighting: { value: 0 },
    },
    vertexShader: 'varying vec2 coord; void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `
    varying vec2 coord;
    uniform sampler2D picture;uniform float pan,side,lighting;uniform vec4 dolly;
    void main(){
     vec2 uv=coord;
     vec4 field=texture2D(picture,uv);
     vec3 col=field.rgb;
     float sideScale=side*(.57+abs(uv.y-.53));
     vec2 vel=mix((uv-vec2(.48,.62))*vec2(.031,.033),vec2(.029*sideScale,.0004),side)*pan;
     if(dolly.w>0.) vel=(dolly.xy-(2.*uv-1.)*dolly.z)*dolly.w*pan;
     if (field.a>.73&&pan>.02){
      vec3 blur=col;float w=1.;
      for(int i=-6;i<=6;i++){
       vec4 pix=texture2D(picture,uv+float(i)*vel*.165);
       float strength=smoothstep(.85,1.,pix.a)*(1.-.057*abs(float(i)));
       blur+=strength*pix.rgb;w+=strength;
      }
      col=mix(col,blur/w,smoothstep(.72,1.,field.a)*.966);
     }
     float v=distance(uv,vec2(.52,.5));
     col*=1.09-.79*v*v;
     col=mix(col*vec3(.9,.95,1.0),col*vec3(1.07,1.,.94),lighting);
     col=pow(max(col,vec3(.0)),vec3(1.065));
     gl_FragColor=vec4(col,1.);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
    }`,
  });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), shader);
  quad.frustumCulled = false;
  postScene.add(quad);
  const projection = new T.Matrix4();
  function render(s, p, w, h, pit, hud) {
    teamPaint(cars, s);
    if (s.colors && s.neutral?.some(Boolean)) {
      s = { ...s, skins: s.skins.map((key, i) => (s.neutral[i] ? 'neutral' + i : key)) };
    }
    if (renderer.domElement.width !== w || renderer.domElement.height !== h)
      renderer.setSize(w, h, false);
    const day = s.style === 'day',
      st = pit ? pitState(s, p) : animState(s, p),
      lane = pit && st.phase !== 'lap',
      key = lane ? 'pits' : (day ? 'day' : 'night') + st.R;
    const setup = lane ? key + day : key;
    if (current !== setup) {
      if (!tracks[key]) tracks[key] = lane ? makePitLane(scene) : makeTrack(scene, st.R, day);
      for (let [k, v] of Object.entries(tracks)) v.root.visible = key === k;
      scene.environment = day ? dayEnv : nightEnv;
      scene.environmentIntensity = day ? 0.63 : 0.62;
      sun.intensity = day ? 3.24 : 1.46;
      back.intensity = day ? 0.52 : 1.83;
      sky.intensity = day ? 0.59 : 0.15;
      sun.position.set(day ? 5 : 6, day ? 9 : 15, day ? 7 : 6);
      sun.color.set(day ? 0xffe6bd : 0xfcefe3);
      bg.set(day ? 0xc3d3e6 : 0x0b101b);
      scene.fog.color.copy(bg);
      scene.fog.density = day ? 0.0145 : 0.016;
      renderer.toneMappingExposure = day ? 0.965 : 0.93;
      current = setup;
    }

    for (const c of Object.values(cars)) c.root.visible = false;
    if (pit) pitCars ??= makePitCars(scene, cars);
    if (pitCars) pitCars.root.visible = pit;
    const models = pit ? pitCars.cars : cars;
    if (pit) pitCars.update(st, s);
    st.cars.forEach((state, i) => {
      const model = models[s.skins[state.i ?? i]];
      pose(model, state, st.R);
      if (st.service) model.root.position.y += st.service.lift;
    });
    const rawLens = pit ? pitLens(st, h > w) : camAt(s, p, st, h > w);
    const lens = hud ? hudLens(rawLens, st, h > w) : rawLens;
    tracks[key].update(st, s, lens);
    const camera = lens.ortho ? oc : pc;
    if (lens.ortho) {
      let r = lens.ortho / Math.max(w, h) / 2;
      Object.assign(camera, { left: -w * r, right: w * r, top: h * r, bottom: -h * r });
    } else {
      pc.fov = lens.fov;
      pc.aspect = w / h;
    }
    camera.up.set(...(lens.up || [0, 1, 0]));
    camera.position.set(...lens.eye);
    camera.lookAt(...lens.look);
    if (lens.roll) camera.rotateZ(lens.roll);
    camera.updateProjectionMatrix();
    compose(camera, st, lens, h > w);
    // Project motion along the track through the active lens. In portrait
    // the same pan travels up the image instead of across the tyres.
    const dolly = shader.uniforms.dolly.value;
    if (pit) {
      const m = projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements;
      dolly.set(m[0], m[1], m[3], 0.155 / Math.hypot(...lens.eye.map((v, i) => v - lens.look[i])));
    } else dolly.w = 0;
    target.setSize(w, h);
    shader.uniforms.pan.value = pit
      ? lens.pan
      : s.kind === 'finish'
        ? 0
        : s.kind === 'start'
          ? Math.min(1, st.scroll * 0.11)
          : 1;
    shader.uniforms.side.value =
      { side: 1, hero: 0.98, bend: 0.8, crane: 0.7, top: 0.96, front: 0.24 }[lens.mode] || 0.12;
    shader.uniforms.lighting.value = day ? 1 : 0;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(postScene, qcam);
    function project(x, y, z) {
      let v = new T.Vector3(x, y, z).project(camera);
      return [((v.x + 1) * w) / 2, ((1 - v.y) * h) / 2, v.z < 1 && v.z > -1];
    }
    return { canvas: renderer.domElement, st, lens, project };
  }
  const draw = (s, p, w, h, hud) => render(s, p, w, h, false, hud);
  const drawPit = (s, p, w, h, hud) => render(s, p, w, h, true, hud);
  return { draw, drawPit, renderer, scene };
}
