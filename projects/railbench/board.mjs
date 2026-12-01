import {
  AmbientLight, BoxGeometry, CanvasTexture, CylinderGeometry, DirectionalLight,
  ExtrudeGeometry, GridHelper, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  Path, PerspectiveCamera, PlaneGeometry, Raycaster, RingGeometry, Scene, Shape,
  SphereGeometry, SRGBColorSpace, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { activeFraction } from './model.mjs';

const layout = {
  cpu: [1.55, -0.58],
  near: [3.38, 1.82],
  far: [-3.72, 2.68],
  power: [-4.15, -1.05],
};
const paths = {
  power: [[-5.45, -1.02], [-3.39, -1.02], [-2.82, -1.59], [-.42, -1.59], [.27, -.9]],
  near: [[3.38, 1.82], [2.84, 1.82], [1.55, .53]],
  far: [[-3.72, 2.68], [-2.46, 2.68], [-1.41, 1.63], [.45, 1.63], [1.55, .53]],
};
const mounts = [[-5.53, -3.49], [-5.53, 3.49], [5.53, -3.49], [5.53, 3.49]];
const iso = { yaw: .31, pitch: .88 };
const top = { yaw: 0, pitch: Math.PI / 2 - .001 };

export function makeBoard(canvas, stage, labels, selectPlacement, leaveTopView) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setClearColor(0x0a1423);
  const scene = new Scene();
  const camera = new PerspectiveCamera(37, 1, .1, 120);
  const target = new Vector3(0, .02, .15);
  const parts = new Group();
  scene.add(parts);
  scene.add(new AmbientLight(0xccdfff, 1.38));
  const key = new DirectionalLight(0xffebc8, 2.6);
  key.position.set(-3, 7, 6);
  scene.add(key);
  const rim = new DirectionalLight(0x99cbff, 2.1);
  rim.position.set(2, 4, -6);
  scene.add(rim);

  const boxGeometry = new BoxGeometry();
  const pcb = new MeshStandardMaterial({ color: 0x184451, roughness: .79 });
  const boardEdge = new MeshStandardMaterial({ color: 0x8d754c, roughness: .87 });
  const solder = new MeshStandardMaterial({ color: 0xbd9a60, metalness: .5, roughness: .34 });
  const steel = new MeshStandardMaterial({ color: 0x9aafbf, metalness: .44, roughness: .38 });
  const plastic = new MeshStandardMaterial({ color: 0x182133, roughness: .79 });
  const ceramic = new MeshStandardMaterial({ color: 0xc99250, roughness: .62 });
  const substrate = new MeshStandardMaterial({ color: 0x263943, roughness: .74 });
  const inactiveTrace = new MeshStandardMaterial({ color: 0x96774e, roughness: .67 });
  const activeTrace = new MeshStandardMaterial({ color: 0xe6a95a, emissive: 0x4c2907, roughness: .56 });

  function box(w, h, d, x, y, z, material, parent = parts) {
    const m = new Mesh(boxGeometry, material);
    m.scale.set(w, h, d);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }

  const board = new Shape();
  const w = 6.12, d = 4.05, r = .32;
  board.moveTo(-w + r, -d);
  board.lineTo(w - r, -d);
  board.quadraticCurveTo(w, -d, w, -d + r);
  board.lineTo(w, d - r);
  board.quadraticCurveTo(w, d, w - r, d);
  board.lineTo(-w + r, d);
  board.quadraticCurveTo(-w, d, -w, d - r);
  board.lineTo(-w, -d + r);
  board.quadraticCurveTo(-w, -d, -w + r, -d);
  for (const [x,z] of mounts) {
    const hole = new Path();
    hole.absarc(x, -z, .19, 0, Math.PI * 2, true);
    board.holes.push(hole);
  }
  const slab = new Mesh(new ExtrudeGeometry(board, { depth: .28, bevelEnabled: false, curveSegments: 12 }), [pcb, boardEdge]);
  slab.rotation.x = -Math.PI / 2;
  slab.position.y = -.28;
  parts.add(slab);
  for (const [x,z] of mounts) {
    const ring = new Mesh(new RingGeometry(.20, .31, 22), solder);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, .021, z);
    parts.add(ring);
  }

  const ink = document.createElement('canvas');
  ink.width = 1536;
  ink.height = 1024;
  const ctx = ink.getContext('2d');
  ctx.translate(ink.width / 2, ink.height / 2);
  ctx.scale(ink.width / 12.24, ink.height / 8.10);
  const print = (words, x, z, size = .16, color = '#b2c8ce') => {
    ctx.font = `500 ${size}px monospace`;
    ctx.fillStyle = color;
    ctx.fillText(words, x, z);
  };
  const line = (points, color, width) => {
    ctx.beginPath();
    points.forEach(([x,z], i) => i ? ctx.lineTo(x,z) : ctx.moveTo(x,z));
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  };
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < 8; i++) {
    const z = -2.17 - i * .14;
    const offset = i * .15;
    line([[.45 + offset, -1.53], [.45 + offset, z + .5], [.95 + offset, z], [4.6, z], [5.02, z + .42]],
      '#89bcc45c', .022);
    line([[2.9, -.33 + i * .13], [3.54 + offset, -.33 + i * .13], [4.11 + offset, .24 + i * .13], [5.14, .24 + i * .13]],
      '#89bcc45c', .018);
    line([[-5.1, .55 + i * .16], [-3.8 + offset, .55 + i * .16], [-3.23 + offset, -.02 + i * .16], [-2.44, -.02 + i * .16]],
      '#9bc2af53', .018);
  }
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 9; col++) {
      const x = -2.91 + col * .235;
      const z = -2.15 - row * .24;
      ctx.beginPath();
      ctx.arc(x, z, .046, 0, Math.PI * 2);
      ctx.fillStyle = '#b29a64';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, z, .024, 0, Math.PI * 2);
      ctx.fillStyle = '#122631';
      ctx.fill();
    }
  }
  ctx.strokeStyle = '#89a4aa';
  ctx.lineWidth = .018;
  ctx.strokeRect(-4.79, -1.68, 1.29, 1.27);
  ctx.strokeRect(.06, -2.1, 2.98, 2.99);
  ctx.strokeRect(2.73, 1.39, 1.30, .87);
  ctx.strokeRect(-4.37, 2.25, 1.30, .87);
  print('RAILBENCH', -4.93, 3.62, .24, '#dfecef');
  print('RB-01  /  1V8 CORE RAIL', -2.98, 3.62, .13);
  print('U1', .08, -2.18);
  print('U2', -4.76, -1.78);
  print('C1', 3.83, 2.47);
  print('C2', -4.29, 3.34);
  print('J1', -5.75, -2.03);
  print('TP1', 4.59, -1.04, .13);
  print('GND', 4.58, 2.84, .14);
  const silk = new CanvasTexture(ink);
  silk.colorSpace = SRGBColorSpace;
  silk.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const printLayer = new Mesh(new PlaneGeometry(12.24, 8.10), new MeshBasicMaterial({
    map: silk, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
  }));
  printLayer.rotation.x = -Math.PI / 2;
  printLayer.position.y = .023;
  parts.add(printLayer);

  const [cpuX, cpuZ] = layout.cpu;
  box(2.71, .18, 2.71, cpuX, .105, cpuZ, substrate);
  box(2.29, .24, 2.29, cpuX, .294, cpuZ, plastic);
  box(1.89, .06, 1.89, cpuX, .443, cpuZ, steel);
  box(1.77, .04, 1.77, cpuX, .487, cpuZ, plastic);
  const corePanels = [];
  for (let core = 0; core < 4; core++) {
    const x = cpuX + (core % 2 - .5) * .86;
    const z = cpuZ + (Math.floor(core / 2) - .5) * .86;
    const material = new MeshStandardMaterial({
      color: 0x286697, emissive: 0x0f5b99, emissiveIntensity: .08, metalness: .29, roughness: .44,
    });
    box(.73, .035, .73, x, .524, z, material);
    corePanels.push(material);
    for (let bit = 0; bit < 4; bit++) {
      box(.045, .008, .39, x - .17 + bit * .11, .55, z, steel);
    }
  }
  for (let i = 0; i < 14; i++) {
    const shift = (i - 6.5) * .168;
    for (const side of [-1, 1]) {
      box(.06, .058, .31, cpuX + shift, .109, cpuZ + side * 1.245, solder);
      box(.31, .058, .06, cpuX + side * 1.245, .109, cpuZ + shift, solder);
    }
  }

  const [powerX, powerZ] = layout.power;
  box(1.02, .26, .98, powerX, .16, powerZ, plastic);
  box(.69, .015, .62, powerX, .301, powerZ, substrate);
  for (let i = 0; i < 5; i++) {
    const z = powerZ + (i - 2) * .175;
    box(.35, .045, .07, powerX - .51, .12, z, steel);
    box(.35, .045, .07, powerX + .51, .12, z, steel);
  }
  box(.87, .62, .88, -2.69, .332, -1.28, substrate);
  box(.75, .024, .75, -2.69, .654, -1.28, plastic);
  box(.97, .62, 1.42, -5.51, .338, -1.03, steel);
  box(.28, .38, 1.11, -5.95, .34, -1.03, plastic);
  for (let i = 0; i < 4; i++) box(.46, .038, .072, -5.61, .27, -1.42 + i * .25, solder);
  const cylinder = new CylinderGeometry(1, 1, 1, 24);
  for (const [x,z] of [[-3.26, -.1], [-2.27, -.16]]) {
    const body = new Mesh(cylinder, plastic);
    body.scale.set(.30, .49, .30);
    body.position.set(x, .27, z);
    const lid = new Mesh(cylinder, steel);
    lid.scale.set(.285, .044, .285);
    lid.position.set(x, .54, z);
    parts.add(body, lid);
  }
  function chipCap(x, z, scale, parent = parts) {
    box(.64 * scale, .28 * scale, .41 * scale, x, .05 + .14 * scale, z, ceramic, parent);
    for (const side of [-1, 1]) {
      box(.19 * scale, .31 * scale, .43 * scale, x + side * .32 * scale, .05 + .155 * scale, z, steel, parent);
    }
  }
  for (const [x,z] of [[-4.82,.32], [-4.09,.54], [-1.2,-.24], [-1.16,.29], [4.4,-.78], [4.82,1.24], [4.82,1.7], [4.82,2.15]]) {
    chipCap(x, z, .55);
  }

  function trace(points, thickness) {
    return points.slice(1).map(([x,z], i) => {
      const [prevX,prevZ] = points[i];
      const length = Math.hypot(x - prevX, z - prevZ);
      const segment = box(length + .018, .017, thickness, (x + prevX) / 2, .03, (z + prevZ) / 2, inactiveTrace);
      segment.rotation.y = -Math.atan2(z - prevZ, x - prevX);
      return segment;
    });
  }
  const linkedTraces = { near: trace(paths.near, .108), far: trace(paths.far, .108) };
  for (const segment of trace(paths.power, .17)) segment.material = activeTrace;
  const pads = [];
  for (const name of ['near', 'far']) {
    const [x,z] = layout[name];
    for (const side of [-1, 1]) box(.34, .03, .53, x + side * .38, .034, z, solder);
    const hit = new Mesh(new PlaneGeometry(1.6, 1), new MeshBasicMaterial({ visible: false }));
    hit.rotation.x = -Math.PI / 2;
    hit.position.set(x, .32, z);
    hit.userData.placement = name;
    parts.add(hit);
    pads.push(hit);
  }
  const capacitor = new Group();
  chipCap(0, 0, 1.26, capacitor);
  parts.add(capacitor);
  const packetGeometry = new SphereGeometry(.066, 12, 8);
  const packetMaterial = new MeshBasicMaterial({ color: 0xffd591 });
  const packets = Array.from({ length: 4 }, () => {
    const packet = new Mesh(packetGeometry, packetMaterial);
    parts.add(packet);
    return packet;
  });

  const grid = new GridHelper(40, 40, 0x29415b, 0x162a3d);
  grid.position.y = -.52;
  scene.add(grid);
  const shade = document.createElement('canvas');
  shade.width = shade.height = 128;
  const shadowContext = shade.getContext('2d');
  const falloff = shadowContext.createRadialGradient(64, 64, 19, 64, 64, 64);
  falloff.addColorStop(0, '#01050baf');
  falloff.addColorStop(1, '#01050b00');
  shadowContext.fillStyle = falloff;
  shadowContext.fillRect(0, 0, 128, 128);
  const shadow = new Mesh(new PlaneGeometry(17, 11.5), new MeshBasicMaterial({
    map: new CanvasTexture(shade), transparent: true, depthWrite: false,
  }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(.25, -.512, .24);
  scene.add(shadow);

  const ray = new Raycaster();
  const pointer = new Vector2();
  const projected = new Vector3();
  let yaw = iso.yaw, pitch = iso.pitch;
  let width = 1, height = 1;
  let placement = 'far';
  let drag;

  function draw() {
    const distance = Math.max(17, 24.4 / camera.aspect);
    camera.position.set(distance * Math.sin(yaw) * Math.cos(pitch),
      distance * Math.sin(pitch), distance * Math.cos(yaw) * Math.cos(pitch));
    camera.lookAt(target);
    renderer.render(scene, camera);
    for (const [name, label] of Object.entries(labels)) {
      const [x,z] = layout[name];
      projected.set(x, name === 'cpu' ? .75 : .56, z + (name === 'cpu' ? -.77 : 0)).project(camera);
      label.style.left = `${(projected.x + 1) * 50}%`;
      label.style.top = `${(1 - projected.y) * 50}%`;
    }
  }

  function resize() {
    width = stage.clientWidth;
    height = stage.clientHeight;
    if (!(width && height)) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    draw();
  }
  new ResizeObserver(resize).observe(stage);
  resize();

  function orbit(deltaX, deltaY) {
    leaveTopView();
    yaw += deltaX;
    pitch = Math.max(.34, Math.min(top.pitch, pitch + deltaY));
    draw();
  }

  function selectAt(clientX, clientY) {
    const bounds = canvas.getBoundingClientRect();
    pointer.set(2 * (clientX - bounds.left) / bounds.width - 1, 1 - 2 * (clientY - bounds.top) / bounds.height);
    ray.setFromCamera(pointer, camera);
    const [hit] = ray.intersectObjects(pads);
    if (hit) selectPlacement(hit.object.userData.placement);
  }

  canvas.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    drag = { x: event.clientX, y: event.clientY, moved: false };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (!event.isPrimary || !drag) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    orbit(-dx * .008, event.pointerType === 'touch' ? 0 : dy * .006);
    drag = { x: event.clientX, y: event.clientY, moved: true };
  });
  canvas.addEventListener('pointerup', event => {
    if (!event.isPrimary || !drag) return;
    if (!drag.moved) selectAt(event.clientX, event.clientY);
    drag = null;
  });
  canvas.addEventListener('pointercancel', () => { drag = null; });
  canvas.addEventListener('keydown', event => {
    const deltas = { ArrowLeft: [-.13, 0], ArrowRight: [.13, 0], ArrowUp: [0, .10], ArrowDown: [0, -.10] };
    if (!deltas[event.key]) return;
    event.preventDefault();
    orbit(...deltas[event.key]);
  });

  function show(layoutName, wake, t, playing) {
    if (placement !== layoutName || !capacitor.userData.ready) {
      placement = layoutName;
      const [x,z] = layout[placement];
      capacitor.position.set(x, 0, z);
      capacitor.userData.ready = true;
      for (const name of ['near', 'far']) {
        labels[name].classList.toggle('active', name === placement);
        for (const segment of linkedTraces[name]) segment.material = name === placement ? activeTrace : inactiveTrace;
      }
    }
    corePanels.forEach((material, index) => {
      material.emissiveIntensity = .08 + 1.28 * activeFraction(t, index, wake, 12);
    });
    const points = paths[placement];
    packets.forEach((packet, index) => {
      packet.visible = playing && t >= 0 && t <= 155;
      if (!packet.visible) return;
      const fraction = ((t / 50 + index / packets.length) % 1) * (points.length - 1);
      const from = Math.floor(fraction);
      const [x,z] = points[from];
      const [nextX,nextZ] = points[from + 1];
      packet.position.set(x + (nextX - x) * (fraction - from), .111, z + (nextZ - z) * (fraction - from));
    });
    draw();
  }

  return {
    show,
    useTopView(flat) {
      ({ yaw, pitch } = flat ? top : iso);
      draw();
    },
  };
}
