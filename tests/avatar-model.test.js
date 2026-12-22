const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const window = {};
vm.runInNewContext(readFileSync(path.join(__dirname, "../avatar-model.js"), "utf8"), { window });
const model = window.KaedeAvatarModel;

function axisY([x, , z]) {
  return [-Math.sin(z) * Math.cos(x), Math.cos(z) * Math.cos(x), Math.sin(x)];
}

function subtract(a, b) {
  return a.map((value, index) => value - b[index]);
}

test("sitting transition keeps both arm segments aligned with their joints", () => {
  for (const [outfitStyle, firstShoulder] of [["uniform", 9], ["casual", 8], ["formal", 10]]) {
    const avatar = { ...model.defaults.customer, outfitStyle };
    const previousAxes = new Map();
    for (let step = 0; step <= 100; step++) {
      const parts = model.parts(avatar, 0, "sitting", step / 100);
      for (const shoulder of [firstShoulder, firstShoulder + 12]) {
        for (const [segment, start, end] of [[shoulder + 1, shoulder, shoulder + 2], [shoulder + 3, shoulder + 2, shoulder + 4]]) {
          const direction = subtract(parts[end].position, parts[start].position);
          const length = Math.hypot(...direction);
          const axis = axisY(parts[segment].rotation);
          const alignment = axis.reduce((sum, value, i) => sum + value * direction[i] / length, 0);
          assert.ok(alignment > 0.999999, `${outfitStyle} step ${step}: arm must point at its joints`);
          for (let i = 0; i < 3; i++) {
            assert.ok(Math.abs(parts[segment].position[i] - (parts[start].position[i] + parts[end].position[i]) / 2) < 1e-9);
          }
          const previous = previousAxes.get(segment);
          if (previous) {
            const dot = axis.reduce((sum, value, i) => sum + value * previous[i], 0);
            assert.ok(dot > 0.99, `${outfitStyle} step ${step}: arm must not spin between frames`);
          }
          previousAxes.set(segment, axis);
        }
      }
    }
  }
});

test("rounded limb segments stay connected to joints during motion", () => {
  const mesh = model.limbMesh();
  assert.ok(mesh.length > 0 && mesh.length % 18 === 0);
  const crossSection = new Set();
  for (let i = 0; i < mesh.length; i += 6) {
    assert.ok(mesh.slice(i, i + 6).every(Number.isFinite));
    assert.ok(Math.abs(Math.hypot(...mesh.slice(i + 3, i + 6)) - 1) < 1e-8);
    if (Math.abs(mesh[i + 1] + 0.6) < 1e-8) crossSection.add(mesh[i].toFixed(4));
  }
  assert.ok(crossSection.size > 4, "limb cross section must be rounded rather than box-shaped");
  const endRadius = end => {
    let radius = 0;
    for (let i = 0; i < mesh.length; i += 6) {
      if (Math.abs(mesh[i + 1] - end) < 1e-8) radius = Math.max(radius, Math.hypot(mesh[i], mesh[i + 2]));
    }
    return radius;
  };

  for (const [outfitStyle, firstShoulder] of [["uniform", 9], ["casual", 8], ["formal", 10]]) {
    const avatar = { ...model.defaults.customer, outfitStyle };
    for (const [stride, sitProgress, action, actionProgress] of [
      [0, 0, "idle", 0], [0.8, 0, "idle", 0], [-0.8, 0, "idle", 0],
      [0, 0.5, "idle", 0], [0, 1, "idle", 0], [0, 1, "impatient", 0.125],
    ]) {
      const parts = model.parts(avatar, stride, "sitting", sitProgress, action, actionProgress);
      for (const shoulder of [firstShoulder, firstShoulder + 12]) {
        const knee = parts[shoulder - 5];
        const ankle = parts[shoulder - 3];
        for (const [segment, end, start] of [
          [parts[shoulder - 6], knee, null],
          [parts[shoulder - 4], ankle, knee],
          [parts[shoulder + 1], parts[shoulder + 2], parts[shoulder]],
          [parts[shoulder + 3], parts[shoulder + 4], parts[shoulder + 2]],
        ]) {
          assert.equal(segment.mesh, "limb");
          const direction = subtract(end.position, start ? start.position : segment.position);
          const length = Math.hypot(...direction);
          const axis = axisY(segment.rotation);
          assert.ok(axis.reduce((sum, value, i) => sum + value * direction[i] / length, 0) > 0.999999);
          if (start) {
            assert.ok(segment.position.every((value, i) =>
              Math.abs(value - (start.position[i] + end.position[i]) / 2) < 1e-9));
          }
        }
        for (const [segment, joint, end] of [
          [parts[shoulder - 6], knee, 1],
          [parts[shoulder - 4], knee, -1],
          [parts[shoulder - 4], ankle, 1],
          [parts[shoulder + 1], parts[shoulder], -1],
          [parts[shoulder + 1], parts[shoulder + 2], 1],
          [parts[shoulder + 3], parts[shoulder + 2], -1],
          [parts[shoulder + 3], parts[shoulder + 4], 1],
        ]) {
          const extension = segment.scale[1] - Math.hypot(...subtract(joint.position, segment.position));
          const radius = endRadius(end) * Math.max(segment.scale[0], segment.scale[2]);
          assert.ok(Math.hypot(extension, radius) <= joint.scale[0] + 1e-9, "joint must cover the segment end");
        }
      }
    }
  }
});

test("torso and head meshes are finite and follow the avatar throughout pose transitions", () => {
  for (const mesh of [model.torsoMesh(), model.headMesh()]) {
    assert.ok(mesh.length > 0 && mesh.length % 18 === 0);
    for (let i = 0; i < mesh.length; i += 6) {
      assert.ok(mesh.slice(i, i + 6).every(Number.isFinite));
      assert.ok(Math.abs(Math.hypot(...mesh.slice(i + 3, i + 6)) - 1) < 1e-8);
    }
  }
  for (const outfitStyle of ["uniform", "casual", "formal"]) {
    for (const progress of [0, 0.25, 0.5, 0.75, 1]) {
      const avatar = { ...model.defaults.customer, outfitStyle, headScale: 1.2 };
      const parts = model.parts(avatar, 0.3, "sitting", progress, "impatient", 0.125);
      const torso = parts.filter(part => part.mesh === "torso");
      const head = parts.find(part => part.mesh === "head");
      const face = parts.find(part => part.mesh === "face");
      assert.equal(torso.length, 1);
      assert.deepEqual(Array.from(head.position), Array.from(face.position));
      assert.deepEqual(Array.from(head.scale), Array.from(face.scale));
      const shirtColor = outfitStyle === "uniform" ? "#f4ead1" : avatar.outfitColor;
      assert.deepEqual(Array.from(torso[0].color), Array.from(model.color(shirtColor)));
    }
  }
});

test("face patch follows the forward-projecting head surface", () => {
  const vertices = model.facePatchMesh();
  assert.ok(vertices.length > 0 && vertices.length % 24 === 0);
  for (let i = 0; i < vertices.length; i += 8) {
    const [x, y, z, nx, ny, nz, u, v] = vertices.slice(i, i + 8);
    assert.ok([x, y, z, nx, ny, nz, u, v].every(Number.isFinite));
    assert.ok(Math.abs(Math.hypot(nx, ny, nz) - 1) < 1e-8);
    assert.ok(u >= 0 && u <= 1 && v >= 0 && v <= 1);
  }

  const head = model.headMesh();
  for (const [targetX, targetY] of [[0, 0], [-0.1, 0], [0.1, 0], [0, -0.12], [0, -0.16], [0, 0.1]]) {
    let closest = 0;
    for (let i = 8; i < vertices.length; i += 8) {
      if (Math.hypot(vertices[i] - targetX, vertices[i + 1] - targetY) <
          Math.hypot(vertices[closest] - targetX, vertices[closest + 1] - targetY)) closest = i;
    }
    const [x, y, z] = vertices.slice(closest, closest + 3);
    let surface = -Infinity;
    for (let i = 0; i < head.length; i += 18) {
      const a = head.slice(i, i + 3);
      const b = head.slice(i + 6, i + 9);
      const c = head.slice(i + 12, i + 15);
      if (Math.min(a[2], b[2], c[2]) < 0) continue;
      const denominator = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
      if (Math.abs(denominator) < 1e-12) continue;
      const wa = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / denominator;
      const wb = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / denominator;
      const wc = 1 - wa - wb;
      if (Math.min(wa, wb, wc) >= -1e-9) surface = Math.max(surface, wa * a[2] + wb * b[2] + wc * c[2]);
    }
    assert.ok(z - surface > 0 && z - surface < 0.008, `face patch must follow the head at ${x}, ${y}`);
  }
});

test("lower face projects forward while the rear of the head remains rounded", () => {
  const mesh = model.headMesh();
  const positions = [];
  for (let i = 0; i < mesh.length; i += 6) {
    if (Math.abs(mesh[i]) < 1e-8 && Math.abs(mesh[i + 1] + 0.1) < 0.008) {
      positions.push(mesh.slice(i, i + 3));
    }
  }
  const front = Math.max(...positions.map(position => position[2]));
  const back = Math.min(...positions.map(position => position[2]));
  assert.ok(front + back > 0.04);
});

test("glasses remain in front of the face at each head size", () => {
  const patch = model.facePatchMesh();
  let faceFront = -Infinity;
  for (let i = 0; i < patch.length; i += 8) {
    if (Math.abs(patch[i + 1] - 0.01) < 0.045) faceFront = Math.max(faceFront, patch[i + 2]);
  }
  for (const headScale of [0.85, 1, 1.2]) {
    const avatar = { ...model.defaults.player, headScale, accessory: "glasses" };
    const parts = model.parts(avatar);
    const glassesColor = model.color("#263c39");
    const frames = parts.filter(part => part.mesh === "cube" &&
      part.color.every((value, i) => value === glassesColor[i]));
    assert.equal(frames.length, 9);
    for (const frame of frames) {
      assert.ok(frame.position[2] - frame.scale[2] > faceFront * headScale);
    }
  }
});

test("chin extends in front of the neck while remaining connected at each head size", () => {
  const vertices = model.headMesh();
  const bottomY = Math.min(...vertices.filter((_, index) => index % 6 === 1));
  const chinFront = Math.max(...vertices.filter((_, index) =>
    index % 6 === 2 && Math.abs(vertices[index - 1] - bottomY) < 1e-9));
  assert.ok(chinFront > 0.155 && chinFront < 0.17);
  for (const headScale of [0.85, 1, 1.2]) {
    for (const sitProgress of [0, 0.5, 1]) {
      const avatar = { ...model.defaults.customer, headScale };
      const parts = model.parts(avatar, 0, "sitting", sitProgress, "impatient", 0.125);
      const head = parts.find(part => part.mesh === "head");
      const neck = parts.find(part => part.mesh === "cylinder");
      const chinY = head.position[1] + bottomY * head.scale[1];
      assert.ok(chinY < neck.position[1] + neck.scale[1]);
      assert.ok(chinY > neck.position[1] - neck.scale[1]);
      assert.ok(head.position[2] + chinFront * head.scale[2] - neck.position[2] - neck.scale[2] > 0.02);
    }
  }
});

test("long hair forms one connected mesh covering the sides and back", () => {
  const vertices = model.longHairMesh();
  assert.ok(vertices.length > 0 && vertices.length % 18 === 0);
  const neighbors = new Map();
  const positions = [];
  for (let offset = 0; offset < vertices.length; offset += 18) {
    const triangle = [];
    for (let vertex = 0; vertex < 3; vertex++) {
      const start = offset + vertex * 6;
      const position = vertices.slice(start, start + 3);
      const normal = vertices.slice(start + 3, start + 6);
      assert.ok([...position, ...normal].every(Number.isFinite));
      assert.ok(Math.abs(Math.hypot(...normal) - 1) < 1e-8);
      positions.push(position);
      const key = position.map(value => value.toFixed(6)).join(",");
      if (!neighbors.has(key)) neighbors.set(key, new Set());
      triangle.push(key);
    }
    for (const key of triangle) {
      for (const other of triangle) neighbors.get(key).add(other);
    }
  }
  const visited = new Set();
  const pending = [neighbors.keys().next().value];
  while (pending.length) {
    const key = pending.pop();
    if (visited.has(key)) continue;
    visited.add(key);
    for (const neighbor of neighbors.get(key)) pending.push(neighbor);
  }
  assert.equal(visited.size, neighbors.size);
  assert.ok(positions.some(([x, y]) => x < -0.25 && y < -0.35));
  assert.ok(positions.some(([x, y]) => x > 0.25 && y < -0.35));
  assert.ok(positions.some(([x, y, z]) => Math.abs(x) < 0.01 && y < -0.35 && z < -0.2));
});

test("long hair follows the head size and movement without changing other hairstyles", () => {
  for (const headScale of [0.85, 1, 1.2]) {
    for (const sitProgress of [0, 0.5, 1]) {
      const avatar = { ...model.defaults.customer, headScale, hairColor: "#123456" };
      const parts = model.parts(avatar, 0, "sitting", sitProgress, "impatient", 0.125);
      const hair = parts.find(part => part.mesh === "hair-long");
      const face = parts.find(part => part.mesh === "face");
      assert.ok(hair);
      for (let axis = 0; axis < 3; axis++) {
        assert.ok(Math.abs(hair.position[axis] - face.position[axis]) < 1e-9);
        assert.ok(Math.abs(hair.scale[axis] - headScale) < 1e-9);
        assert.ok(Math.abs(hair.color[axis] - model.color(avatar.hairColor)[axis]) < 1e-9);
      }
    }
  }
  for (const hairStyle of ["short", "curly", "bun"]) {
    const avatar = { ...model.defaults.customer, hairStyle };
    assert.ok(!model.parts(avatar).some(part => part.mesh === "hair-long"));
  }
});
