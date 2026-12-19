/* ============================================================
   南港高工重機科互動探索網頁 — 三大工場互動模擬實驗室 (labs.js)
   1. 柴油引擎四行程模擬台 (Canvas)
   2. 液壓動力與帕斯卡倍力台 (Canvas)
   3. 02702 檢定術科：故障排除 + 外徑分厘卡精密量測 (Canvas)
   ============================================================ */

document.addEventListener("DOMContentLoaded", () => {
  initLabTabs();
  const dieselSim = initDieselLab();
  const hydraulicSim = initHydraulicLab();
  const microSim = initExamLab();

  // Keep canvas crisp on resize or tab reveal
  window.addEventListener("resize", () => {
    dieselSim.resize();
    hydraulicSim.resize();
    microSim.resize();
  });

  // Expose refresh hooks when tabs switch
  document.querySelectorAll(".lab-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      requestAnimationFrame(() => {
        dieselSim.resize();
        hydraulicSim.resize();
        microSim.resize();
      });
    });
  });

  document.querySelectorAll("[data-sublab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      requestAnimationFrame(() => microSim.resize());
    });
  });
});

function setupHiDPICanvas(canvas) {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.max(300, Math.round(rect.width));
  const height = Math.max(260, Math.round(rect.height));
  if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w: width, h: height };
}

function initLabTabs() {
  const tabs = document.querySelectorAll(".lab-tab");
  const panels = document.querySelectorAll(".lab-panel");

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const target = tab.dataset.lab;
      tabs.forEach((t) => {
        const act = t.dataset.lab === target;
        t.classList.toggle("active", act);
        t.setAttribute("aria-selected", String(act));
      });
      panels.forEach((p) => {
        p.classList.toggle("active", p.id === `lab-${target}`);
      });
    });
  });
}

/* ============================================================
   LAB 01: 柴油引擎四行程模擬台 (4-Stroke Diesel Engine)
   ============================================================ */
function initDieselLab() {
  const canvas = document.getElementById("diesel-canvas");
  const rpmSlider = document.getElementById("diesel-rpm");
  const rpmLabel = document.getElementById("diesel-rpm-label");
  const strokeOut = document.getElementById("diesel-stroke-name");
  const rpmOut = document.getElementById("diesel-rpm-val");
  const tempOut = document.getElementById("diesel-temp-val");
  const pressOut = document.getElementById("diesel-press-val");
  const playBtn = document.getElementById("diesel-play-btn");
  const slowBtn = document.getElementById("diesel-slow-btn");
  const strokeBtns = document.querySelectorAll("#diesel-stroke-btns .seg-btn");
  const explainBox = document.getElementById("diesel-explain");

  const strokeInfo = [
    {
      name: "1. 進氣行程",
      color: "#38bdf8",
      tipTitle: "💡 第一行程：進氣（只吸入純淨空氣！）",
      tipDesc: "進氣門打開、活塞向下移動，將大量純空氣（經增壓後壓力更高）吸入汽缸內。注意：此時柴油還沒噴入，跟汽油車混合氣進氣不同！"
    },
    {
      name: "2. 壓縮行程",
      color: "#f59e0b",
      tipTitle: "💡 第二行程：超高壓縮（無火星塞的關鍵！）",
      tipDesc: "進排氣門全關，活塞強力上行，壓縮比高達 18:1，把純空氣壓縮到 550–700°C 的高溫高壓狀態，溫度已遠超過柴油自燃點！"
    },
    {
      name: "3. 動力行程",
      color: "#ef4444",
      tipTitle: "💡 第三行程：高壓噴油 ＆ 壓燃爆發",
      tipDesc: "活塞到達上死點瞬間，高壓噴油嘴噴入霧化柴油，遇高溫空氣立即自燃爆發，產生巨大推力推動曲軸輸出高扭力！"
    },
    {
      name: "4. 排氣行程",
      color: "#94a3b8",
      tipTitle: "💡 第四行程：排氣清缸",
      tipDesc: "排氣門開啟、活塞再度上行，將燃燒後的高溫廢氣排出汽缸（常順道推動渦輪增壓器），準備迎接下一個四行程循環！"
    }
  ];

  let rpm = 1200;
  let speedFactor = 1; // 1 = normal visual speed, 0.25 = slow
  let lockedStroke = null; // null or 0..3
  let crankDeg = 30; // 0..720
  let lastTime = performance.now();
  let view = setupHiDPICanvas(canvas);

  const updateExplain = (idx) => {
    const info = strokeInfo[idx];
    explainBox.innerHTML = `<strong>${info.tipTitle}</strong>${info.tipDesc}`;
  };

  rpmSlider.addEventListener("input", () => {
    rpm = Number(rpmSlider.value);
    rpmLabel.textContent = `${rpm} RPM`;
  });

  playBtn.addEventListener("click", () => {
    lockedStroke = null;
    speedFactor = 1;
    playBtn.classList.add("active");
    slowBtn.classList.remove("active");
    strokeBtns.forEach((b) => b.classList.remove("active"));
  });

  slowBtn.addEventListener("click", () => {
    lockedStroke = null;
    speedFactor = 0.25;
    slowBtn.classList.add("active");
    playBtn.classList.remove("active");
    strokeBtns.forEach((b) => b.classList.remove("active"));
  });

  strokeBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      lockedStroke = Number(btn.dataset.stroke);
      crankDeg = lockedStroke * 180 + 95;
      playBtn.classList.remove("active");
      slowBtn.classList.remove("active");
      strokeBtns.forEach((b) => b.classList.toggle("active", b === btn));
      updateExplain(lockedStroke);
    });
  });

  function drawEngine(now) {
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    const panelVisible = document.getElementById("lab-diesel").classList.contains("active");
    if (panelVisible) {
      if (lockedStroke === null) {
        // Visually pleasing angular velocity scaled by RPM
        const degPerSec = (rpm / 600) * 145 * speedFactor;
        crankDeg = (crankDeg + degPerSec * dt) % 720;
      }

      const strokeIdx = Math.floor(crankDeg / 180) % 4;
      const strokeProg = (crankDeg % 180) / 180; // 0..1

      // Kinematics
      const rad = (crankDeg * Math.PI) / 180;
      const { ctx, w, h } = view;

      ctx.clearRect(0, 0, w, h);

      // Subtle blueprint grid
      ctx.strokeStyle = "rgba(56, 189, 248, 0.06)";
      ctx.lineWidth = 1;
      for (let gx = 0; gx < w; gx += 26) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, h);
        ctx.stroke();
      }
      for (let gy = 0; gy < h; gy += 26) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.stroke();
      }

      // Engine coordinates
      const cylCx = w * 0.38;
      const crankCy = h * 0.77;
      const crankR = Math.min(h * 0.135, 44);
      const rodLen = Math.min(h * 0.30, 102);
      const cylW = Math.min(w * 0.22, 114);
      const cylTop = crankCy - rodLen - crankR - 58;
      const cylBot = crankCy - rodLen + crankR + 24;

      // Piston pin Y (0 deg = TDC top, 180 deg = BDC bottom)
      const crankPinX = cylCx + Math.sin(rad) * crankR;
      const crankPinY = crankCy - Math.cos(rad) * crankR;
      const dx = crankPinX - cylCx;
      const pistonPinY = crankPinY - Math.sqrt(Math.max(100, rodLen * rodLen - dx * dx));
      const pistonTopY = pistonPinY - 26;

      // Valve lifts
      const intakeLift = strokeIdx === 0 ? Math.sin(strokeProg * Math.PI) * 14 : 0;
      const exhaustLift = strokeIdx === 3 ? Math.sin(strokeProg * Math.PI) * 14 : 0;

      // Gas color & physics readout
      let gasFill = "rgba(56, 189, 248, 0.2)";
      let tempC = 75;
      let pressMPa = 0.1;

      if (strokeIdx === 0) {
        gasFill = `rgba(56, 189, 248, ${0.18 + 0.16 * strokeProg})`;
        tempC = Math.round(65 + 25 * strokeProg);
        pressMPa = 0.1;
      } else if (strokeIdx === 1) {
        const heat = Math.pow(strokeProg, 2);
        gasFill = `rgba(${Math.round(56 + 195 * heat)}, ${Math.round(189 - 45 * heat)}, ${Math.round(248 - 220 * heat)}, ${0.28 + 0.42 * heat})`;
        tempC = Math.round(90 + 560 * heat);
        pressMPa = Number((0.12 + 4.4 * Math.pow(strokeProg, 2.4)).toFixed(1));
      } else if (strokeIdx === 2) {
        const burn = Math.max(0, 1 - strokeProg * 1.15);
        gasFill = `rgba(255, ${Math.round(180 - 105 * (1 - burn))}, 30, ${0.25 + 0.65 * burn})`;
        tempC = Math.round(1680 * burn + 520);
        pressMPa = Number((8.5 * Math.pow(1 - strokeProg * 0.88, 1.8) + 0.6).toFixed(1));
      } else {
        gasFill = `rgba(148, 163, 184, ${0.38 * (1 - strokeProg * 0.5)})`;
        tempC = Math.round(520 - 180 * strokeProg);
        pressMPa = Number((0.35 - 0.2 * strokeProg).toFixed(1));
      }

      // Intake & Exhaust Ports
      ctx.fillStyle = "#162235";
      ctx.strokeStyle = "#475569";
      ctx.lineWidth = 2;
      // Intake duct (left)
      ctx.beginPath();
      ctx.roundRect(cylCx - cylW / 2 - 58, cylTop - 36, 62, 26, 6);
      ctx.fill();
      ctx.stroke();
      // Exhaust duct (right)
      ctx.beginPath();
      ctx.roundRect(cylCx + cylW / 2 - 4, cylTop - 36, 62, 26, 6);
      ctx.fill();
      ctx.stroke();

      // Port labels
      ctx.font = "700 11px 'Noto Sans TC', sans-serif";
      ctx.fillStyle = "#7dd3fc";
      ctx.textAlign = "right";
      ctx.fillText("進氣道", cylCx - cylW / 2 - 12, cylTop - 44);
      ctx.fillStyle = "#cbd5e1";
      ctx.textAlign = "left";
      ctx.fillText("排氣道", cylCx + cylW / 2 + 12, cylTop - 44);

      // Crankcase housing
      ctx.beginPath();
      ctx.arc(cylCx, crankCy, crankR + 24, 0, Math.PI * 2);
      ctx.fillStyle = "#111c2e";
      ctx.fill();
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 3;
      ctx.stroke();

      // Cylinder walls
      ctx.fillStyle = "#0b1322";
      ctx.fillRect(cylCx - cylW / 2, cylTop, cylW, cylBot - cylTop);

      // Chamber gas fill
      const chamberH = Math.max(4, pistonTopY - cylTop);
      ctx.fillStyle = gasFill;
      ctx.fillRect(cylCx - cylW / 2 + 2, cylTop + 2, cylW - 4, chamberH);

      // Intake air flow animation
      if (strokeIdx === 0) {
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(cylCx - cylW / 2 - 46, cylTop - 23);
        ctx.lineTo(cylCx - cylW / 4, cylTop - 23);
        ctx.lineTo(cylCx - cylW / 4, cylTop + 28 + strokeProg * 28);
        ctx.stroke();
      }

      // Diesel high-pressure injector spray cone (near TDC -> early power stroke)
      if ((crankDeg >= 346 && crankDeg <= 435) || lockedStroke === 2) {
        const sprayAlpha = lockedStroke === 2 ? 0.92 : Math.sin(((crankDeg - 346) / 89) * Math.PI);
        const grad = ctx.createRadialGradient(cylCx, cylTop + 6, 3, cylCx, cylTop + 34, 46);
        grad.addColorStop(0, `rgba(255, 250, 190, ${sprayAlpha})`);
        grad.addColorStop(0.5, `rgba(245, 166, 35, ${sprayAlpha * 0.85})`);
        grad.addColorStop(1, "rgba(239, 68, 68, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(cylCx, cylTop + 4);
        ctx.lineTo(cylCx - 34, cylTop + 44);
        ctx.lineTo(cylCx + 34, cylTop + 44);
        ctx.closePath();
        ctx.fill();
      }

      // Exhaust plume animation
      if (strokeIdx === 3) {
        ctx.strokeStyle = "#94a3b8";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(cylCx + cylW / 4, cylTop + 26);
        ctx.lineTo(cylCx + cylW / 4, cylTop - 23);
        ctx.lineTo(cylCx + cylW / 2 + 48, cylTop - 23);
        ctx.stroke();
      }

      // Cylinder metal walls thick outline
      ctx.strokeStyle = "#64748b";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(cylCx - cylW / 2, cylBot);
      ctx.lineTo(cylCx - cylW / 2, cylTop);
      ctx.lineTo(cylCx + cylW / 2, cylTop);
      ctx.lineTo(cylCx + cylW / 2, cylBot);
      ctx.stroke();

      // Intake Valve (Left) & Exhaust Valve (Right)
      const drawValve = (vx, lift, color) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(vx, cylTop - 38 + lift);
        ctx.lineTo(vx, cylTop + 2 + lift);
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(vx - 13, cylTop + 2 + lift);
        ctx.lineTo(vx + 13, cylTop + 2 + lift);
        ctx.lineTo(vx + 8, cylTop - 3 + lift);
        ctx.lineTo(vx - 8, cylTop - 3 + lift);
        ctx.closePath();
        ctx.fill();
      };
      drawValve(cylCx - cylW * 0.26, intakeLift, "#38bdf8");
      drawValve(cylCx + cylW * 0.26, exhaustLift, "#fb923c");

      // Center Diesel High-Pressure Injector (NO Spark Plug!)
      ctx.fillStyle = "#f5a623";
      ctx.fillRect(cylCx - 6, cylTop - 44, 12, 46);
      ctx.fillStyle = "#fef08a";
      ctx.beginPath();
      ctx.moveTo(cylCx - 4, cylTop + 2);
      ctx.lineTo(cylCx + 4, cylTop + 2);
      ctx.lineTo(cylCx, cylTop + 9);
      ctx.closePath();
      ctx.fill();
      ctx.font = "700 11px 'Noto Sans TC', sans-serif";
      ctx.fillStyle = "#fcd34d";
      ctx.textAlign = "center";
      ctx.fillText("高壓柴油噴油嘴", cylCx, cylTop - 50);

      // Connecting Rod
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 10;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cylCx, pistonPinY);
      ctx.lineTo(crankPinX, crankPinY);
      ctx.stroke();

      // Piston Body
      const pistonW = cylW - 10;
      const pistonH = 44;
      const pGrad = ctx.createLinearGradient(cylCx - pistonW / 2, 0, cylCx + pistonW / 2, 0);
      pGrad.addColorStop(0, "#64748b");
      pGrad.addColorStop(0.5, "#cbd5e1");
      pGrad.addColorStop(1, "#475569");
      ctx.fillStyle = pGrad;
      ctx.beginPath();
      ctx.roundRect(cylCx - pistonW / 2, pistonTopY, pistonW, pistonH, 5);
      ctx.fill();
      // 3 Piston Rings
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 2;
      for (let r = 0; r < 3; r++) {
        const ry = pistonTopY + 7 + r * 6;
        ctx.beginPath();
        ctx.moveTo(cylCx - pistonW / 2, ry);
        ctx.lineTo(cylCx + pistonW / 2, ry);
        ctx.stroke();
      }
      // Wrist pin
      ctx.beginPath();
      ctx.arc(cylCx, pistonPinY, 6, 0, Math.PI * 2);
      ctx.fillStyle = "#1e293b";
      ctx.fill();
      ctx.strokeStyle = "#f5a623";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Crankshaft + Counterweight
      ctx.save();
      ctx.translate(cylCx, crankCy);
      ctx.rotate(rad);
      ctx.fillStyle = "#334155";
      ctx.beginPath();
      ctx.arc(0, 0, crankR + 6, Math.PI * 0.25, Math.PI * 0.75);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#f5a623";
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -crankR);
      ctx.stroke();
      ctx.restore();

      // Crank center & crank pin
      ctx.beginPath();
      ctx.arc(cylCx, crankCy, 9, 0, Math.PI * 2);
      ctx.fillStyle = "#e2e8f0";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(crankPinX, crankPinY, 7, 0, Math.PI * 2);
      ctx.fillStyle = "#f5a623";
      ctx.fill();

      // Right Side: 4-Stroke Cycle Dial
      const dialCx = w * 0.77;
      const dialCy = h * 0.5;
      const dialR = Math.min(w * 0.17, h * 0.32, 86);

      strokeInfo.forEach((st, i) => {
        const startA = -Math.PI / 2 + i * (Math.PI / 2);
        const endA = startA + Math.PI / 2;
        ctx.beginPath();
        ctx.arc(dialCx, dialCy, dialR, startA + 0.06, endA - 0.06);
        ctx.strokeStyle = i === strokeIdx ? st.color : "rgba(148, 163, 184, 0.22)";
        ctx.lineWidth = i === strokeIdx ? 14 : 8;
        ctx.stroke();
      });

      // Rotating phase needle
      const cycleAngle = -Math.PI / 2 + (crankDeg / 720) * Math.PI * 2;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(dialCx, dialCy);
      ctx.lineTo(dialCx + Math.cos(cycleAngle) * (dialR - 14), dialCy + Math.sin(cycleAngle) * (dialR - 14));
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(dialCx, dialCy, 6, 0, Math.PI * 2);
      ctx.fillStyle = "#f5a623";
      ctx.fill();

      // Dial text
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffffff";
      ctx.font = "800 13px 'Noto Sans TC', sans-serif";
      ctx.fillText(strokeInfo[strokeIdx].name, dialCx, dialCy - dialR - 20);
      ctx.fillStyle = "#94a3b8";
      ctx.font = "600 11px 'JetBrains Mono', monospace";
      ctx.fillText(`CRANK ${Math.round(crankDeg)}° / 720°`, dialCx, dialCy + dialR + 24);
      ctx.fillStyle = "#6ee7b7";
      ctx.font = "700 11px 'Noto Sans TC', sans-serif";
      ctx.fillText("壓縮比 18:1 ・ 無火星塞", dialCx, dialCy + dialR + 44);

      // Update live telemetry readouts
      strokeOut.textContent = strokeInfo[strokeIdx].name;
      strokeOut.style.color = strokeInfo[strokeIdx].color;
      rpmOut.textContent = lockedStroke !== null ? "檢視鎖定" : `${rpm} RPM`;
      tempOut.textContent = `${tempC} °C`;
      pressOut.textContent = `${pressMPa} MPa`;
    }

    requestAnimationFrame(drawEngine);
  }

  requestAnimationFrame(drawEngine);

  return {
    resize() {
      view = setupHiDPICanvas(canvas);
    }
  };
}

/* ============================================================
   LAB 02: 液壓動力與帕斯卡倍力台 (Hydraulic Circuit & Boom)
   ============================================================ */
function initHydraulicLab() {
  const canvas = document.getElementById("hydraulic-canvas");
  const pressureSlider = document.getElementById("hyd-pressure");
  const pressureLabel = document.getElementById("hyd-pressure-label");
  const valveStateEl = document.getElementById("hyd-valve-state");
  const valveBtns = document.querySelectorAll("#hyd-valve-btns .seg-btn");
  const boreBtns = document.querySelectorAll("#hyd-bore-btns .seg-btn");

  const pressOut = document.getElementById("hyd-pressure-out");
  const areaOut = document.getElementById("hyd-area-out");
  const forceOut = document.getElementById("hyd-force-out");
  const angleOut = document.getElementById("hyd-angle-out");

  let valve = "neutral"; // extend | neutral | retract
  let pressureMPa = 18;
  let boreMm = 80;
  let extension = 0.35; // 0..1
  let flowPhase = 0;
  let lastTime = performance.now();
  let view = setupHiDPICanvas(canvas);

  const valveLabels = {
    extend: "伸出供油（舉升）",
    neutral: "中立鎖定（保壓）",
    retract: "反向供油（下降）"
  };

  const updateReadouts = () => {
    const radiusCm = boreMm / 20;
    const areaCm2 = Math.PI * radiusCm * radiusCm;
    const areaMm2 = Math.PI * (boreMm / 2) * (boreMm / 2);
    // F (N) = P (MPa = N/mm²) * Area (mm²); 1 metric ton-force = 9806.65 N
    const forceTon = (pressureMPa * areaMm2) / 9806.65;
    const boomDeg = Math.round(6 + extension * 48);

    pressOut.textContent = `${pressureMPa.toFixed(1)} MPa`;
    areaOut.textContent = `${areaCm2.toFixed(1)} cm²`;
    forceOut.textContent = `${forceTon.toFixed(1)} 噸力`;
    angleOut.textContent = `${boomDeg}°`;
  };

  pressureSlider.addEventListener("input", () => {
    pressureMPa = Number(pressureSlider.value);
    pressureLabel.textContent = `${pressureMPa} MPa`;
    updateReadouts();
  });

  valveBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      valve = btn.dataset.valve;
      valveStateEl.textContent = valveLabels[valve];
      valveBtns.forEach((b) => {
        b.classList.remove("active", "active-cyan", "active-green");
        if (b === btn) {
          b.classList.add(valve === "neutral" ? "active-cyan" : valve === "extend" ? "active-green" : "active");
        }
      });
    });
  });

  boreBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      boreMm = Number(btn.dataset.bore);
      boreBtns.forEach((b) => b.classList.toggle("active", b === btn));
      updateReadouts();
    });
  });

  updateReadouts();

  function drawAnimatedLine(ctx, points, color, animated, reverse) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.lineJoin = "round";
    ctx.beginPath();
    points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();

    if (animated) {
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 11]);
      ctx.lineDashOffset = reverse ? flowPhase : -flowPhase;
      ctx.beginPath();
      points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.stroke();
    }
    ctx.restore();
  }

  function render(now) {
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    const panelVisible = document.getElementById("lab-hydraulic").classList.contains("active");
    if (panelVisible) {
      const speed = 0.25 + (pressureMPa / 32) * 0.25;
      if (valve === "extend") {
        extension = Math.min(1, extension + speed * dt);
      } else if (valve === "retract") {
        extension = Math.max(0, extension - speed * dt);
      }
      flowPhase = (flowPhase + dt * (valve === "neutral" ? 30 : 75)) % 36;
      updateReadouts();

      const { ctx, w, h } = view;
      ctx.clearRect(0, 0, w, h);

      // Grid
      ctx.strokeStyle = "rgba(56, 189, 248, 0.05)";
      ctx.lineWidth = 1;
      for (let gx = 0; gx < w; gx += 26) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, h);
        ctx.stroke();
      }
      for (let gy = 0; gy < h; gy += 26) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.stroke();
      }

      // Left Schematic: Tank, Pump, Valve (responsive proportional layout)
      const tankW = Math.min(104, w * 0.2);
      const tankX = Math.max(14, w * 0.035);
      const tankY = h - 76;
      const pumpCx = tankX + tankW * 0.45;
      const pumpCy = h - 135;
      const valveW = Math.min(112, w * 0.21);
      const valveX = tankX + tankW + Math.max(10, w * 0.025);
      const valveY = h - 165;
      const valveH = 54;

      // Oil Tank
      ctx.fillStyle = "#111c2e";
      ctx.strokeStyle = "#64748b";
      ctx.lineWidth = 2;
      ctx.fillRect(tankX, tankY, tankW, 52);
      ctx.fillStyle = "rgba(245, 166, 35, 0.42)";
      ctx.fillRect(tankX + 2, tankY + 20, tankW - 4, 30);
      ctx.strokeRect(tankX, tankY, tankW, 52);
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "700 10.5px 'Noto Sans TC', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("液壓油箱", tankX + tankW / 2, tankY + 40);

      // Hydraulic Pump
      ctx.beginPath();
      ctx.arc(pumpCx, pumpCy, 22, 0, Math.PI * 2);
      ctx.fillStyle = "#18263d";
      ctx.fill();
      ctx.strokeStyle = "#f5a623";
      ctx.lineWidth = 3;
      ctx.stroke();
      // Spinning gear teeth inside pump
      ctx.save();
      ctx.translate(pumpCx, pumpCy);
      ctx.rotate((now / 1000) * 3.5);
      ctx.strokeStyle = "#ffb833";
      ctx.lineWidth = 3;
      for (let t = 0; t < 4; t++) {
        ctx.rotate(Math.PI / 4);
        ctx.beginPath();
        ctx.moveTo(-11, 0);
        ctx.lineTo(11, 0);
        ctx.stroke();
      }
      ctx.restore();
      ctx.fillStyle = "#fcd34d";
      ctx.font = "700 11px 'Noto Sans TC', sans-serif";
      ctx.fillText("主液壓泵", pumpCx, pumpCy - 29);

      // 4/3 Directional Control Valve Box
      ctx.fillStyle = "#16243a";
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(valveX, valveY, valveW, valveH, 8);
      ctx.fill();
      ctx.stroke();

      // 3 Valve Chambers
      const cellW = valveW / 3;
      ["extend", "neutral", "retract"].forEach((mode, i) => {
        const cx = valveX + i * cellW;
        if (valve === mode) {
          ctx.fillStyle = mode === "neutral" ? "rgba(56,189,248,0.28)" : "rgba(245,166,35,0.32)";
          ctx.fillRect(cx + 2, valveY + 2, cellW - 4, valveH - 4);
        }
        if (i > 0) {
          ctx.strokeStyle = "rgba(148,163,184,0.35)";
          ctx.beginPath();
          ctx.moveTo(cx, valveY);
          ctx.lineTo(cx, valveY + valveH);
          ctx.stroke();
        }
        ctx.fillStyle = "#f8fafc";
        ctx.font = "700 11px 'Noto Sans TC', sans-serif";
        ctx.fillText(mode === "extend" ? "伸出" : mode === "neutral" ? "鎖定" : "收回", cx + cellW / 2, valveY + 32);
      });
      ctx.fillStyle = "#7dd3fc";
      ctx.fillText("4/3 方向控制閥", valveX + valveW / 2, valveY - 10);

      // Right Side: Articulated Heavy Machinery Boom + Cylinder
      const pivotX = Math.max(valveX + valveW + 58, w * 0.58);
      const pivotY = h * 0.78;
      const boomLen = Math.min(w - pivotX - 42, 215);
      const boomAngleDeg = 6 + extension * 48;
      const boomRad = (-boomAngleDeg * Math.PI) / 180;
      const tipX = pivotX + Math.cos(boomRad) * boomLen;
      const tipY = pivotY + Math.sin(boomRad) * boomLen;

      // Cylinder attachment points
      const cylBaseX = pivotX + 32;
      const cylBaseY = pivotY + 26;
      const attachX = pivotX + Math.cos(boomRad) * (boomLen * 0.52);
      const attachY = pivotY + Math.sin(boomRad) * (boomLen * 0.52);

      // Oil Lines from Pump -> Valve -> Cylinder
      const highColor = "#f97316";
      const lowColor = "#38bdf8";
      const lockColor = "#64748b";
      const pPortX = valveX + valveW * 0.25;
      const tPortX = valveX + valveW * 0.75;

      // Suction Tank -> Pump
      drawAnimatedLine(ctx, [[pumpCx, tankY], [pumpCx, pumpCy + 22]], lowColor, true, false);
      // Pump -> Valve P port
      drawAnimatedLine(ctx, [[pumpCx + 22, pumpCy], [pPortX, pumpCy], [pPortX, valveY + valveH]], highColor, true, false);
      // Valve T port -> Tank
      drawAnimatedLine(ctx, [[tPortX, valveY + valveH], [tPortX, tankY + 8], [tankX + tankW, tankY + 8]], lowColor, true, false);

      // Line A (Valve -> Cylinder Cap End / Push)
      const lineAColor = valve === "extend" ? highColor : valve === "retract" ? lowColor : lockColor;
      drawAnimatedLine(
        ctx,
        [
          [pPortX, valveY],
          [pPortX, h * 0.32],
          [cylBaseX - 30, h * 0.32],
          [cylBaseX - 30, cylBaseY],
          [cylBaseX, cylBaseY]
        ],
        lineAColor,
        valve !== "neutral" && !(valve === "extend" && extension >= 1) && !(valve === "retract" && extension <= 0),
        valve === "retract"
      );

      // Line B (Valve -> Cylinder Rod End / Retract)
      const lineBColor = valve === "retract" ? highColor : valve === "extend" ? lowColor : lockColor;
      const midCylX = cylBaseX + (attachX - cylBaseX) * 0.52;
      const midCylY = cylBaseY + (attachY - cylBaseY) * 0.52;
      drawAnimatedLine(
        ctx,
        [
          [tPortX, valveY],
          [tPortX, h * 0.22],
          [midCylX - 18, h * 0.22],
          [midCylX, midCylY]
        ],
        lineBColor,
        valve !== "neutral" && !(valve === "extend" && extension >= 1) && !(valve === "retract" && extension <= 0),
        valve === "extend"
      );

      // Machine Pedestal
      ctx.fillStyle = "#1e293b";
      ctx.strokeStyle = "#64748b";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(pivotX - 34, pivotY - 12, 92, 56, 8);
      ctx.fill();
      ctx.stroke();

      // Hydraulic Cylinder Barrel + Rod (thickness scales with boreMm!)
      const barrelThick = boreMm === 60 ? 14 : boreMm === 80 ? 20 : 27;
      const cylDx = attachX - cylBaseX;
      const cylDy = attachY - cylBaseY;
      const cylDist = Math.hypot(cylDx, cylDy);
      const cylAng = Math.atan2(cylDy, cylDx);

      ctx.save();
      ctx.translate(cylBaseX, cylBaseY);
      ctx.rotate(cylAng);
      // Barrel
      const barrelLen = Math.min(cylDist * 0.62, 92);
      ctx.fillStyle = "#1e293b";
      ctx.strokeStyle = valve === "extend" ? "#f97316" : "#38bdf8";
      ctx.lineWidth = 2.5;
      ctx.fillRect(0, -barrelThick / 2, barrelLen, barrelThick);
      ctx.strokeRect(0, -barrelThick / 2, barrelLen, barrelThick);
      // Internal pressurized oil visual
      ctx.fillStyle = valve === "extend" ? "rgba(249, 115, 22, 0.5)" : "rgba(56, 189, 248, 0.3)";
      ctx.fillRect(2, -barrelThick / 2 + 2, barrelLen * (0.3 + extension * 0.65), barrelThick - 4);
      // Shiny Chrome Piston Rod
      ctx.fillStyle = "#e2e8f0";
      ctx.fillRect(barrelLen, -barrelThick * 0.22, Math.max(8, cylDist - barrelLen), barrelThick * 0.44);
      ctx.restore();

      // Heavy Yellow Boom Arm
      ctx.save();
      ctx.translate(pivotX, pivotY);
      ctx.rotate(boomRad);
      ctx.fillStyle = "#f5a623";
      ctx.strokeStyle = "#fef08a";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-12, -16);
      ctx.lineTo(boomLen + 8, -10);
      ctx.lineTo(boomLen + 8, 10);
      ctx.lineTo(-12, 16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#0b111c";
      ctx.font = "900 11px 'JetBrains Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillText(`NKHS BOOM Ø${boreMm}`, boomLen * 0.52, 4);
      ctx.restore();

      // Pivot Pins
      [
        [pivotX, pivotY],
        [cylBaseX, cylBaseY],
        [attachX, attachY]
      ].forEach(([px, py]) => {
        ctx.beginPath();
        ctx.arc(px, py, 6, 0, Math.PI * 2);
        ctx.fillStyle = "#0b111c";
        ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2;
        ctx.stroke();
      });

      // Suspended Heavy Load hanging from Boom Tip
      const ropeLen = 48;
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(tipX, tipY + ropeLen);
      ctx.stroke();

      const loadTons = ((pressureMPa * Math.PI * (boreMm / 2) * (boreMm / 2)) / 9806.65 * 0.35).toFixed(1);
      ctx.fillStyle = "#334155";
      ctx.strokeStyle = "#f5a623";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(tipX - 28, tipY + ropeLen, 56, 34, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#fef08a";
      ctx.font = "800 11px 'JetBrains Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillText(`${loadTons}T`, tipX, tipY + ropeLen + 21);

      // Top Legend
      ctx.textAlign = "left";
      ctx.font = "700 11px 'Noto Sans TC', sans-serif";
      ctx.fillStyle = "#fb923c";
      ctx.fillText("■ 高壓供油管", 20, 24);
      ctx.fillStyle = "#38bdf8";
      ctx.fillText("■ 低壓回油管", 112, 24);
      ctx.fillStyle = "#94a3b8";
      ctx.fillText("■ 鎖定保壓", 204, 24);
    }

    requestAnimationFrame(render);
  }

  requestAnimationFrame(render);

  return {
    resize() {
      view = setupHiDPICanvas(canvas);
    }
  };
}

/* ============================================================
   LAB 03: 檢定術科挑戰 (故障排除 + 外徑分厘卡精密量測)
   ============================================================ */
function initExamLab() {
  // Sub-lab switcher
  const subBtns = document.querySelectorAll("[data-sublab]");
  const faultEl = document.getElementById("sublab-fault");
  const microEl = document.getElementById("sublab-micrometer");

  subBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.sublab;
      subBtns.forEach((b) => b.classList.toggle("active", b === btn));
      faultEl.style.display = target === "fault" ? "block" : "none";
      microEl.style.display = target === "micrometer" ? "block" : "none";
    });
  });

  initFaultDiagnosis();
  return initMicrometerLab();
}

function initFaultDiagnosis() {
  const cases = [
    {
      title: "情境一：檢定台柴油引擎轉動順暢但無法點火",
      desc: "啟動馬達帶動曲軸轉速正常，但排氣管沒有黑煙、完全點不著。請善用右側檢測工具找出真正原因並執行正確處置！",
      fixKey: "bleed-fuel",
      checks: {
        "check-battery": { msg: "[三用電錶] 24V 電瓶組空載電壓 24.8V，啟動壓降正常 → 電瓶供電正常。", cls: "log-ok" },
        "check-fuel": { msg: "[油路檢查] 發現燃油濾清器放氣螺絲鬆動，低壓油管混入大量空氣氣泡！→ 異常！", cls: "log-err" },
        "check-glow": { msg: "[電阻檢測] 四缸預熱塞電阻皆為 1.2Ω，預熱迴路導通正常。", cls: "log-ok" },
        "check-starter": { msg: "[繼電器檢測] 起動繼電器吸合正常，保險絲導通（0.1Ω）。", cls: "log-ok" }
      },
      successMsg: "✔ 成功！手壓泵排淨管路空氣並鎖緊放氣螺絲後，高壓噴油恢復，柴油引擎轟隆隆順利發動！（第一站過關！）"
    },
    {
      title: "情境二：轉動起動鑰匙完全寂靜、馬達毫無反應",
      desc: "儀表板電源燈微亮，但轉到 START 位置時啟動馬達完全沒聲音。請循序排查電氣系統找出斷點！",
      fixKey: "replace-fuse",
      checks: {
        "check-battery": { msg: "[三用電錶] 量測電瓶樁頭電壓 24.6V DC，電量充足 → 正常。", cls: "log-ok" },
        "check-fuel": { msg: "[油路檢查] 低壓供油泵與濾清器壓力正常，無空氣混入。", cls: "log-ok" },
        "check-glow": { msg: "[電阻檢測] 預熱塞電阻正常，無斷路現象。", cls: "log-ok" },
        "check-starter": { msg: "[電錶導通測試] 起動繼電器控制迴路主保險絲顯示 OL（無限大斷路）！→ 熔斷異常！", cls: "log-err" }
      },
      successMsg: "✔ 成功！更換同規格主保險絲後，控制迴路恢復導通，馬達強勁運轉並成功點火發動！（第一站過關！）"
    },
    {
      title: "情境三：冷車啟動困難、排氣管不斷冒出濃濃白煙",
      desc: "冬天清晨冷車發動，引擎轉動順暢但一直點不著且冒出未燃燒柴油白煙，請檢查點火輔助系統！",
      fixKey: "replace-glow",
      checks: {
        "check-battery": { msg: "[三用電錶] 24V 電瓶電壓 24.5V → 正常。", cls: "log-ok" },
        "check-fuel": { msg: "[油路檢查] 燃油管路無空氣，噴油供油壓力正常。", cls: "log-ok" },
        "check-glow": { msg: "[電阻檢測] 預熱塞組量測為 OL（斷路），燃燒室冷車預熱溫度嚴重不足！→ 異常！", cls: "log-err" },
        "check-starter": { msg: "[繼電器檢測] 起動線路與繼電器導通皆正常。", cls: "log-ok" }
      },
      successMsg: "✔ 成功！更換新品預熱塞並完成冷車預熱指示後，燃燒室瞬間達自燃溫度，白煙消失順利發動！（第一站過關！）"
    }
  ];

  let currentIdx = 0;
  let isFixed = false;

  const caseBtns = document.querySelectorAll("#diag-scenarios .seg-btn");
  const titleEl = document.getElementById("diag-case-title");
  const descEl = document.getElementById("diag-case-desc");
  const lampEl = document.getElementById("diag-lamp");
  const logEl = document.getElementById("diag-log");
  const crankBtn = document.getElementById("btn-crank-engine");
  const resetBtn = document.getElementById("btn-reset-diag");

  const appendLog = (text, cls = "") => {
    const line = document.createElement("div");
    if (cls) line.className = cls;
    line.textContent = text;
    logEl.appendChild(line);
    logEl.scrollTop = logEl.scrollHeight;
  };

  const loadCase = (idx) => {
    currentIdx = idx;
    isFixed = false;
    const c = cases[idx];
    caseBtns.forEach((b, i) => b.classList.toggle("active", i === idx));
    titleEl.textContent = c.title;
    descEl.textContent = c.desc;
    lampEl.className = "status-lamp fault";
    lampEl.textContent = "● 引擎故障未排除";
    logEl.innerHTML = "";
    appendLog(`[考題載入] 已切換至考題 ${idx + 1}，請依「先檢測、後維修、再發動」標準流程操作。`);
  };

  caseBtns.forEach((btn) => {
    btn.addEventListener("click", () => loadCase(Number(btn.dataset.case)));
  });

  document.querySelectorAll("[data-diag-action]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const res = cases[currentIdx].checks[btn.dataset.diagAction];
      if (res) appendLog(res.msg, res.cls);
    });
  });

  document.querySelectorAll("[data-diag-fix]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const fix = btn.dataset.diagFix;
      if (fix === cases[currentIdx].fixKey) {
        isFixed = true;
        appendLog("[維修處置] 已對症完成正確檢修作業！請點擊下方「轉動鑰匙嘗試發動引擎」進行驗證。", "log-ok");
      } else {
        appendLog("[維修提示] 此項維修並非本題真正故障原因！建議先使用上方儀器確認異常點。", "log-warn");
      }
    });
  });

  crankBtn.addEventListener("click", () => {
    if (isFixed) {
      lampEl.className = "status-lamp fixed";
      lampEl.textContent = "● 引擎運轉正常 (PASS)";
      appendLog(cases[currentIdx].successMsg, "log-ok");
    } else {
      appendLog("[試車失敗] 鑰匙轉動後引擎仍無法正常發動！請確認已檢測並排除真正故障點。", "log-err");
    }
  });

  resetBtn.addEventListener("click", () => loadCase(currentIdx));
  loadCase(0);
}

function initMicrometerLab() {
  const canvas = document.getElementById("micrometer-canvas");
  const partNameEl = document.getElementById("micro-part-name");
  const scoreEl = document.getElementById("micro-score");
  const modeBadge = document.getElementById("micro-mode-badge");
  const quizBtn = document.getElementById("micro-mode-quiz");
  const freeBtn = document.getElementById("micro-mode-free");
  const freeControls = document.getElementById("micro-free-controls");
  const quizControls = document.getElementById("micro-quiz-controls");
  const slider = document.getElementById("micro-slider");
  const liveValEl = document.getElementById("micro-live-val");
  const ansInput = document.getElementById("micro-answer");
  const submitBtn = document.getElementById("micro-submit");
  const feedbackEl = document.getElementById("micro-feedback");
  const hintBtn = document.getElementById("micro-hint-btn");
  const nextBtn = document.getElementById("micro-next-btn");

  const quizItems = [
    { part: "柴油機活塞銷外徑", target: 14.68 },
    { part: "進氣門桿外徑", target: 8.34 },
    { part: "噴油泵柱塞外徑", target: 11.82 },
    { part: "搖臂軸精密外徑", target: 17.26 },
    { part: "連桿襯套厚度量測", target: 6.73 }
  ];

  let mode = "quiz"; // quiz | free
  let quizIdx = 0;
  let solvedSet = new Set();
  let currentValue = quizItems[0].target;
  let view = setupHiDPICanvas(canvas);

  const drawMicrometer = () => {
    const { ctx, w, h } = view;
    ctx.clearRect(0, 0, w, h);

    // Blueprint background
    ctx.fillStyle = "#070d16";
    ctx.fillRect(0, 0, w, h);

    const val = Math.max(0, Math.min(25, currentValue));
    const hundredths = Math.round(val * 100);
    const wholeMm = Math.floor(hundredths / 100);
    const remHundredths = hundredths % 100;
    const hasHalf = remHundredths >= 50;
    const thimbleVal = remHundredths % 50;

    // Top mini visual: Anvil + Workpiece + Spindle
    ctx.fillStyle = "#16243a";
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(22, 16, w - 44, 66, 10);
    ctx.fill();
    ctx.stroke();

    const clampMid = w * 0.5;
    const pieceW = 28 + val * 3.8;
    // Anvil
    ctx.fillStyle = "#64748b";
    ctx.fillRect(clampMid - pieceW / 2 - 26, 36, 26, 26);
    // Workpiece
    ctx.fillStyle = "#f5a623";
    ctx.fillRect(clampMid - pieceW / 2, 30, pieceW, 38);
    ctx.fillStyle = "#0b111c";
    ctx.font = "800 11px 'Noto Sans TC', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(mode === "quiz" ? quizItems[quizIdx].part : "自由量測樣件", clampMid, 53);
    // Spindle
    ctx.fillStyle = "#94a3b8";
    ctx.fillRect(clampMid + pieceW / 2, 38, 42, 22);

    // Magnified Sleeve & Thimble Drawing
    const scaleTop = 114;
    const sleeveH = 176;
    const midY = scaleTop + sleeveH / 2;
    const bevelW = 30;
    const originX = 40;
    const pxPerMm = Math.min((w - originX - bevelW - 110) / 25, 16);
    const thimbleEdgeX = originX + val * pxPerMm;

    // Sleeve (Fixed Barrel)
    const sleeveGrad = ctx.createLinearGradient(0, scaleTop, 0, scaleTop + sleeveH);
    sleeveGrad.addColorStop(0, "#cbd5e1");
    sleeveGrad.addColorStop(0.45, "#f8fafc");
    sleeveGrad.addColorStop(1, "#94a3b8");
    ctx.fillStyle = sleeveGrad;
    ctx.beginPath();
    ctx.roundRect(originX - 18, scaleTop + 28, Math.max(40, thimbleEdgeX - originX + 20), sleeveH - 56, 4);
    ctx.fill();
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Central Reference Datum Line
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(originX - 8, midY);
    ctx.lineTo(thimbleEdgeX, midY);
    ctx.stroke();

    // Main Scale Ticks (Top = 1mm, Bottom = 0.5mm)
    ctx.fillStyle = "#0f172a";
    ctx.strokeStyle = "#0f172a";
    ctx.textAlign = "center";
    for (let mm = 0; mm <= 25; mm++) {
      const tx = originX + mm * pxPerMm;
      if (tx <= thimbleEdgeX + 0.5) {
        const isFive = mm % 5 === 0;
        ctx.lineWidth = isFive ? 2 : 1.3;
        ctx.beginPath();
        ctx.moveTo(tx, midY);
        ctx.lineTo(tx, midY - (isFive ? 28 : 18));
        ctx.stroke();
        if (isFive) {
          ctx.font = "800 12px 'JetBrains Mono', monospace";
          ctx.fillText(String(mm), tx, midY - 34);
        }
      }
      const halfX = tx + 0.5 * pxPerMm;
      if (mm < 25 && halfX <= thimbleEdgeX + 0.5) {
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(halfX, midY);
        ctx.lineTo(halfX, midY + 18);
        ctx.stroke();
      }
    }

    // Rotating Thimble (Beveled Edge + Cylinder)
    const thimbleW = Math.max(76, w - thimbleEdgeX - bevelW - 18);
    const thGrad = ctx.createLinearGradient(0, scaleTop, 0, scaleTop + sleeveH);
    thGrad.addColorStop(0, "#1e293b");
    thGrad.addColorStop(0.35, "#334155");
    thGrad.addColorStop(0.55, "#475569");
    thGrad.addColorStop(1, "#0f172a");

    ctx.fillStyle = thGrad;
    ctx.beginPath();
    ctx.moveTo(thimbleEdgeX, scaleTop + 26);
    ctx.lineTo(thimbleEdgeX + bevelW, scaleTop + 6);
    ctx.lineTo(thimbleEdgeX + bevelW + thimbleW, scaleTop + 6);
    ctx.lineTo(thimbleEdgeX + bevelW + thimbleW, scaleTop + sleeveH - 6);
    ctx.lineTo(thimbleEdgeX + bevelW, scaleTop + sleeveH - 6);
    ctx.lineTo(thimbleEdgeX, scaleTop + sleeveH - 26);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#f5a623";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Thimble Graduation Lines (0.01 mm each, scrolling around datum line)
    const exactThimble = thimbleVal; // exact integer 0..49
    const tickSpacing = 8.2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(thimbleEdgeX, scaleTop + 14, bevelW + 52, sleeveH - 28);
    ctx.clip();

    for (let offset = -10; offset <= 10; offset++) {
      const tickNum = (Math.round(exactThimble) + offset + 500) % 50;
      const fracDelta = (Math.round(exactThimble) + offset) - exactThimble;
      const ty = midY - fracDelta * tickSpacing;
      const isMajor = tickNum % 5 === 0;

      ctx.strokeStyle = Math.abs(fracDelta) < 0.25 ? "#ffb833" : "#e2e8f0";
      ctx.lineWidth = isMajor ? 2 : 1.2;
      ctx.beginPath();
      ctx.moveTo(thimbleEdgeX + 2, ty);
      ctx.lineTo(thimbleEdgeX + (isMajor ? 26 : 16), ty);
      ctx.stroke();

      if (isMajor) {
        ctx.fillStyle = Math.abs(fracDelta) < 0.25 ? "#ffb833" : "#f8fafc";
        ctx.font = "800 11px 'JetBrains Mono', monospace";
        ctx.textAlign = "left";
        ctx.fillText(String(tickNum).padStart(2, "0"), thimbleEdgeX + 31, ty + 4);
      }
    }
    ctx.restore();

    // Red laser alignment pointer on datum line
    ctx.strokeStyle = "#ef4444";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(thimbleEdgeX - 6, midY);
    ctx.lineTo(thimbleEdgeX + 18, midY);
    ctx.stroke();

    // Bottom caption
    ctx.fillStyle = "#94a3b8";
    ctx.font = "600 11.5px 'Noto Sans TC', sans-serif";
    ctx.textAlign = "center";
    if (mode === "free") {
      ctx.fillStyle = "#fcd34d";
      ctx.fillText(
        `即時拆解：主尺 ${wholeMm}.00 mm ＋ 半毫米線 ${hasHalf ? "0.50" : "0.00"} mm ＋ 套筒 ${(thimbleVal / 100).toFixed(2)} mm ＝ ${val.toFixed(2)} mm`,
        w / 2,
        h - 14
      );
    } else {
      ctx.fillText("提示：先看上方整毫米刻度，再檢查下方 0.5mm 刻度是否露出，最後加上紅線對齊的套筒讀數！", w / 2, h - 14);
    }
  };

  const loadQuizItem = (idx) => {
    quizIdx = idx % quizItems.length;
    currentValue = quizItems[quizIdx].target;
    partNameEl.textContent = quizItems[quizIdx].part;
    ansInput.value = "";
    feedbackEl.className = "micro-feedback";
    feedbackEl.textContent = "";
    drawMicrometer();
  };

  quizBtn.addEventListener("click", () => {
    mode = "quiz";
    quizBtn.classList.add("active");
    freeBtn.classList.remove("active");
    modeBadge.textContent = "測驗鎖定中";
    freeControls.style.display = "none";
    quizControls.style.display = "grid";
    loadQuizItem(quizIdx);
  });

  freeBtn.addEventListener("click", () => {
    mode = "free";
    freeBtn.classList.add("active");
    quizBtn.classList.remove("active");
    modeBadge.textContent = "自由教學中";
    freeControls.style.display = "grid";
    quizControls.style.display = "none";
    currentValue = Number(slider.value);
    liveValEl.textContent = `${currentValue.toFixed(2)} mm`;
    partNameEl.textContent = "自由教學樣件";
    drawMicrometer();
  });

  slider.addEventListener("input", () => {
    currentValue = Number(slider.value);
    liveValEl.textContent = `${currentValue.toFixed(2)} mm`;
    drawMicrometer();
  });

  submitBtn.addEventListener("click", () => {
    const userVal = parseFloat(ansInput.value);
    const target = quizItems[quizIdx].target;
    if (Number.isNaN(userVal)) {
      feedbackEl.className = "micro-feedback show err";
      feedbackEl.textContent = "請先輸入毫米數值（例如 14.68）！";
      return;
    }
    if (Math.abs(userVal - target) <= 0.011) {
      solvedSet.add(quizIdx);
      scoreEl.textContent = `${Math.min(solvedSet.size, 3)} / 3 題`;
      feedbackEl.className = "micro-feedback show ok";
      feedbackEl.textContent = `✔ 完全精準！正確尺寸為 ${target.toFixed(2)} mm，展現專業 0.01mm 精密量測功力！`;
    } else {
      feedbackEl.className = "micro-feedback show err";
      feedbackEl.textContent = `✘ 稍微有誤差（你輸入 ${userVal.toFixed(2)} mm）。別忘了檢查下方 0.50 mm 半毫米線有沒有露出來喔！`;
    }
  });

  ansInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      submitBtn.click();
    }
  });

  hintBtn.addEventListener("click", () => {
    const t = quizItems[quizIdx].target;
    const whole = Math.floor(t);
    const half = t - whole >= 0.5 - 1e-6 ? 0.5 : 0;
    const thimble = (t - whole - half).toFixed(2);
    feedbackEl.className = "micro-feedback show ok";
    feedbackEl.textContent = `💡 拆解提示：主尺露出 ${whole}.00 mm ＋ 下方半毫米線 ${half.toFixed(2)} mm ＋ 右側套筒約 ${thimble} mm！`;
  });

  nextBtn.addEventListener("click", () => loadQuizItem(quizIdx + 1));

  loadQuizItem(0);

  return {
    resize() {
      view = setupHiDPICanvas(canvas);
      drawMicrometer();
    }
  };
}
