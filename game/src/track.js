// track.js — Sunny Day GP festival street circuit.
// A closed Catmull-Rom loop through 10 control points: long start/finish straight,
// fast sweeper, tight hairpin, S-curve, gentle hills. Width ~12 m.
// Also builds every trackside object: PACKED grandstands, fence + hill crowds,
// SIX big feature trees at key points, flags, bunting, balloons, tents, billboards,
// buildings, parked cars, marshals and the start gantry. All deterministic.
"use strict";

var Track = {};
Track.HALF_W = 6;
Track.N = 256;

// Control points: [x, z, y]. x east, z south, y up. Start/finish at (0,0,0),
// heading +x down the long straight.
Track.CTRL = [
  [0, 0, 0],
  [130, -6, 0],
  [195, 35, 2],
  [205, 120, 4],
  [150, 185, 6],
  [80, 190, 8],
  [5, 205, 9],
  [-28, 128, 6],
  [-46, 45, 3],
  [-25, -6, 1]
];

Track.S = [];       // sampled centreline: {x,y,z, tx,tz, nx,nz, curv}
Track.length = 0;
Track.stands = [];
Track.fenceCrowd = [];   // {x,y,z, shirt, skin, flag, balloon}
Track.hillCrowd = [];
Track.bigTrees = [];     // {x,y,z, kind, h, r, greens, bloom}
Track.smallTrees = [];   // {x,y,z, kind, h, r, greens}
Track.flagPoles = [];    // {x,y,z, color}
Track.bunting = [];      // {x,y,z, x2,y2,z2} one string across the track
Track.balloons = [];     // {x,y,z, colors[]}
Track.billboards = [];   // {x,y,z, yaw, text, bg}
Track.tents = [];        // {x,y,z, yaw, c1, c2}
Track.buildings = [];    // {x,y,z, yaw, w, h, d, color}
Track.parkedCars = [];   // {x,y,z, yaw, color}
Track.marshals = [];     // {x,y,z, flagColor}
Track.hairpinD = 0;
Track.sweeperD = 0;
Track.sCurveD = 0;

Track.SHIRTS = ["#E10600", "#FFC800", "#1E5BFF", "#00A651", "#FF7AB8", "#FF7A00", "#FFFFFF", "#7B2FBE", "#00C2D1", "#FFD23F"];
Track.SKINS = ["#F2C49B", "#E8B184", "#C98D5F", "#8A5A3B", "#F7D7B0"];
Track.FLAG_COLORS = ["#E10600", "#FFC800", "#1E5BFF", "#00A651", "#FF7AB8"];
Track.BLOOM = ["#FF7AB8", "#FF9E4F", "#B678F0", "#FF5A8A", "#FFB347"];

function catmullRom(p0, p1, p2, p3, t) {
  var t2 = t * t, t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

// Sample the closed spline; returns arc-length-parametrised samples.
Track.buildSpline = function () {
  var P = Track.CTRL, n = P.length, raw = [];
  var per = 26;
  for (var i = 0; i < n; i++) {
    var p0 = P[(i - 1 + n) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
    for (var k = 0; k < per; k++) {
      var t = k / per;
      raw.push({
        x: catmullRom(p0[0], p1[0], p2[0], p3[0], t),
        z: catmullRom(p0[1], p1[1], p2[1], p3[1], t),
        y: catmullRom(p0[2], p1[2], p2[2], p3[2], t)
      });
    }
  }
  // Tangents + normals, then resample to exactly Track.N evenly spaced points.
  var m = raw.length;
  for (var j = 0; j < m; j++) {
    var a = raw[(j - 1 + m) % m], b = raw[(j + 1) % m];
    var tx = b.x - a.x, tz = b.z - a.z;
    var l = Math.sqrt(tx * tx + tz * tz) || 1;
    raw[j].tx = tx / l; raw[j].tz = tz / l;
    raw[j].nx = -raw[j].tz; raw[j].nz = raw[j].tx;
  }
  // Cumulative arc length.
  var cum = [0];
  for (var j2 = 1; j2 <= m; j2++) {
    var pA = raw[j2 - 1], pB = raw[j2 % m];
    cum.push(cum[j2 - 1] + Math.sqrt((pB.x - pA.x) * (pB.x - pA.x) + (pB.z - pA.z) * (pB.z - pA.z)));
  }
  Track.length = cum[m];
  var step = Track.length / Track.N;
  var out = [];
  var idx = 0;
  for (var s = 0; s < Track.N; s++) {
    var target = s * step;
    while (idx < m - 1 && cum[idx + 1] < target) idx++;
    var segLen = cum[idx + 1] - cum[idx] || 1;
    var f = (target - cum[idx]) / segLen;
    var q0 = raw[idx], q1 = raw[(idx + 1) % m];
    out.push({
      x: M3.lerp(q0.x, q1.x, f),
      y: M3.lerp(q0.y, q1.y, f),
      z: M3.lerp(q0.z, q1.z, f),
      tx: M3.lerp(q0.tx, q1.tx, f),
      tz: M3.lerp(q0.tz, q1.tz, f),
      nx: M3.lerp(q0.nx, q1.nx, f),
      nz: M3.lerp(q0.nz, q1.nz, f),
      curv: 0
    });
  }
  // Curvature: angle between tangents a few samples apart.
  for (var s2 = 0; s2 < Track.N; s2++) {
    var tA = out[(s2 - 3 + Track.N) % Track.N], tB = out[(s2 + 3) % Track.N];
    var dot = M3.clamp(tA.tx * tB.tx + tA.tz * tB.tz, -1, 1);
    out[s2].curv = Math.acos(dot);
  }
  Track.S = out;
};

// Centreline state at arc distance d (wraps around the loop).
Track.posAt = function (d) {
  var L = Track.length;
  d = ((d % L) + L) % L;
  var f = d / L * Track.N;
  var i = Math.floor(f) % Track.N;
  var j = (i + 1) % Track.N;
  var t = f - Math.floor(f);
  var a = Track.S[i], b = Track.S[j];
  return {
    x: M3.lerp(a.x, b.x, t), y: M3.lerp(a.y, b.y, t), z: M3.lerp(a.z, b.z, t),
    tx: M3.lerp(a.tx, b.tx, t), tz: M3.lerp(a.tz, b.tz, t),
    nx: M3.lerp(a.nx, b.nx, t), nz: M3.lerp(a.nz, b.nz, t),
    curv: M3.lerp(a.curv, b.curv, t)
  };
};

// Arc distance of the sample nearest a world point.
Track.nearestD = function (x, z) {
  var best = 0, bd = 1e9;
  for (var i = 0; i < Track.N; i++) {
    var dx = Track.S[i].x - x, dz = Track.S[i].z - z;
    var d = dx * dx + dz * dz;
    if (d < bd) { bd = d; best = i; }
  }
  return best / Track.N * Track.length;
};

// Side (+1 / -1) of the track that faces AWAY from the circuit centroid.
Track.outerSide = function (d) {
  var p = Track.posAt(d);
  var cx = 0, cz = 0;
  for (var i = 0; i < Track.CTRL.length; i++) { cx += Track.CTRL[i][0]; cz += Track.CTRL[i][1]; }
  cx /= Track.CTRL.length; cz /= Track.CTRL.length;
  var dot = p.nx * (p.x - cx) + p.nz * (p.z - cz);
  return dot >= 0 ? 1 : -1;
};

function pick(rnd, arr) { return arr[Math.floor(rnd() * arr.length) % arr.length]; }

Track.addFigure = function (list, x, y, z, rnd) {
  var r = rnd();
  list.push({
    x: x, y: y, z: z,
    shirt: pick(rnd, Track.SHIRTS),
    skin: pick(rnd, Track.SKINS),
    flag: r < 0.16 ? pick(rnd, Track.FLAG_COLORS) : null,
    balloon: (r >= 0.16 && r < 0.21) ? pick(rnd, Track.FLAG_COLORS) : null,
    arms: r >= 0.21 && r < 0.33
  });
};

// One grandstand: tier strips rising away from the track, every tier PACKED.
Track.addStand = function (d0, d1, side, rnd) {
  var tiers = 5, baseLat = 13.5;
  var stand = { d0: d0, d1: d1, side: side, tiers: tiers, baseLat: baseLat };
  Track.stands.push(stand);
  var p0 = Track.posAt(d0), p1 = Track.posAt(d1);
  var len = Math.sqrt((p1.x - p0.x) * (p1.x - p0.x) + (p1.z - p0.z) * (p1.z - p0.z));
  var steps = Math.floor(len / 1.15);
  for (var k = 0; k < tiers; k++) {
    var lat = baseLat + k * 1.7;
    var h = 1.15 + k * 1.15;
    for (var s = 0; s < steps; s++) {
      var d = d0 + (s + 0.5) / steps * (d1 - d0);
      var p = Track.posAt(d);
      var fx = p.x + p.nx * side * lat;
      var fz = p.z + p.nz * side * lat;
      Track.addFigure(Track.standCrowd, fx, p.y + h, fz, rnd);
    }
  }
};

Track.standCrowd = [];

Track.build = function () {
  Track.buildSpline();
  var rnd = M3.rng(20261203);
  var L = Track.length;
  Track.hairpinD = Track.nearestD(5, 205);
  Track.sweeperD = Track.nearestD(200, 80);
  Track.sCurveD = Track.nearestD(-40, 80);

  // ---- grandstands: BOTH sides of the start/finish straight + hairpin ----
  Track.addStand(8, 88, 1, rnd);
  Track.addStand(8, 88, -1, rnd);
  Track.addStand(L - 72, L - 8, 1, rnd);
  Track.addStand(L - 72, L - 8, -1, rnd);
  var hs = Track.outerSide(Track.hairpinD);
  Track.addStand(Track.hairpinD - 26, Track.hairpinD + 26, hs, rnd);

  // ---- spectators along the fences --------------------------------------
  var fenceDs = [108, 165, 245, 315, 395, 470, 545, 625];
  for (var fi = 0; fi < fenceDs.length; fi++) {
    var fd = fenceDs[fi] % L;
    var side = (fi % 2 === 0) ? 1 : -1;
    var n = 14 + Math.floor(rnd() * 18);
    for (var q = 0; q < n; q++) {
      var p = Track.posAt(fd + (q - n / 2) * 0.95);
      var lat = 9.5 + rnd() * 1.2;
      Track.addFigure(Track.fenceCrowd,
        p.x + p.nx * side * lat, p.y, p.z + p.nz * side * lat, rnd);
    }
  }
  // Crowds clustered around the start/finish area.
  var startDs = [3, L - 3, 96, L - 80];
  for (var si = 0; si < startDs.length; si++) {
    var sd = startDs[si];
    var sside = (si % 2 === 0) ? 1 : -1;
    var sn = 20 + Math.floor(rnd() * 10);
    for (var sq = 0; sq < sn; sq++) {
      var sp = Track.posAt(sd + (sq - sn / 2) * 0.9);
      var slat = 10 + rnd() * 4;
      Track.addFigure(Track.fenceCrowd,
        sp.x + sp.nx * sside * slat, sp.y, sp.z + sp.nz * sside * slat, rnd);
    }
  }

  // ---- spectators standing on the grassy hills ---------------------------
  var hillSpots = [
    { d: Track.hairpinD, side: hs, lat: 34, lift: 3.5, n: 26 },
    { d: Track.sweeperD, side: Track.outerSide(Track.sweeperD), lat: 36, lift: 3.0, n: 20 },
    { d: Track.sCurveD, side: -1, lat: 30, lift: 2.5, n: 18 }
  ];
  for (var hi = 0; hi < hillSpots.length; hi++) {
    var hs2 = hillSpots[hi];
    for (var hq = 0; hq < hs2.n; hq++) {
      var hp = Track.posAt(hs2.d + (hq % 9 - 4) * 1.4 + Math.floor(hq / 9) * 2.2);
      Track.addFigure(Track.hillCrowd,
        hp.x + hp.nx * hs2.side * (hs2.lat + (hq % 3) * 1.6),
        hp.y + hs2.lift + (hq % 3) * 0.7,
        hp.z + hp.nz * hs2.side * (hs2.lat + (hq % 3) * 1.6), rnd);
    }
  }

  // ---- SIX BIG feature trees at key points (plus small background shrubs) --
  function bigTree(d, side, lat, kind, h, r, bloom) {
    var p = Track.posAt(d);
    Track.bigTrees.push({
      x: p.x + p.nx * side * lat, y: p.y, z: p.z + p.nz * side * lat,
      kind: kind, h: h, r: r, bloom: bloom || null,
      greens: ["#2E9E4F", "#37B24D", "#1F7A38", "#4CAF50"]
    });
  }
  bigTree(32, 1, 27, "oak", 14, 6.5);                    // T1 start straight, left
  bigTree(52, -1, 25, "bloom", 12, 5.5, "#FF7AB8");      // T2 start straight, right, pink blossom
  bigTree(Track.hairpinD, hs, 24, "spread", 15, 8);      // T3 hairpin, wide and shady
  bigTree(Track.sweeperD, Track.outerSide(Track.sweeperD), 28, "pine", 18, 4.5); // T4 sweeper pine
  var hp5 = Track.posAt(Track.hairpinD);                  // T5 hilltop behind the hairpin
  Track.bigTrees.push({
    x: hp5.x + hp5.nx * hs * 46, y: hp5.y + 5, z: hp5.z + hp5.nz * hs * 46,
    kind: "oak", h: 13, r: 6, bloom: null,
    greens: ["#2E9E4F", "#1F7A38", "#37B24D", "#4CAF50"]
  });
  bigTree(Track.sCurveD, -1, 22, "bloom", 11, 5, "#FF9E4F"); // T6 S-curve, orange blossom

  // Small background trees / shrubs only — they must never compete with the big six.
  for (var ti = 0; ti < 26; ti++) {
    var td = rnd() * L;
    var tside = rnd() < 0.5 ? 1 : -1;
    var tlat = 22 + rnd() * 34;
    var tp = Track.posAt(td);
    var kind = rnd() < 0.45 ? "pine" : (rnd() < 0.6 ? "shrub" : "oak");
    Track.smallTrees.push({
      x: tp.x + tp.nx * tside * tlat, y: tp.y, z: tp.z + tp.nz * tside * tlat,
      kind: kind, h: 3 + rnd() * 3, r: 1.6 + rnd() * 1.6,
      greens: ["#2E9E4F", "#37B24D", "#1F7A38", "#4CAF50"]
    });
  }

  // ---- flag poles lining the track ----------------------------------------
  var flagCols = Track.FLAG_COLORS;
  for (var fd2 = 2; fd2 <= 100; fd2 += 12) {
    for (var fside = -1; fside <= 1; fside += 2) {
      var fp = Track.posAt(fd2);
      Track.flagPoles.push({
        x: fp.x + fp.nx * fside * 8.5, y: fp.y, z: fp.z + fp.nz * fside * 8.5,
        color: flagCols[(fd2 / 12 + (fside + 1) / 2) % flagCols.length]
      });
    }
  }
  for (var fd3 = -30; fd3 <= 30; fd3 += 10) {
    var fp3 = Track.posAt(Track.hairpinD + fd3);
    Track.flagPoles.push({
      x: fp3.x + fp3.nx * hs * 9, y: fp3.y, z: fp3.z + fp3.nz * hs * 9,
      color: flagCols[Math.abs(fd3 / 10) % flagCols.length]
    });
  }

  // ---- bunting / umbul-umbul strings across the track ----------------------
  var buntDs = [40, 70, 100, Track.hairpinD + 30, Track.sweeperD - 10];
  for (var bi = 0; bi < buntDs.length; bi++) {
    var bp = Track.posAt(buntDs[bi]);
    Track.bunting.push({
      x: bp.x + bp.nx * -8.5, y: bp.y, z: bp.z + bp.nz * -8.5,
      x2: bp.x + bp.nx * 8.5, y2: bp.y, z2: bp.z + bp.nz * 8.5
    });
  }

  // ---- balloon clusters near the stands + start, and high in the sky -------
  function balloonCluster(d, side, lat, baseH) {
    var p = Track.posAt(d);
    Track.balloons.push({
      x: p.x + p.nx * side * lat, y: p.y + baseH, z: p.z + p.nz * side * lat,
      colors: [pick(rnd, Track.FLAG_COLORS), pick(rnd, Track.FLAG_COLORS),
               pick(rnd, Track.FLAG_COLORS), pick(rnd, Track.FLAG_COLORS)]
    });
  }
  balloonCluster(14, 1, 12, 7);
  balloonCluster(14, -1, 12, 8);
  balloonCluster(2, 1, 11, 9);
  balloonCluster(Track.hairpinD - 20, hs, 14, 7);
  Track.balloons.push({ x: -60, y: 52, z: 60, colors: ["#FF5A8A", "#FFC800", "#1E5BFF"] });
  Track.balloons.push({ x: 160, y: 58, z: 150, colors: ["#00A651", "#FF7AB8", "#FFC800"] });

  // ---- sponsor-style billboards (invented names only) -----------------------
  var boards = [
    { d: 38, side: 1, text: "SUNNY", bg: "#FF5A5A" },
    { d: 120, side: -1, text: "FESTIVAL GP", bg: "#2E7DE8" },
    { d: 265, side: 1, text: "RACE DAY", bg: "#FFC800" },
    { d: 430, side: -1, text: "SUNNY DAY GP", bg: "#00A651" },
    { d: 580, side: 1, text: "FESTIVAL GP", bg: "#FF7AB8" }
  ];
  for (var bdi = 0; bdi < boards.length; bdi++) {
    var bd = boards[bdi];
    var bpos = Track.posAt(bd.d % L);
    Track.billboards.push({
      x: bpos.x + bpos.nx * bd.side * 11.5, y: bpos.y, z: bpos.z + bpos.nz * bd.side * 11.5,
      yaw: Math.atan2(bpos.tx, bpos.tz), text: bd.text, bg: bd.bg
    });
  }

  // ---- striped tents near the stands ---------------------------------------
  var tents = [
    { d: 30, side: -1, c1: "#E10600", c2: "#FFFFFF" },
    { d: 58, side: 1, c1: "#2E7DE8", c2: "#FFC800" },
    { d: Track.hairpinD + 15, side: hs, c1: "#00A651", c2: "#FFFFFF" }
  ];
  for (var tei = 0; tei < tents.length; tei++) {
    var te = tents[tei];
    var tpos = Track.posAt(te.d % L);
    Track.tents.push({
      x: tpos.x + tpos.nx * te.side * 17.5, y: tpos.y, z: tpos.z + tpos.nz * te.side * 17.5,
      yaw: Math.atan2(tpos.tx, tpos.tz), c1: te.c1, c2: te.c2
    });
  }

  // ---- pastel buildings ------------------------------------------------------
  var blds = [
    { d: 150, side: -1, lat: 38, color: "#FFD9E8" },
    { d: 380, side: 1, lat: 42, color: "#D9ECFF" },
    { d: 520, side: -1, lat: 34, color: "#FFF3B0" }
  ];
  for (var bli = 0; bli < blds.length; bli++) {
    var bl = blds[bli];
    var blp = Track.posAt(bl.d % L);
    Track.buildings.push({
      x: blp.x + blp.nx * bl.side * bl.lat, y: blp.y, z: blp.z + blp.nz * bl.side * bl.lat,
      yaw: Math.atan2(blp.tx, blp.tz), w: 18, h: 10, d: 12, color: bl.color
    });
  }

  // ---- parked colourful cars near the stands ---------------------------------
  var parked = [
    { d: 26, side: -1, color: "#FFC800" },
    { d: 34, side: 1, color: "#1E5BFF" },
    { d: 64, side: -1, color: "#E10600" },
    { d: Track.hairpinD + 8, side: hs, color: "#00A651" }
  ];
  for (var pci = 0; pci < parked.length; pci++) {
    var pc = parked[pci];
    var pcp = Track.posAt(pc.d % L);
    Track.parkedCars.push({
      x: pcp.x + pcp.nx * pc.side * 15.5, y: pcp.y, z: pcp.z + pcp.nz * pc.side * 15.5,
      yaw: Math.atan2(pcp.tx, pcp.tz), color: pc.color
    });
  }

  // ---- marshals with flags at the corners -------------------------------------
  var marsh = [
    { d: Track.hairpinD - 6, side: hs, flag: "#FFC800" },
    { d: Track.sweeperD, side: Track.outerSide(Track.sweeperD), flag: "#1E5BFF" },
    { d: Track.sCurveD, side: -1, flag: "#E10600" }
  ];
  for (var mi = 0; mi < marsh.length; mi++) {
    var mp = Track.posAt(marsh[mi].d);
    Track.marshals.push({
      x: mp.x + mp.nx * marsh[mi].side * 8.2, y: mp.y, z: mp.z + mp.nz * marsh[mi].side * 8.2,
      flagColor: marsh[mi].flag
    });
  }
};

Track.build();
