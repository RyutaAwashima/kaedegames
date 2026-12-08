(() => {
  const DEFAULT_SIT_TRANSITION_SECONDS = 0.7;
  const clips = {
    service: {
      label: "接客一連（案内〜片付け）",
      loop: false,
      stages: [
        { action: "walk", label: "来店・案内", pose: "standing", moving: true, duration: 1.8 },
        { action: "idle", label: "着席", pose: "sitting", duration: 1.4 },
        { action: "call", label: "注文を呼ぶ", pose: "sitting", duration: 1.5 },
        { action: "listen", label: "注文を聞く", pose: "sitting", duration: 1.5 },
        { action: "carry", label: "料理を運ぶ", pose: "standing", moving: true, duration: 1.7 },
        { action: "serve", label: "料理を置く", pose: "standing", duration: 1.4 },
        { action: "eat", label: "食事", pose: "sitting", duration: 2.2 },
        { action: "bill", label: "会計", pose: "sitting", duration: 1.5 },
        { action: "clean", label: "片付け", pose: "standing", duration: 1.5 },
        { action: "walk", label: "退店", pose: "standing", moving: true, duration: 1.8 },
      ],
    },
    walk: {
      label: "歩行",
      loop: true,
      stages: [{ action: "walk", label: "歩行", pose: "standing", moving: true, duration: 1.8 }],
    },
    "sit-stand": {
      label: "着席・立ち上がり",
      loop: true,
      stages: [
        { action: "idle", label: "着席", pose: "sitting", duration: 1.4 },
        { action: "idle", label: "立ち上がり", pose: "standing", duration: 1.4 },
      ],
    },
    call: {
      label: "注文を呼ぶ",
      loop: true,
      stages: [{ action: "call", label: "注文を呼ぶ", pose: "sitting", duration: 1.5 }],
    },
    listen: {
      label: "注文を聞く",
      loop: true,
      stages: [{ action: "listen", label: "注文を聞く", pose: "sitting", duration: 1.5 }],
    },
    carry: {
      label: "料理を運ぶ",
      loop: true,
      stages: [{ action: "carry", label: "料理を運ぶ", pose: "standing", moving: true, duration: 1.7 }],
    },
    serve: {
      label: "料理を置く",
      loop: true,
      stages: [{ action: "serve", label: "料理を置く", pose: "standing", duration: 1.4 }],
    },
    eat: {
      label: "食事",
      loop: true,
      stages: [{ action: "eat", label: "食事", pose: "sitting", duration: 2.2 }],
    },
    bill: {
      label: "会計",
      loop: true,
      stages: [{ action: "bill", label: "会計", pose: "sitting", duration: 1.5 }],
    },
    clean: {
      label: "片付け",
      loop: true,
      stages: [{ action: "clean", label: "片付け", pose: "standing", duration: 1.5 }],
    },
    impatient: {
      label: "動き（大）：店員を待ちきれない",
      loop: true,
      stages: [{ action: "impatient", label: "店員を呼び続ける", pose: "sitting", duration: 1.8 }],
    },
  };

  function createController(initialPose = "standing", sitTransitionSeconds = DEFAULT_SIT_TRANSITION_SECONDS) {
    let walkPhase = 0;
    let sittingProgress = initialPose === "sitting" ? 1 : 0;
    let activeClip;
    let stageIndex = 0;
    let stageTime = 0;
    let completed = false;

    return {
      play(name) {
        if (!Object.hasOwn(clips, name)) return false;
        activeClip = name;
        stageIndex = 0;
        stageTime = 0;
        completed = false;
        return true;
      },
      stop() {
        activeClip = undefined;
        stageIndex = 0;
        stageTime = 0;
        completed = false;
      },
      update(deltaTime, { pose: basePose = "standing" } = {}) {
        const elapsed = Math.max(0, Math.min(deltaTime, 0.05));
        let stage;
        if (activeClip) {
          const clip = clips[activeClip];
          stageTime += elapsed;
          while (stageTime >= clip.stages[stageIndex].duration) {
            stageTime -= clip.stages[stageIndex].duration;
            stageIndex++;
            if (stageIndex >= clip.stages.length) {
              if (clip.loop) {
                stageIndex = 0;
              } else {
                activeClip = undefined;
                stageIndex = 0;
                stageTime = 0;
                completed = true;
                break;
              }
            }
          }
          if (activeClip) stage = clip.stages[stageIndex];
        }

        const targetPose = stage?.pose || basePose;
        const moving = Boolean(stage?.moving);
        walkPhase += elapsed * (moving ? 10 : 2);
        const transitionStep = elapsed / sitTransitionSeconds;
        const targetProgress = targetPose === "sitting" ? 1 : 0;
        sittingProgress += Math.max(
          -transitionStep,
          Math.min(transitionStep, targetProgress - sittingProgress),
        );

        return {
          stride: moving ? Math.sin(walkPhase) : 0,
          sitProgress: sittingProgress * sittingProgress * (3 - 2 * sittingProgress),
          action: stage?.action || "idle",
          actionProgress: stage ? stageTime / stage.duration : 0,
          label: stage?.label || (completed ? "再生完了" : "停止"),
          playing: Boolean(activeClip),
          completed,
        };
      },
    };
  }

  const options = Object.entries(clips).map(([id, clip]) => ({ id, label: clip.label }));
  window.KaedeAvatarAnimation = { createController, options };
})();
