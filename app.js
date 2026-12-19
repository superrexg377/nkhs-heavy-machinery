/* ============================================================
   南港高工重機科互動探索網頁 — 主互動控制器 (app.js)
   ============================================================ */

document.addEventListener("DOMContentLoaded", () => {
  initNavigation();
  initMythBuster();
  initBlueprint();
  initFleet();
  initCurriculum();
  initCertifications();
  initFuturePathways();
  initAptitudeQuiz();
});

/* ------------------------------------------------------------
   1. Navigation & Scroll Spy
   ------------------------------------------------------------ */
function initNavigation() {
  const toggle = document.getElementById("nav-toggle");
  const navLinks = document.getElementById("nav-links");

  if (toggle && navLinks) {
    toggle.addEventListener("click", () => {
      const open = navLinks.classList.toggle("open");
      toggle.setAttribute("aria-expanded", String(open));
    });

    navLinks.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        navLinks.classList.remove("open");
        toggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  const sections = ["blueprint", "curriculum", "labs", "certifications", "future"]
    .map((id) => document.getElementById(id))
    .filter(Boolean);
  const anchors = Array.from(document.querySelectorAll(".nav-links a[href^='#']"));

  const updateActive = () => {
    const scrollPos = window.scrollY + 140;
    let currentId = "";
    for (const sec of sections) {
      if (sec.offsetTop <= scrollPos) {
        currentId = sec.id;
      }
    }
    anchors.forEach((a) => {
      if (a.classList.contains("nav-cta")) return;
      a.classList.toggle("active", a.getAttribute("href") === `#${currentId}`);
    });
  };

  window.addEventListener("scroll", updateActive, { passive: true });
  updateActive();
}

/* ------------------------------------------------------------
   2. Hero Myth-Buster Interactive Card
   ------------------------------------------------------------ */
function initMythBuster() {
  const buttons = document.querySelectorAll(".myth-btn");
  const visualEl = document.getElementById("myth-visual");
  const copyEl = document.getElementById("myth-copy");

  const renderMode = (mode) => {
    const data = NKHS_DATA.mythBuster[mode];
    if (!data) return;

    buttons.forEach((btn) => {
      const active = btn.dataset.mode === mode;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
    });

    visualEl.innerHTML = `
      <span class="myth-status-pill ${data.pillClass}">${data.pillText}</span>
      ${data.svg}
    `;

    copyEl.innerHTML = `
      <h3>${data.title}</h3>
      <p>${data.desc}</p>
      <div class="myth-tags">
        ${data.tags.map((t) => `<span class="myth-tag">${t}</span>`).join("")}
      </div>
    `;
  };

  buttons.forEach((btn) => {
    btn.addEventListener("click", () => renderMode(btn.dataset.mode));
  });

  renderMode("reality");
}

/* ------------------------------------------------------------
   3. Heavy Machinery X-Ray Blueprint + Hotspots
   ------------------------------------------------------------ */
function initBlueprint() {
  const pillsWrap = document.getElementById("hotspot-pills");
  const inspector = document.getElementById("blueprint-inspector");
  const svgGroups = document.querySelectorAll(".hotspot-group");

  pillsWrap.innerHTML = NKHS_DATA.hotspots
    .map(
      (h, idx) => `
      <button class="hotspot-pill ${idx === 0 ? "active" : ""}" data-hotspot="${h.id}" role="tab" aria-selected="${idx === 0}">
        ${h.shortLabel}
      </button>
    `
    )
    .join("");

  const pills = pillsWrap.querySelectorAll(".hotspot-pill");

  const selectHotspot = (id) => {
    const item = NKHS_DATA.hotspots.find((h) => h.id === id) || NKHS_DATA.hotspots[0];

    svgGroups.forEach((g) => g.classList.toggle("active", g.dataset.hotspot === item.id));
    pills.forEach((p) => {
      const isAct = p.dataset.hotspot === item.id;
      p.classList.toggle("active", isAct);
      p.setAttribute("aria-selected", String(isAct));
    });

    inspector.innerHTML = `
      <div>
        <div class="inspector-meta">
          <span class="grade-chip">${item.grade}</span>
          <span class="sys-code">${item.sysCode}</span>
        </div>
        <h3 class="inspector-title">${item.num}. ${item.title}</h3>
        <p class="inspector-desc">${item.desc}</p>

        <div class="inspector-block">
          <h4>🔧 學生實際學習與操作項目</h4>
          <ul class="inspector-list">
            ${item.learnItems.map((li) => `<li>${li}</li>`).join("")}
          </ul>
        </div>
      </div>

      <div class="inspector-footer">
        <span class="cert-badge-inline">🏅 ${item.cert}</span>
        <a href="#labs" class="mono" style="font-size:0.82rem; font-weight:800; color:var(--amber-600);">前往實驗室體驗 ↓</a>
      </div>
    `;
  };

  svgGroups.forEach((g) => {
    g.addEventListener("click", () => selectHotspot(g.dataset.hotspot));
    g.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        selectHotspot(g.dataset.hotspot);
      }
    });
  });

  pills.forEach((p) => {
    p.addEventListener("click", () => selectHotspot(p.dataset.hotspot));
  });

  selectHotspot("engine");
}

function initFleet() {
  const grid = document.getElementById("fleet-grid");
  grid.innerHTML = NKHS_DATA.fleet
    .map(
      (f) => `
      <article class="fleet-card">
        <div class="fleet-icon">${f.svg}</div>
        <div>
          <div class="fleet-sub">${f.en}</div>
          <h4>${f.name}</h4>
        </div>
        <p>${f.desc}</p>
        <span class="fleet-pill">${f.badge}</span>
      </article>
    `
    )
    .join("");
}

/* ------------------------------------------------------------
   4. 3-Year Curriculum Roadmap + Dynamic SVG Skill Radar
   ------------------------------------------------------------ */
function initCurriculum() {
  let currentGrade = "1";
  let currentFilter = "all";

  const gradeBtns = document.querySelectorAll(".grade-tab");
  const filterBtns = document.querySelectorAll(".filter-pill");
  const summaryEl = document.getElementById("grade-summary");
  const gridEl = document.getElementById("course-grid");
  const radarTitleEl = document.getElementById("radar-title");
  const radarSvg = document.getElementById("skill-radar");
  const skillBarsEl = document.getElementById("skill-bars");

  const catClassMap = {
    practice: "cat-practice",
    theory: "cat-theory",
    cert: "cat-cert",
    industry: "cat-industry"
  };

  const renderRadar = (skills) => {
    const cx = 160;
    const cy = 148;
    const maxR = 96;
    const count = skills.length;

    const getPoint = (index, ratio) => {
      const angle = (Math.PI * 2 * index) / count - Math.PI / 2;
      return {
        x: cx + Math.cos(angle) * maxR * ratio,
        y: cy + Math.sin(angle) * maxR * ratio
      };
    };

    const gridLevels = [0.25, 0.5, 0.75, 1];
    const ringsHtml = gridLevels
      .map((lvl) => {
        const pts = skills
          .map((_, i) => {
            const p = getPoint(i, lvl);
            return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          })
          .join(" ");
        return `<polygon points="${pts}" fill="none" stroke="rgba(148,163,184,0.22)" stroke-width="1" />`;
      })
      .join("");

    const axesHtml = skills
      .map((s, i) => {
        const edge = getPoint(i, 1);
        const lbl = getPoint(i, 1.24);
        const anchor = Math.abs(lbl.x - cx) < 12 ? "middle" : lbl.x > cx ? "start" : "end";
        return `
          <line x1="${cx}" y1="${cy}" x2="${edge.x.toFixed(1)}" y2="${edge.y.toFixed(1)}" stroke="rgba(148,163,184,0.2)" stroke-width="1" />
          <text x="${lbl.x.toFixed(1)}" y="${(lbl.y + 4).toFixed(1)}" text-anchor="${anchor}" fill="#e2e8f0" font-size="11.5" font-weight="700">${s.name}</text>
        `;
      })
      .join("");

    const dataPts = skills
      .map((s, i) => {
        const p = getPoint(i, s.value / 100);
        return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      })
      .join(" ");

    const dotsHtml = skills
      .map((s, i) => {
        const p = getPoint(i, s.value / 100);
        return `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.5" fill="#ffb833" stroke="#0b111c" stroke-width="2" />`;
      })
      .join("");

    radarSvg.innerHTML = `
      ${ringsHtml}
      ${axesHtml}
      <polygon points="${dataPts}" fill="rgba(245, 166, 35, 0.28)" stroke="#f5a623" stroke-width="2.5" stroke-linejoin="round" />
      ${dotsHtml}
    `;

    skillBarsEl.innerHTML = skills
      .map(
        (s) => `
        <div class="skill-bar-row">
          <div class="skill-bar-label">
            <span>${s.name}</span>
            <strong class="mono" style="color: var(--amber-400);">${s.value}%</strong>
          </div>
          <div class="skill-bar-track">
            <div class="skill-bar-fill" style="width:${s.value}%"></div>
          </div>
        </div>
      `
      )
      .join("");
  };

  const renderCurriculum = () => {
    const gradeData = NKHS_DATA.curriculum[currentGrade];
    summaryEl.innerHTML = `
      <h3>${gradeData.title}</h3>
      <p>${gradeData.summary}</p>
    `;

    radarTitleEl.textContent = gradeData.radarTitle;
    renderRadar(gradeData.skills);

    const list =
      currentFilter === "all"
        ? gradeData.courses
        : gradeData.courses.filter((c) => c.cat === currentFilter);

    if (list.length === 0) {
      gridEl.innerHTML = `<div class="course-card" style="grid-column:1/-1;"><p>此篩選分類於本年級暫無獨立項目，請切換「全部課程」檢視。</p></div>`;
      return;
    }

    gridEl.innerHTML = list
      .map(
        (c, idx) => `
        <article class="course-card ${idx === 0 ? "expanded" : ""}" tabindex="0" role="button" aria-expanded="${idx === 0}">
          <div class="course-top">
            <span class="course-cat ${catClassMap[c.cat] || ""}">${c.catLabel}</span>
            <span class="mono" style="font-size:0.74rem; color:var(--text-muted);">G${currentGrade}</span>
          </div>
          <h4>${c.title}</h4>
          <p class="course-brief">${c.brief}</p>
          <div class="course-details">
            <strong style="color:var(--text-main);">實際學習與動手項目：</strong>
            <ul>
              ${c.handsOn.map((h) => `<li>${h}</li>`).join("")}
            </ul>
            <div class="course-tools">${c.tools}</div>
          </div>
          <div class="expand-hint">${idx === 0 ? "▲ 收合課程細節" : "▼ 點擊展開實作細節"}</div>
        </article>
      `
      )
      .join("");

    gridEl.querySelectorAll(".course-card").forEach((card) => {
      const toggleCard = () => {
        const exp = card.classList.toggle("expanded");
        card.setAttribute("aria-expanded", String(exp));
        const hint = card.querySelector(".expand-hint");
        if (hint) hint.textContent = exp ? "▲ 收合課程細節" : "▼ 點擊展開實作細節";
      };
      card.addEventListener("click", toggleCard);
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          toggleCard();
        }
      });
    });
  };

  gradeBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      currentGrade = btn.dataset.grade;
      gradeBtns.forEach((b) => {
        const act = b.dataset.grade === currentGrade;
        b.classList.toggle("active", act);
        b.setAttribute("aria-selected", String(act));
      });
      renderCurriculum();
    });
  });

  filterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      currentFilter = btn.dataset.filter;
      filterBtns.forEach((b) => b.classList.toggle("active", b.dataset.filter === currentFilter));
      renderCurriculum();
    });
  });

  renderCurriculum();
}

/* ------------------------------------------------------------
   5. Certifications Grid & 5-Station Practical Explorer
   ------------------------------------------------------------ */
function initCertifications() {
  const certGrid = document.getElementById("cert-grid");
  certGrid.innerHTML = NKHS_DATA.certifications
    .map(
      (c) => `
      <article class="cert-card ${c.featured ? "featured" : ""}">
        <span class="cert-level ${c.levelClass}">${c.levelLabel}</span>
        <h3>${c.title}</h3>
        <p>${c.desc}</p>
        <div class="cert-timing">${c.timing}</div>
      </article>
    `
    )
    .join("");

  const tabsWrap = document.getElementById("station-tabs");
  const detailWrap = document.getElementById("station-detail");

  tabsWrap.innerHTML = NKHS_DATA.examStations
    .map(
      (st, idx) => `
      <button class="station-btn ${idx === 0 ? "active" : ""}" data-station="${idx}" role="tab" aria-selected="${idx === 0}">
        <span>${st.num}</span>
        <strong>${st.shortTitle}</strong>
      </button>
    `
    )
    .join("");

  const btns = tabsWrap.querySelectorAll(".station-btn");

  const renderStation = (idx) => {
    const st = NKHS_DATA.examStations[idx] || NKHS_DATA.examStations[0];
    btns.forEach((b, i) => {
      b.classList.toggle("active", i === idx);
      b.setAttribute("aria-selected", String(i === idx));
    });

    detailWrap.innerHTML = `
      <div>
        <h4>${st.title}</h4>
        <p>${st.desc}</p>
        <div class="station-tags">
          ${st.skills.map((sk) => `<span class="station-tag">✓ ${sk}</span>`).join("")}
        </div>
      </div>
      <div class="station-rule-box">
        <span class="rule-label">EXAM STANDARD // 檢定重點</span>
        <strong>${st.ruleTitle}</strong>
        <p>${st.ruleDesc}</p>
      </div>
    `;
  };

  btns.forEach((b) => {
    b.addEventListener("click", () => renderStation(Number(b.dataset.station)));
  });

  renderStation(0);
}

/* ------------------------------------------------------------
   6. Future Pathways (Study vs Career)
   ------------------------------------------------------------ */
function initFuturePathways() {
  const btns = document.querySelectorAll(".pathway-btn");
  const listEl = document.getElementById("pathway-list");

  const renderPathway = (mode) => {
    const items = NKHS_DATA.pathways[mode] || [];
    btns.forEach((b) => {
      const act = b.dataset.pathway === mode;
      b.classList.toggle("active", act);
      b.setAttribute("aria-selected", String(act));
    });

    listEl.innerHTML = items
      .map(
        (item) => `
        <article class="pathway-item">
          <h4>
            <span>${item.title}</span>
            <span class="tag-mini">${item.tag}</span>
          </h4>
          <p>${item.desc}</p>
        </article>
      `
      )
      .join("");
  };

  btns.forEach((b) => {
    b.addEventListener("click", () => renderPathway(b.dataset.pathway));
  });

  renderPathway("study");
}

/* ------------------------------------------------------------
   7. Interactive Aptitude Quiz ("我適合讀重機科嗎？")
   ------------------------------------------------------------ */
function initAptitudeQuiz() {
  const questions = NKHS_DATA.quiz.questions;
  const results = NKHS_DATA.quiz.results;
  const bodyEl = document.getElementById("quiz-body");
  const stepEl = document.getElementById("quiz-step-label");
  const progressEl = document.getElementById("quiz-progress");

  let step = 0;
  let scores = { engine: 0, hydraulic: 0, operator: 0, mechatronics: 0 };

  const renderQuiz = () => {
    if (step < questions.length) {
      const q = questions[step];
      stepEl.textContent = `Q${step + 1} / ${questions.length}`;
      progressEl.style.width = `${((step + 1) / questions.length) * 100}%`;

      bodyEl.innerHTML = `
        <div class="quiz-question">${q.q}</div>
        <div class="quiz-options">
          ${q.options
            .map(
              (opt, idx) => `
              <button class="quiz-opt" data-type="${opt.type}">
                <span class="mono" style="color:var(--amber-600); margin-right:8px;">${String.fromCharCode(65 + idx)}.</span>
                ${opt.text}
              </button>
            `
            )
            .join("")}
        </div>
      `;

      bodyEl.querySelectorAll(".quiz-opt").forEach((btn) => {
        btn.addEventListener("click", () => {
          scores[btn.dataset.type] = (scores[btn.dataset.type] || 0) + 1;
          step += 1;
          renderQuiz();
        });
      });
    } else {
      const winner = Object.entries(scores).sort((a, b) => b[1] - a[1])[0][0];
      const res = results[winner];
      stepEl.textContent = "測驗完成 ✓";
      progressEl.style.width = "100%";

      bodyEl.innerHTML = `
        <div class="quiz-result">
          <span class="role-badge">${res.badge}</span>
          <h4>你的重機科專屬角色：${res.title}</h4>
          <p>${res.desc}</p>
          <div style="background:rgba(255,255,255,0.08); border-radius:10px; padding:10px 12px; font-size:0.84rem; color:#fde68a; margin-bottom:16px;">
            🎯 ${res.recLab}
          </div>
          <div style="display:flex; gap:10px; flex-wrap:wrap;">
            <a href="#labs" class="btn btn-primary" style="padding:10px 16px; font-size:0.88rem;">馬上前往體驗實驗室</a>
            <button class="btn btn-outline-light" id="quiz-restart" style="padding:10px 16px; font-size:0.88rem;">↺ 重新測驗</button>
          </div>
        </div>
      `;

      document.getElementById("quiz-restart").addEventListener("click", () => {
        step = 0;
        scores = { engine: 0, hydraulic: 0, operator: 0, mechatronics: 0 };
        renderQuiz();
      });
    }
  };

  renderQuiz();
}
