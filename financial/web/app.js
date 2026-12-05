(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const { data: d, manifest: m } = JSON.parse($("payload").textContent);
  const pink = "#ff76aa",
    mint = "#8eddd1",
    gray = "#b9b6b2";
  const routes = ["quant-lab", "risk-atlas", "market-intelligence-lab"];
  const titles = ["Quant Lab", "Risk Atlas", "Market Intelligence Lab"];
  const modes = ["Explore", "Inspect", "Mathematics", "Evidence", "Verify"];
  const views = [
    [
      "Account replay",
      "Cost surface",
      "Bias lab",
      "Alpha Zoo",
      "Walk-forward",
      "What if?",
    ],
    ["Path field", "Dependence", "Geometry", "Tail risk", "Options"],
    ["Investigation", "Review branches", "Thread"],
  ];
  const studies = [
    ["E10", "E03", "E02", "E09", "E07", "E10"],
    ["E01", "E05", "E04", "E06", "E11"],
    ["E12", "E07", "E12"],
  ];
  const app = routes.indexOf(document.body.dataset.app);
  const host = $("work");
  const fixed = (n, p = 2) =>
    n == null
      ? "—"
      : n.toLocaleString("en-US", {
          minimumFractionDigits: p,
          maximumFractionDigits: p,
        });
  const pct = (n) => (n == null ? "—" : fixed(n * 100) + "%");
  const pp = (n) => fixed(n * 100) + " pp";
  const json = (x) => JSON.stringify(x, null, 2);
  function el(tag, parent, cls = "", txt = "") {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    e.textContent = txt;
    parent.append(e);
    return e;
  }
  function button(p, t, fn, pressed) {
    const b = el("button", p, "", t);
    b.onclick = fn;
    if (pressed != null) b.setAttribute("aria-pressed", pressed);
    return b;
  }
  function link(p, t, url) {
    const a = el("a", p, "", t);
    a.href = url;
    return a;
  }
  function select(p, label, opts, value, fn) {
    const s = el("select", el("label", p, "", label));
    s.setAttribute("aria-label", label);
    for (const [k, t] of Object.entries(opts)) el("option", s, "", t).value = k;
    s.value = value;
    s.onchange = () => fn(s.value);
    return s;
  }
  function range(p, label, min, max, x, step, fn) {
    const w = el("label", p),
      v = el("span", w, "", label + " · " + x),
      r = el("input", w);
    Object.assign(r, { type: "range", min, max, step, value: x });
    r.setAttribute("aria-label", label);
    r.oninput = () => {
      v.textContent = label + " · " + r.value;
      fn(+r.value);
    };
    return r;
  }
  function table(p, head, rows) {
    const box = el("div", p, "scroll");
    box.tabIndex = 0;
    box.setAttribute("role", "region");
    box.setAttribute("aria-label", head.join(", "));
    const t = el("table", box),
      tr = el("tr", el("thead", t));
    head.forEach((h) => (el("th", tr, "", h).scope = "col"));
    const body = el("tbody", t);
    rows.forEach((row) => {
      const line = el("tr", body);
      row.forEach((v) => el("td", line, "", v));
    });
  }
  function detail(p, name, x) {
    const a = el("details", p);
    el("summary", a, "", name);
    el("pre", a, "", json(x));
  }
  function stats(p, ...items) {
    const box = el("div", p, "stats");
    for (const [k, v] of items) {
      const b = el("div", box, "stat");
      el("div", b, "caption", k);
      el("div", b, "value", v);
    }
  }
  const note = (p, t) => el("p", p, "note", t);
  const panel = (p) => el("section", p, "panel stack");
  const controls = (p) => el("div", p, "controls");
  function pair() {
    const g = el("div", host, "grid");
    return [panel(g), el("section", g, "panel side")];
  }
  function top(p, name, label) {
    const bar = el("div", p, "bar");
    el("h2", bar, "", name);
    el("span", bar, "chip", label);
  }
  function legend(p, a, b) {
    const l = el("div", p, "legend");
    el("span", l, "hot", "━━ " + a);
    el("span", l, "cool", "┄┄ " + b);
  }
  function plot(p, label, big = false) {
    const e = el("canvas", p, big ? "plot hero" : "plot");
    e.setAttribute("role", "img");
    e.setAttribute("aria-label", label);
    return e;
  }
  function bounds(canvas) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      k = Math.min(2, devicePixelRatio);
    canvas.width = w * k;
    canvas.height = h * k;
    const c = canvas.getContext("2d");
    c.scale(k, k);
    c.font = "11px monospace";
    function line(pts, color, width = 1, dash = [], fill = false) {
      c.beginPath();
      pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      if (fill) {
        c.fillStyle = color;
        c.fill();
        return;
      }
      c.strokeStyle = color;
      c.lineWidth = width;
      c.setLineDash(dash);
      c.stroke();
      c.setLineDash([]);
    }
    function text(x, y, t, color = gray, align = "left") {
      c.textAlign = align;
      c.fillStyle = color;
      c.fillText(t, x, y);
    }
    function dot(x, y, r, color) {
      c.fillStyle = color;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    }
    return { w, h, c, line, text, dot };
  }
  function axes(canvas, arr, n, fmt, labels, hist = false) {
    const b = bounds(canvas),
      { w, h, line, text } = b;
    let lo = Math.min(...arr),
      hi = Math.max(...arr);
    const pad = Math.max((hi - lo) * 0.08, 0.00001);
    lo -= pad;
    hi += pad;
    const L = w < 420 ? 49 : 60,
      R = w - (hist ? w * 0.14 : 12);
    const X = (j) => L + ((R - L) * j) / (n - 1),
      Y = (v) => h - 29 - ((h - 45) * (v - lo)) / (hi - lo);
    for (let i = 0; i <= 4; i++) {
      const y = lo + ((hi - lo) * i) / 4;
      line(
        [
          [L, Y(y)],
          [w - 5, Y(y)],
        ],
        "#303036",
      );
      text(L - 6, Y(y) + 4, fmt(y), gray, "right");
      if (w < 420 && i % 2) continue;
      const j = Math.round(((n - 1) * i) / 4);
      line(
        [
          [X(j), 16],
          [X(j), h - 29],
        ],
        "#29292e",
        1,
        [3, 5],
      );
      text(
        X(j),
        h - 7,
        labels(j),
        gray,
        i === 0 ? "left" : i === 4 ? "right" : "center",
      );
    }
    const points = (a) => a.map((v, j) => [X(j), Y(v)]);
    const pick = (event) =>
      Math.max(
        0,
        Math.min(n - 1, Math.round(((event.offsetX - L) / (R - L)) * (n - 1))),
      );
    return { ...b, L, R, lo, hi, X, Y, points, pick };
  }
  let mode = 0,
    tab = 0,
    timer = null,
    redraw = () => {},
    key = () => {};
  let strategy = "sma",
    bench = "hold",
    index = 213,
    metric = 0,
    speed = 1,
    year = 2025,
    dagIndex = 7;
  function stop() {
    clearInterval(timer);
    timer = null;
    if ($("play")) $("play").textContent = "Play";
  }
  function activeRuns() {
    const test = tab === 4;
    const fold = d.E07.find((x) => x.year === year);
    return test
      ? [fold.selected, fold.benchmark]
      : [d.E10[strategy], d.E10[bench]];
  }
  function chartValues(run) {
    const nav = run.rows.map((r) => r.nav);
    const ret = nav.map((v, i) => v / (nav[i - 1] ?? 10000) - 1);
    return run.rows.map((r, i) => {
      switch (metric) {
        case 0:
          return r.nav;
        case 1:
          return r.dd;
        case 2:
          return (r.qty * r.mid) / r.nav;
        case 3:
          return i < 13 ? null : r.nav / nav[i - 13] - 1;
        default:
          return i < 13 ? null : sd(ret.slice(i - 12, i + 1)) * Math.sqrt(52);
      }
    });
  }
  function replay() {
    const choices = {
      hold: "Hold",
      sma: "MA cross",
      mom: "Momentum",
      trend: "Trend",
      revert: "Reversion",
      rsi: "RSI",
      bands: "Bands",
    };
    const test = tab === 4,
      fold = d.E07.find((x) => x.year === year);
    const [a, b] = activeRuns(),
      rows = a.rows,
      n = rows.length;
    index = Math.min(index, n - 1);
    const [left, right] = pair();
    top(left, test ? "Annual test" : "Paper account", "Recorded · ForexEngine");
    const ctl = controls(left);
    if (test)
      select(
        ctl,
        "Test year",
        Object.fromEntries(
          d.E07.map((f) => [
            f.year,
            f.year === 2025 ? "2025 · holdout" : f.year,
          ]),
        ),
        year,
        (y) => {
          year = +y;
          index = 0;
          render();
        },
      );
    else {
      select(ctl, "Strategy", choices, strategy, (s) => {
        strategy = s;
        render();
      });
      select(ctl, "Compare with", choices, bench, (s) => {
        bench = s;
        render();
      });
    }
    const metrics = [
      "NAV · USD",
      "Drawdown",
      "Exposure",
      "13-step return",
      "13-step volatility",
    ];
    select(ctl, "Trace", metrics, metric, (v) => {
      metric = +v;
      render();
    });
    const aName = test ? "Momentum · " + fold.window : d.names[strategy],
      bName = test ? "Buy & hold" : d.names[bench];
    legend(left, aName, bName);
    const can = plot(
      left,
      metrics[metric] + " by observed Friday. Use timeline for exact values.",
    );
    const line = el("div", left, "bar"),
      date = el("span", line, "mono"),
      slide = el("input", line),
      count = el("span", line, "dim");
    Object.assign(slide, { type: "range", min: 0, max: n - 1, step: 1 });
    slide.setAttribute("aria-label", "Observation");
    const play = el("div", left, "play");
    function jump(i) {
      index = Math.max(0, Math.min(n - 1, i));
      refresh();
    }
    slide.oninput = () => jump(+slide.value);
    function resume() {
      if (timer) {
        stop();
        return;
      }
      if (index === n - 1) jump(0);
      $("play").textContent = "Pause";
      timer = setInterval(() => {
        jump(index + 1);
        if (index === n - 1) stop();
      }, 750 / speed);
    }
    button(play, "←", () => jump(index - 1)).setAttribute(
      "aria-label",
      "Step backward",
    );
    const btn = button(play, "Play", resume);
    btn.id = "play";
    btn.className = "primary";
    button(play, "→", () => jump(index + 1)).setAttribute(
      "aria-label",
      "Step forward",
    );
    const rates = el("select", play);
    rates.setAttribute("aria-label", "Playback speed");
    [1, 2, 5].forEach((k) => (el("option", rates, "", k + "×").value = k));
    rates.value = speed;
    rates.onchange = () => {
      speed = +rates.value;
      if (timer) {
        stop();
        resume();
      }
    };
    button(play, "Next fill ↦", () => {
      let i = rows.findIndex((r, j) => j > index && r.fills.length);
      jump(i < 0 ? rows.findIndex((r) => r.fills.length) : i);
    });
    const timeSel = el("select", play);
    timeSel.setAttribute("aria-label", "Jump to fill");
    el("option", timeSel, "", "Jump to fill").value = "";
    rows.forEach((r, i) => {
      if (r.fills.length) el("option", timeSel, "", r.date).value = i;
    });
    timeSel.onchange = () => {
      if (timeSel.value !== "") jump(+timeSel.value);
    };
    note(
      left,
      "Index spacing · H.10 Fridays · USD per EUR. Dots mark fills. Dimmed lines show later outcomes. Gaps skip missing quotes.",
    );
    key = (e) => {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        jump(index + (e.key === "ArrowRight" ? 1 : -1));
      }
    };
    const x = chartValues(a),
      z = chartValues(b),
      fmt = (v) => (metric ? pct(v) : fixed(v, 0));
    function refresh() {
      const row = rows[index];
      slide.value = index;
      date.textContent = row.date;
      count.textContent = index + 1 + " / " + n;
      timeSel.value = row.fills.length ? index : "";
      const g = axes(
        can,
        [...x, ...z].filter((x) => x != null),
        n,
        fmt,
        (j) => rows[j].date.slice(0, 7),
      );
      const { X, Y, line, points, dot, h, R, c } = g;
      for (const [v, color, dash] of [
        [z, mint, [5, 4]],
        [x, pink, []],
      ]) {
        line(
          points(v).filter((_, j) => v[j] != null),
          color,
          1.8,
          dash,
        );
      }
      rows.forEach((r, i) => {
        if (r.fills.length && x[i] != null) dot(X(i), Y(x[i]), 3, "#fce4ed");
      });
      c.fillStyle = "#10101464";
      c.fillRect(X(index), 10, R - X(index), h - 38);
      line(
        [
          [X(index), 10],
          [X(index), h - 28],
        ],
        gray,
        1,
        [3, 3],
      );
      if (x[index] != null) {
        dot(X(index), Y(x[index]), 6, pink);
        dot(X(index), Y(x[index]), 2, "black");
      }
      can.onclick = (e) => jump(g.pick(e));
      right.replaceChildren();
      el("div", right, "caption", "Selected mark  /  " + row.date);
      el(
        "div",
        right,
        "big",
        x[index] == null
          ? "Warmup"
          : metric
            ? pct(x[index])
            : "$" + fixed(x[index]),
      );
      el(
        "div",
        right,
        "cool mono",
        "┄ Reference  " +
          (z[index] == null
            ? "—"
            : metric
              ? pct(z[index])
              : "$" + fixed(z[index])),
      );
      const prev = d.observations[row.source];
      el("h3", right, "pad", "Knowledge boundary");
      if (prev)
        note(
          right,
          "Latest input " +
            row.source +
            " · " +
            fixed(prev.rate, 4) +
            ". Assumed available " +
            prev.available.slice(0, 10) +
            " at 18:00 NY.",
        );
      else note(right, "No observation available. Account in cash.");
      el(
        "div",
        right,
        "mono hot",
        row.score == null
          ? "Waiting for history"
          : "Score " +
              fixed(row.score, 5) +
              " → " +
              (row.target ? "long" : "flat"),
      );
      const state = row.fills
        .map(
          (f) =>
            (f.qty > 0 ? "Buy " : "Sell ") +
            fixed(Math.abs(f.qty), 0) +
            " EUR at " +
            fixed(f.price, 6),
        )
        .join(" · ");
      el("h3", right, "pad", state ? "Simulated fill" : "No order");
      if (state) note(right, state);
      stats(
        right,
        ["Cash · USD", fixed(row.cash)],
        ["Units · EUR", fixed(row.qty, 0)],
      );
      detail(right, "Account, order IDs & costs", row);
      if (prev) {
        const count = {
          hold: 1,
          sma: 16,
          mom: a.window + 1,
          revert: 8,
          trend: 26,
          rsi: 15,
          bands: 16,
        }[a.strategy];
        const dates = Object.keys(d.observations)
          .filter((q) => q <= row.source)
          .slice(-count);
        detail(
          right,
          "Indicator window · before execution",
          dates.map((q) => d.observations[q]),
        );
      }
    }
    redraw = refresh;
    refresh();
    const lower = panel(host);
    el(
      "h3",
      lower,
      "",
      test ? "How was the window selected?" : "Same calendar, same costs",
    );
    note(
      lower,
      (test
        ? "Score = P / P[t−" + fold.window + "] − 1. Enter if positive."
        : d.rules[strategy]) +
        " Invest 80% on entry. Execute at the next observed proxy, 2 bp fee + 3 bp slip per side. Flatten at the end.",
    );
    if (test) {
      note(lower, d.protocol.selection);
      table(
        lower,
        ["Window", "Train", "Validation", "Test"],
        fold.training.map(([k, v]) => [
          k,
          pct(v),
          pct(fold.validation.find((e) => e[0] === k)?.[1]),
          k === fold.window ? "Selected" : "Discarded",
        ]),
      );
      link(lower, "Trace the investigation →", "../market-intelligence-lab/");
    }
    const list = test
      ? [
          [aName, a],
          [bName, b],
        ]
      : Object.entries(d.E10).map(([k, r]) => [d.names[k], r]);
    table(
      lower,
      [
        "Rule",
        "Net",
        "Max DD",
        "CAGR",
        "Sharpe",
        "Sortino",
        "Vol.",
        "Exposure",
        "Fills",
        "Fees $",
        "Slip $",
        "Turnover",
      ],
      list.map(([k, { metrics: v }]) => [
        k,
        pct(v.net),
        pct(v.mdd),
        pct(v.cagr),
        fixed(v.sharpe),
        fixed(v.sortino),
        pct(v.vol),
        pct(v.exposure),
        v.fills,
        fixed(v.fees),
        fixed(v.friction),
        fixed(v.turnover) + "×",
      ]),
    );
    note(
      lower,
      "Full-run metrics · 52 observations/year approximation · zero risk-free rate · total absolute turnover / initial capital · CAGR only for spans ≥ 1 year.",
    );
    detail(lower, "Synthetic rejection tests · separate account", d.rejections);
  }
  let spec = { window: 8, fee: 2, slip: 3, vol: 0, index: 213 };
  function whatIf() {
    const [a, b] = pair();
    top(a, "Change the momentum rule", "Browser · historical");
    legend(a, "Local rule", "Hold · same costs");
    const can = plot(a, "Account value in USD by observed Friday.");
    const s = spec,
      base = d.E10.mom.rows;
    const mark = range(
      a,
      "Observation index",
      0,
      base.length - 1,
      s.index,
      1,
      (j) => {
        s.index = j;
        draw();
      },
    );
    const v = el("div", a, "stack");
    el("h3", b, "", "Development period only");
    range(b, "Momentum window", 1, 26, s.window, 1, (n) => {
      s.window = n;
      update();
    });
    range(b, "Fee · bp", 0, 20, s.fee, 1, (n) => {
      s.fee = n;
      update();
    });
    range(b, "Adverse slip · bp", 0, 20, s.slip, 1, (n) => {
      s.slip = n;
      update();
    });
    range(b, "Entry volatility target · % (0 = off)", 0, 20, s.vol, 1, (n) => {
      s.vol = n;
      update();
    });
    note(
      b,
      "Positive trailing price change triggers entry, otherwise exit. When enabled, size only at entry using 13 lagged returns. Hold uses an 80% entry without volatility scaling.",
    );
    note(
      b,
      "This independent JavaScript ledger runs on 2017–24 rates. At defaults it matches E10 momentum. Changing settings is exploratory. No Vibe engine runs in your browser.",
    );
    let run, ref;
    function update() {
      run = sensitivity(base, s.window, s.fee, s.slip, s.vol);
      ref = sensitivity(base, 0, s.fee, s.slip);
      draw();
    }
    function draw() {
      const x = run.rows.map((j) => j.nav),
        y = ref.rows.map((j) => j.nav),
        i = s.index;
      const g = axes(
        can,
        x.concat(y),
        x.length,
        (j) => fixed(j, 0),
        (j) => base[j].date.slice(0, 7),
      );
      g.line(g.points(y), mint, 2, [4, 5]);
      g.line(g.points(x), pink, 2);
      g.dot(g.X(i), g.Y(x[i]), 6, pink);
      can.onclick = (e) => {
        mark.value = g.pick(e);
        mark.oninput();
      };
      v.replaceChildren();
      stats(
        v,
        [base[i].date, "$" + fixed(x[i])],
        ["Full net", pct(run.metrics.net)],
        ["Hold net", pct(ref.metrics.net)],
        ["Fills", run.metrics.fills],
      );
      detail(v, "Inspect current step and assumptions", {
        config: s,
        signalInput: d.observations[base[i].source],
        rule: run.rows[i],
        hold: ref.rows[i],
      });
    }
    redraw = draw;
    update();
  }

  function quant() {
    if (tab === 5) {
      whatIf();
      return;
    }
    if (!tab || tab === 4) {
      replay();
      return;
    }
    const p = panel(host);
    if (tab === 1) {
      const { costs, levels, grid, simultaneous: b } = d.E03;
      top(p, "When does the crossover change sign?", "H.10 · E03");
      note(
        p,
        "Net return over 2017–24. Each cell replays the same signals in Python with a different fee and adverse slippage. Select costs in basis points per side.",
      );
      const c = controls(p),
        v = el("div", p, "big");
      const set = () =>
        (v.textContent = pct(grid[+fee.value][+slip.value]) + " net");
      const fee = select(c, "Fee", levels, 1, set),
        slip = select(c, "Slippage", levels, 2, set);
      set();
      table(
        p,
        ["Fee ↓ / Slip →", ...levels],
        grid.map((r, i) => [levels[i], ...r.map(pct)]),
      );
      el("h3", p, "", "Does the comparison survive sampling uncertainty?");
      table(
        p,
        [
          "Fee / slip",
          "0 / 0",
          "2 / 3",
          "8 / 12",
          "Base lower · bp",
          "Base upper · bp",
        ],
        Object.keys(costs).map((k) => [
          d.names[k],
          ...costs[k].map(pct),
          ...["lower", "upper"].map((t) => (b[k] ? fixed(b[k][t] * 1e4) : "—")),
        ]),
      );
      note(
        p,
        "Last two columns are simultaneous 95% bootstrap bands for mean log return per observation relative to hold. Circular eight-observation blocks, 1,000 draws. Family limited to six fixed comparisons.",
      );
      detail(
        p,
        "Mean returns by regime known before the interval · lagged, descriptive",
        d.E03.regime_means,
      );
    } else if (tab === 2) {
      const e = d.E02,
        s = e.sentinel;
      top(p, "The illusion of a perfect backtest", "E02 · negative control");
      stats(
        p,
        ["Forbidden oracle", pct(e.forbidden)],
        ["Lagged one-step momentum", pct(e.lagged)],
        ["Net difference", pp(e.forbidden - e.lagged)],
      );
      note(
        p,
        "The oracle decides at t using P[t+2] / P[t+1] − 1. It knows the return after entry. The causal control uses P[t] / P[t−1] − 1. Same fill proxy and costs.",
      );
      const result = el("div", p, "mono");
      let mutated = false;
      const renderMutation = () =>
        (result.textContent =
          s.cut +
          " · oracle score " +
          pct(mutated ? s.after : s.before) +
          " · " +
          (mutated
            ? "future changed, seven causal prefixes unchanged"
            : "original history"));
      const b = button(p, "Replay future mutation", () => {
        mutated = !mutated;
        b.textContent = mutated ? "Restore original" : "Replay future mutation";
        renderMutation();
      });
      renderMutation();
      el("h3", p, "", "Synthetic counterexamples");
      const show = (i) => {
        box.replaceChildren();
        const t = e.traps[i];
        note(box, t.why);
        stats(
          box,
          ["Faulty", fixed(t.bad, 5)],
          ["Corrected", fixed(t.corrected, 5)],
          ["Difference", fixed(t.delta, 5)],
        );
      };
      select(
        p,
        "Methodological error",
        e.traps.map((x) => x.name),
        0,
        show,
      );
      const box = el("div", p, "stack");
      show(0);
    } else {
      top(p, "Factor persistence", "Synthetic · E09");
      const { scores, cross_ic } = d.E09,
        keys = Object.keys(scores);
      function show(i) {
        body.replaceChildren();
        const f = scores[keys[i]];
        el("code", body, "", f.formula);
        stats(
          body,
          ["Top quartile turnover", pct(f.turnover)],
          ["Cross-factor r", fixed(cross_ic, 4)],
          ...["5th", "Median", "95th"].map((k, i) => [k, fixed(f.q[i], 4)]),
        );
        table(
          body,
          ["Horizon", "IC", "Rank IC", "IC / SD", "Late IC", "Dates"],
          f.decay.map((r) => [
            r.h,
            ...[r.ic, r.rank_ic, r.ic_ir, r.late_ic].map((v) => fixed(v, 5)),
            r.n,
          ]),
        );
      }
      select(p, "Executed Alpha Zoo formula", keys, 0, show);
      const body = el("div", p, "stack");
      show(0);
      note(
        p,
        "Kakushadze (2015), momentum family. Close only. Synthetic daily-style panel of 24 independent random walks in log price. Late IC starts at step 200. Overlapping labels, no ranking or claim of equity predictability.",
      );
      link(p, "101 Formulaic Alphas", "https://arxiv.org/abs/1601.00991");
    }
  }
  let scenario = {
    seed: 35,
    n: 512,
    H: 52,
    vol: 0.2,
    drift: 0.03,
    rho: 0.4,
    lambda: 2,
    severity: 0.1,
    model: "GBM",
  };
  let sim,
    at = 52;
  function field() {
    const s = scenario,
      [left, right] = pair();
    top(left, "Distribution through time", "Browser · synthetic");
    const can = plot(
      left,
      "Sample paths, predictive bands and selected-step distribution.",
      true,
    );
    legend(left, "Median + 50% / 90% bands", "First path");
    const pos = range(left, "Inspect week", 0, s.H, at, 1, (j) => {
      at = j;
      paint();
    });
    const vals = el("div", left, "stack pad");
    note(
      left,
      "Starting index 100. Shading shows model quantiles. Bars count paths at the selected week. The separate confidence interval estimates the mean across paths.",
    );
    el("h3", right, "", "Scenario");
    const list = Object.fromEntries(
      Object.keys(models).map((t) => [
        t,
        {
          GBM: "Geometric Brownian motion",
          OU: "Ornstein–Uhlenbeck",
          Student: "Student t(4)",
          Walk: "Random walk",
          Jumps: "Jump diffusion",
          Correlated: "Correlated basket",
          Brownian: "Arithmetic Brownian motion",
          Regimes: "Switching volatility",
        }[t],
      ]),
    );
    select(right, "Process", list, s.model, (x) => {
      s.model = x;
      render();
    });
    const cc = controls(right);
    function opts(arr) {
      return Object.fromEntries(arr.map((j) => [j, j]));
    }
    select(cc, "Paths", opts([128, 512, 1024]), s.n, (n) => {
      s.n = +n;
      calc();
    });
    select(cc, "Weeks", opts([26, 52, 104]), s.H, (n) => {
      at = s.H = +n;
      render();
    });
    const c = controls(right),
      seed = el("input", el("label", c, "", "Seed"));
    Object.assign(seed, {
      type: "number",
      min: 1,
      max: 999999,
      value: s.seed,
      required: true,
    });
    seed.onchange = () => {
      if (seed.reportValidity()) {
        s.seed = +seed.value;
        calc();
      } else seed.value = s.seed;
    };
    button(c, "New seed", () => {
      seed.value = (s.seed % 999999) + 1;
      seed.onchange();
    });
    function param(k, label, min, max, scale = 100) {
      range(right, label, min, max, Math.round(s[k] * scale), 1, (v) => {
        s[k] = v / scale;
        calc();
      });
    }
    param("vol", "Annual volatility · %", 0, 60);
    if (s.model !== "OU") param("drift", "Drift · % per year", -20, 20);
    if (s.model === "Correlated") param("rho", "Correlation × 100", -100, 100);
    if (s.model === "Jumps") {
      param("lambda", "Mean jumps per year", 0, 6, 1);
      param("severity", "Log drop × 100", 0, 50);
    }
    note(right, models[s.model]);
    function calc() {
      sim = simulate(s);
      paint();
    }
    function paint() {
      const { bands: q, paths: a, stats: ss } = sim,
        r = ss[at];
      const g = axes(
        can,
        [...q[0], ...q[4], ...a.slice(0, 16).flat(), r.lo, r.hi],
        s.H + 1,
        (v) => fixed(v, Math.abs(r.lo - r.hi) < 2 ? 2 : 0),
        (j) => "W" + j,
        true,
      );
      const { X, Y, w, h, R, line, dot, points, c } = g;
      for (const [i, shade] of [
        [0, "#C8115C38"],
        [1, "#fc508a40"],
      ])
        line(
          [...points(q[i]), ...points(q[4 - i]).reverse()],
          shade,
          1,
          [],
          true,
        );
      for (let j = 1; j < 16; j++) line(points(a[j]), "#f4cedb40", 0.8);
      for (const j of [0, 4]) line(points(q[j]), "#fd90b3ad");
      line(points(a[0]), mint, 1.7, [5, 4]);
      line(points(q[2]), pink, 2.5);
      line(
        [
          [X(at), 15],
          [X(at), h - 29],
        ],
        gray,
        1,
        [2, 4],
      );
      dot(X(at), Y(q[2][at]), 5, pink);
      const bins = Array(36).fill(0);
      a.forEach(
        (p) =>
          bins[
            Math.min(35, Math.floor((36 * (p[at] - g.lo)) / (g.hi - g.lo)))
          ]++,
      );
      c.fillStyle = "#dd759c";
      bins.forEach((v, j) =>
        c.fillRect(
          R + 7,
          h - 29 - ((j + 1) * (h - 45)) / 36,
          (v * (w - R - 10)) / Math.max(...bins),
          (h - 45) / 36 - 1,
        ),
      );
      can.onclick = (e) => {
        pos.value = g.pick(e);
        pos.oninput();
      };
      vals.replaceChildren();
      stats(
        vals,
        ["Median", fixed(q[2][at])],
        ["P05 — P95", fixed(q[0][at], 1) + " — " + fixed(q[4][at], 1)],
        ["Mean · 95% CI", fixed(r.mean) + " ± " + fixed(r.ci)],
        ["Below 70", r.rare + " / " + s.n],
      );
      note(
        vals,
        "95% loss VaR " +
          fixed(r.v) +
          " · inclusive ES " +
          fixed(r.es) +
          " index points · path 1 at " +
          fixed(a[0][at]),
      );
      detail(vals, "Selected quantiles, bins & path", {
        quantiles: q.map((x) => x[at]),
        binLimits: [g.lo, g.hi],
        bins,
        path: a[0],
      });
    }
    redraw = paint;
    calc();
    const p = panel(host);
    top(p, "Convergence of a separate Python run", "Recorded · E08");
    table(
      p,
      ["Paths", "GBM mean", "Analytic mean", "Signed error", "SE"],
      d.E08.map((r) => [
        r.n,
        ...[r.mean, r.exact, r.error, r.se].map((x) => fixed(x, 4)),
      ]),
    );
    note(
      p,
      "Fixed GBM · one year · μ 3%, σ 20%, NumPy seed 35. Browser controls apply only to the field above.",
    );
  }
  function riskView() {
    if (!tab) {
      field();
      return;
    }
    const x = d.E05,
      labels = ["EUR", "GBP", "AUD"];
    const [left, right] = pair();
    if (tab === 1) {
      top(left, "Which rates move together?", "Recorded · E05");
      const can = plot(
        left,
        "Rolling correlations with a minimum spanning tree.",
      );
      const rows = x.network;
      let i = rows.length - 1;
      range(left, "26-return window", 0, i, i, 1, (j) => {
        i = j;
        draw();
      });
      const data = el("div", left, "stack");
      note(
        left,
        "Solid edges form the shortest tree under √(2−2ρ). Fused describes persistent correlation. This graph encodes no causal relationship.",
      );
      function draw() {
        const r = rows[i],
          { w, h, line, text, dot } = bounds(can);
        const pts = [
          [w * 0.5, 35],
          [w * 0.14, h - 44],
          [w * 0.86, h - 44],
        ];
        [
          [0, 1],
          [0, 2],
          [1, 2],
        ].forEach(([a, b], j) => {
          const ok = r.mst.includes(j),
            p = pts[a],
            q = pts[b];
          line([p, q], ok ? pink : mint, ok ? 3 : 1, ok ? [] : [4, 6]);
          text(
            (p[0] + q[0]) / 2 + (j === 0 ? -28 : j === 1 ? 28 : 0),
            (p[1] + q[1]) / 2 - 9,
            fixed(r.rho[j]),
            "#eee",
            "center",
          );
        });
        pts.forEach(([a, b], j) => {
          dot(a, b, 22, "#3d2934");
          text(a, b + 4, labels[j], "#eee", "center");
        });
        data.replaceChildren();
        stats(
          data,
          ["Window end", r.date],
          ["Regime", r.fused ? "Fused" : "Open"],
          ["Smoothed density", pct(r.density)],
        );
        detail(
          data,
          "Rolling covariance & correlations · EUR/GBP, EUR/AUD, GBP/AUD",
          r,
        );
      }
      redraw = draw;
      draw();
      el("h3", right, "", "Risk X-Ray");
      select(
        right,
        "Full-period basket",
        Object.fromEntries(Object.keys(x.rays).map((k) => [k, k])),
        "Equal",
        basket,
      );
      const output = el("div", right, "stack");
      function basket(k) {
        const z = x.rays[k],
          r = z.report;
        output.replaceChildren();
        stats(
          output,
          ["Annual σ", pct(r.volatility.annualized_vol)],
          ["HHI", fixed(r.concentration.hhi, 3)],
        );
        table(
          output,
          ["FX", "Weight", "Risk share"],
          r.risk_contributions.assets.map((v, j) => [
            v.symbol,
            pct(z.weights[j]),
            fixed(v.contribution_pct) + "%",
          ]),
        );
        detail(output, "Contributions, exposures & diversification", z);
        detail(output, "Covariance, eigenvalues & joint lower 5% frequency", {
          cov: x.cov,
          eigen: x.eigen,
          joint5: x.joint5,
        });
      }
      basket("Equal");
      note(
        right,
        "2017–24 constant weights · no costs · common USD denominator. The window changes the graph only.",
      );
    } else if (tab === 2) {
      top(left, "Feasible portfolios", "Browser · two assets");
      const can = plot(left, "Annualized mean vs volatility for EUR and GBP.");
      legend(left, "Efficient branch", "Dominated branch");
      const v = el("div", left, "stack");
      let rho = Math.round(x.corr[0][1] * 100) / 100,
        cap = 0.9,
        budget = 0.4,
        location = 0.5;
      el("h3", right, "", "Change the feasible set");
      range(right, "Correlation × 100", -100, 100, rho * 100, 1, (n) => {
        rho = n / 100;
        draw();
      });
      range(right, "Max weight per asset · %", 50, 100, 90, 1, (n) => {
        cap = n / 100;
        draw();
      });
      range(right, "One-way turnover from 50/50 · %", 0, 50, 40, 1, (n) => {
        budget = n / 100;
        draw();
      });
      range(
        right,
        "Position across allowed EUR weights · %",
        0,
        100,
        50,
        1,
        (n) => {
          location = n / 100;
          draw();
        },
      );
      note(
        right,
        "Fix 2017–24 sample means and volatilities, then replace EUR/GBP correlation. Empty diversification gains and unstable means are possible.",
      );
      detail(right, "Historical inputs · EUR, GBP, AUD", {
        vol: x.vol,
        mu: x.mu,
        rho: x.corr[0][1],
      });
      detail(right, "E04 · three-asset correlation stresses [ρ, σ]", d.E04);
      function draw() {
        const b = geometry(x.vol, x.mu, rho, cap, budget);
        const t = b.point(b.lo + (b.hi - b.lo) * location);
        const pts = Array.from({ length: 101 }, (_, j) =>
          b.point(b.lo + ((b.hi - b.lo) * j) / 100),
        );
        const xmax = Math.max(...x.vol.slice(0, 2));
        const g = axes(can, x.mu.slice(0, 2), 101, pct, (j) =>
          pct((xmax * j) / 100),
        );
        const pt = (y) => [g.X((y.risk / xmax) * 100), g.Y(y.ret)];
        g.line(pts.map(pt), mint, 2, [3, 4]);
        g.line(pts.filter((p) => p.ret >= b.min.ret).map(pt), pink, 3);
        g.dot(...pt(b.min), 7, mint);
        g.dot(...pt(t), 6, "#f8eeea");
        v.replaceChildren();
        note(
          v,
          "Horizontal = volatility · vertical = arithmetic mean · both annualized. Pale dot marks the selection.",
        );
        stats(
          v,
          ["EUR", pct(t.w)],
          ["GBP", pct(1 - t.w)],
          ["Volatility", pct(t.risk)],
          ["Mean", pct(t.ret)],
        );
        note(
          v,
          "Minimum variance at " +
            pct(b.min.w) +
            " EUR. Equal risk at " +
            pct(b.parity.w) +
            " EUR" +
            (b.parity.w < b.lo || b.parity.w > b.hi || b.parity.risk < 1e-8
              ? " (excluded or undefined)."
              : ".") +
            (b.singular ? " Near-singular covariance." : ""),
        );
      }
      redraw = draw;
      draw();
    } else if (tab === 3) {
      top(left, "Where does the normal fit miss?", "Recorded · E06");
      table(
        left,
        ["Distribution", "n", "99% empirical", "Normal fit", "ES"],
        Object.entries(d.E06).map(([k, r]) => [
          k,
          r.n,
          pct(r.empirical),
          pct(r.normal),
          pct(r.es),
        ]),
      );
      note(
        left,
        "One observation. EUR is historical. Gaussian and Student t(4) are synthetic with 1% population SD. Loss = −return. A negative loss indicates a gain.",
      );
      el("h3", right, "", "Scale to virtual USD");
      const inputs = Object.keys(d.E06);
      let capital = 10000,
        i = 0;
      select(right, "Sample", inputs, 0, (j) => {
        i = +j;
        paint();
      });
      range(right, "Virtual USD", 1000, 50000, capital, 1000, (k) => {
        capital = k;
        paint();
      });
      const box = el("div", right);
      function paint() {
        box.replaceChildren();
        const t = d.E06[inputs[i]];
        stats(
          box,
          ["Empirical VaR", fixed(t.empirical * capital)],
          ["Tail mean loss", fixed(t.es * capital)],
        );
      }
      paint();
    } else {
      top(left, "European options", "Recorded · synthetic");
      const can = plot(left, "Model value and payoff at expiry vs spot.");
      legend(left, "Year to expiry", "Expiry payoff");
      const v = el("div", left, "stack");
      let leg = "call",
        sigma = 0.2,
        spot = 100;
      select(
        right,
        "Position",
        { call: "Call", put: "Put", straddle: "Long straddle" },
        leg,
        (n) => {
          leg = n;
          draw();
        },
      );
      range(right, "Volatility · %", 10, 50, 20, 10, (n) => {
        sigma = n / 100;
        draw();
      });
      range(right, "Spot", 70, 130, spot, 2, (n) => {
        spot = n;
        draw();
      });
      note(
        right,
        "Strike 100 · one year · rate 3% · zero dividends. Payoff excludes premium. Every point is modeled. No observed options or interpolated prices.",
      );
      const out = el("div", right, "stack");
      function draw() {
        const rows = d.E11.grid.filter((x) => x.sigma === sigma),
          j = (spot - 70) / 2;
        const z = rows.map((r) =>
          leg === "straddle" ? r.call + r.put : r[leg],
        );
        const p = rows.map((r) =>
          leg === "straddle"
            ? Math.abs(r.s - 100)
            : Math.max(0, (r.s - 100) * (leg === "call" ? 1 : -1)),
        );
        const g = axes(
          can,
          z.concat(p),
          31,
          (k) => fixed(k, 1),
          (k) => rows[k].s,
        );
        g.line(g.points(p), mint, 2, [5, 4]);
        g.line(g.points(z), pink, 3);
        g.dot(g.X(j), g.Y(z[j]), 6, pink);
        v.replaceChildren();
        stats(
          v,
          ["Spot", spot],
          ["Model value", fixed(z[j], 4)],
          ["Expiry payoff", fixed(p[j])],
        );
        note(
          v,
          "Horizontal = spot · vertical = model units. For the 100-spot call at 20%, the tree gives " +
            fixed(d.E11.tree, 5) +
            " against " +
            fixed(d.E11.bs, 5) +
            " analytically.",
        );
        out.replaceChildren();
        detail(out, "Call Greeks at this point", rows[j].greeks);
        detail(out, "ATM finite differences & recovered IV", {
          fd: d.E11.fd,
          iv: d.E11.iv,
        });
      }
      redraw = draw;
      draw();
    }
  }
  const foldTable = (p) =>
    table(
      p,
      ["Test year", "Window", "Selected", "Hold", "Excess"],
      d.E07.map((z) => [
        z.year,
        z.window,
        pct(z.selected.metrics.net),
        pct(z.benchmark.metrics.net),
        pp(z.excess),
      ]),
    );
  function market() {
    if (tab === 2) {
      const p = panel(host);
      top(p, "Session log", "Recorded · ThreadLog");
      note(
        p,
        "Original records from the deterministic run. Tool requests are scheduled by local code. No model messages or inferred reasoning.",
      );
      link(p, "Download the original thread", "../thread.jsonl");
      const raw = JSON.parse($("payload").textContent).thread;
      for (const r of raw)
        detail(p, r.seq + " / " + r.type + "  " + (r.name || ""), r);
      return;
    }
    const [left, right] = pair();
    if (tab === 1) {
      top(left, "Change the claim, keep the evidence", "Post hoc · browser");
      foldTable(left);
      note(
        left,
        "This changes a review criterion after seeing results. It cannot establish a new out-of-sample finding.",
      );
      let hurdle = 0;
      el("h3", right, "", "Recompute the verdict");
      const branch = select(
        right,
        "Require",
        ["Every year", "Majority of years", "Holdout only"],
        0,
        draw,
      );
      range(right, "Excess hurdle · pp", -10, 10, 0, 0.5, (n) => {
        hurdle = n / 100;
        draw();
      });
      const box = el("div", right, "stack");
      function draw() {
        const wins = d.E07.map((x) => x.excess > hurdle),
          n = wins.filter(Boolean).length;
        const ok = [n === 5, n >= 3, wins[4]][branch.value];
        box.replaceChildren();
        el("h3", box, "hot", ok ? "Criterion met" : "Criterion failed");
        note(
          box,
          n +
            " / 5 years clear this hurdle. Locked claim, every year > 0 pp, failed.",
        );
      }
      draw();
      return;
    }
    top(left, "Does momentum beat hold every year?", "E12 · deterministic");
    note(
      left,
      "Follow the numbered tools. Execution feeds two separate checks before the cash-flow review joins their evidence.",
    );
    const g = el("div", left, "dag");
    const make = (tag, p, a) => {
      const n = document.createElementNS("http://www.w3.org/2000/svg", tag);
      for (const k in a) n.setAttribute(k, a[k]);
      p.append(n);
      return n;
    };
    const svg = make("svg", g, { "aria-hidden": "true" });
    const names = [
      "Question",
      "Snapshot",
      "Design",
      "Run tests",
      "Downside",
      "Exceptions",
      "Cash flows",
      "Conclusion",
    ];
    const btn = d.E12.map((n, i) => {
      const b = button(g, "", () => {
        dagIndex = i;
        draw();
      });
      el("small", b, "", "0" + (i + 1) + " / " + n.role);
      el("span", b, "", names[i]);
      return b;
    });
    function draw() {
      svg.replaceChildren();
      d.E12.forEach((n, i) => {
        const b = btn[i];
        b.setAttribute("aria-pressed", dagIndex === i);
        n.deps.forEach((id) => {
          const a = btn[d.E12.findIndex((x) => x.id === id)];
          const center = (u) => [
            u.offsetLeft + u.offsetWidth / 2,
            u.offsetTop + u.offsetHeight / 2,
          ];
          const [x, y] = center(a),
            [v, w] = center(b);
          const color = dagIndex === i ? pink : "#8f8b91";
          make("line", svg, {
            x1: x,
            y1: y,
            x2: v,
            y2: w,
            stroke: color,
            "stroke-width": 1.6,
          });
          const mx = (x + v) / 2,
            my = (y + w) / 2,
            angle = (Math.atan2(w - y, v - x) * 180) / Math.PI;
          make("path", svg, {
            d: "M-3 -4 L2 0 L-3 4",
            fill: "none",
            stroke: color,
            "stroke-width": 2,
            transform: "translate(" + mx + " " + my + ") rotate(" + angle + ")",
          });
        });
      });
      const n = d.E12[dagIndex];
      right.replaceChildren();
      el("div", right, "caption", "Node 0" + (dagIndex + 1) + " / " + n.role);
      el("h2", right, "", names[dagIndex]);
      if (dagIndex === 7) {
        el(
          "div",
          right,
          "big hot",
          n.outputs.supported ? "Supported" : "Unsupported",
        );
        note(
          right,
          "Excess was nonpositive in " +
            d.E12[5].outputs.nonpositive_excess_years.join(" and ") +
            ".",
        );
        stats(right, ["Holdout vs hold", pp(n.outputs.holdout_excess)]);
      } else el("pre", right, "", json(n.outputs));
      el(
        "code",
        right,
        "pad",
        n.id + " · " + n.elapsed_ms + " ms · record " + n.seq,
      );
      detail(right, "Inputs, status & original result", n);
      link(right, "Replay the annual tests →", "../quant-lab/?view=4");
    }
    redraw = draw;
    draw();
    const p = panel(host);
    foldTable(p);
  }
  const formulas = [
    [
      Object.values(d.rules).join(" "),
      "Net flow = −qP′ − |q|P′f. P′ = P(1 + sign(q)s). Fees and slip are fractions.",
      "Oracle score = P[t+2]/P[t+1]−1. A causal prefix must be invariant to later mutations.",
      "IC = cross-sectional Pearson correlation. Rank IC uses ranks. IC/SD is unannualized.",
      "Select the larger validation net of the two best training nets. Break ties by the shorter window.",
      "Enter if P/P[t−W] > 1. With volatility scaling use min(.80, target / annualized SD) at entry only. No leverage or same-direction resizing.",
    ],
    [
      Object.values(models).join(" "),
      "σ² = wᵀΣw. Component i = wᵢ(Σw)ᵢ/σ. Density counts pairs with |ρ| ≥ .5.",
      "Minimum variance EUR share = clip((σ₂²−c)/(σ₁²+σ₂²−2c)). c = ρσ₁σ₂.",
      "VaR = −r at ascending rank ceil(.01n). ES = mean loss at or below this return, including ties.",
      "C = SΦ(d₁) − K exp(−rT)Φ(d₂). P = C−S+K exp(−rT). Theta per day, rho and vega per percentage point.",
    ],
    [
      "Pass iff min(yearly excess) > 0. Reset both accounts annually.",
      "Excess = (selected terminal cash − hold terminal cash) / 10,000.",
      "Record sequence increases by one. Each dependency must precede its consumer.",
    ],
  ];
  function checkAll() {
    const runs = [
      ...Object.values(d.E10),
      ...d.E07.flatMap((f) => [f.selected, f.benchmark]),
    ];
    const count = sum(runs.map(reconcile));
    const seen = new Set();
    for (const n of d.E12) {
      if (
        n.deps.some((x) => !seen.has(x)) ||
        n.status !== "ok" ||
        !n.refs.length
      )
        throw Error("Evidence dependency");
      seen.add(n.id);
    }
    if (d.E12.at(-1).outputs.supported !== d.E07.every((f) => f.excess > 0))
      throw Error("Unsupported conclusion");
    for (const u of d.E11.grid)
      if (Math.abs(u.call - u.put - u.s + 100 * Math.exp(-0.03)) > 1e-10)
        throw Error("Parity");
    return (
      count +
      " fills · " +
      runs.length +
      " accounts · 8 nodes · 155 parity checks passed"
    );
  }
  function supporting() {
    const id = studies[app][tab],
      r = m.experiments[id],
      p = panel(host);
    top(p, modes[mode] + " / " + views[app][tab], id + " · " + r.dataset);
    if (mode === 1) {
      let data = d[id];
      if (app === 0 && tab === 5)
        data = {
          spec,
          current: sensitivity(
            d.E10.mom.rows,
            spec.window,
            spec.fee,
            spec.slip,
            spec.vol,
          ).rows[spec.index],
        };
      if (app === 0 && (tab === 0 || tab === 4))
        data = activeRuns().map(
          (a) => a.rows[Math.min(index, a.rows.length - 1)],
        );
      if (app === 1 && tab === 0)
        data = {
          scenario,
          week: at,
          stats: sim?.stats[at],
          path: sim?.paths[0],
        };
      if (app === 2 && tab === 0) data = d.E12[dagIndex];
      note(
        p,
        "Raw state or underlying study. The full historical outcomes are visible to the inspector.",
      );
      el("pre", p, "", json(data));
    } else if (mode === 2) {
      note(p, r.question);
      el("code", p, "", formulas[app][tab]);
      note(p, r.method_parameters);
      note(p, r.limitations);
      link(
        p,
        "Mathematical foundations",
        "https://github.com/jorgescu/jorgescu.github.io/blob/main/financial/docs/MATHEMATICAL_FOUNDATIONS.md",
      );
    } else if (mode === 3) {
      note(
        p,
        "Recorded Python experiments. Risk Atlas also runs independent browser scenarios and two-asset geometry. The published H.10 snapshot has no vintage history.",
      );
      const links = el("div", p, "legend");
      for (const s of [
        "manifest.json",
        "results.json",
        "events.jsonl",
        "thread.jsonl",
        "h10.csv",
        "protocol.json",
        "vendor.json",
        "event.schema.json",
        "chronos-events.json",
        "paper-claim.md",
        "exchange.json",
      ])
        link(links, s, "../" + s);
      const show = (i) => {
        body.replaceChildren();
        const a = m.experiments[i];
        el("h3", body, "", a.question);
        const img = el("img", body);
        img.className = "wide";
        img.src = "../" + a.figure;
        img.alt = a.title + " summary, exact results in " + a.result;
        note(body, a.method_parameters + " " + a.limitations);
        detail(body, "Manifest entry", a);
      };
      select(
        p,
        "Study registry",
        Object.fromEntries(
          Object.entries(m.experiments).map(([i, x]) => [
            i,
            i + " · " + x.title,
          ]),
        ),
        id,
        show,
      );
      const body = el("div", p, "stack");
      show(id);
      detail(p, "Snapshot, assumptions & missing dates", {
        ...d.protocol,
        missing: d.skipped,
      });
      detail(p, "Source identity & runtime", {
        upstream: d.upstream,
        code: m.code_sha256,
        environment: m.environment,
      });
    } else {
      note(
        p,
        "Recorded Python check · " + r.verification + " " + r.limitations,
      );
      el("h3", p, "", "Verify the current evidence");
      note(
        p,
        "Reconstruct integer orders, cash and NAV in this browser. Check dependencies, the verdict and put-call parity. These numerical checks cannot establish that the modeled fills were available.",
      );
      button(p, "Run independent checks", () => {
        try {
          out.textContent = checkAll();
        } catch (e) {
          out.textContent = "FAILED · " + e.message;
        }
      });
      const out = el("output", p, "cool");
      out.setAttribute("aria-live", "polite");
      note(p, "Local reproduction from the financial directory");
      el("code", p, "", "python run.py --out fresh\npython verify.py fresh");
    }
  }
  function render() {
    const focus = document.activeElement?.getAttribute("aria-label");
    stop();
    redraw = key = () => {};
    host.replaceChildren();
    host.className = "stack";
    ["modes", "tabs"].forEach((name, k) =>
      [...$(name).children].forEach((b, i) =>
        b.setAttribute("aria-pressed", i === (k ? tab : mode)),
      ),
    );
    if (!mode) [quant, riskView, market][app]();
    else supporting();
    if (focus)
      [...host.querySelectorAll("select")]
        .find((s) => s.getAttribute("aria-label") === focus)
        ?.focus({ preventScroll: true });
  }
  routes.forEach((v, i) => {
    const a = link($("routes"), "", "../" + v + "/");
    el("span", a, "", "0" + (i + 1));
    a.append(titles[i]);
    if (i === app) a.setAttribute("aria-current", "page");
  });
  modes.forEach((v, i) =>
    button($("modes"), v, () => {
      mode = i;
      render();
    }),
  );
  views[app].forEach((v, i) =>
    button($("tabs"), v, () => {
      tab = i;
      render();
    }),
  );
  document.addEventListener("keydown", (e) => {
    if (
      !["INPUT", "SELECT"].includes(e.target.tagName) &&
      !e.altKey &&
      !e.metaKey &&
      !e.ctrlKey
    )
      key(e);
  });
  document.addEventListener("visibilitychange", stop);
  window.addEventListener("resize", () => redraw());
  const initial = new URLSearchParams(location.search).get("view");
  if (initial === "4" && app === 0) tab = 4;
  render();
})();
