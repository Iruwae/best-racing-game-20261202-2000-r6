// shots.js — deterministic frozen frames for the four screenshots.
// Selected by URL query ?shot=<name>. Each preset pins the exact race state
// (lap, time, position, sector, speed, gear, car order) and the festive extras
// for that frame, renders once, and freezes — no animation loop runs.
"use strict";

var Shots = {};

Shots.PRESETS = {
  play: {
    lap: 2, time: 83.456, pos: 2, sector: 2, kmh: 287, gear: 7,
    playerDist: 26, playerLat: 0.4,
    rivals: [
      { key: "blue", dist: 12, lat: -2.6 },
      { key: "yellow", dist: 9, lat: 2.6 },
      { key: "green", dist: -12, lat: 0.2 }
    ],
    confetti: false, fireworks: false, countdown: "",
    camBack: 12, camHeight: 4.0, camAhead: 34
  },
  start: {
    lap: 1, time: 0, pos: 3, sector: 1, kmh: 0, gear: 1,
    playerDist: -2, playerLat: 0,
    rivals: [
      { key: "yellow", dist: 10, lat: 2.4 },
      { key: "blue", dist: 10, lat: -2.4 },
      { key: "green", dist: -6, lat: -0.6 }
    ],
    confetti: true, fireworks: false, countdown: "3",
    camBack: 14, camHeight: 3.4, camAhead: 30
  },
  hairpin: {
    lap: 2, time: 61.200, pos: 2, sector: 3, kmh: 118, gear: 3,
    playerDist: null, playerLat: -0.5,
    rivals: [
      { key: "blue", dist: 14, lat: -2.2 },
      { key: "yellow", dist: 22, lat: 2.4 },
      { key: "green", dist: -30, lat: -0.4 }
    ],
    confetti: false, fireworks: false, countdown: "",
    camBack: 20, camHeight: 5.0, camAhead: 30
  },
  finish: {
    lap: 3, time: 161.900, pos: 1, sector: 3, kmh: 312, gear: 8,
    playerDist: 0, playerLat: 0.3,
    rivals: [
      { key: "blue", dist: -14, lat: -2.4 },
      { key: "yellow", dist: -20, lat: 2.4 },
      { key: "green", dist: -26, lat: 0 }
    ],
    confetti: true, fireworks: true, countdown: "",
    camBack: 13, camHeight: 4.4, camAhead: 34
  }
};

function fmtShot(t) {
  var m = Math.floor(t / 60);
  var s = Math.floor(t % 60);
  var ms = Math.floor((t - Math.floor(t)) * 1000);
  return (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s + "." + ("00" + ms).slice(-3);
}

Shots.apply = function (name) {
  var pr = Shots.PRESETS[name];
  if (!pr) return false;
  Game.init();
  Game.frozen = true;
  var p = Game.player;
  var pDist = pr.playerDist;
  if (pDist === null) pDist = Track.hairpinD;
  p.dist = pDist;
  p.lat = pr.playerLat;
  p.speed = pr.kmh / 3.6;
  p.lap = pr.lap;
  Game.raceTime = pr.time;
  Game.fuel = 78;
  Game.ers = 54;
  Game.mode = "racing";
  // Place the rivals relative to the player (offsets are metres ahead/behind).
  var base = pDist;
  for (var i = 0; i < Game.rivals.length; i++) {
    var rv = pr.rivals[i];
    var r = null;
    for (var j = 0; j < Game.rivals.length; j++) {
      if (Game.rivals[j].key === rv.key) r = Game.rivals[j];
    }
    if (!r) continue;
    r.dist = base + rv.dist;
    r.lat = rv.lat;
    r.speed = p.speed;
    r.lap = pr.lap;
  }
  // Rival distances are relative offsets; normalise into [0, length).
  for (var k = 0; k < Game.rivals.length; k++) {
    var rk = Game.rivals[k];
    rk.dist = ((rk.dist % Track.length) + Track.length) % Track.length;
  }
  p.dist = ((p.dist % Track.length) + Track.length) % Track.length;

  Render.draw({
    playerDist: p.dist,
    playerLat: p.lat,
    speedKmh: pr.kmh,
    cars: Game.carsForRender(),
    confetti: pr.confetti,
    fireworks: pr.fireworks,
    camBack: pr.camBack, camHeight: pr.camHeight, camAhead: pr.camAhead
  });

  // HUD: exact frozen values from the preset.
  var set = function (id, txt) { var el = document.getElementById(id); if (el) el.textContent = txt; };
  set("hud-lap", "LAP " + pr.lap + "/3");
  set("hud-time", fmtShot(pr.time));
  var posEl = document.getElementById("hud-pos");
  if (posEl) {
    posEl.textContent = "POS " + pr.pos + "/4";
    posEl.style.color = pr.pos <= 2 ? "#7CFC9A" : "#FFD23F";
  }
  set("hud-sector", "SECTOR " + pr.sector);
  set("hud-speed", String(pr.kmh));
  set("hud-gear", "GEAR " + pr.gear);
  set("hud-fuel", "FUEL 78%");
  var fb = document.getElementById("fuel-fill");
  if (fb) fb.style.width = "78%";
  set("hud-ers", "ERS: 54%");
  var drs = document.getElementById("hud-drs");
  if (drs) {
    var ready = name === "play" || name === "finish";
    drs.textContent = ready ? "DRS READY" : "DRS";
    drs.style.background = ready ? "#22C55E" : "#475569";
  }
  var cd = document.getElementById("countdown");
  if (cd) cd.textContent = pr.countdown || "";
  Game.drawMinimap();
  document.title = "Sunny Day GP — " + name;
  return true;
};

document.addEventListener("DOMContentLoaded", function () {
  var name = new URLSearchParams(window.location.search).get("shot");
  if (name) Shots.apply(name);
});
