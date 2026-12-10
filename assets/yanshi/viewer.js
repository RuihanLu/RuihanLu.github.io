// Interactive CAD viewer for the Procedura gallery.
// Model format (from procedura-demo): model.json lists links and their mesh parts,
// model.bin holds float32 positions and uint32 indices, motion.json holds per-frame
// link poses (x y z qx qy qz qw) for each simulated trial.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

const zh = () => document.documentElement.lang === 'zh';
const dark = () => document.documentElement.dataset.theme === 'dark';

async function fetchProgress(url, onBytes) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const reader = res.body.getReader();
  const parts = []; let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); got += value.length; onBytes(got);
  }
  const out = new Uint8Array(got); let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out.buffer;
}

function buildModel(meta, bin) {
  const root = new THREE.Group();
  root.rotation.x = -Math.PI / 2; // data is z-up
  const nodes = {}, mats = {};
  for (const link of meta.links) {
    const node = new THREE.Group();
    node.matrixAutoUpdate = false;
    node.matrix.fromArray(link.rest);
    for (const part of link.parts) {
      let g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bin, part.pos, part.n * 3), 3));
      g.setIndex(new THREE.BufferAttribute(new Uint32Array(bin, part.idx, part.tri * 3), 1));
      g = toCreasedNormals(g, Math.PI / 6);
      const m = mats[part.color] ||= new THREE.MeshStandardMaterial({ color: part.color, metalness: 0.15, roughness: 0.6 });
      node.add(new THREE.Mesh(g, m));
    }
    nodes[link.id] = node;
    root.add(node);
  }
  return { root, nodes };
}

class Viewer {
  constructor(stage, base, canWalk) {
    this.stage = stage; this.base = base; this.canWalk = canWalk;
    this.box = stage.querySelector('.v3d-canvas');
    this.status = stage.querySelector('.v3d-status');
    this.walkBtn = stage.querySelector('.v3d-walk');
    this.walking = false; this.frame = 0; this.last = 0;
  }
  async load() {
    const label = () => (zh() ? '正在加载模型…' : 'Loading model…');
    this.status.textContent = label();
    const meta = await (await fetch(this.base + 'model.json')).json();
    const bin = await fetchProgress(this.base + 'model.bin', (b) => {
      this.status.textContent = `${label()} ${(b / 1048576).toFixed(1)} MB`;
    });
    this.motion = this.canWalk ? await (await fetch(this.base + 'motion.json')).json() : null;
    Object.assign(this, buildModel(meta, bin), { meta });
    this.setup();
    this.status.hidden = true;
    this.stage.classList.add('ready');
  }
  setup() {
    const w = this.box.clientWidth, h = this.box.clientHeight;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(w, h);
    this.box.appendChild(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.8); sun.position.set(2, 4, 3); this.scene.add(sun);
    this.scene.add(this.root);
    const bb = new THREE.Box3().setFromObject(this.root);
    const size = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3());
    this.extent = Math.max(size.x, size.y, size.z);
    this.makeGrid();
    this.camera = new THREE.PerspectiveCamera(36, w / h, this.extent / 100, this.extent * 100);
    this.camera.position.set(c.x + this.extent * 1.7, c.y + this.extent * 1.0, c.z + this.extent * 2.0);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(c);
    this.controls.enableDamping = true;
    this.controls.autoRotate = true; this.controls.autoRotateSpeed = 1.2;
    this.controls.addEventListener('start', () => { this.controls.autoRotate = false; });
    this.controls.update();
    new ResizeObserver(() => {
      const W = this.box.clientWidth, H = this.box.clientHeight;
      this.renderer.setSize(W, H); this.camera.aspect = W / H; this.camera.updateProjectionMatrix();
    }).observe(this.box);
    new MutationObserver(() => this.makeGrid()).observe(document.documentElement, { attributeFilter: ['data-theme'] });
    if (this.walkBtn) this.walkBtn.addEventListener('click', () => this.toggleWalk());
    this.renderer.setAnimationLoop((t) => this.tick(t));
  }
  makeGrid() {
    if (this.grid) this.scene.remove(this.grid);
    this.grid = dark()
      ? new THREE.GridHelper(this.extent * 8, 32, 0x4a5058, 0x2a2e34)
      : new THREE.GridHelper(this.extent * 8, 32, 0xb9bec5, 0xdfe2e6);
    this.scene.add(this.grid);
  }
  toggleWalk() {
    this.walking = !this.walking; this.frame = 0;
    this.walkBtn.setAttribute('aria-pressed', String(this.walking));
    if (this.walking) this.controls.autoRotate = false;
    this.apply();
  }
  apply() {
    const frames = this.walking ? this.motion.trials.walk : null;
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1);
    this.meta.links.forEach((link, i) => {
      const node = this.nodes[link.id];
      if (!frames) node.matrix.fromArray(link.rest);
      else {
        const r = frames[this.frame].slice(i * 7, i * 7 + 7);
        node.matrix.compose(p.set(r[0], r[1], r[2]), q.set(r[3], r[4], r[5], r[6]), s);
      }
      node.matrixWorldNeedsUpdate = true;
    });
  }
  tick(t) {
    if (this.walking) {
      const frames = this.motion.trials.walk;
      if (t - this.last > 1000 / this.motion.fps) {
        this.last = t; this.frame = (this.frame + 1) % frames.length; this.apply();
      }
      const body = this.nodes[this.meta.links[0].id]; // keep the robot in view while it travels
      const target = new THREE.Vector3(body.matrix.elements[12], this.controls.target.y, -body.matrix.elements[13]);
      const d = target.sub(this.controls.target).multiplyScalar(0.08); d.y = 0;
      this.controls.target.add(d); this.camera.position.add(d);
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}

document.querySelectorAll('.ex').forEach((ex) => {
  const open = ex.querySelector('.open3d'), stage = ex.querySelector('.v3d');
  if (!open || !stage) return;
  let viewer;
  open.addEventListener('click', () => {
    const show = stage.hidden;
    stage.hidden = !show;
    open.setAttribute('aria-expanded', String(show));
    if (show && !viewer) {
      viewer = new Viewer(stage, ex.dataset.model, ex.dataset.walk === 'true');
      viewer.load().catch((err) => {
        viewer.status.hidden = false;
        viewer.status.textContent = (zh() ? '3D 模型加载失败：' : 'Could not load the 3D model: ') + err.message;
      });
    }
  });
});
