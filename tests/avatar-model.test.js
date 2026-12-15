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
  for (const [outfitStyle, firstShoulder] of [["uniform", 13], ["casual", 10], ["formal", 12]]) {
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
