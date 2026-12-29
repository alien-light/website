// Shows the voxel case in three.js, with its 3,420 LEDs moving.
// The case and its hardware come from the Blender model. The LEDs are drawn here, so they can change.
import {
  AdditiveBlending,
  Box3,
  BoxGeometry,
  Color,
  CustomBlending,
  DirectionalLight,
  HalfFloatType,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedMesh,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  OneFactor,
  OneMinusDstColorFactor,
  PerspectiveCamera,
  Scene,
  ShaderMaterial,
  Spherical,
  SRGBColorSpace,
  Timer,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

import caseFile from "../models/voxel-case.glb"; // the build puts it inside the script
import { GRID, SHOWS } from "./shows.js";

// ---------------------------------------------------------------------------------------------
// Easy to change. Lengths are in metres, as in the model, whose case is 0.3 tall.
// ---------------------------------------------------------------------------------------------

const FIRST_SHOW = "wave"; // wave, ghost or abduction
const GLOW = 0.4; // the soft light around lit LEDs; 0 turns it off
const GLOW_SIZE = 0.3;
const LIT_SIZE = 0.0025; // a lit LED is drawn larger than the real 1.1 mm, the way it blooms to the eye
const HALO_SIZE = 0.0036; // the radius of the soft ball around it
const HALO = 0.25; // and its strength
const COPPER = 0.2; // how strongly the films' copper shows; the real thing is nearer 1

const START_TURN = 31; // degrees round from the front, and up from level
const START_LIFT = 17;
const BACKGROUND = "#0b0e14";

// Where the first LED sits (left, bottom, front), and the step between them, as in the model.
const FIRST_LED = new Vector3(-0.108, 0.076, 0.0545);
const PITCH = 0.012;

// ---------------------------------------------------------------------------------------------

const LIT = 1; // the layer that holds everything that gives off light
const radians = MathUtils.degToRad;
const find = (selector) => document.querySelector(selector);
const holder = find("#scene");
const still = find("#still"); // the picture that shows until the scene is ready
const words = find("#message");
const address = new URLSearchParams(location.search);
const time = address.get("t")?.trim(); // ?show=abduction&t=8.6 holds one moment, for checking
const fixedSecond = time && Number.isFinite(Number(time)) ? Number(time) : null; // null when there's no usable time

/** Join the solid parts that share a material, so the case takes fewer draws. The shell stays apart. */
function joinSolidParts(model, shell) {
  const groups = new Map();
  model.updateMatrixWorld(true);
  model.traverse((part) => {
    if (!part.isMesh || part.material.transparent) return;
    for (let parent = part; parent; parent = parent.parent) if (parent === shell) return;
    groups.set(part.material, [...(groups.get(part.material) ?? []), part]);
  });
  for (const [material, parts] of groups) {
    const joined = mergeGeometries(parts.map((part) => part.geometry.clone().applyMatrix4(part.matrixWorld)));
    if (!joined) continue; // parts that don't match stay as they were
    for (const part of parts) part.removeFromParent();
    model.add(new Mesh(joined, material));
  }
}

function prepareCase(model) {
  // The model holds one still picture on its LEDs. The ones made below replace it.
  const still = [];
  model.traverse((part) => part.name.match(/^Zone_Film_\d+$/) && still.push(part));
  if (still.length !== GRID[2]) throw new Error(`Expected ${GRID[2]} films of LEDs, found ${still.length}`);
  for (const zone of still) zone.removeFromParent();
  const shell = model.getObjectByName("Shell");
  joinSolidParts(model, shell);
  model.traverse((part) => {
    if (!part.isMesh) return;
    part.material.forceSinglePass = true; // the see-through parts are thin, so one pass is enough
    if (part.material.name === "Copper") part.material.opacity = COPPER;
  });
  return shell;
}

/** Every LED, as one small dark chip each, plus the lit ones and their halos. Returns a way to show a frame. */
function makeLeds(scene) {
  const [columns, rows, films] = GRID;
  const total = columns * rows * films;
  const places = [];
  for (let k = 0; k < films; k++)
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < columns; i++)
        places.push({
          i,
          j,
          k,
          matrix: new Matrix4().setPosition(FIRST_LED.x + PITCH * i, FIRST_LED.y + PITCH * j, FIRST_LED.z - PITCH * k),
        });

  const chips = new InstancedMesh(new BoxGeometry(0.0011, 0.0011, 0.0003), new MeshBasicMaterial({ color: "#5c6472" }), total);
  places.forEach(({ matrix }, n) => chips.setMatrixAt(n, matrix));
  const lights = new InstancedMesh(new BoxGeometry(LIT_SIZE, LIT_SIZE, 0.001), new MeshBasicMaterial(), total);
  const halos = new InstancedMesh(
    new IcosahedronGeometry(HALO_SIZE, 2),
    new MeshBasicMaterial({ transparent: true, opacity: HALO, blending: AdditiveBlending, depthWrite: false }),
    total,
  );
  for (const mesh of [chips, lights, halos]) {
    mesh.frustumCulled = false; // the lit ones change, so their bounds would be out of date
    scene.add(mesh);
  }
  lights.layers.enable(LIT);
  halos.layers.enable(LIT);

  const colour = new Color();
  const resized = new Matrix4();
  const scale = new Vector3();
  return (frame) => {
    let count = 0;
    for (const { i, j, k, matrix } of places) {
      const voxel = frame(i, j, k);
      if (!voxel || voxel[3] < 0.02) continue;
      const [r, g, b, brightness] = voxel;
      const paint = (mesh, level) => {
        colour.setRGB((r * level) / 255, (g * level) / 255, (b * level) / 255, SRGBColorSpace);
        mesh.setColorAt(count, colour);
      };
      // A dim LED is drawn smaller as well as darker, or it would look like a dark square.
      const size = 0.5 + 0.5 * brightness;
      lights.setMatrixAt(count, resized.copy(matrix).scale(scale.setScalar(size)));
      paint(lights, 0.4 + 0.6 * brightness);
      halos.setMatrixAt(count, matrix);
      paint(halos, brightness);
      count++;
    }
    for (const mesh of [lights, halos]) {
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    return count;
  };
}

function corners(box) {
  return [0, 1, 2, 3, 4, 5, 6, 7].map(
    (n) => new Vector3(n & 1 ? box.max.x : box.min.x, n & 2 ? box.max.y : box.min.y, n & 4 ? box.max.z : box.min.z),
  );
}

async function start() {
  const renderer = new WebGLRenderer({ antialias: true }); // tone mapping stays off, to keep the colours true
  renderer.autoClear = false;

  const scene = new Scene();
  const { buffer, byteOffset, byteLength } = caseFile;
  const { scene: model } = await new GLTFLoader().parseAsync(buffer.slice(byteOffset, byteOffset + byteLength), "");
  const shell = prepareCase(model);
  scene.add(model, new HemisphereLight(0xffffff, 0x2a3550, 1.6));
  const lamp = new DirectionalLight(0xffffff, 1);
  lamp.position.set(-0.4, 0.8, 0.7);
  scene.add(lamp);
  const box = new Box3().setFromObject(model);
  const showFrame = makeLeds(scene);

  // The glow comes from the lit LEDs alone, so the outlines stay sharp.
  const lit = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 });
  const bloom = new UnrealBloomPass(new Vector2(1, 1), GLOW, GLOW_SIZE, 0);
  const overlay = new FullScreenQuad(
    new ShaderMaterial({
      uniforms: { glow: { value: bloom.renderTargetsHorizontal[0].texture } },
      vertexShader: "varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      // Added as it is, without the usual sRGB step, which would lift the faint edges into a haze.
      // A grain finer than one step of brightness hides the rings where the glow fades out.
      fragmentShader: `uniform sampler2D glow; varying vec2 at;
        void main() {
          float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
          gl_FragColor = vec4(texture2D(glow, at).rgb + grain / 255.0, 1.0);
        }`,
      blending: CustomBlending,
      blendSrc: OneMinusDstColorFactor, // brightens dark places most, so lit parts keep their own colour
      blendDst: OneFactor,
      depthTest: false,
      depthWrite: false,
      transparent: true,
    }),
  );

  const camera = new PerspectiveCamera(25, 1, 0.02, 20);
  const draw = () => {
    if (GLOW > 0) {
      camera.layers.set(LIT);
      renderer.setRenderTarget(lit);
      renderer.setClearColor(0x000000);
      renderer.clear();
      renderer.render(scene, camera);
      bloom.render(renderer, null, lit, 0, false);
      camera.layers.set(0);
    }
    renderer.setRenderTarget(null);
    renderer.setClearColor(BACKGROUND);
    renderer.clear();
    renderer.render(scene, camera);
    if (GLOW > 0) overlay.render(renderer);
  };

  // Point the camera at the middle of the case, far enough back to fit it in any shape of window.
  const controls = new OrbitControls(camera, renderer.domElement);
  const points = corners(box);
  const middle = box.getCenter(new Vector3());
  controls.enableDamping = true;

  let fitted = 0;
  const fit = () => {
    const zoom = fitted ? controls.getDistance() / fitted : 1;
    const away = camera.position.clone().sub(controls.target).normalize();
    const turn = camera.quaternion.clone().invert();
    const up = Math.tan(radians(camera.fov / 2)) * 0.94; // leaves a margin
    const across = up * camera.aspect;
    fitted = Math.max(
      ...points.map((point) => {
        const { x, y, z } = point.clone().sub(middle).applyQuaternion(turn);
        return z + Math.max(Math.abs(x) / across, Math.abs(y) / up);
      }),
    );
    controls.minDistance = fitted * 0.12;
    controls.maxDistance = fitted * 2;
    camera.position.copy(controls.target).addScaledVector(away, fitted * zoom);
  };
  const resetView = () => {
    fitted = 0;
    controls.target.copy(middle);
    camera.position.setFromSpherical(new Spherical(1, radians(90 - START_LIFT), radians(START_TURN))).add(middle);
    camera.lookAt(middle);
    fit();
    controls.update();
  };

  let changed = true;
  const resize = () => {
    const { clientWidth: width, clientHeight: height } = holder;
    if (!width || !height) return;
    const ratio = Math.min(devicePixelRatio, 2);
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    lit.setSize(Math.ceil((width * ratio) / 2), Math.ceil((height * ratio) / 2));
    bloom.setSize(lit.width, lit.height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    fit();
    changed = true;
  };
  controls.addEventListener("change", () => (changed = true));

  const picture = renderer.domElement;
  picture.tabIndex = 0;
  picture.setAttribute("role", "img");
  picture.setAttribute(
    "aria-label",
    "A see-through case of 3,420 small lights on ten clear films, with its hardware in the base. Arrow keys turn it, plus and minus zoom, and Space pauses or plays the movement.",
  );
  picture.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.altKey || event.metaKey) return; // the browser's own shortcuts, such as Ctrl and plus
    const step = 0.12;
    if (event.key === "ArrowLeft") controls.rotateLeft(step);
    else if (event.key === "ArrowRight") controls.rotateLeft(-step);
    else if (event.key === "ArrowUp") controls.rotateUp(step);
    else if (event.key === "ArrowDown") controls.rotateUp(-step);
    else if (event.key === "+" || event.key === "=") controls.dollyIn(1 / 1.1); // below 1 moves closer
    else if (event.key === "-") controls.dollyOut(1 / 1.1);
    else if (event.key === " ") {
      if (!event.repeat) setMoving(!moving);
    } else return;
    event.preventDefault();
  });

  // The shows
  let show;
  let second = 0;
  let moving = false;
  const pose = () => {
    holder.dataset.lit = showFrame(show.frame(second));
    const text = show.words(second);
    if (words.textContent !== text) words.textContent = text;
    changed = true;
  };
  const setMoving = (value) => {
    moving = value;
    find("#movement").textContent = moving ? "Pause" : "Play";
  };
  const choose = (name) => {
    show = SHOWS[name];
    second = fixedSecond === null ? (moving ? 0 : show.still) : fixedSecond;
    for (const button of document.querySelectorAll("[data-show]"))
      button.setAttribute("aria-pressed", String(button.dataset.show === name));
    pose();
  };
  for (const button of document.querySelectorAll("[data-show]")) button.addEventListener("click", () => choose(button.dataset.show));

  const slow = matchMedia("(prefers-reduced-motion: reduce)");
  setMoving(!slow.matches);
  slow.addEventListener("change", () => setMoving(!slow.matches));
  find("#movement").addEventListener("click", () => setMoving(!moving));
  find("#shell").addEventListener("click", ({ currentTarget }) => {
    shell.visible = !shell.visible;
    currentTarget.setAttribute("aria-pressed", String(!shell.visible));
    changed = true;
  });
  find("#reset").addEventListener("click", resetView);

  resetView();
  resize();
  new ResizeObserver(resize).observe(holder);
  const asked = address.get("show");
  choose(Object.hasOwn(SHOWS, asked) ? asked : FIRST_SHOW);

  // The browser can take the graphics away, such as when the driver restarts. Show the picture until they're back.
  let lost = false;
  picture.addEventListener("webglcontextlost", () => {
    lost = true;
    still.hidden = false;
    picture.style.visibility = "hidden";
  });
  picture.addEventListener("webglcontextrestored", () => {
    lost = false;
    changed = true; // draws again even when the movement is paused
  });

  const timer = new Timer();
  timer.connect(document); // a hidden tab doesn't make the movement jump
  renderer.setAnimationLoop((now) => {
    timer.update(now);
    controls.update();
    if (moving && fixedSecond === null) {
      second = (second + timer.getDelta()) % show.lasts;
      pose();
    }
    if (!changed || lost) return; // nothing moved, so leave the graphics card alone
    changed = false;
    draw();
    still.hidden = true;
    picture.style.visibility = "";
    holder.dataset.ready = "yes";
  });

  holder.append(picture);
  find("#controls").hidden = false;
}

start().catch((error) => {
  console.error(error);
  words.textContent = "The 3D case didn't start. Check that hardware acceleration is on in your browser, then reload.";
});
