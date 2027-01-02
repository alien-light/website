// Draws the scene on the graphics card: one rectangle for the field, then the Blender head, both through the same glyphs.
// The build puts the shaders and both models inside the script.
import shared from "./shared.glsl";
import fieldVertex from "./field.vert.glsl";
import fieldFragment from "./field.frag.glsl";
import headVertex from "./head.vert.glsl";
import headFragment from "./head.frag.glsl";
import headFile from "../../models/head.bin";
import studioFile from "../../models/studio.webp";
import { PAPER, RAMP } from "./colour.js";
import { drawSheet } from "./glyphs.js";

// As pack.py printed them
const VERTICES = 15772;
const PARTS = [
  { part: 0, corners: 51780 },
  { part: 1, corners: 1092, nudge: 0.012 },
  { part: 1, corners: 1092, nudge: 0.012 },
  { part: 2, corners: 6498, eye: 0 },
  { part: 2, corners: 6468, eye: 1 },
  { part: 3, corners: 10578, eye: 0, nudge: 0.06 },
  { part: 3, corners: 10458, eye: 1, nudge: 0.06 },
];

const unpack = async (file) => {
  const bytes = new Uint8Array(
    await new Response(new Blob([file]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer(),
  );
  let at = 0;
  const column = (count, Type, into = new Type(count), step = 1, start = 0) => {
    for (let i = 0, value = 0; i < count; i++) {
      const change = bytes[at + i] | (bytes[at + count + i] << 8);
      value += change & 1 ? -(change + 1) / 2 : change / 2;
      into[i * step + start] = value;
    }
    at += count * 2;
    return into;
  };
  const shape = new Int16Array(VERTICES * 6);
  for (let k = 0; k < 6; k++) column(VERTICES, Int16Array, shape, 6, k);
  return {
    shape,
    corners: column(
      PARTS.reduce((sum, { corners }) => sum + corners, 0),
      Uint16Array,
    ),
  };
};

const compile = (gl, vertex, fragment) => {
  const program = gl.createProgram();
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, shared + fragment],
  ]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw new Error(
      gl
        .getAttachedShaders(program)
        .map((s) => gl.getShaderInfoLog(s))
        .join("\n") || gl.getProgramInfoLog(program),
    );
  const at = {};
  for (let i = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i--;) {
    const { name } = gl.getActiveUniform(program, i);
    at[name.replace("[0]", "")] = gl.getUniformLocation(program, name);
  }
  return { program, at, attribute: (name) => gl.getAttribLocation(program, name) };
};

// Gives nothing back where there is no graphics card, unless told to draw `anyway`, however slowly
// Calls `changed` when the graphics card is lost, and again once it's back
export const createAlien = async (canvas, changed, anyway) => {
  const gl = canvas.getContext("webgl", {
    alpha: false,
    antialias: true,
    stencil: true,
    failIfMajorPerformanceCaveat: !anyway,
  });
  if (!gl) return null;
  const [{ shape, corners }, studio] = await Promise.all([unpack(headFile), createImageBitmap(new Blob([studioFile]))]);
  let field,
    head,
    buffers,
    density = 1,
    size,
    place,
    sheetTile,
    ready = false;

  const buffer = (data, target = gl.ARRAY_BUFFER) => {
    const made = gl.createBuffer();
    gl.bindBuffer(target, made);
    gl.bufferData(target, data, gl.STATIC_DRAW);
    return made;
  };
  const textures = [];
  const texture = (unit, image) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, (textures[unit] ??= gl.createTexture()));
    for (const [key, value] of [
      ["WRAP_S", "CLAMP_TO_EDGE"],
      ["WRAP_T", "CLAMP_TO_EDGE"],
      ["MIN_FILTER", "LINEAR"],
    ])
      gl.texParameteri(gl.TEXTURE_2D, gl["TEXTURE_" + key], gl[value]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  };
  const read = (location, count, type, scaled, stride, offset) => {
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, count, type, scaled, stride, offset);
  };

  const start = () => {
    textures.length = sheetTile = 0; // a lost graphics card takes them with it
    field = compile(gl, fieldVertex, fieldFragment);
    head = compile(gl, headVertex, headFragment);
    buffers = {
      field: buffer(new Float32Array([-1, -1, 3, -1, -1, 3])),
      shape: buffer(shape),
      corners: buffer(corners, gl.ELEMENT_ARRAY_BUFFER),
    };
    texture(0, studio);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.enable(gl.CULL_FACE);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    if (size) resize(size, place, density);
    ready = true;
  };

  const resize = (newSize, newPlace, newDensity) => {
    [size, place, density] = [newSize, newPlace, newDensity];
    canvas.width = Math.round(size.width * density);
    canvas.height = Math.round(size.height * density);
    gl.viewport(0, 0, canvas.width, canvas.height);
    const tile = Math.ceil(place.cell * density * 1.3);
    if (tile === sheetTile) return;
    texture(1, drawSheet((sheetTile = tile)));
  };

  // Gives back the canvas's memory until the next resize
  const rest = () => {
    size = null;
    canvas.width = canvas.height = 1;
  };

  const use = ({ program, at }, { time, heat, aim }) => {
    gl.useProgram(program);
    gl.uniform3f(at.head, place.x, size.height - place.y, place.radius);
    gl.uniform3fv(
      at.ramp,
      RAMP.flat().map((v) => v / 255),
    );
    gl.uniform3f(at.aim, aim[0], -aim[1], aim[2]);
    gl.uniform1i(at.sheet, 1);
    for (const [name, value] of Object.entries({ density, time, heat, cell: place.cell }))
      gl.uniform1f(at[name], value);
  };

  const drawField = (state) => {
    gl.disable(gl.DEPTH_TEST);
    use(field, state);
    gl.uniform3fv(
      field.at.paper,
      PAPER.map((v) => v / 255),
    );
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers.field);
    read(field.attribute("corner"), 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  // Copies the field without the head to a plain canvas, which takes far less memory than this one and is clear when emptied. Says whether it did.
  const copyField = (onto, state) => {
    if (!ready || gl.isContextLost()) return false;
    drawField(state);
    [onto.width, onto.height] = [canvas.width, canvas.height];
    onto.getContext("2d").drawImage(canvas, 0, 0);
    return true;
  };

  // Says whether it drew, so the picture is hidden only behind a drawn scene
  const draw = (state) => {
    if (!ready || gl.isContextLost()) return false;
    drawField(state);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.STENCIL_TEST);
    gl.clear(gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
    gl.stencilFunc(gl.ALWAYS, 1, 1);
    use(head, state);
    const [cy, sy, cl, sl] = [Math.cos(state.yaw), Math.sin(state.yaw), Math.cos(state.lift), Math.sin(state.lift)],
      scale = place.radius / 1.73;
    gl.uniformMatrix3fv(head.at.turn, false, [cy, sl * sy, -cl * sy, 0, cl, sl, sy, -sl * cy, cl * cy]);
    gl.uniform4f(
      head.at.frame,
      (place.x / size.width) * 2 - 1,
      1 - (place.y / size.height) * 2,
      (scale * 2) / size.width,
      (scale * 2) / size.height,
    );
    gl.uniform1i(head.at.studio, 0);
    gl.uniform1i(head.at.upright, state.upright);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers.shape);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers.corners);
    read(head.attribute("place"), 3, gl.SHORT, false, 12, 0);
    read(head.attribute("facing"), 2, gl.SHORT, false, 12, 6);
    read(head.attribute("rim"), 1, gl.SHORT, false, 12, 10);
    let from = 0;
    for (const { part, corners, eye, nudge = 0 } of PARTS) {
      gl.uniform1i(head.at.part, part);
      gl.uniform1f(head.at.nudge, nudge);
      gl.uniform1f(head.at.shut, state.lids[eye] ?? 0);
      if (part === 3) {
        // Light spills over the head, never past it
        gl.enable(gl.BLEND);
        gl.depthMask(false);
        gl.stencilFunc(gl.EQUAL, 1, 1);
      }
      gl.drawElements(gl.TRIANGLES, corners, gl.UNSIGNED_SHORT, from * 2);
      from += corners;
    }
    gl.disable(gl.BLEND);
    gl.disable(gl.STENCIL_TEST);
    gl.depthMask(true);
    return true;
  };

  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault(); // so the browser may give it back
    ready = false;
    changed();
  });
  canvas.addEventListener("webglcontextrestored", () => {
    start();
    changed();
  });
  start();
  return { resize, rest, copyField, draw };
};
