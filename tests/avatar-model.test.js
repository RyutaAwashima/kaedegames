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
