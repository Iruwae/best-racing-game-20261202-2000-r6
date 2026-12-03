// rivals.js — AI opponents for Sunny Day GP.
// Each rival has a base pace relative to the player, slows for corners, and
// rubber-bands: ~4% faster when more than 3 s behind, ~4% slower when more
// than 3 s ahead. Lap + position come from total progress along the circuit.
"use strict";

var Rivals = {};

Rivals.DEFS = [
  { key: "blue",   pace: 1.00, startLat: -2.2 },
  { key: "yellow", pace: 0.97, startLat: 2.2 },
  { key: "green",  pace: 1.02, startLat: -0.5 }
];

Rivals.make = function () {
  var list = [];
  for (var i = 0; i < Rivals.DEFS.length; i++) {
    var d = Rivals.DEFS[i];
    list.push({
      key: d.key,
      livery: Car.LIVERIES[d.key],
      model: Car.build(Car.LIVERIES[d.key]),
      pace: d.pace,
      dist: -8 - i * 7,
      lat: d.startLat,
      speed: 0,
      lap: 1,
      finished: false
    });
  }
  return list;
};

// Corner speed limit from the curvature a short way ahead of distance d.
Rivals.cornerLimit = function (d) {
  var ahead = Track.posAt(d + 26);
  var curv = ahead.curv;
  // Tight corner (curv ~0.5+) -> ~70 km/h; gentle bend -> near top speed.
  var v = 88 * (1 - curv * 1.9);
  if (v < 19) v = 19;
  if (v > 88) v = 88;
  return v;
};

Rivals.update = function (list, dt, player) {
  for (var i = 0; i < list.length; i++) {
    var r = list[i];
    if (r.finished) continue;
    var limit = Rivals.cornerLimit(r.dist) * r.pace;
    // Rubber-band against the player, measured as a time gap.
    var gap = (player.dist + (player.lap - 1) * Track.length) -
              (r.dist + (r.lap - 1) * Track.length);
    var gapSeconds = gap / Math.max(12, player.speed);
    if (gapSeconds > 3) limit *= 1.04;       // rival far behind: catch up
    else if (gapSeconds < -3) limit *= 0.96; // rival far ahead: ease off
    var accel = (limit > r.speed) ? 24 : 34;
    if (r.speed < limit) r.speed = Math.min(limit, r.speed + accel * dt);
    else r.speed = Math.max(limit, r.speed - accel * dt);
    // Gentle weave toward the racing line, plus avoidance of the player.
    var targetLat = Math.sin((r.dist * 0.021) + i * 2.1) * 2.0;
    var pDist = r.dist - player.dist;
    var pLat = r.lat - player.lat;
    if (Math.abs(pDist) < 7 && Math.abs(pLat) < 1.9 && player.lap === r.lap) {
      targetLat = player.lat + (pLat >= 0 ? 2.4 : -2.4);
    }
    r.lat += M3.clamp(targetLat - r.lat, -1, 1) * Math.min(1, dt * 1.6);
    r.lat = M3.clamp(r.lat, -4.4, 4.4);
    r.dist += r.speed * dt;
    if (r.dist >= Track.length) { r.dist -= Track.length; r.lap++; }
    if (r.lap > 3) { r.lap = 3; r.finished = true; }
  }
};

// Total race progress (metres) for ranking.
Rivals.progress = function (r) {
  return (r.lap - 1) * Track.length + r.dist;
};

// 1-based position of the player among player + rivals.
Rivals.playerPosition = function (list, player) {
  var prog = (player.lap - 1) * Track.length + player.dist;
  var pos = 1;
  for (var i = 0; i < list.length; i++) {
    if (Rivals.progress(list[i]) > prog) pos++;
  }
  return pos;
};
