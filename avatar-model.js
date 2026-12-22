(() => {
  const defaults = {
    player: {
      name: "スタッフ",
      skinTone: "#f2c9a5",
      hairStyle: "short",
      hairColor: "#3c2923",
      outfitStyle: "uniform",
      outfitColor: "#287a68",
      bottomColor: "#273747",
      accessory: "none",
      pose: "standing",
      headScale: 1,
      eyeScale: 1,
      eyeSpacing: 1,
      eyeHeight: 0,
      cheekAmount: 0.45,
    },
    customer: {
      name: "お客さん",
      skinTone: "#d9a77f",
      hairStyle: "long",
      hairColor: "#30251f",
      outfitStyle: "casual",
      outfitColor: "#c97852",
      bottomColor: "#414e63",
      accessory: "none",
      pose: "sitting",
      headScale: 1,
      eyeScale: 1,
      eyeSpacing: 1,
      eyeHeight: 0,
      cheekAmount: 0.45,
    },
  };

  const presets = {
    classic: {
      skinTone: "#f2c9a5", hairStyle: "short", hairColor: "#3c2923",
      outfitStyle: "uniform", outfitColor: "#287a68", bottomColor: "#273747", accessory: "none",
    },
    garden: {
      skinTone: "#d9a77f", hairStyle: "bun", hairColor: "#5c3828",
      outfitStyle: "casual", outfitColor: "#839d61", bottomColor: "#384a40", accessory: "none",
    },
    sunset: {
      skinTone: "#ae7455", hairStyle: "curly", hairColor: "#231b1a",
      outfitStyle: "formal", outfitColor: "#b86f58", bottomColor: "#343047", accessory: "glasses",
    },
  };

  const validHairStyles = new Set(["short", "long", "curly", "bun"]);
  const validOutfitStyles = new Set(["uniform", "casual", "formal"]);
  const validAccessories = new Set(["none", "glasses", "hat"]);
  const validPoses = new Set(["standing", "sitting"]);
  const faceParameterRanges = {
    headScale: [0.85, 1.2],
    eyeScale: [0.65, 1.55],
    eyeSpacing: [0.7, 1.4],
    eyeHeight: [-0.08, 0.08],
    cheekAmount: [0, 1],
  };
  const colorPattern = /^#[\da-f]{6}$/i;

  function normalize(saved) {
    return Object.fromEntries(Object.keys(defaults).map(role => {
      const candidate = saved?.[role];
      const avatar = { ...defaults[role] };
      if (!candidate || typeof candidate !== "object") return [role, avatar];

      if (typeof candidate.name === "string") avatar.name = candidate.name.slice(0, 16);
      for (const key of ["skinTone", "hairColor", "outfitColor", "bottomColor"]) {
        if (typeof candidate[key] === "string" && colorPattern.test(candidate[key])) {
          avatar[key] = candidate[key];
        }
      }
      if (validHairStyles.has(candidate.hairStyle)) avatar.hairStyle = candidate.hairStyle;
      if (validOutfitStyles.has(candidate.outfitStyle)) avatar.outfitStyle = candidate.outfitStyle;
      if (validAccessories.has(candidate.accessory)) avatar.accessory = candidate.accessory;
      if (validPoses.has(candidate.pose)) avatar.pose = candidate.pose;
      for (const [key, [minimum, maximum]] of Object.entries(faceParameterRanges)) {
        const value = Number(candidate[key]);
        if (Number.isFinite(value)) avatar[key] = Math.max(minimum, Math.min(maximum, value));
      }
      return [role, avatar];
    }));
  }

  function color(hex) {
    const value = Number.parseInt(hex.slice(1), 16);
    return [(value >> 16 & 255) / 255, (value >> 8 & 255) / 255, (value & 255) / 255];
  }

  function ringMesh(rings, columns) {
    const vertices = [];
    const vertex = (row, column) => {
      const [y, width, depth] = rings[row];
      const [previousY, previousWidth, previousDepth] = rings[Math.max(0, row - 1)];
      const [nextY, nextWidth, nextDepth] = rings[Math.min(rings.length - 1, row + 1)];
      const angle = 2 * Math.PI * column / columns;
      const x = Math.sin(angle);
      const z = Math.cos(angle);
      const normal = [
        x / width,
        -(x * x * (nextWidth - previousWidth) / width + z * z * (nextDepth - previousDepth) / depth) / (nextY - previousY),
        z / depth,
      ];
      const length = Math.hypot(...normal);
      return [width * x, y, depth * z, ...normal.map(value => value / length)];
    };
    for (let row = 0; row < rings.length - 1; row++) {
      for (let column = 0; column < columns; column++) {
        const a = vertex(row, column);
        const b = vertex(row + 1, column);
        const c = vertex(row + 1, column + 1);
        const d = vertex(row, column + 1);
        vertices.push(...a, ...b, ...c, ...a, ...c, ...d);
      }
    }
    for (const [row, direction] of [[0, -1], [rings.length - 1, 1]]) {
      const [y, width, depth] = rings[row];
      for (let column = 0; column < columns; column++) {
        const angle = 2 * Math.PI * column / columns;
        const nextAngle = 2 * Math.PI * (column + 1) / columns;
        const center = [0, y, 0, 0, direction, 0];
        const a = [width * Math.sin(angle), y, depth * Math.cos(angle), 0, direction, 0];
        const b = [width * Math.sin(nextAngle), y, depth * Math.cos(nextAngle), 0, direction, 0];
        vertices.push(...center, ...(direction === 1 ? a : b), ...(direction === 1 ? b : a));
      }
    }
    return vertices;
  }

  function torsoMesh() {
    return ringMesh([
      [-0.31, 0.265, 0.145], [-0.23, 0.27, 0.15], [-0.10, 0.26, 0.15],
      [0.04, 0.275, 0.16], [0.18, 0.30, 0.16], [0.26, 0.30, 0.15],
      [0.31, 0.19, 0.10],
    ], 32);
  }

  function limbMesh() {
    return ringMesh([
      [-1, 0.78, 0.78], [-0.9, 1, 1], [-0.6, 1, 1],
      [0.6, 0.9, 0.9], [0.9, 0.82, 0.82], [1, 0.64, 0.64],
    ], 16);
  }

  function jawWidth(y) {
    return 1 + 0.65 * Math.min(y, 0);
  }

  function faceProjection(x, y) {
    const ring = 1 - (y / 0.27) ** 2;
    if (ring <= 0) return 0;
    const width = 0.32 * jawWidth(y);
    const across = Math.max(0, 1 - x * x / (width * width * ring));
    const fade = Math.max(0, Math.min(1, (0.2 - y) / 0.25));
    const chin = Math.max(0, Math.min(1, (-y - 0.1) / 0.12));
    const projection = 0.065 * fade * fade * (3 - 2 * fade) + 0.015 * chin * chin * (3 - 2 * chin);
    return projection * across * across;
  }

  function faceDepth(x, y) {
    const nx = x / (0.32 * jawWidth(y));
    const ny = y / 0.27;
    return 0.245 * Math.sqrt(Math.max(0.01, 1 - nx * nx - ny * ny));
  }

  function headNormal(x, y, z) {
    const width = jawWidth(y);
    const slope = y < 0 ? 0.65 : 0;
    const epsilon = 0.00001;
    const front = z > 0;
    const projectionX = front
      ? (faceProjection(x + epsilon, y) - faceProjection(x - epsilon, y)) / (2 * epsilon)
      : 0;
    const projectionY = front
      ? (faceProjection(x, y + epsilon) - faceProjection(x, y - epsilon)) / (2 * epsilon)
      : 0;
    const normal = [
      x / (0.32 ** 2 * width ** 2) - z * projectionX / 0.245 ** 2,
      y / 0.27 ** 2 - x * x * slope / (0.32 ** 2 * width ** 3) - z * projectionY / 0.245 ** 2,
      z / 0.245 ** 2,
    ];
    const length = Math.hypot(...normal);
    return normal.map(value => value / length);
  }

  function headMesh() {
    const vertices = [];
    const columns = 40;
    const rows = 32;
    const vertex = (row, column) => {
      const angle = 2 * Math.PI * column / columns;
      const bottomY = -0.215 - 0.04 * Math.cos(angle);
      const phi = Math.acos(bottomY / 0.27) * row / rows;
      const y = 0.27 * Math.cos(phi);
      const x = 0.32 * jawWidth(y) * Math.sin(phi) * Math.sin(angle);
      const z = 0.245 * Math.sin(phi) * Math.cos(angle);
      return [x, y, z + (z > 0 ? faceProjection(x, y) : 0), ...headNormal(x, y, z)];
    };
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const a = vertex(row, column);
        const b = vertex(row + 1, column);
        const c = vertex(row + 1, column + 1);
        const d = vertex(row, column + 1);
        vertices.push(...a, ...b, ...c, ...a, ...c, ...d);
      }
    }
    const center = [0, -0.215, 0];
    for (let column = 0; column < columns; column++) {
      const a = vertex(rows, column);
      const b = vertex(rows, column + 1);
      const u = b.slice(0, 3).map((value, i) => value - center[i]);
      const v = a.slice(0, 3).map((value, i) => value - center[i]);
      const normal = [
        u[1] * v[2] - u[2] * v[1],
        u[2] * v[0] - u[0] * v[2],
        u[0] * v[1] - u[1] * v[0],
      ];
      const length = Math.hypot(...normal);
      const unit = normal.map(value => value / length);
      vertices.push(...center, ...unit, ...b.slice(0, 3), ...unit, ...a.slice(0, 3), ...unit);
    }
    return vertices;
  }

  function facePatchMesh() {
    const vertices = [];
    const columns = 32;
    const rows = 36;
    const vertex = (column, row) => {
      const u = column / columns;
      const v = row / rows;
      const x = -0.23 + u * 0.46;
      const y = -0.17 + v * 0.34;
      const z = faceDepth(x, y);
      return [x, y, z + faceProjection(x, y) + 0.002, ...headNormal(x, y, z), u, v];
    };
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const a = vertex(column, row);
        const b = vertex(column + 1, row);
        const c = vertex(column + 1, row + 1);
        const d = vertex(column, row + 1);
        vertices.push(...a, ...b, ...c, ...a, ...c, ...d);
      }
    }
    return vertices;
  }

  function longHairMesh() {
    const vertices = [];
    const columns = 32;
    const capRows = 10;
    const skirtRows = 6;
    const point = (column, row) => {
      const angle = 2 * Math.PI * column / columns;
      const side = (1 - Math.cos(angle)) / 2;
      const fade = Math.max(0, Math.min(1, (side - 0.12) / 0.22));
      const coverage = fade * fade * (3 - 2 * fade);
      const edge = 1.35 + 0.25 * coverage;
      const phi = edge * Math.min(row / capRows, 1);
      const length = Math.max(0, (row - capRows) / skirtRows);
      const taper = 1 - 0.12 * length * coverage;
      return [
        0.34 * Math.sin(phi) * Math.sin(angle) * taper,
        0.29 * Math.cos(phi) - 0.52 * length * coverage,
        0.265 * Math.sin(phi) * Math.cos(angle) * taper,
      ];
    };
    const triangle = (a, b, c) => {
      const u = b.map((value, i) => value - a[i]);
      const v = c.map((value, i) => value - a[i]);
      const normal = [
        u[1] * v[2] - u[2] * v[1],
        u[2] * v[0] - u[0] * v[2],
        u[0] * v[1] - u[1] * v[0],
      ];
      const length = Math.hypot(...normal);
      if (length < 1e-10) return;
      for (const vertex of [a, b, c]) {
        vertices.push(...vertex, ...normal.map(value => value / length));
      }
    };
    for (let row = 0; row < capRows + skirtRows; row++) {
      for (let column = 0; column < columns; column++) {
        const a = point(column, row);
        const b = point(column, row + 1);
        const c = point(column + 1, row + 1);
        const d = point(column + 1, row);
        triangle(a, b, c);
        triangle(a, c, d);
      }
    }
    return vertices;
  }

  function faceTexture(avatar) {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const context = canvas.getContext("2d");
    const eyeScale = avatar.eyeScale || 1;
    const eyeSpacing = avatar.eyeSpacing || 1;
    const eyeHeight = avatar.eyeHeight || 0;
    const cheekAmount = avatar.cheekAmount ?? 0.45;
    const minX = -0.23;
    const maxX = 0.23;
    const minY = -0.17;
    const maxY = 0.17;
    const point = (x, y) => ({
      x: (x - minX) / (maxX - minX) * canvas.width,
      y: (1 - (y - minY) / (maxY - minY)) * canvas.height,
    });

    for (const side of [-1, 1]) {
      const eye = point(side * 0.125 * eyeSpacing, 0.01 + eyeHeight);
      const width = 17 * eyeScale;
      const height = 18 * eyeScale;
      context.fillStyle = "#fff8ec";
      context.beginPath();
      context.ellipse(eye.x, eye.y, width, height, 0, 0, Math.PI * 2);
      context.fill();

      context.fillStyle = "#765348";
      context.beginPath();
      context.ellipse(eye.x, eye.y + 2 * eyeScale, width * 0.57, height * 0.72, 0, 0, Math.PI * 2);
      context.fill();

      context.fillStyle = "#211d1b";
      context.beginPath();
      context.ellipse(eye.x, eye.y + 2 * eyeScale, width * 0.34, height * 0.52, 0, 0, Math.PI * 2);
      context.fill();

      context.fillStyle = "#ffffff";
      context.beginPath();
      context.arc(eye.x - 3 * eyeScale, eye.y - 5 * eyeScale, 3 * eyeScale, 0, Math.PI * 2);
      context.fill();

      context.strokeStyle = avatar.hairColor;
      context.lineWidth = 3;
      context.lineCap = "round";
      context.beginPath();
      context.moveTo(eye.x - 14, eye.y - 25);
      context.quadraticCurveTo(eye.x, eye.y - 29, eye.x + 14, eye.y - 25);
      context.stroke();

      const cheek = point(side * 0.16, -0.075);
      const cheekRadius = 13 * cheekAmount;
      const blush = context.createRadialGradient(cheek.x, cheek.y, 0, cheek.x, cheek.y, cheekRadius || 1);
      blush.addColorStop(0, `rgba(226, 124, 137, ${cheekAmount * 0.42})`);
      blush.addColorStop(1, "rgba(226, 124, 137, 0)");
      context.fillStyle = blush;
      context.beginPath();
      context.arc(cheek.x, cheek.y, cheekRadius, 0, Math.PI * 2);
      context.fill();
    }

    const mouth = point(0, -0.12);
    context.strokeStyle = "#8b5148";
    context.lineWidth = 3;
    context.lineCap = "round";
    context.beginPath();
    context.moveTo(mouth.x - 11, mouth.y);
    context.quadraticCurveTo(mouth.x, mouth.y + 7, mouth.x + 11, mouth.y);
    context.stroke();

    return canvas;
  }

  function segmentTransform(start, end, radius, depth) {
    const direction = end.map((value, axis) => value - start[axis]);
    const length = Math.hypot(...direction);
    const horizontalLength = Math.hypot(direction[0], direction[1]);
    return {
      position: start.map((value, axis) => (value + end[axis]) / 2),
      scale: [radius, length / 2 + radius * 0.18, depth],
      rotation: [Math.atan2(direction[2], horizontalLength), 0, Math.atan2(-direction[0], direction[1])],
    };
  }

  function buildPoseParts(avatar, stride, pose, action = "idle", actionProgress = 0, segments) {
    const result = [];
    const add = (mesh, position, scale, hex, rotation = [0, 0, 0]) => {
      result.push({ mesh, position, scale, color: color(hex), rotation });
    };
    const addSegment = (start, end, radius, depth, hex, mesh = "sphere") => {
      const { position, scale, rotation } = segmentTransform(start, end, radius, depth);
      if (segments) segments[result.length] = { start, end, radius, depth };
      add(mesh, position, scale, hex, rotation);
    };
    const addJoint = (position, radius, hex) => add("sphere", position, [radius, radius, radius], hex);

    const impatiencePhase = action === "impatient" ? actionProgress * Math.PI * 4 : 0;
    const agitation = Math.sin(impatiencePhase);
    const torsoSway = action === "impatient" ? agitation * 0.12 : 0;
    const restlessBob = action === "impatient" ? Math.abs(agitation) * 0.075 : 0;
    const hipsY = (pose === "sitting" ? 0.91 : 0.98) + restlessBob * 0.35;
    const bodyBob = Math.abs(stride) * 0.045 + restlessBob;
    const shoulderY = hipsY + 0.62 + bodyBob;
    const neckY = shoulderY + 0.16;
    const headCenterY = neckY + 0.24;
    const headScale = avatar.headScale || 1;
    const pelvisScaleY = pose === "sitting" ? 0.17 : 0.15;

    add("cube", [torsoSway * 0.3, hipsY, 0], [0.30, pelvisScaleY, 0.15], avatar.bottomColor);
    const shirtColor = avatar.outfitStyle === "uniform" ? "#f4ead1" : avatar.outfitColor;
    add("torso", [torsoSway * 0.7, hipsY + 0.33 + bodyBob * 0.5, 0], [1, 1 + bodyBob / 0.62, 1], shirtColor);

    if (avatar.outfitStyle === "uniform") {
      add("cube", [torsoSway * 0.7, hipsY + 0.33 + bodyBob * 0.5, 0.16], [0.20, 0.28 * (1 + bodyBob / 0.62), 0.012], avatar.outfitColor);
    } else if (avatar.outfitStyle === "formal") {
      add("cube", [torsoSway, hipsY + 0.40 + bodyBob * 0.8, 0.169], [0.105, 0.20, 0.018], "#f1e9d8");
      add("cube", [torsoSway, hipsY + 0.35 + bodyBob * 0.7, 0.19], [0.04, 0.10, 0.012], "#9c5145");
    }

    for (const side of [-1, 1]) {
      const kick = action === "impatient"
        ? Math.sin(impatiencePhase * 1.5 + (side === 1 ? Math.PI : 0))
        : 0;
      const hip = [torsoSway * 0.3 + side * 0.17, hipsY - 0.06, 0];
      let knee;
      let ankle;
      let foot;
      if (pose === "sitting") {
        knee = [torsoSway * 0.3 + side * 0.19, hipsY - 0.19 + Math.max(0, kick) * 0.10, 0.39 + kick * 0.18];
        ankle = [torsoSway * 0.3 + side * 0.19, 0.23 + Math.max(0, kick) * 0.08, 0.39 - kick * 0.14];
        foot = [torsoSway * 0.3 + side * 0.19, 0.105 + Math.max(0, kick) * 0.12, 0.52 + kick * 0.18];
      } else {
        const gait = stride * 0.30 * side;
        const ankleZ = gait - Math.max(0, -gait) * 0.45;
        knee = [torsoSway * 0.3 + side * 0.19, 0.55, gait];
        ankle = [torsoSway * 0.3 + side * 0.19, 0.16, ankleZ];
        foot = [torsoSway * 0.3 + side * 0.19, 0.09, ankleZ + 0.10];
      }

      addSegment(hip, knee, 0.13, 0.14, avatar.bottomColor, "limb");
      addJoint(knee, 0.095, avatar.bottomColor);
      addSegment(knee, ankle, 0.105, 0.11, avatar.bottomColor, "limb");
      addJoint(ankle, 0.085, avatar.bottomColor);
      add("sphere", foot, [0.135, 0.075, 0.17], "#28363a");
      add("sphere", [foot[0], foot[1] - 0.05, foot[2] + 0.01], [0.105, 0.018, 0.13], "#ece9d8");

      const shoulder = [torsoSway + side * 0.30, shoulderY - 0.035, 0];
      const armSwing = -stride * 0.26 * side;
      let elbow = pose === "sitting"
        ? [torsoSway + side * 0.36, shoulderY - 0.32, 0.08]
        : [torsoSway + side * 0.36, shoulderY - 0.31, 0.025 + armSwing];
      const upperArmVector = elbow.map((value, axis) => value - shoulder[axis]);
      const followUpperArm = length => elbow.map(
        (value, axis) => value + upperArmVector[axis] * length,
      );
      let wrist = pose === "sitting"
        ? [torsoSway + side * 0.24, hipsY - 0.015, 0.29]
        : followUpperArm(0.84);
      let hand = pose === "sitting"
        ? [torsoSway + side * 0.19, hipsY - 0.06, 0.37]
        : followUpperArm(1.12);
      const pulse = (Math.sin(actionProgress * Math.PI * 2 - Math.PI / 2) + 1) / 2;
      if (action === "call" && side === 1) {
        const wave = Math.sin(actionProgress * Math.PI * 4) * 0.075;
        elbow = [side * 0.36, shoulderY - 0.12, 0.12];
        wrist = [side * 0.43, shoulderY + 0.18, 0.16 + wave];
        hand = [side * 0.44, shoulderY + 0.31, 0.19 + wave];
      } else if (action === "listen") {
        elbow = [side * 0.34, shoulderY - 0.27, 0.13];
        wrist = [side * 0.17, hipsY + 0.25 + pulse * 0.08, 0.34];
        hand = [side * 0.13, hipsY + 0.23 + pulse * 0.08, 0.44];
      } else if (action === "carry") {
        elbow = [side * 0.35, shoulderY - 0.25, 0.20];
        wrist = [side * 0.20, hipsY + 0.28, 0.36 + Math.abs(stride) * 0.09];
        hand = [side * 0.16, hipsY + 0.31, 0.44 + Math.abs(stride) * 0.09];
      } else if (action === "serve") {
        const reach = 0.5 - 0.5 * Math.cos(actionProgress * Math.PI * 2);
        elbow = [side * 0.35, shoulderY - 0.28, 0.16 + reach * 0.08];
        wrist = [side * 0.20, hipsY + 0.18 - reach * 0.24, 0.32 + reach * 0.28];
        hand = [side * 0.16, hipsY + 0.16 - reach * 0.24, 0.40 + reach * 0.30];
      } else if (action === "eat" && side === 1) {
        elbow = [side * 0.34, shoulderY - 0.30, 0.16];
        wrist = [side * 0.22, hipsY + 0.03 + pulse * 0.72, 0.31 + pulse * 0.08];
        hand = [side * 0.19, hipsY - 0.01 + pulse * 0.84, 0.37 + pulse * 0.10];
      } else if (action === "bill" && side === 1) {
        elbow = [side * 0.35, shoulderY - 0.27, 0.18];
        wrist = [side * 0.20, hipsY + 0.28, 0.32 + pulse * 0.22];
        hand = [side * 0.16, hipsY + 0.26, 0.40 + pulse * 0.25];
      } else if (action === "clean") {
        elbow = [side * 0.34, shoulderY - 0.32, 0.20];
        wrist = [side * 0.21, hipsY - 0.10, 0.42];
        hand = [side * 0.17, hipsY - 0.14, 0.52];
      } else if (action === "impatient") {
        const raise = (Math.sin(impatiencePhase * 1.5 + (side === 1 ? 0 : Math.PI)) + 1) / 2;
        const gesture = Math.sin(impatiencePhase * 3 + side * 0.8);
        elbow = [torsoSway + side * 0.39, shoulderY - 0.16 + raise * 0.10, 0.14];
        wrist = [torsoSway + side * 0.43, shoulderY - 0.02 + raise * 0.42, 0.20 + gesture * 0.06];
        hand = [torsoSway + side * 0.45, shoulderY + 0.08 + raise * 0.48, 0.25 + gesture * 0.08];
      }
      addJoint(shoulder, 0.07, shirtColor);
      addSegment(shoulder, elbow, 0.075, 0.08, shirtColor, "limb");
      addJoint(elbow, 0.057, avatar.skinTone);
      addSegment(elbow, wrist, 0.06, 0.062, avatar.skinTone, "limb");
      addJoint(wrist, 0.05, avatar.skinTone);
      add("sphere", hand, [0.058, 0.072, 0.052], avatar.skinTone);
    }

    const headX = torsoSway * 1.25;
    add("cylinder", [torsoSway, neckY - 0.03, 0], [0.085, 0.12, 0.085], avatar.skinTone);
    add("head", [headX, headCenterY, 0], [headScale, headScale, headScale], avatar.skinTone);
    add("sphere", [headX - 0.315 * headScale, headCenterY - 0.005 * headScale, 0], [0.06 * headScale, 0.08 * headScale, 0.065 * headScale], avatar.skinTone);
    add("sphere", [headX + 0.315 * headScale, headCenterY - 0.005 * headScale, 0], [0.06 * headScale, 0.08 * headScale, 0.065 * headScale], avatar.skinTone);
    result.push({
      mesh: "face",
      position: [headX, headCenterY, 0],
      scale: [headScale, headScale, headScale],
      color: [1, 1, 1],
    });

    if (avatar.hairStyle === "long") {
      add("hair-long", [headX, headCenterY, 0], [headScale, headScale, headScale], avatar.hairColor);
    } else {
      add("sphere", [headX, headCenterY + 0.17 * headScale, 0], [0.33 * headScale, 0.13 * headScale, 0.26 * headScale], avatar.hairColor);
      add("cube", [headX, headCenterY + 0.16 * headScale, 0.19 * headScale], [0.24 * headScale, 0.04 * headScale, 0.07 * headScale], avatar.hairColor);
    }
    if (avatar.hairStyle === "curly") {
      for (const [x, y, z] of [[-0.27, 0.07, 0.02], [-0.14, 0.18, 0], [0, 0.20, 0], [0.14, 0.18, 0], [0.27, 0.07, 0.02]]) {
        const position = [headX + x, headCenterY + y, z];
        add("sphere", position, [0.10, 0.08, 0.09], avatar.hairColor);
      }
    } else if (avatar.hairStyle === "bun") {
      add("sphere", [headX, headCenterY + 0.29, -0.035], [0.12, 0.12, 0.12], avatar.hairColor);
    }

    if (avatar.accessory === "glasses") {
      const glassesZ = (faceDepth(0, 0.015) + faceProjection(0, 0.015) + 0.02) * headScale;
      for (const side of [-1, 1]) {
        const lensX = headX + side * 0.125 * headScale;
        const lensY = headCenterY + 0.01 * headScale;
        for (const edge of [-1, 1]) {
          add("cube", [lensX, lensY + edge * 0.042 * headScale, glassesZ],
            [0.078 * headScale, 0.006 * headScale, 0.006 * headScale], "#263c39");
          add("cube", [lensX + edge * 0.078 * headScale, lensY, glassesZ],
            [0.006 * headScale, 0.042 * headScale, 0.006 * headScale], "#263c39");
        }
      }
      add("cube", [headX, headCenterY + 0.015 * headScale, glassesZ],
        [0.047 * headScale, 0.006 * headScale, 0.006 * headScale], "#263c39");
    } else if (avatar.accessory === "hat") {
      const hatColor = avatar.outfitStyle === "uniform" ? "#f4ead1" : avatar.outfitColor;
      add("cube", [headX, headCenterY + 0.29, 0], [0.32, 0.04, 0.27], hatColor);
      add("sphere", [headX, headCenterY + 0.35, 0], [0.23, 0.08, 0.19], hatColor);
    }

    return result;
  }

  function parts(
    avatar,
    stride = 0,
    pose = avatar.pose || "standing",
    sitProgress = pose === "sitting" ? 1 : 0,
    action = "idle",
    actionProgress = 0,
  ) {
    const progress = Math.max(0, Math.min(1, sitProgress));
    if (progress === 0) return buildPoseParts(avatar, stride, "standing", action, actionProgress);
    if (progress === 1) return buildPoseParts(avatar, 0, "sitting", action, actionProgress);

    const standingSegments = [];
    const sittingSegments = [];
    const standing = buildPoseParts(avatar, stride, "standing", action, actionProgress, standingSegments);
    const sitting = buildPoseParts(avatar, 0, "sitting", action, actionProgress, sittingSegments);
    return standing.map((part, index) => {
      const seatedPart = sitting[index];
      const blend = (from, to) => from.map((value, axis) => value + (to[axis] - value) * progress);
      const standingSegment = standingSegments[index];
      if (standingSegment) {
        const seatedSegment = sittingSegments[index];
        const transform = segmentTransform(
          blend(standingSegment.start, seatedSegment.start),
          blend(standingSegment.end, seatedSegment.end),
          standingSegment.radius,
          standingSegment.depth,
        );
        return { mesh: part.mesh, ...transform, color: blend(part.color, seatedPart.color) };
      }
      return {
        mesh: part.mesh,
        position: blend(part.position, seatedPart.position),
        scale: blend(part.scale, seatedPart.scale),
        color: blend(part.color, seatedPart.color),
        rotation: blend(part.rotation || [0, 0, 0], seatedPart.rotation || [0, 0, 0]),
      };
    });
  }

  function chairParts() {
    const wood = color("#704b35");
    const seat = color("#41645a");
    return [
      { mesh: "cube", position: [0, 0.73, -0.18], scale: [0.38, 0.055, 0.38], color: wood },
      { mesh: "cube", position: [0, 1.08, -0.49], scale: [0.38, 0.39, 0.055], color: seat },
      { mesh: "cube", position: [-0.30, 0.36, -0.45], scale: [0.045, 0.36, 0.045], color: wood },
      { mesh: "cube", position: [0.30, 0.36, -0.45], scale: [0.045, 0.36, 0.045], color: wood },
      { mesh: "cube", position: [-0.30, 0.36, 0.08], scale: [0.045, 0.36, 0.045], color: wood },
      { mesh: "cube", position: [0.30, 0.36, 0.08], scale: [0.045, 0.36, 0.045], color: wood },
    ];
  }

  window.KaedeAvatarModel = { defaults, presets, normalize, color, faceTexture, torsoMesh, limbMesh, headMesh, facePatchMesh, longHairMesh, parts, chairParts };
})();
