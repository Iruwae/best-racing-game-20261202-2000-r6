// math3d.js — tiny vector + camera helpers for the Sunny Day GP software renderer.
// Plain arithmetic on small {x,y,z} objects. No libraries, no network.
"use strict";

var M3 = {};

M3.clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
M3.lerp = function (a, b, t) { return a + (b - a) * t; };

// Seeded random (mulberry32): every decorative choice stays identical on each load.
M3.rng = function (seed) {
  var s = seed >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    var t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

M3.v = function (x, y, z) { return { x: x, y: y, z: z }; };
M3.add = function (a, b) { return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z }; };
M3.sub = function (a, b) { return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }; };
M3.scale = function (a, s) { return { x: a.x * s, y: a.y * s, z: a.z * s }; };
M3.dot = function (a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; };
M3.cross = function (a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x
  };
};
M3.len = function (a) { return Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z); };
M3.norm = function (a) {
  var l = M3.len(a) || 1;
  return { x: a.x / l, y: a.y / l, z: a.z / l };
};

// Sunlight comes from high front-left, so faces turned toward it read brighter.
M3.SUN = M3.norm(M3.v(-0.55, 0.78, 0.38));

var _shadeCache = {};
M3.shade = function (hex, f) {
  var key = hex + "|" + f.toFixed(3);
  var hit = _shadeCache[key];
  if (hit) return hit;
  var r = parseInt(hex.slice(1, 3), 16);
  var g = parseInt(hex.slice(3, 5), 16);
  var b = parseInt(hex.slice(5, 7), 16);
  var out = "rgb(" +
    Math.min(255, Math.round(r * f)) + "," +
    Math.min(255, Math.round(g * f)) + "," +
    Math.min(255, Math.round(b * f)) + ")";
  _shadeCache[key] = out;
  return out;
};

// Daylight shading for one face: 0.55 ambient + 0.45 sun, from the face normal.
M3.faceShade = function (nx, ny, nz, hex) {
  var d = nx * M3.SUN.x + ny * M3.SUN.y + nz * M3.SUN.z;
  if (d < 0) d = 0;
  return M3.shade(hex, 0.55 + 0.45 * d);
};

// --- camera -----------------------------------------------------------------
M3.cam = {
  px: 0, py: 0, pz: 0,
  fx: 0, fy: 0, fz: 1,
  rx: 1, ry: 0, rz: 0,
  ux: 0, uy: 1, uz: 0,
  focal: 600, w: 1280, h: 720
};

// Place the camera at (px,py,pz) looking at (lx,ly,lz). fovDeg ~ 70.
M3.setCamera = function (px, py, pz, lx, ly, lz, fovDeg, w, h) {
  var c = M3.cam;
  c.px = px; c.py = py; c.pz = pz; c.w = w; c.h = h;
  var f = M3.norm(M3.v(lx - px, ly - py, lz - pz));
  c.fx = f.x; c.fy = f.y; c.fz = f.z;
  var r = M3.norm(M3.cross(f, M3.v(0, 1, 0)));
  c.rx = r.x; c.ry = r.y; c.rz = r.z;
  var u = M3.cross(r, f);
  c.ux = u.x; c.uy = u.y; c.uz = u.z;
  c.focal = (h / 2) / Math.tan((fovDeg * Math.PI / 180) / 2);
};

// World point -> screen point, or null when behind the camera.
M3.proj = function (x, y, z) {
  var c = M3.cam;
  var dx = x - c.px, dy = y - c.py, dz = z - c.pz;
  var cz = dx * c.fx + dy * c.fy + dz * c.fz;
  if (cz < 0.6) return null;
  var cx = dx * c.rx + dy * c.ry + dz * c.rz;
  var cy = dx * c.ux + dy * c.uy + dz * c.uz;
  return {
    x: c.w / 2 + (cx * c.focal) / cz,
    y: c.h / 2 - (cy * c.focal) / cz,
    d: cz
  };
};

// Camera-space depth of a world point (for painter's sorting).
M3.depthOf = function (x, y, z) {
  var c = M3.cam;
  return (x - c.px) * c.fx + (y - c.py) * c.fy + (z - c.pz) * c.fz;
};

// Project a whole polygon with proper near-plane clipping (Sutherland–Hodgman
// against cz >= 0.6 in camera space), so quads that run under the camera — the
// grass beside the car, a curb, a gantry post — still fill their screen area
// instead of vanishing and leaving a sky-coloured hole. Returns null only
// when the polygon is entirely behind the camera.
M3.projectPoly = function (worldPts) {
  var c = M3.cam;
  var cs = [];
  for (var i = 0; i < worldPts.length; i++) {
    var q = worldPts[i];
    var dx = q[0] - c.px, dy = q[1] - c.py, dz = q[2] - c.pz;
    cs.push({
      x: dx * c.rx + dy * c.ry + dz * c.rz,
      y: dx * c.ux + dy * c.uy + dz * c.uz,
      z: dx * c.fx + dy * c.fy + dz * c.fz
    });
  }
  var NEAR = 0.6;
  var clipped = [];
  for (var j = 0; j < cs.length; j++) {
    var cur = cs[j], nxt = cs[(j + 1) % cs.length];
    var curIn = cur.z >= NEAR, nxtIn = nxt.z >= NEAR;
    if (nxtIn) {
      if (!curIn) {
        var t = (NEAR - cur.z) / (nxt.z - cur.z);
        clipped.push({ x: cur.x + (nxt.x - cur.x) * t, y: cur.y + (nxt.y - cur.y) * t, z: NEAR });
      }
      clipped.push(nxt);
    } else if (curIn) {
      var t2 = (NEAR - cur.z) / (nxt.z - cur.z);
      clipped.push({ x: cur.x + (nxt.x - cur.x) * t2, y: cur.y + (nxt.y - cur.y) * t2, z: NEAR });
    }
  }
  if (clipped.length < 3) return null;
  var pts = [], dSum = 0;
  for (var k = 0; k < clipped.length; k++) {
    var v = clipped[k];
    pts.push([c.w / 2 + (v.x * c.focal) / v.z, c.h / 2 - (v.y * c.focal) / v.z]);
    dSum += v.z;
  }
  return { pts: pts, d: dSum / clipped.length };
};
M3.rotXZ = function (nx, nz, yaw) {
  var c = Math.cos(yaw), s = Math.sin(yaw);
  return { x: nx * c - nz * s, z: nx * s + nz * c };
};
