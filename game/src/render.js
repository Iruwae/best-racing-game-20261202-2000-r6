// render.js — software renderer for Sunny Day GP.
// Bright blue sky, sun, clouds, distant hills, then every world face drawn
// far-to-near (painter's algorithm). Crowd figures are world-space sprites:
// each one is projected from its 3D anchor, so the stands read as a dense,
// colourful mass from every camera angle. No libraries, plain canvas 2D.
"use strict";

var Render = {};
Render.W = 1280;
Render.H = 720;
Render.ctx = null;

Render.init = function (canvas) {
  Render.ctx = canvas.getContext("2d");
  canvas.width = Render.W;
  canvas.height = Render.H;
};

// --- draw-item helpers -------------------------------------------------------
function newItems() { return []; }

function addPoly(items, worldPts, color) {
  var pr = M3.projectPoly(worldPts);
  if (!pr) return;
  items.push({ k: "poly", d: pr.d, pts: pr.pts, c: color });
}

// The grass ground plane is drawn first in painter's order (depth 1e9): it is
// the lowest surface, so nothing above it can ever be hidden behind it, and
// its huge 60 m quads can never paint over a car the way a depth-sorted
// average would.
function addGround(items, worldPts, color) {
  var pr = M3.projectPoly(worldPts);
  if (!pr) return;
  items.push({ k: "poly", d: 1e9, pts: pr.pts, c: color });
}

function addCircle(items, x, y, z, rWorld, color, alpha, bias) {
  var s = M3.proj(x, y, z);
  if (!s) return;
  var r = rWorld * M3.cam.focal / s.d;
  if (r < 0.4) return;
  items.push({ k: "circle", d: s.d + (bias || 0), x: s.x, y: s.y, r: r, c: color, a: (alpha === undefined ? 1 : alpha) });
}

function addText(items, x, y, z, worldH, color, txt, stroke, bias) {
  var s = M3.proj(x, y, z);
  if (!s) return;
  var px = worldH * M3.cam.focal / s.d;
  if (px < 4) return;
  items.push({ k: "text", d: s.d + (bias || 0), x: s.x, y: s.y, s: px, c: color, t: txt, st: stroke });
}

// One crowd figure: shirt body + head, optional waving flag / balloon / arms.
function addFigure(items, f, seated) {
  var s = M3.proj(f.x, f.y, f.z);
  if (!s) return;
  if (s.x < -60 || s.x > Render.W + 60 || s.y < -60 || s.y > Render.H + 60) return;
  if (s.d > 520) return;
  var sc = M3.cam.focal / s.d;
  var bodyH = (seated ? 0.72 : 1.25) * sc;
  var bodyW = 0.46 * sc;
  var headR = 0.17 * sc;
  var topY = s.y - bodyH;
  items.push({ k: "rect", d: s.d, x: s.x - bodyW / 2, y: topY, w: bodyW, h: bodyH, c: f.shirt });
  if (s.d <= 130) {
    items.push({ k: "circle", d: s.d - 0.05, x: s.x, y: topY - headR * 0.8, r: headR, c: f.skin, a: 1 });
    if (f.arms) {
      items.push({ k: "line", d: s.d, x1: s.x - bodyW / 2, y1: topY + 2, x2: s.x - bodyW / 2 - bodyW * 0.5, y2: topY - headR * 1.6, c: f.skin, w: Math.max(1, 0.09 * sc) });
      items.push({ k: "line", d: s.d, x1: s.x + bodyW / 2, y1: topY + 2, x2: s.x + bodyW / 2 + bodyW * 0.5, y2: topY - headR * 1.6, c: f.skin, w: Math.max(1, 0.09 * sc) });
    }
  }
  if (f.flag) {
    var fw = 0.42 * sc, fh = 0.30 * sc;
    items.push({ k: "rect", d: s.d - 0.05, x: s.x + bodyW / 2, y: topY - fh - headR, w: fw, h: fh, c: f.flag });
  }
  if (f.balloon) {
    var br = 0.22 * sc;
    items.push({ k: "circle", d: s.d - 0.05, x: s.x, y: topY - headR * 2.2, r: br, c: f.balloon, a: 1 });
  }
}

// Billboard quad facing the camera (vertical, width w, height h, centred at x,y,z).
function addBillboardQuad(items, x, y, z, w, h, color) {
  var c = M3.cam;
  var rx = c.rx, rz = c.rz;
  addPoly(items, [
    [x - rx * w / 2, y, z - rz * w / 2],
    [x + rx * w / 2, y, z + rz * w / 2],
    [x + rx * w / 2, y + h, z + rz * w / 2],
    [x - rx * w / 2, y + h, z - rz * w / 2]
  ], color);
}

function drawItems(ctx, items) {
  items.sort(function (a, b) { return b.d - a.d; });
  for (var i = 0; i < items.length; i++) {
    var it = items[i];
    if (it.k === "poly") {
      ctx.fillStyle = it.c;
      ctx.beginPath();
      ctx.moveTo(it.pts[0][0], it.pts[0][1]);
      for (var k = 1; k < it.pts.length; k++) ctx.lineTo(it.pts[k][0], it.pts[k][1]);
      ctx.closePath();
      ctx.fill();
    } else if (it.k === "circle") {
      ctx.globalAlpha = it.a;
      ctx.fillStyle = it.c;
      ctx.beginPath();
      ctx.arc(it.x, it.y, it.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else if (it.k === "rect") {
      ctx.fillStyle = it.c;
      ctx.fillRect(it.x, it.y, it.w, it.h);
    } else if (it.k === "line") {
      ctx.strokeStyle = it.c;
      ctx.lineWidth = it.w;
      ctx.beginPath();
      ctx.moveTo(it.x1, it.y1);
      ctx.lineTo(it.x2, it.y2);
      ctx.stroke();
    } else if (it.k === "text") {
      ctx.font = "bold " + Math.round(it.s) + "px Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if (it.st) { ctx.strokeStyle = it.st; ctx.lineWidth = Math.max(1, it.s / 10); ctx.strokeText(it.t, it.x, it.y); }
      ctx.fillStyle = it.c;
      ctx.fillText(it.t, it.x, it.y);
    }
  }
}

// --- trees --------------------------------------------------------------------
function drawTree(items, t) {
  var c = M3.cam;
  var d = M3.depthOf(t.x, t.y, t.z);
  if (d < 1 || d > 600) return;
  var sc = c.focal / d;
  // Trunk (billboarded).
  var tw = (t.kind === "shrub" ? 0.25 : 0.55) * (t.h / 12 + 0.5);
  addBillboardQuad(items, t.x, t.y, t.z, tw, t.h * 0.42, "#7A4A21");
  var topY = t.y + t.h * 0.42;
  var cy = t.y + t.h * 0.72;
  var R = t.r;
  if (t.kind === "pine") {
    var greens = ["#1F7A38", "#2E9E4F", "#17632C"];
    for (var l = 0; l < 4; l++) {
      var wdt = R * (1 - l * 0.22);
      var y0 = t.y + t.h * (0.30 + l * 0.17);
      var y1 = t.y + t.h * (0.48 + l * 0.17);
      addPoly(items, [
        [t.x - wdt, y0, t.z], [t.x + wdt, y0, t.z], [t.x, y1, t.z]
      ], greens[l % 3]);
    }
    addCircle(items, t.x, t.y + t.h * 0.98, t.z, R * 0.22, "#1F7A38");
  } else if (t.kind === "shrub") {
    addCircle(items, t.x, cy, t.z, R * 0.8, t.greens[0]);
    addCircle(items, t.x + R * 0.5, cy - R * 0.15, t.z, R * 0.55, t.greens[1]);
  } else {
    // Round / spreading / blossom canopies: clusters of circles.
    var offs = [[0, 0, 0, 1], [-0.55, -0.12, 0.2, 0.72], [0.55, -0.12, -0.2, 0.72],
                [0, 0.38, 0, 0.62], [-0.3, -0.28, -0.3, 0.6], [0.3, -0.28, 0.3, 0.6]];
    if (t.kind === "spread") {
      offs = [[0, 0, 0, 0.85], [-0.85, -0.05, 0, 0.6], [0.85, -0.05, 0, 0.6],
              [-0.45, 0.3, 0.2, 0.55], [0.45, 0.3, -0.2, 0.55], [0, -0.3, 0, 0.6],
              [-1.15, -0.15, 0, 0.42], [1.15, -0.15, 0, 0.42]];
    }
    for (var o = 0; o < offs.length; o++) {
      var oc = offs[o];
      var col = t.greens[o % t.greens.length];
      addCircle(items, t.x + oc[0] * R, cy + oc[1] * R, t.z + oc[2] * R, R * oc[3], col);
    }
    if (t.bloom) {
      var boffs = [[-0.4, 0.25, 0.2], [0.35, 0.35, -0.1], [0, 0.55, 0], [0.6, 0.05, 0.25], [-0.6, 0.1, -0.25]];
      for (var b = 0; b < boffs.length; b++) {
        addCircle(items, t.x + boffs[b][0] * R, cy + boffs[b][1] * R, t.z + boffs[b][2] * R, R * 0.34, t.bloom);
      }
    }
  }
}

// --- main draw ------------------------------------------------------------------
Render.draw = function (state) {
  var ctx = Render.ctx, W = Render.W, H = Render.H;
  var items = newItems();

  // Camera: chase view behind the player car.
  var pp = Track.posAt(state.playerDist);
  var camP = Track.posAt(state.playerDist - (state.camBack || 13));
  var look = Track.posAt(state.playerDist + (state.camAhead || 34));
  var camX = camP.x + camP.nx * state.playerLat * 0.35;
  var camZ = camP.z + camP.nz * state.playerLat * 0.35;
  M3.setCamera(camX, camP.y + (state.camHeight || 4.4), camZ,
    look.x, look.y + 1.1, look.z, 70, W, H);

  // --- sky background (screen space) ---
  var sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#2E7DE8");
  sky.addColorStop(0.55, "#7FB8F0");
  sky.addColorStop(1, "#BFE3FF");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // Sun with glow, upper right.
  var glow = ctx.createRadialGradient(1060, 105, 8, 1060, 105, 110);
  glow.addColorStop(0, "rgba(255,246,201,0.95)");
  glow.addColorStop(0.35, "rgba(255,246,201,0.45)");
  glow.addColorStop(1, "rgba(255,246,201,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(920, 0, 280, 240);
  ctx.fillStyle = "#FFF6C9";
  ctx.beginPath(); ctx.arc(1060, 105, 34, 0, Math.PI * 2); ctx.fill();

  // Puffy procedural clouds.
  ctx.fillStyle = "rgba(255,255,255,0.96)";
  var clouds = [[170, 110, 26], [430, 78, 30], [700, 130, 24], [950, 66, 28], [1200, 170, 22], [300, 210, 18], [880, 210, 18]];
  for (var ci = 0; ci < clouds.length; ci++) {
    var cl = clouds[ci];
    ctx.beginPath(); ctx.arc(cl[0] - cl[2], cl[1] + 6, cl[2] * 0.75, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cl[0], cl[1], cl[2], 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cl[0] + cl[2], cl[1] + 6, cl[2] * 0.7, 0, Math.PI * 2); ctx.fill();
  }

  // Blimp with a festival banner, and birds.
  ctx.fillStyle = "#FF5A5A";
  ctx.beginPath(); ctx.ellipse(880, 92, 74, 22, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#FFFFFF";
  ctx.beginPath(); ctx.ellipse(880, 92, 74, 8, 0, 0, Math.PI); ctx.fill();
  ctx.fillStyle = "#374151";
  ctx.fillRect(862, 112, 36, 12);
  ctx.strokeStyle = "#374151"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(812, 96); ctx.lineTo(760, 104); ctx.stroke();
  ctx.fillStyle = "#FFC800";
  ctx.fillRect(668, 96, 92, 18);
  ctx.fillStyle = "#111111";
  ctx.font = "bold 12px Arial";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText("SUNNY DAY GP", 714, 105);
  ctx.strokeStyle = "#333333"; ctx.lineWidth = 2;
  var birds = [[420, 180], [460, 165], [1010, 240], [1050, 228]];
  for (var bi2 = 0; bi2 < birds.length; bi2++) {
    ctx.beginPath();
    ctx.moveTo(birds[bi2][0] - 8, birds[bi2][1]);
    ctx.quadraticCurveTo(birds[bi2][0] - 3, birds[bi2][1] - 6, birds[bi2][0], birds[bi2][1]);
    ctx.quadraticCurveTo(birds[bi2][0] + 3, birds[bi2][1] - 6, birds[bi2][0] + 8, birds[bi2][1]);
    ctx.stroke();
  }

  // Distant green hills on the horizon.
  ctx.fillStyle = "#7BC47F";
  ctx.beginPath(); ctx.ellipse(140, 470, 300, 85, 0, Math.PI, 0); ctx.fill();
  ctx.fillStyle = "#8ACB85";
  ctx.beginPath(); ctx.ellipse(700, 480, 340, 95, 0, Math.PI, 0); ctx.fill();
  ctx.fillStyle = "#7BC47F";
  ctx.beginPath(); ctx.ellipse(1180, 465, 300, 80, 0, Math.PI, 0); ctx.fill();

  // --- grass ground grid ---
  for (var gx = -300; gx < 320; gx += 60) {
    for (var gz = -140; gz < 320; gz += 60) {
      var gc = ((gx / 60 + gz / 60) % 2 === 0) ? "#4CAF50" : "#58B368";
      addGround(items, [[gx, -0.2, gz], [gx + 60, -0.2, gz], [gx + 60, -0.2, gz + 60], [gx, -0.2, gz + 60]], gc);
    }
  }

  // Grass hill mounds behind the hairpin and the sweeper (crowd hills sit on them).
  function mound(cx, cz, baseY, r, hgt, color) {
    var top = [cx, baseY + hgt, cz];
    var ring = [];
    for (var m = 0; m < 10; m++) {
      var a = (m / 10) * Math.PI * 2;
      ring.push([cx + Math.cos(a) * r, baseY, cz + Math.sin(a) * r]);
    }
    for (var m2 = 0; m2 < 10; m2++) {
      // +3 depth bias: spectators standing on the mound must draw over it.
      var mpr = M3.projectPoly([top, ring[m2], ring[(m2 + 1) % 10]]);
      if (mpr) items.push({ k: "poly", d: mpr.d + 3, pts: mpr.pts, c: color });
    }
  }
  var hpH = Track.posAt(Track.hairpinD);
  var hsH = Track.outerSide(Track.hairpinD);
  mound(hpH.x + hpH.nx * hsH * 38, hpH.z + hpH.nz * hsH * 38, hpH.y, 42, 7, "#7BC47F");
  var swH = Track.posAt(Track.sweeperD);
  var swS = Track.outerSide(Track.sweeperD);
  mound(swH.x + swH.nx * swS * 40, swH.z + swH.nz * swS * 40, swH.y, 36, 6, "#8ACB85");

  // --- track ribbon, edge lines, centre dashes, curbs, start line ---
  var N = Track.N, HW = Track.HALF_W;
  for (var i = 0; i < N; i++) {
    var a = Track.S[i], b = Track.S[(i + 1) % N];
    addPoly(items, [
      [a.x + a.nx * HW, a.y + 0.02, a.z + a.nz * HW],
      [a.x - a.nx * HW, a.y + 0.02, a.z - a.nz * HW],
      [b.x - b.nx * HW, b.y + 0.02, b.z - b.nz * HW],
      [b.x + b.nx * HW, b.y + 0.02, b.z + b.nz * HW]
    ], "#6B7280");
  }
  for (var i2 = 0; i2 < N; i2 += 2) {
    var e = Track.S[i2], f = Track.S[(i2 + 1) % N];
    for (var sd = -1; sd <= 1; sd += 2) {
      var o1 = sd * 5.7, o2 = sd * 6.05;
      addPoly(items, [
        [e.x + e.nx * o1, e.y + 0.04, e.z + e.nz * o1],
        [e.x + e.nx * o2, e.y + 0.04, e.z + e.nz * o2],
        [f.x + f.nx * o2, f.y + 0.04, f.z + f.nz * o2],
        [f.x + f.nx * o1, f.y + 0.04, f.z + f.nz * o1]
      ], "#F2F2F2");
    }
  }
  for (var i3 = 0; i3 < N; i3 += 6) {
    var g = Track.S[i3], h = Track.S[(i3 + 2) % N];
    addPoly(items, [
      [g.x - g.nx * 0.2, g.y + 0.04, g.z - g.nz * 0.2],
      [g.x + g.nx * 0.2, g.y + 0.04, g.z + g.nz * 0.2],
      [h.x + h.nx * 0.2, h.y + 0.04, h.z + h.nz * 0.2],
      [h.x - h.nx * 0.2, h.y + 0.04, h.z - h.nz * 0.2]
    ], "#FFFFFF");
  }
  for (var i4 = 0; i4 < N; i4++) {
    var cs = Track.S[i4];
    if (cs.curv > 0.10) {
      var n2 = Track.S[(i4 + 1) % N];
      var tA = Track.S[(i4 - 2 + N) % N], tB = Track.S[(i4 + 2) % N];
      var crossY = tA.tx * tB.tz - tA.tz * tB.tx;
      var outSide = crossY > 0 ? -1 : 1;
      var cc = (Math.floor(i4 / 2) % 2 === 0) ? "#E5484D" : "#FFFFFF";
      addPoly(items, [
        [cs.x + cs.nx * outSide * HW, cs.y + 0.05, cs.z + cs.nz * outSide * HW],
        [cs.x + cs.nx * outSide * (HW + 1.6), cs.y + 0.05, cs.z + cs.nz * outSide * (HW + 1.6)],
        [n2.x + n2.nx * outSide * (HW + 1.6), n2.y + 0.05, n2.z + n2.nz * outSide * (HW + 1.6)],
        [n2.x + n2.nx * outSide * HW, n2.y + 0.05, n2.z + n2.nz * HW]
      ], cc);
    }
  }
  // Checkered start/finish line.
  var s0 = Track.posAt(0);
  for (var row = 0; row < 2; row++) {
    for (var col = 0; col < 8; col++) {
      var latA = -HW + col * 1.5, latB = latA + 1.5;
      var dA = row * 0.9, dB = dA + 0.9;
      var pa = Track.posAt(dA), pb = Track.posAt(dB);
      var sq = ((row + col) % 2 === 0) ? "#111111" : "#FFFFFF";
      addPoly(items, [
        [pa.x + pa.nx * latA, pa.y + 0.05, pa.z + pa.nz * latA],
        [pa.x + pa.nx * latB, pa.y + 0.05, pa.z + pa.nz * latB],
        [pb.x + pb.nx * latB, pb.y + 0.05, pb.z + pb.nz * latB],
        [pb.x + pb.nx * latA, pb.y + 0.05, pb.z + pb.nz * latA]
      ], sq);
    }
  }

  // --- grandstands: walls, tier strips, roof, and the PACKED crowd ---
  // Long faces are cut into ~8 m segments so painter's depth stays local:
  // a 50 m tier quad sorted by its average depth would paint over cars.
  var standCols = ["#E10600", "#2E7DE8", "#FFC800"];
  for (var sti = 0; sti < Track.stands.length; sti++) {
    var st = Track.stands[sti];
    var sc0 = standCols[sti % 3];
    var topH = 1.15 + (st.tiers - 1) * 1.15 + 0.9;
    for (var sd = st.d0; sd < st.d1; sd += 8) {
      var A = Track.posAt(sd), B = Track.posAt(Math.min(sd + 8, st.d1));
      // Front base wall.
      addPoly(items, [
        [A.x + A.nx * st.side * (st.baseLat - 0.4), A.y, A.z + A.nz * st.side * (st.baseLat - 0.4)],
        [B.x + B.nx * st.side * (st.baseLat - 0.4), B.y, B.z + B.nz * st.side * (st.baseLat - 0.4)],
        [B.x + B.nx * st.side * (st.baseLat - 0.4), B.y + 1.15, B.z + B.nz * st.side * (st.baseLat - 0.4)],
        [A.x + A.nx * st.side * (st.baseLat - 0.4), A.y + 1.15, A.z + A.nz * st.side * (st.baseLat - 0.4)]
      ], "#374151");
      // Tier strips, rising away from the track.
      for (var tk = 0; tk < st.tiers; tk++) {
        var lat1 = st.baseLat + tk * 1.7, lat2 = lat1 + 1.7;
        var h1 = 1.15 + tk * 1.15;
        var tc = (tk % 2 === 0) ? sc0 : "#F8FAFC";
        addPoly(items, [
          [A.x + A.nx * st.side * lat1, A.y + h1, A.z + A.nz * st.side * lat1],
          [B.x + B.nx * st.side * lat1, B.y + h1, B.z + B.nz * st.side * lat1],
          [B.x + B.nx * st.side * lat2, B.y + h1 + 0.9, B.z + B.nz * st.side * lat2],
          [A.x + A.nx * st.side * lat2, A.y + h1 + 0.9, A.z + A.nz * st.side * lat2]
        ], tc);
      }
      // Roof (narrower and lower than a full canopy slab, soft grey-white).
      addPoly(items, [
        [A.x + A.nx * st.side * (st.baseLat + st.tiers * 1.7), A.y + topH + 2.4, A.z + A.nz * st.side * (st.baseLat + st.tiers * 1.7)],
        [B.x + B.nx * st.side * (st.baseLat + st.tiers * 1.7), B.y + topH + 2.4, B.z + B.nz * st.side * (st.baseLat + st.tiers * 1.7)],
        [B.x + B.nx * st.side * (st.baseLat + st.tiers * 1.7 + 2.0), B.y + topH + 1.8, B.z + B.nz * st.side * (st.baseLat + st.tiers * 1.7 + 2.0)],
        [A.x + A.nx * st.side * (st.baseLat + st.tiers * 1.7 + 2.0), A.y + topH + 1.8, A.z + A.nz * st.side * (st.baseLat + st.tiers * 1.7 + 2.0)]
      ], "#E2E8F0");
    }
    // Roof support post at the middle of the stand.
    var mid = Track.posAt((st.d0 + st.d1) / 2);
    addPoly(items, [
      [mid.x + mid.nx * st.side * (st.baseLat + st.tiers * 1.7), mid.y + topH, mid.z + mid.nz * st.side * (st.baseLat + st.tiers * 1.7)],
      [mid.x + mid.nx * st.side * (st.baseLat + st.tiers * 1.7 + 0.3), mid.y + topH, mid.z + mid.nz * st.side * (st.baseLat + st.tiers * 1.7 + 0.3)],
      [mid.x + mid.nx * st.side * (st.baseLat + st.tiers * 1.7 + 0.3), mid.y + topH + 2.4, mid.z + mid.nz * st.side * (st.baseLat + st.tiers * 1.7 + 0.3)],
      [mid.x + mid.nx * st.side * (st.baseLat + st.tiers * 1.7), mid.y + topH + 2.4, mid.z + mid.nz * st.side * (st.baseLat + st.tiers * 1.7)]
    ], "#94A3B8");
  }
  for (var ci2 = 0; ci2 < Track.standCrowd.length; ci2++) addFigure(items, Track.standCrowd[ci2], true);
  for (var ci3 = 0; ci3 < Track.fenceCrowd.length; ci3++) addFigure(items, Track.fenceCrowd[ci3], false);
  for (var ci4 = 0; ci4 < Track.hillCrowd.length; ci4++) addFigure(items, Track.hillCrowd[ci4], false);

  // --- trees: the six big feature trees first, then small background ones ---
  for (var ti2 = 0; ti2 < Track.bigTrees.length; ti2++) drawTree(items, Track.bigTrees[ti2]);
  for (var ti3 = 0; ti3 < Track.smallTrees.length; ti3++) drawTree(items, Track.smallTrees[ti3]);

  // --- flag poles with waving rectangular flags ---
  for (var fli = 0; fli < Track.flagPoles.length; fli++) {
    var fl = Track.flagPoles[fli];
    addBillboardQuad(items, fl.x, fl.y, fl.z, 0.09, 5.2, "#374151");
    addPoly(items, [
      [fl.x, fl.y + 4.35, fl.z], [fl.x, fl.y + 5.25, fl.z],
      [fl.x + 1.7, fl.y + 5.05, fl.z], [fl.x + 1.7, fl.y + 4.15, fl.z]
    ], fl.color);
  }

  // --- bunting strings across the track ---
  for (var bu = 0; bu < Track.bunting.length; bu++) {
    var bn = Track.bunting[bu];
    addBillboardQuad(items, bn.x, bn.y, bn.z, 0.12, 6.6, "#374151");
    addBillboardQuad(items, bn.x2, bn.y2, bn.z2, 0.12, 6.6, "#374151");
    var nPen = 14;
    for (var pn = 0; pn < nPen; pn++) {
      var t0 = (pn + 0.5) / nPen;
      var px0 = M3.lerp(bn.x, bn.x2, t0), py0 = M3.lerp(bn.y, bn.y2, t0) + 6.5 - Math.sin(t0 * Math.PI) * 1.1;
      var pz0 = M3.lerp(bn.z, bn.z2, t0);
      var dx = (bn.x2 - bn.x) / nPen * 0.32, dz = (bn.z2 - bn.z) / nPen * 0.32;
      var pc = Track.FLAG_COLORS[pn % Track.FLAG_COLORS.length];
      addPoly(items, [
        [px0 - dx, py0, pz0 - dz], [px0 + dx, py0, pz0 + dz],
        [px0, py0 - 0.7, pz0]
      ], pc);
    }
  }

  // --- balloons ---
  for (var bal = 0; bal < Track.balloons.length; bal++) {
    var bl2 = Track.balloons[bal];
    for (var bk = 0; bk < bl2.colors.length; bk++) {
      var ox = (bk % 2 === 0 ? -0.5 : 0.5) * (0.4 + bk * 0.2);
      var oy = (bk < 2 ? 0.6 : 0);
      addCircle(items, bl2.x + ox, bl2.y + oy, bl2.z, 0.5, bl2.colors[bk]);
    }
    var sTop = M3.proj(bl2.x, bl2.y + 0.1, bl2.z);
    var sBot = M3.proj(bl2.x, bl2.y - 1.4, bl2.z);
    if (sTop && sBot) {
      items.push({ k: "line", d: M3.depthOf(bl2.x, bl2.y, bl2.z),
        x1: sBot.x, y1: sBot.y, x2: sTop.x, y2: sTop.y, c: "#555555", w: 1 });
    }
  }

  // --- billboards with bold invented names ---
  for (var bb = 0; bb < Track.billboards.length; bb++) {
    var bd2 = Track.billboards[bb];
    var brx = Math.cos(bd2.yaw), brz = -Math.sin(bd2.yaw);
    var bTop = bd2.y + 4.6, bBot = bd2.y + 2.2;
    addPoly(items, [
      [bd2.x - brx * 2.6, bBot, bd2.z - brz * 2.6],
      [bd2.x + brx * 2.6, bBot, bd2.z + brz * 2.6],
      [bd2.x + brx * 2.6, bTop, bd2.z + brz * 2.6],
      [bd2.x - brx * 2.6, bTop, bd2.z - brz * 2.6]
    ], bd2.bg);
    addPoly(items, [
      [bd2.x - brx * 0.2, bd2.y, bd2.z - brz * 0.2],
      [bd2.x + brx * 0.2, bd2.y, bd2.z + brz * 0.2],
      [bd2.x + brx * 0.2, bBot, bd2.z + brz * 0.2],
      [bd2.x - brx * 0.2, bBot, bd2.z - brz * 0.2]
    ], "#374151");
    addText(items, bd2.x, bd2.y + 3.4, bd2.z, 1.1, "#FFFFFF", bd2.text, "#111111");
  }

  // --- striped tents ---
  for (var te = 0; te < Track.tents.length; te++) {
    var tn = Track.tents[te];
    var trx = Math.cos(tn.yaw), trz = -Math.sin(tn.yaw);
    var tfx = Math.sin(tn.yaw), tfz = Math.cos(tn.yaw);
    for (var stripe = 0; stripe < 6; stripe++) {
      var offA = -2.7 + stripe * 0.9, offB = offA + 0.9;
      addPoly(items, [
        [tn.x + trx * offA + tfx * 1.6, tn.y + 3.3, tn.z + trz * offA + tfz * 1.6],
        [tn.x + trx * offB + tfx * 1.6, tn.y + 3.3, tn.z + trz * offB + tfz * 1.6],
        [tn.x + trx * offB - tfx * 1.6, tn.y + 2.5, tn.z + trz * offB - tfz * 1.6],
        [tn.x + trx * offA - tfx * 1.6, tn.y + 2.5, tn.z + trz * offA - tfz * 1.6]
      ], (stripe % 2 === 0) ? tn.c1 : tn.c2);
    }
    addPoly(items, [
      [tn.x - trx * 2.7 + tfx * 1.6, tn.y, tn.z - trz * 2.7 + tfz * 1.6],
      [tn.x + trx * 2.7 + tfx * 1.6, tn.y, tn.z + trz * 2.7 + tfz * 1.6],
      [tn.x + trx * 2.7 + tfx * 1.6, tn.y + 2.5, tn.z + trz * 2.7 + tfz * 1.6],
      [tn.x - trx * 2.7 + tfx * 1.6, tn.y + 2.5, tn.z - trz * 2.7 + tfz * 1.6]
    ], "#F1F5F9");
  }

  // --- pastel buildings with window grids ---
  for (var bld = 0; bld < Track.buildings.length; bld++) {
    var bl3 = Track.buildings[bld];
    var br2x = Math.cos(bl3.yaw), br2z = -Math.sin(bl3.yaw);
    var bf2x = Math.sin(bl3.yaw), bf2z = Math.cos(bl3.yaw);
    var hw = bl3.w / 2, hd = bl3.d / 2;
    addPoly(items, [
      [bl3.x - br2x * hw + bf2x * hd, bl3.y, bl3.z - br2z * hw + bf2z * hd],
      [bl3.x + br2x * hw + bf2x * hd, bl3.y, bl3.z + br2z * hw + bf2z * hd],
      [bl3.x + br2x * hw + bf2x * hd, bl3.y + bl3.h, bl3.z + br2z * hw + bf2z * hd],
      [bl3.x - br2x * hw + bf2x * hd, bl3.y + bl3.h, bl3.z - br2z * hw + bf2z * hd]
    ], bl3.color);
    addPoly(items, [
      [bl3.x + br2x * hw + bf2x * hd, bl3.y, bl3.z + br2z * hw + bf2z * hd],
      [bl3.x + br2x * hw - bf2x * hd, bl3.y, bl3.z + br2z * hw - bf2z * hd],
      [bl3.x + br2x * hw - bf2x * hd, bl3.y + bl3.h, bl3.z + br2z * hw - bf2z * hd],
      [bl3.x + br2x * hw + bf2x * hd, bl3.y + bl3.h, bl3.z + br2z * hw + bf2z * hd]
    ], M3.shade(bl3.color, 0.82));
    addPoly(items, [
      [bl3.x - br2x * hw + bf2x * hd, bl3.y + bl3.h, bl3.z - br2z * hw + bf2z * hd],
      [bl3.x + br2x * hw + bf2x * hd, bl3.y + bl3.h, bl3.z + br2z * hw + bf2z * hd],
      [bl3.x + br2x * hw - bf2x * hd, bl3.y + bl3.h, bl3.z + br2z * hw - bf2z * hd],
      [bl3.x - br2x * hw - bf2x * hd, bl3.y + bl3.h, bl3.z - br2z * hw - bf2z * hd]
    ], "#94A3B8");
    for (var wr = 0; wr < 2; wr++) {
      for (var wc = 0; wc < 4; wc++) {
        var wx = -hw + 2.2 + wc * 4.2, wy = 2.4 + wr * 3.6;
        addPoly(items, [
          [bl3.x + br2x * (wx - 1.1) + bf2x * (hd + 0.06), bl3.y + wy - 1.1, bl3.z + br2z * (wx - 1.1) + bf2z * (hd + 0.06)],
          [bl3.x + br2x * (wx + 1.1) + bf2x * (hd + 0.06), bl3.y + wy - 1.1, bl3.z + br2z * (wx + 1.1) + bf2z * (hd + 0.06)],
          [bl3.x + br2x * (wx + 1.1) + bf2x * (hd + 0.06), bl3.y + wy + 1.1, bl3.z + br2z * (wx + 1.1) + bf2z * (hd + 0.06)],
          [bl3.x + br2x * (wx - 1.1) + bf2x * (hd + 0.06), bl3.y + wy + 1.1, bl3.z + br2z * (wx - 1.1) + bf2z * (hd + 0.06)]
        ], "#2E4A6B");
      }
    }
  }

  // --- parked colourful cars ---
  for (var pk = 0; pk < Track.parkedCars.length; pk++) {
    var pc2 = Track.parkedCars[pk];
    var prx = Math.cos(pc2.yaw), prz = -Math.sin(pc2.yaw);
    var pfx = Math.sin(pc2.yaw), pfz = Math.cos(pc2.yaw);
    addPoly(items, [
      [pc2.x - prx * 2.1 + pfx * 0.9, pc2.y, pc2.z - prz * 2.1 + pfz * 0.9],
      [pc2.x + prx * 2.1 + pfx * 0.9, pc2.y, pc2.z + prz * 2.1 + pfz * 0.9],
      [pc2.x + prx * 2.1 + pfx * 0.9, pc2.y + 0.75, pc2.z + prz * 2.1 + pfz * 0.9],
      [pc2.x - prx * 2.1 + pfx * 0.9, pc2.y + 0.75, pc2.z - prz * 2.1 + pfz * 0.9]
    ], pc2.color);
    addPoly(items, [
      [pc2.x - prx * 1.2 + pfx * 0.9, pc2.y + 0.75, pc2.z - prz * 1.2 + pfz * 0.9],
      [pc2.x + prx * 1.2 + pfx * 0.9, pc2.y + 0.75, pc2.z + prz * 1.2 + pfz * 0.9],
      [pc2.x + prx * 1.2 + pfx * 0.9, pc2.y + 1.25, pc2.z + prz * 1.2 + pfz * 0.9],
      [pc2.x - prx * 1.2 + pfx * 0.9, pc2.y + 1.25, pc2.z - prz * 1.2 + pfz * 0.9]
    ], "#1F2937");
  }

  // --- marshals with flags ---
  for (var ma = 0; ma < Track.marshals.length; ma++) {
    var mr = Track.marshals[ma];
    addFigure(items, { x: mr.x, y: mr.y, z: mr.z, shirt: "#FF7A00", skin: "#F2C49B", flag: null, balloon: null, arms: false }, false);
    addPoly(items, [
      [mr.x + 0.8, mr.y + 1.4, mr.z], [mr.x + 0.8, mr.y + 2.2, mr.z],
      [mr.x + 1.9, mr.y + 2.05, mr.z], [mr.x + 1.9, mr.y + 1.25, mr.z]
    ], mr.flagColor);
  }

  // --- start gantry ---
  var gp = Track.posAt(0);
  for (var gs = -1; gs <= 1; gs += 2) {
    addPoly(items, [
      [gp.x + gp.nx * gs * 7.35, gp.y, gp.z + gp.nz * gs * 7.35],
      [gp.x + gp.nx * gs * 7.85, gp.y, gp.z + gp.nz * gs * 7.85],
      [gp.x + gp.nx * gs * 7.85, gp.y + 8.0, gp.z + gp.nz * gs * 7.85],
      [gp.x + gp.nx * gs * 7.35, gp.y + 8.0, gp.z + gp.nz * gs * 7.35]
    ], "#1F2937");
  }
  addPoly(items, [
    [gp.x - gp.nx * 7.85, gp.y + 7.0, gp.z - gp.nz * 7.85],
    [gp.x + gp.nx * 7.85, gp.y + 7.0, gp.z + gp.nz * 7.85],
    [gp.x + gp.nx * 7.85, gp.y + 7.85, gp.z + gp.nz * 7.85],
    [gp.x - gp.nx * 7.85, gp.y + 7.85, gp.z - gp.nz * 7.85]
  ], "#F8FAFC");
  addPoly(items, [
    [gp.x - gp.nx * 7.85, gp.y + 7.0, gp.z - gp.nz * 7.85],
    [gp.x + gp.nx * 7.85, gp.y + 7.0, gp.z + gp.nz * 7.85],
    [gp.x + gp.nx * 7.85, gp.y + 7.25, gp.z + gp.nz * 7.85],
    [gp.x - gp.nx * 7.85, gp.y + 7.25, gp.z - gp.nz * 7.85]
  ], "#E10600");
  addText(items, gp.x, gp.y + 7.45, gp.z, 0.7, "#111111", "SUNNY DAY GP", null);

  // --- cars: drawn in their own final pass, sorted among themselves -------
  // A chase camera never has trackside scenery between it and a car, but the
  // flat road quads in front of a car do cover its screen area at a shallow
  // angle; painting the cars last (far-to-near among the four cars) is the
  // geometrically correct order for them.
  var carItems = newItems();
  var cars = state.cars;
  for (var ci5 = 0; ci5 < cars.length; ci5++) {
    var car = cars[ci5];
    var cp = Track.posAt(car.dist);
    var cx = cp.x + cp.nx * car.lat, cz = cp.z + cp.nz * car.lat;
    var yaw = Math.atan2(cp.tx, cp.tz);
    addCircle(carItems, cx, cp.y + 0.06, cz, 1.7, "#000000", 0.22, -0.6);
    var faces = Car.worldFaces(car.model, yaw, cx, cp.y, cz);
    for (var fi2 = 0; fi2 < faces.length; fi2++) {
      var f2 = faces[fi2];
      var pr2 = M3.projectPoly(f2.p);
      if (pr2) carItems.push({ k: "poly", d: pr2.d - 0.5, pts: pr2.pts, c: f2.c });
    }
    var nose = Car.anchorWorld(car.model.numAnchors.nose, yaw, cx, cp.y, cz);
    var wingA = Car.anchorWorld(car.model.numAnchors.wing, yaw, cx, cp.y, cz);
    addText(carItems, nose.x, nose.y, nose.z, 0.42, "#FFFFFF", car.livery.num, "#111111", -0.5);
    addText(carItems, wingA.x, wingA.y, wingA.z, 0.34, "#FFFFFF", car.livery.num, "#111111", -0.5);
  }

  drawItems(ctx, items);
  drawItems(ctx, carItems);

  // --- foreground: confetti, fireworks, speed lines ---
  if (state.confetti) {
    var crnd = M3.rng(777);
    var confCols = ["#E10600", "#FFC800", "#1E5BFF", "#00A651", "#FF7AB8", "#FF7A00", "#FFFFFF"];
    for (var cf = 0; cf < 260; cf++) {
      var fx = crnd() * W, fy = crnd() * 520;
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(crnd() * Math.PI);
      ctx.fillStyle = confCols[Math.floor(crnd() * confCols.length)];
      ctx.fillRect(-4, -2, 8, 4);
      ctx.restore();
    }
  }
  if (state.fireworks) {
    var bursts = [[250, 150, "#FFD23F"], [640, 105, "#FF7AB8"], [1000, 170, "#7FD4FF"], [860, 230, "#FFC800"]];
    for (var fb = 0; fb < bursts.length; fb++) {
      var b0 = bursts[fb];
      ctx.strokeStyle = b0[2]; ctx.lineWidth = 2.5;
      ctx.fillStyle = b0[2];
      for (var fr = 0; fr < 12; fr++) {
        var ang = (fr / 12) * Math.PI * 2;
        var len = 34 + (fr % 3) * 14;
        ctx.beginPath();
        ctx.moveTo(b0[0], b0[1]);
        ctx.lineTo(b0[0] + Math.cos(ang) * len, b0[1] + Math.sin(ang) * len);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(b0[0] + Math.cos(ang) * len, b0[1] + Math.sin(ang) * len, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath(); ctx.arc(b0[0], b0[1], 4, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (state.speedKmh && state.speedKmh > 250) {
    ctx.strokeStyle = "rgba(255,255,255,0.4)";
    ctx.lineWidth = 2;
    var srnd = M3.rng(4242);
    for (var sl = 0; sl < 12; sl++) {
      var edge = srnd() < 0.5 ? 0 : 1;
      var sx = edge === 0 ? srnd() * 130 : W - srnd() * 130;
      var sy = srnd() * H;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + (edge === 0 ? 46 : -46), sy + 12);
      ctx.stroke();
    }
  }
};
