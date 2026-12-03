// car.js — one detailed open-wheel formula car, built from boxes and prisms.
// Local space: x right, y up, z forward (nose at +z). Faces carry a normal so the
// renderer can shade them with the sun. Wheels are separate dark octagon prisms
// with lighter rims, clearly visible beside the body, never hidden inside it.
"use strict";

var Car = {};

Car.LIVERIES = {
  player: { body: "#E10600", wing: "#E10600", accent: "#FFD23F", num: "16", rim: "#E8ECF2" },
  blue:   { body: "#1E5BFF", wing: "#1E5BFF", accent: "#7FD4FF", num: "23", rim: "#E8ECF2" },
  yellow: { body: "#FFC800", wing: "#FFC800", accent: "#E10600", num: "4",  rim: "#222222" },
  green:  { body: "#00A651", wing: "#00A651", accent: "#FFFFFF", num: "7",  rim: "#E8ECF2" }
};

// Push one quad face (4 corners, counter-clockwise seen from outside) with a normal.
function carQuad(faces, a, b, c, d, nx, ny, nz, color) {
  faces.push({ p: [a, b, c, d], n: [nx, ny, nz], c: color });
}

// Axis-aligned box centred at (cx,cy,cz) with size (sx,sy,sz).
function carBox(faces, cx, cy, cz, sx, sy, sz, color) {
  var x0 = cx - sx / 2, x1 = cx + sx / 2;
  var y0 = cy - sy / 2, y1 = cy + sy / 2;
  var z0 = cz - sz / 2, z1 = cz + sz / 2;
  carQuad(faces, [x0, y1, z1], [x1, y1, z1], [x1, y0, z1], [x0, y0, z1], 0, 0, 1, color);   // front
  carQuad(faces, [x1, y1, z0], [x0, y1, z0], [x0, y0, z0], [x1, y0, z0], 0, 0, -1, color);  // rear
  carQuad(faces, [x0, y1, z0], [x0, y1, z1], [x0, y0, z1], [x0, y0, z0], -1, 0, 0, color);  // left
  carQuad(faces, [x1, y1, z1], [x1, y1, z0], [x1, y0, z0], [x1, y0, z1], 1, 0, 0, color);   // right
  carQuad(faces, [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], 0, 1, 0, color);   // top
  carQuad(faces, [x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0], 0, -1, 0, color);  // bottom
}

// A wheel: octagon prism whose axle runs along x. Dark slick tyre + light rim.
function carWheel(faces, cx, cy, cz, r, w, rimColor) {
  var sides = 8;
  var ring = [];
  for (var i = 0; i < sides; i++) {
    var a = (i / sides) * Math.PI * 2;
    ring.push([Math.sin(a) * r, Math.cos(a) * r]);
  }
  var x0 = cx - w / 2, x1 = cx + w / 2;
  for (var k = 0; k < sides; k++) {
    var p0 = ring[k], p1 = ring[(k + 1) % sides];
    // Tread strip between the two rim planes.
    var ny = (p0[1] + p1[1]) / 2 / r, nz = (p0[0] + p1[0]) / 2 / r;
    var nl = Math.sqrt(ny * ny + nz * nz) || 1;
    carQuad(faces,
      [x0, cy + p0[1], cz + p0[0]], [x1, cy + p0[1], cz + p0[0]],
      [x1, cy + p1[1], cz + p1[0]], [x0, cy + p1[1], cz + p1[0]],
      0, ny / nl, nz / nl, "#141414");
  }
  // Outer + inner rim discs (octagon polys).
  var outer = [], inner = [];
  for (var j = 0; j < sides; j++) {
    outer.push([x1, cy + ring[j][1] * 0.55, cz + ring[j][0] * 0.55]);
    inner.push([x0, cy + ring[j][1] * 0.55, cz + ring[j][0] * 0.55]);
  }
  faces.push({ p: outer, n: [1, 0, 0], c: rimColor });
  faces.push({ p: inner, n: [-1, 0, 0], c: "#3A3F46" });
}

// Build the car model for one livery. Returns {faces, numAnchors}.
Car.build = function (livery) {
  var F = [];
  var body = livery.body, wing = livery.wing, acc = livery.accent;

  carBox(F, 0, 0.14, 0, 2.0, 0.10, 5.0, "#151515");                 // floor
  carBox(F, 0, 0.44, 2.05, 0.52, 0.30, 1.30, body);                 // nose cone
  carBox(F, 0, 0.38, 2.78, 0.26, 0.20, 0.55, body);                 // nose tip
  carBox(F, 0, 0.20, 2.92, 2.0, 0.06, 0.50, wing);                  // front wing plane
  carBox(F, -0.98, 0.34, 2.92, 0.05, 0.32, 0.50, wing);             // front wing endplates
  carBox(F, 0.98, 0.34, 2.92, 0.05, 0.32, 0.50, wing);
  carBox(F, -0.62, 0.52, 0.30, 0.58, 0.52, 2.20, body);             // sidepods
  carBox(F, 0.62, 0.52, 0.30, 0.58, 0.52, 2.20, body);
  carBox(F, 0, 0.60, 0.10, 0.72, 0.34, 1.30, "#101418");            // cockpit opening
  carBox(F, 0, 0.86, 0.15, 0.36, 0.32, 0.36, acc);                  // driver helmet
  carBox(F, 0, 0.86, 0.36, 0.30, 0.10, 0.06, "#0D0D0D");            // visor
  carBox(F, 0, 1.00, 0.72, 0.72, 0.12, 0.28, body);                 // halo front bar
  carBox(F, -0.33, 0.88, 0.12, 0.12, 0.26, 0.95, body);             // halo left leg
  carBox(F, 0.33, 0.88, 0.12, 0.12, 0.26, 0.95, body);              // halo right leg
  carBox(F, 0, 0.98, -0.55, 0.68, 0.12, 0.22, body);                // halo rear bar
  carBox(F, 0, 0.64, -0.90, 0.62, 0.42, 1.60, body);                // engine cover
  carBox(F, 0, 1.02, -0.70, 0.30, 0.30, 0.55, "#101418");           // airbox
  carBox(F, 0, 0.20, -2.50, 1.60, 0.26, 0.42, "#222222");           // diffuser
  carBox(F, 0, 0.96, -2.35, 1.90, 0.08, 0.42, wing);                // rear wing main plane
  carBox(F, 0, 0.78, -2.35, 1.90, 0.06, 0.36, wing);                // rear wing lower plane
  carBox(F, -0.95, 0.90, -2.35, 0.05, 0.46, 0.46, wing);            // rear wing endplates
  carBox(F, 0.95, 0.90, -2.35, 0.05, 0.46, 0.46, wing);
  carBox(F, 0, 1.04, -2.35, 1.70, 0.05, 0.30, acc);                 // DRS flap
  carBox(F, 0, 0.30, -2.05, 0.30, 0.30, 0.30, "#C8102E");           // rain light

  carWheel(F, -0.98, 0.36, 1.95, 0.36, 0.34, livery.rim);           // front wheels
  carWheel(F, 0.98, 0.36, 1.95, 0.36, 0.34, livery.rim);
  carWheel(F, -1.00, 0.38, -1.95, 0.38, 0.40, livery.rim);          // rear wheels
  carWheel(F, 1.00, 0.38, -1.95, 0.38, 0.40, livery.rim);

  return {
    faces: F,
    numAnchors: {
      nose: [0, 0.66, 2.30],
      wing: [0, 1.02, -2.58]
    }
  };
};

// Transform a built car into world space at (px,py,pz) with heading yaw.
// Returns shaded faces: {p: [[x,y,z]...], c: "rgb(...)"}.
Car.worldFaces = function (model, yaw, px, py, pz) {
  var c = Math.cos(yaw), s = Math.sin(yaw);
  var out = [];
  for (var i = 0; i < model.faces.length; i++) {
    var f = model.faces[i];
    var pts = [];
    for (var k = 0; k < f.p.length; k++) {
      var q = f.p[k];
      pts.push([
        px + q[0] * c + q[2] * s,
        py + q[1],
        pz - q[0] * s + q[2] * c
      ]);
    }
    // Rotate the normal the same way (yaw around y).
    var nx = f.n[0] * c + f.n[2] * s;
    var nz = -f.n[0] * s + f.n[2] * c;
    out.push({ p: pts, c: M3.faceShade(nx, f.n[1], nz, f.c) });
  }
  return out;
};

// Transform one local anchor point into world space.
Car.anchorWorld = function (a, yaw, px, py, pz) {
  var c = Math.cos(yaw), s = Math.sin(yaw);
  return {
    x: px + a[0] * c + a[2] * s,
    y: py + a[1],
    z: pz - a[0] * s + a[2] * c
  };
};
