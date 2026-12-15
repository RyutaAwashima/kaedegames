(() => {
  const canvas = document.querySelector("#avatar-preview3d");
  const status = document.querySelector("#save-status");
  const gl = canvas.getContext("webgl", { antialias: true, alpha: false });

  if (!gl) {
    status.textContent = "3Dプレビューを利用できません。WebGL対応ブラウザーをご利用ください";
    return;
  }

  const vertexSource = `
    attribute vec3 aPosition;
    attribute vec3 aNormal;
    attribute vec2 aUv;
    uniform mat4 uViewProjection;
    uniform mat4 uModel;
    uniform vec3 uColor;
    varying float vLight;
    varying vec2 vUv;
    void main() {
      vec3 normal = normalize(mat3(uModel) * aNormal);
      vLight = 0.45 + 0.55 * max(dot(normal, normalize(vec3(-0.4, 0.85, 0.35))), 0.0);
      vUv = aUv;
      gl_Position = uViewProjection * uModel * vec4(aPosition, 1.0);
    }
  `;
  const fragmentSource = `
    precision mediump float;
    uniform vec3 uColor;
    uniform sampler2D uTexture;
    uniform bool uUseTexture;
    varying float vLight;
    varying vec2 vUv;
    void main() {
      if (uUseTexture) {
        vec4 texel = texture2D(uTexture, vUv);
        if (texel.a < 0.04) discard;
        gl_FragColor = vec4(texel.rgb * vLight, texel.a);
      } else {
        gl_FragColor = vec4(uColor * vLight, 1.0);
      }
    }
  `;

  function compileShader(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const message = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error(`WebGL shader error: ${message}`);
    }
    return shader;
  }

  const program = gl.createProgram();
  gl.attachShader(program, compileShader(gl.VERTEX_SHADER, vertexSource));
  gl.attachShader(program, compileShader(gl.FRAGMENT_SHADER, fragmentSource));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(`WebGL program error: ${gl.getProgramInfoLog(program)}`);
  }
  gl.useProgram(program);

  const attributes = {
    position: gl.getAttribLocation(program, "aPosition"),
    normal: gl.getAttribLocation(program, "aNormal"),
    uv: gl.getAttribLocation(program, "aUv"),
  };
  const uniforms = {
    viewProjection: gl.getUniformLocation(program, "uViewProjection"),
    model: gl.getUniformLocation(program, "uModel"),
    color: gl.getUniformLocation(program, "uColor"),
    useTexture: gl.getUniformLocation(program, "uUseTexture"),
    texture: gl.getUniformLocation(program, "uTexture"),
  };

  function createMesh(vertices) {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
    return { buffer, count: vertices.length / 6 };
  }

  function appendTriangle(vertices, a, b, c, normal) {
    for (const point of [a, b, c]) {
      vertices.push(...point, ...normal);
    }
  }

  function createCube() {
    const vertices = [];
    const faces = [
      [[0, 0, 1], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]],
      [[0, 0, -1], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]],
      [[1, 0, 0], [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]]],
      [[-1, 0, 0], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]]],
      [[0, 1, 0], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]]],
      [[0, -1, 0], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]],
    ];
    for (const [normal, corners] of faces) {
      appendTriangle(vertices, corners[0], corners[1], corners[2], normal);
      appendTriangle(vertices, corners[0], corners[2], corners[3], normal);
    }
    return createMesh(vertices);
  }

  function createCylinder(segments) {
    const vertices = [];
    for (let segment = 0; segment < segments; segment++) {
      const angle0 = 2 * Math.PI * segment / segments;
      const angle1 = 2 * Math.PI * (segment + 1) / segments;
      const a = [Math.cos(angle0), -1, Math.sin(angle0)];
      const b = [Math.cos(angle1), -1, Math.sin(angle1)];
      const c = [Math.cos(angle1), 1, Math.sin(angle1)];
      const d = [Math.cos(angle0), 1, Math.sin(angle0)];
      const normal = [Math.cos((angle0 + angle1) / 2), 0, Math.sin((angle0 + angle1) / 2)];
      appendTriangle(vertices, a, b, c, normal);
      appendTriangle(vertices, a, c, d, normal);
      appendTriangle(vertices, [0, -1, 0], b, a, [0, -1, 0]);
      appendTriangle(vertices, [0, 1, 0], d, c, [0, 1, 0]);
    }
    return createMesh(vertices);
  }

  function createSphere(segments, rings) {
    const vertices = [];
    const point = (phi, theta) => [
      Math.sin(phi) * Math.cos(theta),
      Math.cos(phi),
      Math.sin(phi) * Math.sin(theta),
    ];
    for (let ring = 0; ring < rings; ring++) {
      const phi0 = Math.PI * ring / rings;
      const phi1 = Math.PI * (ring + 1) / rings;
      for (let segment = 0; segment < segments; segment++) {
        const theta0 = 2 * Math.PI * segment / segments;
        const theta1 = 2 * Math.PI * (segment + 1) / segments;
        const a = point(phi0, theta0);
        const b = point(phi1, theta0);
        const c = point(phi1, theta1);
        const d = point(phi0, theta1);
        appendTriangle(vertices, a, b, c, a);
        appendTriangle(vertices, a, c, d, a);
      }
    }
    return createMesh(vertices);
  }

  const meshes = {
    cube: createCube(),
    sphere: createSphere(18, 12),
    cylinder: createCylinder(20),
    "hair-long": createMesh(window.KaedeAvatarModel.longHairMesh()),
  };

  function createFacePatch() {
    const vertices = [];
    const columns = 32;
    const rows = 36;
    const minX = -0.23;
    const minY = -0.17;
    const width = 0.46;
    const height = 0.34;
    const vertex = (column, row) => {
      const u = column / columns;
      const v = row / rows;
      const x = minX + u * width;
      const y = minY + v * height;
      const nx = x / 0.32;
      const ny = y / 0.27;
      const nz = Math.sqrt(Math.max(0.01, 1 - nx * nx - ny * ny));
      const normal = normalize([nx / 0.32, ny / 0.27, nz / 0.245]);
      return [x, y, 0.245 * nz + 0.0015, ...normal, u, v];
    };
    const triangle = (a, b, c) => vertices.push(...a, ...b, ...c);
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const bottomLeft = vertex(column, row);
        const bottomRight = vertex(column + 1, row);
        const topRight = vertex(column + 1, row + 1);
        const topLeft = vertex(column, row + 1);
        triangle(bottomLeft, bottomRight, topRight);
        triangle(bottomLeft, topRight, topLeft);
      }
    }
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
    return { buffer, count: vertices.length / 8 };
  }

  const faceMesh = createFacePatch();
  let faceTexture;
  let faceTextureKey = "";

  function identity() {
    return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  }

  function multiply(a, b) {
    const result = new Float32Array(16);
    for (let column = 0; column < 4; column++) {
      for (let row = 0; row < 4; row++) {
        for (let k = 0; k < 4; k++) {
          result[column * 4 + row] += a[k * 4 + row] * b[column * 4 + k];
        }
      }
    }
    return result;
  }

  function translation(x, y, z) {
    const matrix = identity();
    matrix[12] = x;
    matrix[13] = y;
    matrix[14] = z;
    return matrix;
  }

  function scaling(x, y, z) {
    const matrix = identity();
    matrix[0] = x;
    matrix[5] = y;
    matrix[10] = z;
    return matrix;
  }

  function rotationX(angle) {
    const matrix = identity();
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    matrix[5] = cosine;
    matrix[6] = sine;
    matrix[9] = -sine;
    matrix[10] = cosine;
    return matrix;
  }

  function rotationZ(angle) {
    const matrix = identity();
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    matrix[0] = cosine;
    matrix[1] = sine;
    matrix[4] = -sine;
    matrix[5] = cosine;
    return matrix;
  }

  function modelMatrix(position, scale, rotation = [0, 0, 0]) {
    return multiply(
      multiply(
        multiply(
          multiply(translation(...position), rotationZ(rotation[2])),
          rotationX(rotation[0]),
        ),
        rotationY(rotation[1]),
      ),
      scaling(...scale),
    );
  }

  function rotationY(angle) {
    const matrix = identity();
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    matrix[0] = cosine;
    matrix[2] = -sine;
    matrix[8] = sine;
    matrix[10] = cosine;
    return matrix;
  }

  function normalize(vector) {
    const length = Math.hypot(...vector) || 1;
    return vector.map(value => value / length);
  }

  function cross(a, b) {
    return [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0],
    ];
  }

  function dot(a, b) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  }

  function lookAt(eye, center) {
    const zAxis = normalize([eye[0] - center[0], eye[1] - center[1], eye[2] - center[2]]);
    const xAxis = normalize(cross([0, 1, 0], zAxis));
    const yAxis = cross(zAxis, xAxis);
    return new Float32Array([
      xAxis[0], yAxis[0], zAxis[0], 0,
      xAxis[1], yAxis[1], zAxis[1], 0,
      xAxis[2], yAxis[2], zAxis[2], 0,
      -dot(xAxis, eye), -dot(yAxis, eye), -dot(zAxis, eye), 1,
    ]);
  }

  function perspective(fieldOfView, aspect, near, far) {
    const f = 1 / Math.tan(fieldOfView / 2);
    const range = 1 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (near + far) * range, -1,
      0, 0, near * far * 2 * range, 0,
    ]);
  }

  function draw(mesh, model, color) {
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
    gl.enableVertexAttribArray(attributes.position);
    gl.enableVertexAttribArray(attributes.normal);
    gl.vertexAttribPointer(attributes.position, 3, gl.FLOAT, false, 24, 0);
    gl.vertexAttribPointer(attributes.normal, 3, gl.FLOAT, false, 24, 12);
    gl.uniform1i(uniforms.useTexture, 0);
    gl.uniformMatrix4fv(uniforms.model, false, model);
    gl.uniform3fv(uniforms.color, color);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
  }

  function drawFace(part, avatar) {
    const key = JSON.stringify([
      avatar.hairColor, avatar.eyeScale, avatar.eyeSpacing,
      avatar.eyeHeight, avatar.cheekAmount,
    ]);
    if (key !== faceTextureKey) {
      if (faceTexture) gl.deleteTexture(faceTexture);
      faceTexture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, faceTexture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, window.KaedeAvatarModel.faceTexture(avatar));
      faceTextureKey = key;
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, faceMesh.buffer);
    gl.enableVertexAttribArray(attributes.position);
    gl.enableVertexAttribArray(attributes.normal);
    gl.enableVertexAttribArray(attributes.uv);
    gl.vertexAttribPointer(attributes.position, 3, gl.FLOAT, false, 32, 0);
    gl.vertexAttribPointer(attributes.normal, 3, gl.FLOAT, false, 32, 12);
    gl.vertexAttribPointer(attributes.uv, 2, gl.FLOAT, false, 32, 24);
    gl.uniformMatrix4fv(uniforms.model, false, modelMatrix(part.position, part.scale));
    gl.uniform3fv(uniforms.color, [1, 1, 1]);
    gl.uniform1i(uniforms.useTexture, 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, faceTexture);
    gl.uniform1i(uniforms.texture, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLES, 0, faceMesh.count);
    gl.disable(gl.BLEND);
    gl.uniform1i(uniforms.useTexture, 0);
  }

  let yaw = 0.28;
  let pitch = 0.12;
  let distance = 4.5;
  let dragging = false;
  let previousPointer = [0, 0];

  canvas.addEventListener("pointerdown", event => {
    dragging = true;
    previousPointer = [event.clientX, event.clientY];
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", event => {
    if (!dragging) return;
    yaw += (event.clientX - previousPointer[0]) * 0.008;
    pitch = Math.max(-0.2, Math.min(0.65, pitch + (event.clientY - previousPointer[1]) * 0.006));
    previousPointer = [event.clientX, event.clientY];
  });
  canvas.addEventListener("pointerup", () => { dragging = false; });
  canvas.addEventListener("pointercancel", () => { dragging = false; });
  canvas.addEventListener("wheel", event => {
    event.preventDefault();
    distance = Math.max(3.1, Math.min(6.5, distance + event.deltaY * 0.004));
  }, { passive: false });

  function resize() {
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.floor(canvas.clientWidth * pixelRatio);
    const height = Math.floor(canvas.clientHeight * pixelRatio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    }
  }

  function readAvatar() {
    const role = document.querySelector('[data-role][aria-pressed="true"]')?.dataset.role || "player";
    const formData = new FormData(document.querySelector("#avatar-form"));
    const avatar = Object.fromEntries(formData.entries());
    return window.KaedeAvatarModel.normalize({ [role]: avatar })[role];
  }

  const animation = window.KaedeAvatarAnimation.createController(readAvatar().pose);
  const clipSelector = document.querySelector("#animation-clip");
  const animationStatus = document.querySelector("#animation-status");
  for (const clip of window.KaedeAvatarAnimation.options) {
    const option = document.createElement("option");
    option.value = clip.id;
    option.textContent = clip.label;
    clipSelector.append(option);
  }
  document.querySelector("#play-animation").addEventListener("click", () => {
    if (!animation.play(clipSelector.value)) {
      throw new Error(`Unknown avatar animation clip: ${clipSelector.value}`);
    }
  });
  document.querySelector("#stop-animation").addEventListener("click", () => animation.stop());
  let previousFrame = 0;

  function render(timestamp) {
    const deltaTime = Math.min((timestamp - previousFrame) / 1000 || 0, 0.05);
    previousFrame = timestamp;
    resize();
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const eye = [
      Math.sin(yaw) * distance * Math.cos(pitch),
      1.2 + distance * Math.sin(pitch),
      Math.cos(yaw) * distance * Math.cos(pitch),
    ];
    const viewProjection = multiply(
      perspective(Math.PI / 4.2, canvas.width / canvas.height, 0.1, 50),
      lookAt(eye, [0, 1.15, 0]),
    );
    gl.uniformMatrix4fv(uniforms.viewProjection, false, viewProjection);

    draw(meshes.cube, modelMatrix([0, -0.035, 0], [1.5, 0.035, 1.5]), [0.20, 0.31, 0.29]);
    draw(meshes.sphere, modelMatrix([0, 0.04, 0], [0.72, 0.06, 0.72]), [0.78, 0.71, 0.55]);
    const avatar = readAvatar();
    const pose = animation.update(deltaTime, { pose: avatar.pose });
    const statusText = pose.playing
      ? `再生中: ${pose.label}`
      : pose.completed ? "接客一連のサンプルが完了しました" : "停止中";
    if (animationStatus.textContent !== statusText) animationStatus.textContent = statusText;
    const role = document.querySelector('[data-role][aria-pressed="true"]')?.dataset.role;
    if (role === "customer") {
      for (const part of window.KaedeAvatarModel.chairParts()) {
        draw(meshes[part.mesh], modelMatrix(part.position, part.scale), part.color);
      }
    }
    for (const part of window.KaedeAvatarModel.parts(
      avatar,
      pose.stride,
      avatar.pose,
      pose.sitProgress,
      pose.action,
      pose.actionProgress,
    )) {
      if (part.mesh === "face") {
        drawFace(part, avatar);
      } else {
        draw(meshes[part.mesh], modelMatrix(part.position, part.scale, part.rotation), part.color);
      }
    }
    requestAnimationFrame(render);
  }

  try {
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0.08, 0.15, 0.15, 1);
    render();
  } catch (error) {
    console.error("Could not render the avatar preview.", error);
    status.textContent = "3Dプレビューを描画できませんでした";
  }
})();
