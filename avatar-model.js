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

    return canvas;
  }

  function buildPoseParts(avatar, stride, pose) {
    const result = [];
    const add = (mesh, position, scale, hex, rotation = [0, 0, 0]) => {
      result.push({ mesh, position, scale, color: color(hex), rotation });
    };
    const addSegment = (start, end, radius, depth, hex, mesh = "sphere") => {
      const direction = [end[0] - start[0], end[1] - start[1], end[2] - start[2]];
      const length = Math.hypot(...direction);
      const horizontalLength = Math.hypot(direction[0], direction[1]);
      const rotationZ = Math.atan2(-direction[0], direction[1]);
      const rotationX = Math.atan2(direction[2], horizontalLength);
      add(
        mesh,
        start.map((value, axis) => (value + end[axis]) / 2),
        [radius, length / 2 + radius * 0.18, depth],
        hex,
        [rotationX, 0, rotationZ],
      );
    };
    const addJoint = (position, radius, hex) => add("sphere", position, [radius, radius, radius], hex);

    const hipsY = pose === "sitting" ? 0.91 : 0.98;
    const bodyBob = Math.abs(stride) * 0.018;
    const shoulderY = hipsY + 0.62 + bodyBob;
    const neckY = shoulderY + 0.16;
    const headCenterY = neckY + 0.31;
    const headScale = avatar.headScale || 1;
    const pelvisScaleY = pose === "sitting" ? 0.17 : 0.15;

    add("cube", [0, hipsY, 0], [0.30, pelvisScaleY, 0.15], avatar.bottomColor);
    add("sphere", [0, hipsY + 0.22 + bodyBob * 0.4, 0], [0.26, 0.20, 0.14], avatar.outfitColor);
    add("sphere", [0, hipsY + 0.47 + bodyBob, 0], [0.32, 0.245, 0.16], avatar.outfitColor);
    add("sphere", [0, shoulderY - 0.015, 0], [0.36, 0.085, 0.15], avatar.outfitColor);

    if (avatar.outfitStyle === "uniform") {
      add("cube", [0, hipsY + 0.25 + bodyBob * 0.4, 0.147], [0.14, 0.12, 0.018], "#f4ead1");
      add("cube", [0, hipsY + 0.47 + bodyBob, 0.162], [0.095, 0.11, 0.018], "#f4ead1");
      add("cube", [0, hipsY + 0.35 + bodyBob * 0.7, 0.17], [0.012, 0.19, 0.01], avatar.outfitColor);
    } else if (avatar.outfitStyle === "formal") {
      add("cube", [0, hipsY + 0.40 + bodyBob * 0.8, 0.169], [0.105, 0.20, 0.018], "#f1e9d8");
      add("cube", [0, hipsY + 0.35 + bodyBob * 0.7, 0.19], [0.04, 0.10, 0.012], "#9c5145");
    }

    for (const side of [-1, 1]) {
      const hip = [side * 0.17, hipsY - 0.06, 0];
      let knee;
      let ankle;
      let foot;
      if (pose === "sitting") {
        knee = [side * 0.19, hipsY - 0.19, 0.39];
        ankle = [side * 0.19, 0.23, 0.39];
        foot = [side * 0.19, 0.105, 0.52];
      } else {
        const gait = stride * 0.16 * side;
        knee = [side * 0.19, 0.55, gait];
        ankle = [side * 0.19, 0.16, -gait * 0.45];
        foot = [side * 0.19, 0.09, 0.10 - gait * 0.45];
      }

      addSegment(hip, knee, 0.15, 0.16, avatar.bottomColor, "cube");
      addJoint(knee, 0.09, avatar.bottomColor);
      addSegment(knee, ankle, 0.095, 0.11, avatar.bottomColor, "cube");
      addJoint(ankle, 0.085, avatar.bottomColor);
      add("sphere", foot, [0.135, 0.075, 0.17], "#28363a");
      add("sphere", [foot[0], foot[1] - 0.05, foot[2] + 0.01], [0.105, 0.018, 0.13], "#ece9d8");

      const shoulder = [side * 0.30, shoulderY - 0.035, 0];
      const armSwing = -stride * 0.13 * side;
      const elbow = pose === "sitting"
        ? [side * 0.36, shoulderY - 0.32, 0.08]
        : [side * 0.36, shoulderY - 0.31, 0.025 + armSwing];
      const wrist = pose === "sitting"
        ? [side * 0.24, hipsY - 0.015, 0.29]
        : [side * 0.35, shoulderY - 0.57, 0.055 + armSwing * 0.8];
      const hand = pose === "sitting"
        ? [side * 0.19, hipsY - 0.06, 0.37]
        : [side * 0.35, shoulderY - 0.66, 0.075 + armSwing * 0.65];
      addJoint(shoulder, 0.075, avatar.outfitColor);
      addSegment(shoulder, elbow, 0.075, 0.08, avatar.outfitColor, "cube");
      addJoint(elbow, 0.065, avatar.skinTone);
      addSegment(elbow, wrist, 0.057, 0.062, avatar.skinTone, "cube");
      addJoint(wrist, 0.06, avatar.skinTone);
      add("sphere", hand, [0.065, 0.075, 0.07], avatar.skinTone);
    }

    add("cylinder", [0, neckY, 0], [0.085, 0.11, 0.085], avatar.skinTone);
    add("sphere", [0, headCenterY, 0], [0.32 * headScale, 0.27 * headScale, 0.245 * headScale], avatar.skinTone);
    add("sphere", [-0.315 * headScale, headCenterY - 0.005 * headScale, 0], [0.06 * headScale, 0.08 * headScale, 0.065 * headScale], avatar.skinTone);
    add("sphere", [0.315 * headScale, headCenterY - 0.005 * headScale, 0], [0.06 * headScale, 0.08 * headScale, 0.065 * headScale], avatar.skinTone);
    result.push({
      mesh: "face",
      position: [0, headCenterY, 0],
      scale: [headScale, headScale, headScale],
      color: [1, 1, 1],
    });

    add("sphere", [0, headCenterY + 0.17 * headScale, 0], [0.33 * headScale, 0.13 * headScale, 0.26 * headScale], avatar.hairColor);
    add("cube", [0, headCenterY + 0.09 * headScale, 0.19 * headScale], [0.24 * headScale, 0.075 * headScale, 0.07 * headScale], avatar.hairColor);
    if (avatar.hairStyle === "long") {
      add("cube", [-0.29, headCenterY - 0.22, 0], [0.07, 0.27, 0.20], avatar.hairColor);
      add("cube", [0.29, headCenterY - 0.22, 0], [0.07, 0.27, 0.20], avatar.hairColor);
    } else if (avatar.hairStyle === "curly") {
      for (const [x, y, z] of [[-0.27, 0.07, 0.02], [-0.14, 0.18, 0], [0, 0.20, 0], [0.14, 0.18, 0], [0.27, 0.07, 0.02]]) {
        const position = [x, headCenterY + y, z];
        add("sphere", position, [0.10, 0.08, 0.09], avatar.hairColor);
      }
    } else if (avatar.hairStyle === "bun") {
      add("sphere", [0, headCenterY + 0.29, -0.035], [0.12, 0.12, 0.12], avatar.hairColor);
    }

    if (avatar.accessory === "glasses") {
      add("cube", [-0.125, headCenterY + 0.01, 0.25], [0.078, 0.042, 0.012], "#263c39");
      add("cube", [0.125, headCenterY + 0.01, 0.25], [0.078, 0.042, 0.012], "#263c39");
      add("cube", [0, headCenterY + 0.015, 0.26], [0.035, 0.01, 0.01], "#263c39");
    } else if (avatar.accessory === "hat") {
      const hatColor = avatar.outfitStyle === "uniform" ? "#f4ead1" : avatar.outfitColor;
      add("cube", [0, headCenterY + 0.29, 0], [0.32, 0.04, 0.27], hatColor);
      add("sphere", [0, headCenterY + 0.35, 0], [0.23, 0.08, 0.19], hatColor);
    }

    return result;
  }

  function parts(avatar, stride = 0, pose = avatar.pose || "standing", sitProgress = pose === "sitting" ? 1 : 0) {
    const progress = Math.max(0, Math.min(1, sitProgress));
    if (progress === 0) return buildPoseParts(avatar, stride, "standing");
    if (progress === 1) return buildPoseParts(avatar, 0, "sitting");

    const standing = buildPoseParts(avatar, stride, "standing");
    const sitting = buildPoseParts(avatar, 0, "sitting");
    return standing.map((part, index) => {
      const seatedPart = sitting[index];
      const blend = (from, to) => from.map((value, axis) => value + (to[axis] - value) * progress);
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

  window.KaedeAvatarModel = { defaults, presets, normalize, color, faceTexture, parts, chairParts };
})();
