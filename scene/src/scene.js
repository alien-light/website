// Puts the chrome alien head above the PC, in one three.js scene.
// Both models are loaded as they were exported. Anything that differs from them is done here.
import {
  Box3,
  Color,
  CustomBlending,
  EquirectangularReflectionMapping,
  Group,
  HalfFloatType,
  MathUtils,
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
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// The build puts these three files inside the script.
import alienFile from "../models/alien.glb";
import pcFile from "../models/alien-light-pc.glb";
import studioFile from "../models/studio.hdr";

// ---------------------------------------------------------------------------------------------
// Easy to change. Lengths are in metres, as in the PC model, whose case is 0.38 tall.
// ---------------------------------------------------------------------------------------------

const HEAD_HEIGHT = 0.25; // from chin to crown
const HEAD_GAP = 0.055; // from the top of the case to the chin, at rest
const HEAD_TURN = 26; // degrees the face turns from the side glass towards the front glass

const FLOAT_HEIGHT = 0.009; // how far the head drifts up and down; 0 keeps it still
const FLOAT_SWAY = 4; // degrees it sways from side to side

const CYCLE_SECONDS = 10; // the eyes go blue as the head sinks, and red as it rises. A larger number is slower
const EYE_SWING = 0.8 / 3; // how far the colours slide across the eyes, as in the head's own demo
const PC_FOLLOWS_EYES = true; // false keeps the PC's lights as they are in Blender
const PC_SWING = 0.45; // how far the PC's lights go with the eyes, from 0 to 1

const GLOW = 0.3; // the soft light around every lit part; 0 turns it off
const GLOW_SIZE = 0.35;
const EYE_GLOW = 0.4; // the eyes' share of it, as the head's model already has a glow of its own
const CHIN_SHEEN = 0.6; // how strongly the chrome picks up the case's top lights, from 0 to 1
const PC_ROOM_LIGHT = 0.3; // how much of the studio lights the PC's glass and metal

const START_TURN = 31; // degrees round from the side glass, and up from level
const START_LIFT = 13;
const BACKGROUND = "#0b0e14";
const LOAD_COLOURS = ["#2a5cff", "#a020ff", "#ff1f3a"]; // idle, busy, full

// ---------------------------------------------------------------------------------------------

const LIT = 1; // the layer that holds everything that gives off light
const radians = MathUtils.degToRad;
const holder = document.querySelector("#scene");
const button = document.querySelector("#movement");
const still = document.querySelector("#still"); // the picture that shows until the scene is ready
const fixedSecond = new URLSearchParams(location.search).get("t"); // ?t=2.5 holds one moment, for checking

async function open(file, load) {
  const url = URL.createObjectURL(new Blob([file]));
  try {
    return await load(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The load colour at `place`, from 0 at idle to 1 at full. Mixed the way build_pc.py mixes it. */
function loadColour(place, into) {
  const stops = LOAD_COLOURS.map((hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255));
  const at = MathUtils.clamp(place, 0, 0.9999) * (stops.length - 1);
  const low = Math.floor(at);
  const [r, g, b] = stops[low].map((value, i) => MathUtils.lerp(value, stops[low + 1][i], at - low));
  return into.setRGB(r, g, b, SRGBColorSpace);
}

/** Join the solid parts that share a material, so the PC takes far fewer draws. */
function joinSolidParts(model) {
  const groups = new Map();
  model.updateMatrixWorld(true);
  model.traverse((part) => {
    if (part.isMesh && !part.material.transparent) {
      groups.set(part.material, [...(groups.get(part.material) ?? []), part]);
    }
  });
  for (const [material, parts] of groups) {
    const joined = mergeGeometries(parts.map((part) => part.geometry.clone().applyMatrix4(part.matrixWorld)));
    if (!joined) continue; // parts that don't match stay as they were
    for (const part of parts) part.removeFromParent();
    model.add(new Mesh(joined, material));
  }
}

function preparePc(model, studio) {
  joinSolidParts(model);
  const bands = new Map();
  model.traverse((part) => {
    if (!part.isMesh) return;
    const { material } = part;
    material.envMap = studio;
    material.envMapIntensity = PC_ROOM_LIGHT;
    material.forceSinglePass = true; // the see-through parts are thin, so one pass is enough
    const [, kind, band] = material.name.match(/^(Light|Glow)_(\d+)$/) ?? [];
    if (!kind) return;
    part.layers.enable(LIT);
    bands.set(material, { kind, band: Number(band) });
  });

  const top = Math.max(...[...bands.values()].map(({ band }) => band));
  const colour = new Color();
  /** Slide every light along the load colours. 0 is how the model was made. */
  return (slide) => {
    for (const [material, { kind, band }] of bands) {
      loadColour(band / top + slide, colour);
      if (kind === "Light") material.emissive.copy(colour);
      else {
        material.color.copy(colour);
        material.emissive.copy(colour).multiplyScalar(0.45);
      }
    }
  };
}

function corners(box) {
  return [0, 1, 2, 3, 4, 5, 6, 7].map(
    (i) =>
      new Vector3(
        i & 1 ? box.max.x : box.min.x,
        i & 2 ? box.max.y : box.min.y,
        i & 4 ? box.max.z : box.min.z,
      ),
  );
}

async function start() {
  const renderer = new WebGLRenderer({ antialias: true }); // tone mapping stays off, to keep the colours true
  renderer.setClearColor(BACKGROUND);
  renderer.autoClear = false;

  const [pcGltf, alienGltf, studio] = await Promise.all([
    open(pcFile, (url) => new GLTFLoader().loadAsync(url)),
    open(alienFile, (url) => new GLTFLoader().loadAsync(url)),
    open(studioFile, (url) => new HDRLoader().loadAsync(url)),
  ]);
  studio.mapping = EquirectangularReflectionMapping;

  const scene = new Scene();
  const pc = pcGltf.scene;
  const slidePcLights = preparePc(pc, studio);
  scene.add(pc);
  const pcBox = new Box3().setFromObject(pc);

  // The head's own units are arbitrary, so size it by its height and stand it over the case's middle.
  const alien = alienGltf.scene;
  const headBox = new Box3().setFromObject(alien.getObjectByName("Head"));
  const headSize = headBox.getSize(new Vector3());
  const headScale = HEAD_HEIGHT / headSize.y;
  alien.position.copy(headBox.getCenter(new Vector3())).negate();
  const head = new Group();
  head.add(alien);
  head.scale.setScalar(headScale);
  const rest = pcBox.getCenter(new Vector3()).setY(pcBox.max.y + HEAD_GAP + HEAD_HEIGHT / 2);
  head.position.copy(rest);
  scene.add(head);

  const chrome = alien.getObjectByName("Head");
  const chromeMaterial = chrome.material;
  const eye = alien.getObjectByName("Eye_L").material;
  const glow = alien.getObjectByName("Glow_L").material;
  const glowStrength = glow.emissiveIntensity;

  // The chrome reflects the studio, plus a soft pool of light where the case's top fans are. The real
  // wireframe in there would reflect as thin red lines that look like scratches.
  const sheen = { value: new Color() };
  chromeMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.sheen = sheen;
    shader.fragmentShader = `uniform vec3 sheen;\n${shader.fragmentShader}`.replace(
      "#include <lights_fragment_maps>",
      `#include <lights_fragment_maps>
      float down = -inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix).y;
      radiance = mix(radiance, sheen, ${CHIN_SHEEN.toFixed(2)} * smoothstep(0.5, 1.0, down));`,
    );
  };
  alien.traverse((part) => {
    if (!part.isMesh) return;
    part.material.envMap = studio;
    if (part.material === eye) part.layers.enable(LIT);
  });
  chrome.layers.enable(LIT); // it draws black in the glow, so it hides the lights behind it

  // The glow comes from the lit parts alone. A glow over the whole picture would blur the chrome.
  const black = new MeshBasicMaterial({ color: 0x000000 });
  const lit = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 });
  const bloom = new UnrealBloomPass(new Vector2(1, 1), GLOW, GLOW_SIZE, 0);
  const overlay = new FullScreenQuad(
    new ShaderMaterial({
      uniforms: { glow: { value: bloom.renderTargetsHorizontal[0].texture } },
      vertexShader: "varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      // Added as it is, without the usual sRGB step, which would lift the faint edges into a haze.
      fragmentShader:
        "uniform sampler2D glow; varying vec2 at; void main() { gl_FragColor = vec4(texture2D(glow, at).rgb, 1.0); }",
      blending: CustomBlending,
      blendSrc: OneMinusDstColorFactor, // brightens dark places most, so lit parts keep their own colour
      blendDst: OneFactor,
      depthTest: false,
      depthWrite: false,
      transparent: true,
    }),
  );

  const camera = new PerspectiveCamera(25, 1, 0.05, 20);
  const draw = () => {
    if (GLOW > 0) {
      camera.layers.set(LIT);
      chrome.material = black;
      eye.emissiveIntensity = EYE_GLOW;
      renderer.setRenderTarget(lit);
      renderer.setClearColor(0x000000);
      renderer.clear();
      renderer.render(scene, camera);
      bloom.render(renderer, null, lit, 0, false);
      eye.emissiveIntensity = 1;
      chrome.material = chromeMaterial;
      camera.layers.set(0);
    }
    renderer.setRenderTarget(null);
    renderer.setClearColor(BACKGROUND);
    renderer.clear();
    renderer.render(scene, camera);
    if (GLOW > 0) overlay.render(renderer);
  };

  // Point the camera at the middle of both, far enough back to fit them in any shape of window.
  const controls = new OrbitControls(camera, renderer.domElement);
  const points = [
    ...corners(pcBox),
    ...corners(
      new Box3()
        .setFromCenterAndSize(rest, headSize.clone().multiplyScalar(headScale))
        .expandByScalar(FLOAT_HEIGHT),
    ),
  ];
  controls.target.copy(new Box3().setFromPoints(points).getCenter(new Vector3()));
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.maxPolarAngle = radians(115);
  camera.position
    .setFromSpherical(new Spherical(3, radians(90 - START_LIFT), radians(START_TURN)))
    .add(controls.target);

  let fitted = 0;
  const fit = () => {
    const zoom = fitted ? controls.getDistance() / fitted : 1;
    camera.lookAt(controls.target);
    const turn = camera.quaternion.clone().invert();
    const up = Math.tan(radians(camera.fov / 2)) * 0.9; // leaves a margin
    const across = up * camera.aspect;
    fitted = Math.max(
      ...points.map((point) => {
        const { x, y, z } = point.clone().sub(controls.target).applyQuaternion(turn);
        return z + Math.max(Math.abs(x) / across, Math.abs(y) / up);
      }),
    );
    controls.minDistance = fitted * 0.35;
    controls.maxDistance = fitted * 1.8;
    camera.position
      .sub(controls.target)
      .setLength(fitted * zoom)
      .add(controls.target);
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
  new ResizeObserver(resize).observe(holder);
  controls.addEventListener("change", () => (changed = true));

  renderer.domElement.tabIndex = 0;
  renderer.domElement.setAttribute("role", "img");
  renderer.domElement.setAttribute(
    "aria-label",
    "A chrome alien head with glowing eyes, floating above a see-through PC with lit fans. Arrow keys turn it.",
  );
  renderer.domElement.addEventListener("keydown", (event) => {
    const step = 0.12;
    if (event.key === "ArrowLeft") controls.rotateLeft(step);
    else if (event.key === "ArrowRight") controls.rotateLeft(-step);
    else if (event.key === "ArrowUp") controls.rotateUp(step);
    else if (event.key === "ArrowDown") controls.rotateUp(-step);
    else return;
    event.preventDefault();
  });

  const lessMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let moving;
  const setMoving = (value) => {
    moving = value;
    button.textContent = moving ? "Pause movement" : "Play movement";
  };
  setMoving(!lessMotion.matches);
  lessMotion.addEventListener("change", () => setMoving(!lessMotion.matches));
  button.addEventListener("click", () => setMoving(!moving));

  const pose = (second) => {
    const phase = (2 * Math.PI * second) / CYCLE_SECONDS;
    const slide = Math.sin(phase);
    eye.emissiveMap.offset.x = glow.emissiveMap.offset.x = EYE_SWING * slide;
    glow.emissiveIntensity = (glowStrength * (1 - 0.18 * Math.cos(2 * phase))) / 0.82;
    const pcSlide = PC_FOLLOWS_EYES ? -PC_SWING * slide : 0;
    slidePcLights(pcSlide);
    loadColour(1 + pcSlide, sheen.value); // the case's top lights
    head.position.y = rest.y - FLOAT_HEIGHT * slide; // lowest at blue, highest at red
    head.rotation.y = radians(HEAD_TURN + FLOAT_SWAY * Math.sin(phase / 2));
  };

  // The browser can take the graphics away, such as when the driver restarts. Show the picture until they're back.
  let lost = false;
  renderer.domElement.addEventListener("webglcontextlost", () => {
    lost = true;
    still.hidden = false;
    renderer.domElement.style.visibility = "hidden";
  });
  renderer.domElement.addEventListener("webglcontextrestored", () => {
    lost = false;
    changed = true; // draws again even when the movement is paused
  });

  const timer = new Timer();
  timer.connect(document); // a hidden tab doesn't make the movement jump
  let second = Number(fixedSecond ?? 0);
  resize();
  pose(second);
  renderer.setAnimationLoop((now) => {
    timer.update(now);
    controls.update();
    if (moving && fixedSecond === null) {
      second += timer.getDelta();
      pose(second);
      changed = true;
    }
    if (!changed || lost) return; // nothing moved, so leave the graphics card alone
    changed = false;
    draw();
    still.hidden = true;
    renderer.domElement.style.visibility = "";
    holder.dataset.ready = "yes";
  });

  holder.append(renderer.domElement);
  button.hidden = false;
  document.querySelector("#message").textContent = "Drag to turn, scroll or pinch to zoom.";
}

start().catch((error) => {
  console.error(error);
  document.querySelector("#message").textContent =
    "The 3D scene didn't start, so this is a picture of it. Check that hardware acceleration is on in your browser, then reload.";
});
