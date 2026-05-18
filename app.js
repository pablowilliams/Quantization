/* Quantization — engine for an interactive monograph on image compression.
   Vanilla JS, no dependencies. The figures run a real 8x8 discrete cosine
   transform, the standard JPEG luminance quantization table, and the inverse
   transform, on procedurally generated images. Built against a WCAG 2.2 AA
   pattern set. */
(function (global) {
  "use strict";

  /* ---- helpers -------------------------------------------------------- */
  function el(t, c) { var e = document.createElement(t); if (c) e.className = c; return e; }
  function btn(c, t) { var b = el("button", c); b.type = "button"; b.textContent = t; return b; }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function debounce(fn, ms) {
    var h = null;
    return function () { var a = arguments; if (h) clearTimeout(h);
      h = setTimeout(function () { fn.apply(null, a); }, ms); };
  }
  function cssVar(n) {
    return getComputedStyle(document.documentElement).getPropertyValue(n).trim() || "#888";
  }
  var seq = 0;

  /* ---- the discrete cosine transform (8x8) --------------------------- */
  var N = 8;
  var COS = [], ALPHA = [];
  (function () {
    for (var k = 0; k < N; k++) {
      COS[k] = [];
      for (var n = 0; n < N; n++) COS[k][n] = Math.cos((2 * n + 1) * k * Math.PI / (2 * N));
      ALPHA[k] = k === 0 ? Math.sqrt(1 / N) : Math.sqrt(2 / N);
    }
  })();
  function fdct(block) {                       // block[8][8] -> coeff[8][8]
    var out = [];
    for (var v = 0; v < N; v++) {
      out[v] = [];
      for (var u = 0; u < N; u++) {
        var s = 0;
        for (var y = 0; y < N; y++)
          for (var x = 0; x < N; x++)
            s += block[y][x] * COS[u][x] * COS[v][y];
        out[v][u] = ALPHA[u] * ALPHA[v] * s;
      }
    }
    return out;
  }
  function idct(coeff) {                       // coeff[8][8] -> block[8][8]
    var out = [];
    for (var y = 0; y < N; y++) {
      out[y] = [];
      for (var x = 0; x < N; x++) {
        var s = 0;
        for (var v = 0; v < N; v++)
          for (var u = 0; u < N; u++)
            s += ALPHA[u] * ALPHA[v] * coeff[v][u] * COS[u][x] * COS[v][y];
        out[y][x] = s;
      }
    }
    return out;
  }

  /* ---- the standard JPEG luminance quantization table ---------------- */
  var QBASE = [
    [16,11,10,16,24,40,51,61],
    [12,12,14,19,26,58,60,55],
    [14,13,16,24,40,57,69,56],
    [14,17,22,29,51,87,80,62],
    [18,22,37,56,68,109,103,77],
    [24,35,55,64,81,104,113,92],
    [49,64,78,87,103,121,120,101],
    [72,92,95,98,112,100,103,99]
  ];
  function quantTable(quality) {
    var s = quality < 50 ? Math.floor(5000 / quality) : 200 - 2 * quality;
    var q = [];
    for (var v = 0; v < N; v++) {
      q[v] = [];
      for (var u = 0; u < N; u++)
        q[v][u] = clamp(Math.floor((QBASE[v][u] * s + 50) / 100), 1, 255);
    }
    return q;
  }
  // the zig-zag scan order over an 8x8 block
  var ZIGZAG = (function () {
    var order = [], v = 0, u = 0, dir = 1;
    for (var i = 0; i < 64; i++) {
      order.push([v, u]);
      if (dir > 0) {
        if (u === N - 1) { v++; dir = -1; }
        else if (v === 0) { u++; dir = -1; }
        else { u++; v--; }
      } else {
        if (v === N - 1) { u++; dir = 1; }
        else if (u === 0) { v++; dir = 1; }
        else { u--; v++; }
      }
    }
    return order;
  })();

  /* ---- procedural test images ---------------------------------------- */
  // returns a Float64Array of size*size luma values in 0..255
  function makeImage(size) {
    var img = new Float64Array(size * size);
    for (var y = 0; y < size; y++) {
      for (var x = 0; x < size; x++) {
        var u = x / size, v = y / size, val;
        // upper-left: smooth gradient
        if (u < 0.5 && v < 0.5) {
          val = 40 + (u + v) * 180;
        // upper-right: hard-edged shapes
        } else if (u >= 0.5 && v < 0.5) {
          var cx = 0.74, cy = 0.26, d = Math.hypot(u - cx, v - cy);
          val = d < 0.15 ? 235 : 55;
          if (u > 0.86 && v < 0.16) val = 150;
        // lower-left: fine texture (stripes)
        } else if (u < 0.5 && v >= 0.5) {
          val = 128 + 95 * Math.sin(x * 1.15) * Math.cos(y * 0.5);
        // lower-right: flat mid-tone with a soft blob
        } else {
          var bd = Math.hypot(u - 0.74, v - 0.74);
          val = 150 - 70 * Math.exp(-(bd * bd) / 0.012);
        }
        img[y * size + x] = clamp(val, 0, 255);
      }
    }
    return img;
  }
  function makeColorImage(size) {
    var img = new Uint8ClampedArray(size * size * 3);
    for (var y = 0; y < size; y++) {
      for (var x = 0; x < size; x++) {
        var u = x / size, v = y / size, i = (y * size + x) * 3;
        var r = 60 + 170 * u, g = 90 + 120 * v, b = 200 - 150 * u;
        // a sharp coloured shape so chroma edges are visible
        if (Math.hypot(u - 0.62, v - 0.4) < 0.17) { r = 210; g = 60; b = 70; }
        if (v > 0.66 && ((x >> 1) + (y >> 1)) % 2 === 0) { r = 240; g = 220; b = 60; }
        img[i] = r; img[i + 1] = g; img[i + 2] = b;
      }
    }
    return img;
  }

  /* ---- colour conversion --------------------------------------------- */
  function rgb2ycbcr(r, g, b) {
    return [ 0.299 * r + 0.587 * g + 0.114 * b,
            -0.168736 * r - 0.331264 * g + 0.5 * b + 128,
             0.5 * r - 0.418688 * g - 0.081312 * b + 128 ];
  }
  function ycbcr2rgb(y, cb, cc) {
    return [ clamp(y + 1.402 * (cc - 128), 0, 255),
             clamp(y - 0.344136 * (cb - 128) - 0.714136 * (cc - 128), 0, 255),
             clamp(y + 1.772 * (cb - 128), 0, 255) ];
  }

  /* ---- block-wise compression of a luma image ------------------------ */
  function compressLuma(img, size, quality) {
    var q = quantTable(quality), out = new Float64Array(size * size);
    var nonzero = 0, total = 0;
    for (var by = 0; by < size; by += N) {
      for (var bx = 0; bx < size; bx += N) {
        var block = [];
        for (var y = 0; y < N; y++) {
          block[y] = [];
          for (var x = 0; x < N; x++) block[y][x] = img[(by + y) * size + (bx + x)] - 128;
        }
        var c = fdct(block);
        for (var v = 0; v < N; v++) {
          for (var u = 0; u < N; u++) {
            var Q = Math.round(c[v][u] / q[v][u]);   // quantize
            total++;
            if (Q !== 0) nonzero++;
            c[v][u] = Q * q[v][u];                   // dequantize
          }
        }
        var r = idct(c);
        for (var yy = 0; yy < N; yy++)
          for (var xx = 0; xx < N; xx++)
            out[(by + yy) * size + (bx + xx)] = clamp(r[yy][xx] + 128, 0, 255);
      }
    }
    return { pixels: out, nonzero: nonzero, total: total };
  }

  /* ---- figure shell --------------------------------------------------- */
  function makeStage(opts) {
    var uid = "qz" + (++seq);
    var fig = el("div", "figure");
    var controls = el("div", "controls");
    controls.setAttribute("role", "group");
    controls.setAttribute("aria-label", opts.title + " controls");
    var stage = el("div", "grid-stage");
    var wrap = el("div", "canvas-wrap");
    var canvas = el("canvas", "figure-canvas");
    canvas.id = uid + "-c"; canvas.tabIndex = opts.focusable ? 0 : -1;
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-describedby", uid + "-help");
    var help = el("p", "sr-only"); help.id = uid + "-help"; help.textContent = opts.help || "";
    wrap.append(canvas, help);
    stage.appendChild(wrap);
    var legend = el("ul", "legend"); legend.setAttribute("aria-label", "Figure legend");
    var stats = el("div", "stats");
    var status = el("div", "status");
    status.id = uid + "-status";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    status.textContent = opts.status || "";
    var cap = el("figcaption", "figure-cap");
    cap.innerHTML = opts.caption || "";
    fig.append(controls, stage, legend, stats, status, cap);
    return { uid: uid, fig: fig, controls: controls, canvas: canvas,
             legend: legend, stats: stats, status: status };
  }
  function statBox(label) {
    var wrap = el("span", "stat"), b = el("b", "");
    b.textContent = "—";
    wrap.append(b, document.createTextNode(label));
    return { wrap: wrap, set: function (v) { b.textContent = v; } };
  }
  function group(nodes, sep) {
    var g = el("div", "control-group" + (sep ? " sep" : ""));
    nodes.forEach(function (n) { g.appendChild(n); });
    return g;
  }
  function legendItem(style, label) {
    var li = el("li", ""), sw = el("span", "swatch");
    sw.setAttribute("aria-hidden", "true");
    for (var k in style) sw.style[k] = style[k];
    li.append(sw, document.createTextNode(label));
    return li;
  }
  function slider(id, label, min, max, step, value, fmt, onInput) {
    var field = el("div", "field");
    var lab = el("label", ""); lab.htmlFor = id; lab.textContent = label;
    var input = el("input", "");
    input.type = "range"; input.id = id;
    input.min = min; input.max = max; input.step = step; input.value = value;
    var out = el("output", ""); out.setAttribute("for", id);
    out.setAttribute("aria-live", "off");
    out.textContent = fmt(value);
    input.setAttribute("aria-valuetext", label + " " + fmt(value));
    input.addEventListener("input", function () {
      var v = parseFloat(input.value);
      out.textContent = fmt(v);
      input.setAttribute("aria-valuetext", label + " " + fmt(v));
      onInput(v);
    });
    field.append(lab, input, out);
    return { field: field, input: input };
  }
  function radiogroup(label, items, onChange) {
    var set = el("div", "toolset");
    set.setAttribute("role", "radiogroup");
    set.setAttribute("aria-label", label);
    var current = items[0].value, radios = {};
    items.forEach(function (it, i) {
      var b = el("button", ""); b.type = "button";
      b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", i === 0 ? "true" : "false");
      b.tabIndex = i === 0 ? 0 : -1;
      b.textContent = it.label; b.dataset.v = it.value;
      set.appendChild(b); radios[it.value] = b;
    });
    function select(v) {
      current = v;
      items.forEach(function (it) {
        var on = it.value === v;
        radios[it.value].setAttribute("aria-checked", on ? "true" : "false");
        radios[it.value].tabIndex = on ? 0 : -1;
      });
      onChange(v);
    }
    set.addEventListener("click", function (e) {
      var b = e.target.closest("[role=radio]");
      if (b) { select(b.dataset.v); b.focus(); }
    });
    set.addEventListener("keydown", function (e) {
      var vs = items.map(function (i) { return i.value; }), idx = vs.indexOf(current), h = true;
      if (e.key === "ArrowRight" || e.key === "ArrowDown") idx = (idx + 1) % vs.length;
      else if (e.key === "ArrowLeft" || e.key === "ArrowUp") idx = (idx + vs.length - 1) % vs.length;
      else h = false;
      if (h) { e.preventDefault(); select(vs[idx]); radios[current].focus(); }
    });
    return { el: set, get: function () { return current; } };
  }
  function setStatus(node, text, tone) {
    node.textContent = text;
    if (tone) node.dataset.tone = tone; else node.removeAttribute("data-tone");
  }
  function run(config, fn) {
    var mount = typeof config.mount === "string"
      ? document.querySelector(config.mount) : config.mount;
    if (mount) fn(mount, config);
  }

  /* drawing helpers — draw a luma block scaled into a canvas region */
  function putLuma(ctx, vals, n, ox, oy, cell) {
    for (var y = 0; y < n; y++) {
      for (var x = 0; x < n; x++) {
        var g = Math.round(clamp(vals[y * n + x], 0, 255));
        ctx.fillStyle = "rgb(" + g + "," + g + "," + g + ")";
        ctx.fillRect(ox + x * cell, oy + y * cell, cell, cell);
      }
    }
  }
  function panelLabel(ctx, text, x, y) {
    ctx.font = "700 11px ui-sans-serif, sans-serif";
    ctx.fillStyle = cssVar("--ink-soft");
    ctx.fillText(text, x, y);
  }

  /* ==================================================================== *
   *  Figure 1 — the DCT basis functions                                  *
   * ==================================================================== */
  function basisDemo(mount, config) {
    var st = makeStage({ title: "DCT basis", focusable: false,
      help: "An 8 by 8 array of the cosine basis patterns. The two sliders pick one " +
        "pattern by its horizontal and vertical frequency; the chosen pattern is " +
        "outlined and enlarged.",
      status: "Pick a basis pattern with the frequency sliders.", caption: config.caption });
    var W = 360, H = 230;
    st.canvas.width = W * 2; st.canvas.height = H * 2;
    st.canvas.style.aspectRatio = W + " / " + H;
    var ctx = st.canvas.getContext("2d"); ctx.scale(2, 2);
    var selU = 1, selV = 1;

    function basisBlock(u, v) {
      var b = [];
      for (var y = 0; y < N; y++) {
        b[y] = [];
        for (var x = 0; x < N; x++)
          b[y][x] = 128 + 110 * ALPHA[u] * ALPHA[v] * COS[u][x] * COS[v][y] * 8;
      }
      return b;
    }
    function render() {
      ctx.fillStyle = cssVar("--bg-sunk"); ctx.fillRect(0, 0, W, H);
      var grid = 16, gx = 10, gy = 24, cell = grid / N;
      panelLabel(ctx, "All 64 basis patterns", gx, gy - 8);
      for (var v = 0; v < N; v++) {
        for (var u = 0; u < N; u++) {
          var b = basisBlock(u, v), flat = [];
          for (var yy = 0; yy < N; yy++) for (var xx = 0; xx < N; xx++) flat.push(b[yy][xx]);
          putLuma(ctx, flat, N, gx + u * grid, gy + v * grid, cell);
        }
      }
      ctx.strokeStyle = cssVar("--rule"); ctx.lineWidth = 0.5;
      ctx.strokeRect(gx, gy, grid * N, grid * N);
      ctx.strokeStyle = cssVar("--accent"); ctx.lineWidth = 2;
      ctx.strokeRect(gx + selU * grid, gy + selV * grid, grid, grid);
      // enlarged selection
      var ex = gx + grid * N + 28, ew = 120;
      panelLabel(ctx, "Selected pattern", ex, gy - 8);
      var sb = basisBlock(selU, selV), sf = [];
      for (var y2 = 0; y2 < N; y2++) for (var x2 = 0; x2 < N; x2++) sf.push(sb[y2][x2]);
      putLuma(ctx, sf, N, ex, gy, ew / N);
      ctx.strokeStyle = cssVar("--accent"); ctx.lineWidth = 2;
      ctx.strokeRect(ex, gy, ew, ew);
      ctx.font = "10px ui-sans-serif, sans-serif";
      ctx.fillStyle = cssVar("--ink-soft");
      ctx.fillText("horizontal freq u = " + selU, ex, gy + ew + 16);
      ctx.fillText("vertical freq v = " + selV, ex, gy + ew + 30);
      st.canvas.setAttribute("aria-label", "The 8 by 8 grid of discrete cosine " +
        "transform basis patterns, with the pattern at horizontal frequency " + selU +
        ", vertical frequency " + selV + " selected and enlarged. The top-left pattern " +
        "is a constant; frequency rises to the right and downward.");
    }
    var su = slider(st.uid + "-u", "Horizontal frequency", 0, 7, 1, selU,
      function (v) { return String(v); },
      function (v) { selU = v; render(); describe(); });
    var sv = slider(st.uid + "-v", "Vertical frequency", 0, 7, 1, selV,
      function (v) { return String(v); },
      function (v) { selV = v; render(); describe(); });
    st.controls.append(group([su.field]), group([sv.field], true));
    function describe() {
      var kind = selU === 0 && selV === 0 ? "the constant pattern that carries a block's average brightness, the DC coefficient"
        : selU + selV <= 3 ? "a low-frequency pattern, the kind that carries the broad shape of a block"
        : "a high-frequency pattern, the kind that carries fine detail and is quantized away first";
      setStatus(st.status, "Selected u = " + selU + ", v = " + selV + ": " + kind + ".");
    }
    mount.appendChild(st.fig);
    render(); describe();
  }

  /* ==================================================================== *
   *  Figure 2 — one 8x8 block through the pipeline                        *
   * ==================================================================== */
  function blockDemo(mount, config) {
    var st = makeStage({ title: "Block pipeline", focusable: false,
      help: "One 8 by 8 block of pixels, its discrete cosine transform, and the block " +
        "reconstructed after the coefficients are quantized. The Quality slider sets " +
        "how coarse the quantization is.",
      status: "Lower the Quality slider to quantize more coarsely.",
      caption: config.caption });
    var W = 372, H = 232;
    st.canvas.width = W * 2; st.canvas.height = H * 2;
    st.canvas.style.aspectRatio = W + " / " + H;
    var ctx = st.canvas.getContext("2d"); ctx.scale(2, 2);
    var quality = 50, kind = "gradient";

    function sourceBlock() {
      var b = [];
      for (var y = 0; y < N; y++) {
        b[y] = [];
        for (var x = 0; x < N; x++) {
          var val;
          if (kind === "gradient") val = 30 + (x + y) * 14;
          else if (kind === "edge") val = x < 4 ? 48 : 210;
          else val = 128 + 90 * Math.sin(x * 1.7) * Math.cos(y * 1.3);
          b[y][x] = clamp(val, 0, 255);
        }
      }
      return b;
    }
    function render() {
      ctx.fillStyle = cssVar("--bg-sunk"); ctx.fillRect(0, 0, W, H);
      var src = sourceBlock(), cell = 14, gy = 28;
      // 1. source pixels
      var sf = []; for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) sf.push(src[y][x]);
      panelLabel(ctx, "1. pixels", 10, gy - 8);
      putLuma(ctx, sf, N, 10, gy, cell);
      // 2. quantized DCT coefficients
      var shifted = src.map(function (r) { return r.map(function (p) { return p - 128; }); });
      var coeff = fdct(shifted), q = quantTable(quality);
      var kept = 0;
      var cf = [];
      for (var v = 0; v < N; v++) for (var u = 0; u < N; u++) {
        var Q = Math.round(coeff[v][u] / q[v][u]);
        if (Q !== 0) kept++;
        var mag = Math.min(255, Math.abs(Q) * 26);
        cf.push(Q === 0 ? -1 : mag);
      }
      var cx = 10 + N * cell + 26;
      panelLabel(ctx, "2. DCT coefficients", cx, gy - 8);
      for (var i = 0; i < 64; i++) {
        var px = cx + (i % N) * cell, py = gy + ((i / N) | 0) * cell;
        if (cf[i] < 0) {
          ctx.fillStyle = cssVar("--bg");
          ctx.fillRect(px, py, cell, cell);
          ctx.strokeStyle = cssVar("--rule"); ctx.lineWidth = 0.5;
          ctx.strokeRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
        } else {
          var g = 235 - cf[i] * 0.8;
          ctx.fillStyle = "rgb(" + g + "," + g + "," + (g + 12) + ")";
          ctx.fillRect(px, py, cell, cell);
        }
      }
      ctx.strokeStyle = cssVar("--accent"); ctx.lineWidth = 1.5;
      ctx.strokeRect(cx, gy, cell, cell);   // DC marked
      // 3. reconstruction
      for (var v2 = 0; v2 < N; v2++) for (var u2 = 0; u2 < N; u2++)
        coeff[v2][u2] = Math.round(coeff[v2][u2] / q[v2][u2]) * q[v2][u2];
      var rec = idct(coeff), rf = [], err = 0;
      for (var y2 = 0; y2 < N; y2++) for (var x2 = 0; x2 < N; x2++) {
        var rv = clamp(rec[y2][x2] + 128, 0, 255);
        rf.push(rv);
        var d = rv - src[y2][x2]; err += d * d;
      }
      var rx = cx + N * cell + 26;
      panelLabel(ctx, "3. reconstruction", rx, gy - 8);
      putLuma(ctx, rf, N, rx, gy, cell);
      var rms = Math.sqrt(err / 64);
      stKept.set(kept + " / 64");
      stRMS.set(rms.toFixed(1));
      st.canvas.setAttribute("aria-label", "A " + kind + " block of 8 by 8 pixels, its " +
        "discrete cosine transform, and its reconstruction at quality " + quality +
        ". " + kept + " of 64 coefficients survived quantization; the reconstruction's " +
        "root-mean-square error is " + rms.toFixed(1) + " brightness levels.");
    }
    var announce = debounce(function () {
      var src = sourceBlock();
      var shifted = src.map(function (r) { return r.map(function (p) { return p - 128; }); });
      var coeff = fdct(shifted), q = quantTable(quality), kept = 0;
      for (var v = 0; v < N; v++) for (var u = 0; u < N; u++)
        if (Math.round(coeff[v][u] / q[v][u]) !== 0) kept++;
      setStatus(st.status, "Quality " + quality + ": " + kept + " of 64 coefficients " +
        "survive quantization. " + (kept < 8 ? "Most of the block is now described by a " +
        "handful of numbers." : "The block still needs many coefficients to describe it."));
    }, 320);
    var qs = slider(st.uid + "-q", "Quality", 5, 95, 5, quality,
      function (v) { return String(v); },
      function (v) { quality = v; render(); announce(); });
    var rg = radiogroup("Block content", [
      { value: "gradient", label: "Gradient" },
      { value: "edge", label: "Edge" },
      { value: "texture", label: "Texture" }
    ], function (v) { kind = v; render();
      setStatus(st.status, "Showing a " + v + " block."); });
    st.controls.append(group([qs.field]), group([rg.el], true));
    var stKept = statBox(" coefficients kept"), stRMS = statBox(" RMS error");
    st.stats.append(stKept.wrap, stRMS.wrap);
    st.legend.append(
      legendItem({ background: "#777" }, "Pixel / coefficient magnitude (lighter = larger)"),
      legendItem({ background: cssVar("--bg"), boxShadow: "inset 0 0 0 1px " + cssVar("--rule") }, "Coefficient quantized to zero"));
    mount.appendChild(st.fig);
    render();
  }

  /* ==================================================================== *
   *  Figure 3 — a whole image compressed                                  *
   * ==================================================================== */
  function imageDemo(mount, config) {
    var st = makeStage({ title: "Image compression", focusable: false,
      help: "A test image at left, its compressed reconstruction at right. The Quality " +
        "slider sets the quantization; the error view amplifies the difference between " +
        "the two.",
      status: "Lower the Quality slider and watch the artifacts appear.",
      caption: config.caption });
    var SZ = 192;
    var W = SZ * 2 + 16, H = SZ;
    st.canvas.width = W * 2; st.canvas.height = H * 2;
    st.canvas.style.aspectRatio = W + " / " + H;
    var ctx = st.canvas.getContext("2d"); ctx.scale(2, 2);
    var img = makeImage(SZ), quality = 30, mode = "compressed";

    function render() {
      var res = compressLuma(img, SZ, quality);
      var orig = ctx.createImageData(SZ, SZ), right = ctx.createImageData(SZ, SZ);
      var maxErr = 1;
      if (mode === "error")
        for (var k = 0; k < img.length; k++)
          maxErr = Math.max(maxErr, Math.abs(res.pixels[k] - img[k]));
      for (var i = 0; i < img.length; i++) {
        var o = i * 4;
        var g0 = Math.round(img[i]);
        orig.data[o] = orig.data[o+1] = orig.data[o+2] = g0; orig.data[o+3] = 255;
        if (mode === "error") {
          var e = Math.abs(res.pixels[i] - img[i]) / maxErr;
          right.data[o] = Math.round(40 + 215 * e);
          right.data[o+1] = Math.round(40 * (1 - e));
          right.data[o+2] = Math.round(60 * (1 - e));
        } else {
          var g1 = Math.round(res.pixels[i]);
          right.data[o] = right.data[o+1] = right.data[o+2] = g1;
        }
        right.data[o+3] = 255;
      }
      // draw via an offscreen scale
      blit(ctx, orig, 0, 0, SZ);
      blit(ctx, right, SZ + 16, 0, SZ);
      // estimate of compressed size: ~bits for the surviving coefficients
      var origBits = SZ * SZ * 8;
      var compBits = res.nonzero * 10 + (res.total / 64) * 8;
      var ratio = origBits / compBits;
      var rms = 0;
      for (var m = 0; m < img.length; m++) { var d = res.pixels[m] - img[m]; rms += d * d; }
      rms = Math.sqrt(rms / img.length);
      stRatio.set(ratio.toFixed(1) + " : 1");
      stKept.set(Math.round(100 * res.nonzero / res.total) + "%");
      stRMS.set(rms.toFixed(1));
      st.canvas.setAttribute("aria-label", "A test image and its reconstruction at " +
        "quality " + quality + ". " + Math.round(100 * res.nonzero / res.total) +
        " percent of the cosine coefficients were kept, an estimated compression of " +
        ratio.toFixed(1) + " to 1, with a root-mean-square error of " + rms.toFixed(1) +
        " brightness levels. " + (mode === "error" ? "The right panel shows the error, " +
        "amplified, brightest where the loss is largest." : "The right panel shows the " +
        "reconstruction."));
      return { ratio: ratio, rms: rms };
    }
    function blit(ctx, imgData, dx, dy, size) {
      var tmp = document.createElement("canvas");
      tmp.width = size; tmp.height = size;
      tmp.getContext("2d").putImageData(imgData, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tmp, dx, dy, size, size);
    }
    var announce = debounce(function () {
      var r = render();
      setStatus(st.status, "Quality " + quality + ": estimated compression " +
        r.ratio.toFixed(1) + " to 1, root-mean-square error " + r.rms.toFixed(1) + ". " +
        (quality < 25 ? "At this setting the 8 by 8 block grid is plainly visible and " +
        "edges have begun to ring." : quality > 70 ? "At this setting the loss is hard " +
        "to see by eye." : "The loss is now visible on gradients and near edges."));
    }, 340);
    var qs = slider(st.uid + "-q", "Quality", 5, 95, 5, quality,
      function (v) { return String(v); },
      function (v) { quality = v; render(); announce(); });
    var rg = radiogroup("Right panel", [
      { value: "compressed", label: "Reconstruction" },
      { value: "error", label: "Error map" }
    ], function (v) { mode = v; render(); });
    st.controls.append(group([qs.field]), group([rg.el], true));
    var stRatio = statBox(" est. compression"), stKept = statBox(" coefficients kept"),
        stRMS = statBox(" RMS error");
    st.stats.append(stRatio.wrap, stKept.wrap, stRMS.wrap);
    st.legend.append(
      legendItem({ background: "linear-gradient(90deg,#1a1a1a,#eee)" }, "Original / reconstructed luma"),
      legendItem({ background: "linear-gradient(90deg,#283,#e33)" }, "Error map: brighter is larger error"));
    mount.appendChild(st.fig);
    render();
  }

  /* ==================================================================== *
   *  Figure 4 — chroma subsampling                                        *
   * ==================================================================== */
  function chromaDemo(mount, config) {
    var st = makeStage({ title: "Chroma subsampling", focusable: false,
      help: "A colour image at left, and at right the same image after its colour " +
        "channels have been reduced in resolution while its brightness is left intact. " +
        "The mode control sets how aggressively colour is reduced.",
      status: "Compare the modes: brightness detail survives, colour detail does not.",
      caption: config.caption });
    var SZ = 176, W = SZ * 2 + 16, H = SZ;
    st.canvas.width = W * 2; st.canvas.height = H * 2;
    st.canvas.style.aspectRatio = W + " / " + H;
    var ctx = st.canvas.getContext("2d"); ctx.scale(2, 2);
    var rgb = makeColorImage(SZ), mode = "420";

    function subsample(factorX, factorY) {
      // convert to YCbCr, average Cb/Cr over factor blocks, convert back
      var Y = new Float64Array(SZ * SZ), Cb = new Float64Array(SZ * SZ), Cr = new Float64Array(SZ * SZ);
      for (var i = 0; i < SZ * SZ; i++) {
        var c = rgb2ycbcr(rgb[i*3], rgb[i*3+1], rgb[i*3+2]);
        Y[i] = c[0]; Cb[i] = c[1]; Cr[i] = c[2];
      }
      var out = new Uint8ClampedArray(SZ * SZ * 4);
      for (var by = 0; by < SZ; by += factorY) {
        for (var bx = 0; bx < SZ; bx += factorX) {
          var sb = 0, sr = 0, n = 0;
          for (var y = 0; y < factorY && by + y < SZ; y++)
            for (var x = 0; x < factorX && bx + x < SZ; x++) {
              sb += Cb[(by+y)*SZ + bx+x]; sr += Cr[(by+y)*SZ + bx+x]; n++;
            }
          sb /= n; sr /= n;
          for (var yy = 0; yy < factorY && by + yy < SZ; yy++)
            for (var xx = 0; xx < factorX && bx + xx < SZ; xx++) {
              var idx = (by+yy)*SZ + bx+xx;
              var px = ycbcr2rgb(Y[idx], sb, sr), o = idx * 4;
              out[o] = px[0]; out[o+1] = px[1]; out[o+2] = px[2]; out[o+3] = 255;
            }
        }
      }
      return out;
    }
    function render() {
      var orig = ctx.createImageData(SZ, SZ);
      for (var i = 0; i < SZ*SZ; i++) {
        var o = i*4;
        orig.data[o] = rgb[i*3]; orig.data[o+1] = rgb[i*3+1];
        orig.data[o+2] = rgb[i*3+2]; orig.data[o+3] = 255;
      }
      var fx = mode === "444" ? 1 : mode === "422" ? 2 : 2;
      var fy = mode === "420" ? 2 : 1;
      var sub = subsample(fx, fy);
      var subImg = ctx.createImageData(SZ, SZ);
      subImg.data.set(sub);
      blit(ctx, orig, 0, 0, SZ);
      blit(ctx, subImg, SZ + 16, 0, SZ);
      var saved = mode === "444" ? 0 : mode === "422" ? 33 : 50;
      var modeName = mode === "444" ? "4:4:4" : mode === "422" ? "4:2:2" : "4:2:0";
      stMode.set(modeName);
      stSaved.set(saved + "%");
      st.canvas.setAttribute("aria-label", "A colour image and the same image with " +
        "chroma subsampling " + modeName + ". The brightness channel is unchanged; the " +
        "two colour channels are stored at " + (100 - saved) + " percent of their " +
        "original data.");
    }
    function blit(ctx, imgData, dx, dy, size) {
      var tmp = document.createElement("canvas");
      tmp.width = size; tmp.height = size;
      tmp.getContext("2d").putImageData(imgData, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tmp, dx, dy, size, size);
    }
    var rg = radiogroup("Subsampling mode", [
      { value: "444", label: "4:4:4 (none)" },
      { value: "422", label: "4:2:2" },
      { value: "420", label: "4:2:0" }
    ], function (v) { mode = v; render();
      setStatus(st.status, v === "444" ? "4:4:4: colour kept at full resolution."
        : v === "422" ? "4:2:2: colour halved horizontally."
        : "4:2:0: colour halved in both directions, a quarter of the original colour data."); });
    st.controls.append(group([rg.el]));
    var stMode = statBox(" mode"), stSaved = statBox(" colour data discarded");
    st.stats.append(stMode.wrap, stSaved.wrap);
    st.legend.append(
      legendItem({ background: "linear-gradient(90deg,#d33,#3a3,#36d)" }, "Colour (chroma) channels"),
      legendItem({ background: "linear-gradient(90deg,#111,#eee)" }, "Brightness (luma) channel — never subsampled"));
    mount.appendChild(st.fig);
    render();
  }

  /* ==================================================================== *
   *  Figure 5 — the zig-zag scan                                          *
   * ==================================================================== */
  function zigzagDemo(mount, config) {
    var st = makeStage({ title: "Zig-zag scan", focusable: true,
      help: "The 8 by 8 grid of quantized coefficients, with the zig-zag path that " +
        "reads them into a single sequence. Step advances along the path; the arrow " +
        "keys do the same when the figure is focused.",
      status: "Step along the zig-zag path from the DC coefficient outward.",
      caption: config.caption });
    var W = 320, H = 232;
    st.canvas.width = W * 2; st.canvas.height = H * 2;
    st.canvas.style.aspectRatio = W + " / " + H;
    var ctx = st.canvas.getContext("2d"); ctx.scale(2, 2);
    var pos = 0;
    // a representative quantized block: energy concentrated at low frequency
    var coeffMag = [];
    for (var v = 0; v < N; v++) for (var u = 0; u < N; u++)
      coeffMag.push(Math.max(0, Math.round(40 * Math.exp(-(u + v) / 2.2) - (u + v > 6 ? 6 : 0))));

    function render() {
      ctx.fillStyle = cssVar("--bg-sunk"); ctx.fillRect(0, 0, W, H);
      var cell = 24, gx = 14, gy = 26;
      panelLabel(ctx, "quantized coefficients, low frequency at top-left", gx, gy - 8);
      for (var i = 0; i < 64; i++) {
        var u = i % N, v = (i / N) | 0;
        var x = gx + u * cell, y = gy + v * cell;
        var m = coeffMag[i];
        ctx.fillStyle = m === 0 ? cssVar("--bg") : "rgb(" + (235 - m*3) + "," + (235 - m*3) + ",250)";
        ctx.fillRect(x, y, cell, cell);
        ctx.strokeStyle = cssVar("--rule"); ctx.lineWidth = 0.5;
        ctx.strokeRect(x + 0.5, y + 0.5, cell - 1, cell - 1);
      }
      // path so far
      ctx.strokeStyle = cssVar("--accent"); ctx.lineWidth = 2;
      ctx.beginPath();
      for (var p = 0; p <= pos && p < 64; p++) {
        var zz = ZIGZAG[p];
        var cxp = gx + zz[1] * cell + cell / 2, cyp = gy + zz[0] * cell + cell / 2;
        if (p === 0) ctx.moveTo(cxp, cyp); else ctx.lineTo(cxp, cyp);
      }
      ctx.stroke();
      var cur = ZIGZAG[Math.min(pos, 63)];
      ctx.strokeStyle = cssVar("--path"); ctx.lineWidth = 2.6;
      ctx.strokeRect(gx + cur[1] * cell, gy + cur[0] * cell, cell, cell);
      // the linear sequence read so far
      panelLabel(ctx, "sequence read so far", gx, gy + N * cell + 22);
      var seq = [];
      for (var s = 0; s <= pos && s < 64; s++) {
        var z = ZIGZAG[s]; seq.push(coeffMag[z[0] * N + z[1]] === 0 ? "0" : String(coeffMag[z[0] * N + z[1]]));
      }
      ctx.font = "10px ui-monospace, monospace";
      ctx.fillStyle = cssVar("--ink");
      ctx.fillText(seq.join(" ").slice(0, 64), gx, gy + N * cell + 38);
      var trailingZeros = 0;
      for (var t = 63; t > pos; t--) { var zt = ZIGZAG[t]; if (coeffMag[zt[0]*N+zt[1]] === 0) trailingZeros++; else break; }
      stPos.set((pos + 1) + " / 64");
      stTail.set(String(trailingZeros));
      st.canvas.setAttribute("aria-label", "An 8 by 8 grid of quantized coefficients " +
        "with the zig-zag scan path drawn to position " + (pos + 1) + " of 64. The scan " +
        "reads low frequencies first; " + trailingZeros + " coefficients at the tail of " +
        "the full scan are zero and can be coded as a single end-of-block marker.");
    }
    function step(d) {
      pos = clamp(pos + d, 0, 63);
      render();
      setStatus(st.status, "Position " + (pos + 1) + " of 64 along the zig-zag scan.");
    }
    var stepBtn = btn("btn btn-primary", "Step");
    var backBtn = btn("btn", "Back");
    var resetBtn = btn("btn", "Reset");
    stepBtn.addEventListener("click", function () { step(1); });
    backBtn.addEventListener("click", function () { step(-1); });
    resetBtn.addEventListener("click", function () { pos = 0; render();
      setStatus(st.status, "Reset to the DC coefficient."); });
    st.controls.append(group([backBtn, stepBtn, resetBtn]));
    st.canvas.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight" || e.key === "ArrowUp") { step(1); e.preventDefault(); }
      else if (e.key === "ArrowLeft" || e.key === "ArrowDown") { step(-1); e.preventDefault(); }
    });
    var stPos = statBox(" scan position"), stTail = statBox(" trailing zeros");
    st.stats.append(stPos.wrap, stTail.wrap);
    st.legend.append(
      legendItem({ background: "#c9c9f2" }, "Non-zero coefficient"),
      legendItem({ background: cssVar("--bg"), boxShadow: "inset 0 0 0 1px " + cssVar("--rule") }, "Zero coefficient"),
      legendItem({ boxShadow: "inset 0 0 0 2px " + cssVar("--path") }, "Current position"));
    mount.appendChild(st.fig);
    render();
  }

  /* ---- reading progress bar ------------------------------------------ */
  function initProgress(barId) {
    var bar = document.getElementById(barId);
    if (!bar) return;
    function upd() {
      var h = document.documentElement;
      var max = h.scrollHeight - h.clientHeight;
      bar.style.width = (max <= 0 ? 0 : clamp(h.scrollTop / max, 0, 1) * 100) + "%";
    }
    global.addEventListener("scroll", upd, { passive: true });
    global.addEventListener("resize", upd);
    upd();
  }

  global.Quantization = {
    basis: function (c) { run(c, basisDemo); },
    block: function (c) { run(c, blockDemo); },
    image: function (c) { run(c, imageDemo); },
    chroma: function (c) { run(c, chromaDemo); },
    zigzag: function (c) { run(c, zigzagDemo); },
    initProgress: initProgress
  };
})(window);
