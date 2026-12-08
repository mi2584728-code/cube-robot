// =============================================================================
//  ROBOT - a Computer Graphics project in raw WebGL.
//
//  The file in order:
//    1. the canvas and the WebGL context
//    2. the two shaders
//    3. the square (two triangles) and the cube built from six squares
//    4. the matrix helpers
//    5. drawing one cube
//    6. the robot: every part placed by its parent's matrix
//    7. the camera
//    8. the buttons
//    9. the draw loop
// =============================================================================


// -----------------------------------------------------------------------------
// 1) THE CANVAS
// -----------------------------------------------------------------------------
const canvas = document.getElementById("gl");
const gl = canvas.getContext("webgl");

// The canvas is sized by CSS. The drawing buffer has to match that box, or the
// picture comes out stretched. This runs before every frame, so it also works
// when the phone turns or the window is resized.
function resizeCanvas() {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (width === 0 || height === 0) return;
  if (canvas.width === width && canvas.height === height) return;
  canvas.width = width;
  canvas.height = height;
  gl.viewport(0, 0, width, height);
}


// -----------------------------------------------------------------------------
// 2) THE SHADERS
//
//    The vertex shader places every vertex on the screen:
//
//        gl_Position = projection * view * model * position
//
//    uModel is different for every part of the robot. It is the matrix the
//    chain in section 6 builds. uCamera is projection * view, the same for
//    the whole frame.
//
//    The fragment shader colours every pixel. One light direction and one
//    normal per face gives flat shading.
// -----------------------------------------------------------------------------
const vertexSource = `
  attribute vec3 aPosition;
  attribute vec3 aNormal;

  uniform mat4 uModel;      // this part's place in the world
  uniform mat4 uCamera;     // projection * view

  varying vec3 vNormal;

  void main() {
    vNormal = mat3(uModel) * aNormal;
    gl_Position = uCamera * uModel * vec4(aPosition, 1.0);
  }`;

const fragmentSource = `
  precision mediump float;

  varying vec3 vNormal;
  uniform vec3 uColor;

  void main() {
    vec3 light = normalize(vec3(0.4, 0.9, 0.7));
    float shade = 0.4 + 0.6 * max(dot(normalize(vNormal), light), 0.0);
    gl_FragColor = vec4(uColor * shade, 1.0);
  }`;

// Compile one shader, and stop with the real message if it is broken.
function compileShader(type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader));
  }
  return shader;
}

// Link the two shaders into one program and switch it on.
const program = gl.createProgram();
gl.attachShader(program, compileShader(gl.VERTEX_SHADER, vertexSource));
gl.attachShader(program, compileShader(gl.FRAGMENT_SHADER, fragmentSource));
gl.linkProgram(program);
gl.useProgram(program);

// The addresses of the inputs the program reads.
const aPosition = gl.getAttribLocation(program, "aPosition");
const aNormal = gl.getAttribLocation(program, "aNormal");
const uModel = gl.getUniformLocation(program, "uModel");
const uCamera = gl.getUniformLocation(program, "uCamera");
const uColor = gl.getUniformLocation(program, "uColor");


// -----------------------------------------------------------------------------
// 3) THE SQUARE AND THE CUBE
//
//    A square is not a WebGL shape: it is two triangles, 0-1-2 and 0-2-3.
//    A cube is six squares, one per face. Each face stores its normal and the
//    four corners of its square.
// -----------------------------------------------------------------------------
const faces = [
  [[0, 0, 1],  [[-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5]]],   // front
  [[0, 0, -1], [[0.5, -0.5, -0.5], [-0.5, -0.5, -0.5], [-0.5, 0.5, -0.5], [0.5, 0.5, -0.5]]], // back
  [[1, 0, 0],  [[0.5, -0.5, 0.5], [0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [0.5, 0.5, 0.5]]],     // right
  [[-1, 0, 0], [[-0.5, -0.5, -0.5], [-0.5, -0.5, 0.5], [-0.5, 0.5, 0.5], [-0.5, 0.5, -0.5]]], // left
  [[0, 1, 0],  [[-0.5, 0.5, 0.5], [0.5, 0.5, 0.5], [0.5, 0.5, -0.5], [-0.5, 0.5, -0.5]]],     // top
  [[0, -1, 0], [[-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, -0.5, 0.5], [-0.5, -0.5, 0.5]]], // bottom
];

// Six numbers per vertex: the position, then the normal of its face.
const data = [];
for (const [normal, [a, b, c, d]] of faces) {
  for (const corner of [a, b, c, a, c, d]) {      // the square as two triangles
    data.push(corner[0], corner[1], corner[2], normal[0], normal[1], normal[2]);
  }
}

// Upload the cube to the GPU once. Every part of the robot reuses it.
const cubeBuffer = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, cubeBuffer);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);

// Tell the GPU how to read one vertex: position first, normal after it.
const stride = 6 * 4;
gl.enableVertexAttribArray(aPosition);
gl.vertexAttribPointer(aPosition, 3, gl.FLOAT, false, stride, 0);
gl.enableVertexAttribArray(aNormal);
gl.vertexAttribPointer(aNormal, 3, gl.FLOAT, false, stride, 3 * 4);


// -----------------------------------------------------------------------------
// 4) THE MATRIX HELPERS
//
//    A matrix is 16 numbers, stored column by column (the order WebGL reads).
//    multiply(a, b) means: apply b first, then a.
// -----------------------------------------------------------------------------
function translate(x, y, z) {
  return [1, 0, 0, 0,   0, 1, 0, 0,   0, 0, 1, 0,   x, y, z, 1];
}

function scale(x, y, z) {
  return [x, 0, 0, 0,   0, y, 0, 0,   0, 0, z, 0,   0, 0, 0, 1];
}

function rotateX(a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [1, 0, 0, 0,   0, c, s, 0,   0, -s, c, 0,   0, 0, 0, 1];
}

function rotateY(a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [c, 0, -s, 0,   0, 1, 0, 0,   s, 0, c, 0,   0, 0, 0, 1];
}

function rotateZ(a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [c, s, 0, 0,   -s, c, 0, 0,   0, 0, 1, 0,   0, 0, 0, 1];
}

function multiply(a, b) {
  const out = [];
  for (let column = 0; column < 4; column++) {
    for (let row = 0; row < 4; row++) {
      out[column * 4 + row] =
        a[row] * b[column * 4] + a[4 + row] * b[column * 4 + 1] +
        a[8 + row] * b[column * 4 + 2] + a[12 + row] * b[column * 4 + 3];
    }
  }
  return out;
}

// The perspective projection: far things look smaller.
function perspective(fov, aspect, near, far) {
  const f = 1 / Math.tan(fov / 2);
  const range = 1 / (near - far);
  return [f / aspect, 0, 0, 0,   0, f, 0, 0,
          0, 0, (far + near) * range, -1,   0, 0, 2 * far * near * range, 0];
}


// -----------------------------------------------------------------------------
// 5) DRAW ONE CUBE
//
//    The part is the cube, scaled to its size, then placed by the model matrix
//    the chain built. The scale is written second, so it happens first.
// -----------------------------------------------------------------------------
function drawCube(model, width, height, depth, color) {
  gl.uniformMatrix4fv(uModel, false, multiply(model, scale(width, height, depth)));
  gl.uniform3fv(uColor, color);
  gl.drawArrays(gl.TRIANGLES, 0, 36);
}


// -----------------------------------------------------------------------------
// 6) THE ROBOT          <-- this is the part to understand
//
//    pose holds one angle per joint. The buttons change them.
//
//    Every joint does the same three things:
//        1. start from its parent's matrix
//        2. translate to where the joint sits
//        3. multiply by that joint's rotation
//    Everything below a joint starts from the result, so a parent's rotation
//    carries its children with it. That is the whole idea of the project.
// -----------------------------------------------------------------------------
const pose = { turn: 0, head: 0, armR: 0, armL: 0, elbowR: 0, elbowL: 0, legR: 0, legL: 0 };
let walking = false;
let phase = 0;

const COLORS = {
  body: [0.86, 0.88, 0.93],
  head: [0.45, 0.72, 1.0],
  arm: [1.0, 0.68, 0.28],
  leg: [0.4, 0.82, 0.58],
};

function drawRobot() {
  // The extra angle the legs get while walking.
  const swing = walking ? Math.sin(phase) * 0.5 : 0;

  // The whole robot: one rotation around the vertical axis.
  const root = rotateY(pose.turn);

  // The body: lifted up so it stands above the ground.
  const body = multiply(root, translate(0, 1.55, 0));
  drawCube(body, 0.9, 1.1, 0.5, COLORS.body);

  // The head: a neck pivot on top of the body, then the head's own turn.
  const neck = multiply(body, translate(0, 0.55, 0));
  const head = multiply(multiply(neck, rotateY(pose.head)), translate(0, 0.3, 0));
  drawCube(head, 0.62, 0.5, 0.5, COLORS.head);

  // The right arm: a shoulder pivot on the body, then the arm's rotation.
  const shoulderR = multiply(body, translate(0.56, 0.4, 0));
  const armR = multiply(shoulderR, rotateZ(pose.armR));
  drawCube(multiply(armR, translate(0, -0.35, 0)), 0.22, 0.7, 0.22, COLORS.arm);

  // The right elbow: a pivot at the end of the upper arm, then its rotation.
  // It starts from armR, so the forearm follows the arm when the arm moves.
  const elbowR = multiply(multiply(armR, translate(0, -0.7, 0)), rotateX(-pose.elbowR));
  drawCube(multiply(elbowR, translate(0, -0.33, 0)), 0.2, 0.66, 0.2, COLORS.arm);

  // The left arm: the same chain, mirrored, so "up" is up on both sides.
  const shoulderL = multiply(body, translate(-0.56, 0.4, 0));
  const armL = multiply(shoulderL, rotateZ(-pose.armL));
  drawCube(multiply(armL, translate(0, -0.35, 0)), 0.22, 0.7, 0.22, COLORS.arm);

  const elbowL = multiply(multiply(armL, translate(0, -0.7, 0)), rotateX(-pose.elbowL));
  drawCube(multiply(elbowL, translate(0, -0.33, 0)), 0.2, 0.66, 0.2, COLORS.arm);

  // The right leg: a hip pivot under the body, then the leg's rotation.
  const hipR = multiply(body, translate(0.25, -0.55, 0));
  const legR = multiply(hipR, rotateX(-(pose.legR + swing)));
  drawCube(multiply(legR, translate(0, -0.4, 0)), 0.26, 0.8, 0.26, COLORS.leg);
  drawCube(multiply(legR, translate(0, -0.86, 0.06)), 0.3, 0.14, 0.46, COLORS.leg);

  // The left leg: the same, swinging the other way while walking.
  const hipL = multiply(body, translate(-0.25, -0.55, 0));
  const legL = multiply(hipL, rotateX(-(pose.legL - swing)));
  drawCube(multiply(legL, translate(0, -0.4, 0)), 0.26, 0.8, 0.26, COLORS.leg);
  drawCube(multiply(legL, translate(0, -0.86, 0.06)), 0.3, 0.14, 0.46, COLORS.leg);
}


// -----------------------------------------------------------------------------
// 7) THE CAMERA
//
//    A fixed camera in front of the robot, looking at the middle of it.
// -----------------------------------------------------------------------------
function cameraMatrix() {
  const aspect = canvas.width / canvas.height;
  return multiply(perspective(Math.PI / 4, aspect, 0.1, 100), translate(0, -1.35, -7));
}


// -----------------------------------------------------------------------------
// 8) THE BUTTONS
//
//    Each joint button carries the joint's name and the direction it turns.
//    One press is one small step.
// -----------------------------------------------------------------------------
const STEP = 0.12;   // radians per press, about 7 degrees

document.querySelectorAll("button[data-joint]").forEach(function (button) {
  button.addEventListener("click", function () {
    pose[button.dataset.joint] += Number(button.dataset.dir) * STEP;
  });
});

document.getElementById("walk").addEventListener("click", function () {
  walking = true;
});

document.getElementById("stop").addEventListener("click", function () {
  walking = false;
});

// Reset puts every joint back to zero, which is the pose the robot starts in.
document.getElementById("reset").addEventListener("click", function () {
  for (const joint in pose) pose[joint] = 0;
  walking = false;
});


// -----------------------------------------------------------------------------
// 9) THE DRAW LOOP
// -----------------------------------------------------------------------------
gl.enable(gl.DEPTH_TEST);
gl.clearColor(0.07, 0.08, 0.11, 1);

function drawFrame() {
  resizeCanvas();
  if (walking) phase += 0.08;     // move the walk one step further
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.uniformMatrix4fv(uCamera, false, cameraMatrix());
  drawRobot();
  requestAnimationFrame(drawFrame);
}

requestAnimationFrame(drawFrame);
