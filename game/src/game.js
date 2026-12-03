// game.js — Sunny Day GP: loop, arcade physics, chase camera, HUD, minimap.
// 3 laps, 4 cars, 3-2-1-GO auto-start. Keyboard (arrows / WASD) + touch buttons.
// If the URL carries ?shot=<name>, shots.js freezes one frame instead of racing.
"use strict";

var Game = {};
Game.canvas = null;
Game.mapCanvas = null;
Game.player = null;
Game.rivals = [];
Game.keys = {};
Game.mode = "countdown";   // countdown | racing | finished
Game.countdownT = 3.2;
Game.raceTime = 0;
Game.fuel = 100;
Game.ers = 54;
Game.finishedAt = 0;
Game.frozen = false;

Game.TOP_SPEED = 88.9;     // ~320 km/h in m/s
Game.ACCEL = 26;
Game.BRAKE = 42;

function $(id) { return document.getElementById(id); }

function fmtTime(t) {
  var m = Math.floor(t / 60);
  var s = Math.floor(t % 60);
  var ms = Math.floor((t - Math.floor(t)) * 1000);
  return (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s + "." + ("00" + ms).slice(-3);
}

Game.gearFor = function (kmh) {
  var bands = [0, 45, 85, 125, 170, 220, 268, 308];
  for (var g = 8; g >= 1; g--) if (kmh >= bands[g - 1]) return g;
  return 1;
};

Game.init = function () {
  Game.canvas = $("cv");
  Game.mapCanvas = $("minimap");
  Render.init(Game.canvas);
  Game.player = {
    dist: -14, lat: 0, speed: 0, lap: 1,
    livery: Car.LIVERIES.player,
    model: Car.build(Car.LIVERIES.player),
    finished: false
  };
  Game.rivals = Rivals.make();
  // Grid: rivals start a little ahead of the player.
  Game.rivals[0].dist = -4; Game.rivals[0].lat = -2.2;
  Game.rivals[1].dist = -4; Game.rivals[1].lat = 2.2;
  Game.rivals[2].dist = -12; Game.rivals[2].lat = 0.5;

  window.addEventListener("keydown", function (e) {
    Game.keys[e.key.toLowerCase()] = true;
    if (e.key === "r" || e.key === "R") Game.restart();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].indexOf(e.key.toLowerCase()) >= 0) e.preventDefault();
  });
  window.addEventListener("keyup", function (e) { Game.keys[e.key.toLowerCase()] = false; });

  var touch = { left: false, right: false, gas: false, brake: false };
  Game.touch = touch;
  var bind = function (id, name) {
    var el = $(id);
    if (!el) return;
    var on = function (e) { e.preventDefault(); touch[name] = true; };
    var off = function (e) { e.preventDefault(); touch[name] = false; };
    el.addEventListener("pointerdown", on);
    el.addEventListener("pointerup", off);
    el.addEventListener("pointerleave", off);
  };
  bind("t-left", "left"); bind("t-right", "right");
  bind("t-gas", "gas"); bind("t-brake", "brake");

  var again = $("again");
  if (again) again.addEventListener("click", function () { Game.restart(); });
};

Game.restart = function () {
  Game.player.dist = -14; Game.player.lat = 0; Game.player.speed = 0; Game.player.lap = 1;
  Game.player.finished = false;
  Game.rivals = Rivals.make();
  Game.rivals[0].dist = -4; Game.rivals[1].dist = -4; Game.rivals[2].dist = -12;
  Game.mode = "countdown";
  Game.countdownT = 3.2;
  Game.raceTime = 0;
  Game.fuel = 100;
  Game.frozen = false;
  var ov = $("finish-overlay");
  if (ov) ov.style.display = "none";
};

Game.carsForRender = function () {
  var list = [{
    dist: Game.player.dist, lat: Game.player.lat,
    model: Game.player.model, livery: Game.player.livery
  }];
  for (var i = 0; i < Game.rivals.length; i++) {
    list.push({
      dist: Game.rivals[i].dist, lat: Game.rivals[i].lat,
      model: Game.rivals[i].model, livery: Game.rivals[i].livery
    });
  }
  return list;
};

Game.update = function (dt) {
  var p = Game.player;
  if (Game.mode === "countdown") {
    Game.countdownT -= dt;
    var n = Math.ceil(Game.countdownT);
    var cd = $("countdown");
    if (cd) cd.textContent = Game.countdownT > 0.2 ? String(Math.max(1, n)) : "GO!";
    if (Game.countdownT <= 0) {
      Game.mode = "racing";
      if (cd) cd.textContent = "";
    }
    return;
  }
  if (Game.mode !== "racing") return;

  Game.raceTime += dt;
  var up = Game.keys["arrowup"] || Game.keys["w"] || Game.touch.gas;
  var down = Game.keys["arrowdown"] || Game.keys["s"] || Game.touch.brake;
  var left = Game.keys["arrowleft"] || Game.keys["a"] || Game.touch.left;
  var right = Game.keys["arrowright"] || Game.keys["d"] || Game.touch.right;

  if (up) p.speed += Game.ACCEL * dt;
  if (down) p.speed -= Game.BRAKE * dt;
  // Drag + rolling resistance; off-track grass drags much harder.
  var offTrack = Math.abs(p.lat) > Track.HALF_W;
  p.speed -= p.speed * (offTrack ? 0.55 : 0.12) * dt;
  if (!up && !down) p.speed -= p.speed * 0.25 * dt;
  var cap = offTrack ? Game.TOP_SPEED * 0.42 : Game.TOP_SPEED;
  if (p.speed > cap) p.speed = cap;
  if (p.speed < 0) p.speed = 0;

  var steer = (left ? -1 : 0) + (right ? 1 : 0);
  var steerRate = 0.055 * Math.min(1, p.speed / 18) * (1 - p.speed / Game.TOP_SPEED * 0.35);
  p.lat += steer * steerRate * p.speed * dt * 3.2;
  p.lat = M3.clamp(p.lat, -14, 14);
  p.dist += p.speed * dt;
  if (p.dist >= Track.length) {
    p.dist -= Track.length;
    p.lap++;
    if (p.lap > 3) {
      p.lap = 3;
      p.finished = true;
      Game.mode = "finished";
      Game.finishedAt = Game.raceTime;
      var pos = Rivals.playerPosition(Game.rivals, p);
      var ov = $("finish-overlay");
      if (ov) {
        ov.style.display = "flex";
        var ft = $("finish-text");
        if (ft) ft.textContent = "FINISH!  P" + pos + "  —  " + fmtTime(Game.finishedAt);
      }
    }
  }

  // Simple rival collision: push the player sideways and scrub a little speed.
  for (var i = 0; i < Game.rivals.length; i++) {
    var r = Game.rivals[i];
    if (r.lap !== p.lap) continue;
    if (Math.abs(r.dist - p.dist) < 5 && Math.abs(r.lat - p.lat) < 1.8) {
      p.lat += (p.lat >= r.lat ? 1 : -1) * 3.5 * dt;
      p.speed *= (1 - 0.4 * dt);
    }
  }

  Rivals.update(Game.rivals, dt, p);
  Game.fuel = Math.max(0, 100 - (p.lap - 1) * 8 - (p.dist / Track.length) * 8);
  Game.ers = 54 + Math.round(Math.sin(Game.raceTime * 0.7) * 6);
};

Game.hud = function () {
  var p = Game.player;
  var kmh = Math.round(p.speed * 3.6);
  var set = function (id, txt) { var el = $(id); if (el) el.textContent = txt; };
  set("hud-lap", "LAP " + p.lap + "/3");
  set("hud-time", fmtTime(Game.raceTime));
  var pos = Rivals.playerPosition(Game.rivals, p);
  var posEl = $("hud-pos");
  if (posEl) {
    posEl.textContent = "POS " + pos + "/4";
    posEl.style.color = pos <= 2 ? "#7CFC9A" : "#FFD23F";
  }
  var prog = (p.lap - 1) + p.dist / Track.length;
  var sector = prog < 1 ? 1 : prog < 2 ? 2 : 3;
  set("hud-sector", "SECTOR " + sector);
  set("hud-speed", String(kmh));
  set("hud-gear", "GEAR " + Game.gearFor(kmh));
  set("hud-fuel", "FUEL " + Math.round(Game.fuel) + "%");
  var fb = $("fuel-fill");
  if (fb) fb.style.width = Math.round(Game.fuel) + "%";
  set("hud-ers", "ERS: " + Game.ers + "%");
  var drs = $("hud-drs");
  var curv = Track.posAt(p.dist).curv;
  if (drs) {
    var ready = p.speed > 55 && curv < 0.05;
    drs.textContent = ready ? "DRS READY" : "DRS";
    drs.style.background = ready ? "#22C55E" : "#475569";
  }
};

Game.drawMinimap = function () {
  var mc = Game.mapCanvas;
  if (!mc) return;
  var mctx = mc.getContext("2d");
  var W2 = mc.width, H2 = mc.height;
  mctx.clearRect(0, 0, W2, H2);
  var minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
  for (var i = 0; i < Track.N; i++) {
    minX = Math.min(minX, Track.S[i].x); maxX = Math.max(maxX, Track.S[i].x);
    minZ = Math.min(minZ, Track.S[i].z); maxZ = Math.max(maxZ, Track.S[i].z);
  }
  var sc = Math.min((W2 - 16) / (maxX - minX), (H2 - 16) / (maxZ - minZ));
  var ox = 8 - minX * sc, oz = 8 - minZ * sc;
  var px = function (x) { return ox + x * sc; };
  var pz = function (z) { return oz + z * sc; };
  mctx.strokeStyle = "#FFFFFF";
  mctx.lineWidth = 2;
  mctx.beginPath();
  for (var j = 0; j <= Track.N; j++) {
    var s = Track.S[j % Track.N];
    if (j === 0) mctx.moveTo(px(s.x), pz(s.z)); else mctx.lineTo(px(s.x), pz(s.z));
  }
  mctx.closePath();
  mctx.stroke();
  var dot = function (dist, lat, color) {
    var q = Track.posAt(dist);
    var x = q.x + q.nx * lat, z = q.z + q.nz * lat;
    mctx.fillStyle = color;
    mctx.beginPath();
    mctx.arc(px(x), pz(z), 3.5, 0, Math.PI * 2);
    mctx.fill();
  };
  dot(Game.player.dist, Game.player.lat, "#E10600");
  var cols = ["#1E5BFF", "#FFC800", "#00A651"];
  for (var k = 0; k < Game.rivals.length; k++) dot(Game.rivals[k].dist, Game.rivals[k].lat, cols[k]);
};

Game.frame = function (now) {
  if (Game.frozen) return;
  var dt = Math.min(0.05, (now - (Game._last || now)) / 1000 || 0.016);
  Game._last = now;
  Game.update(dt);
  var kmh = Game.player.speed * 3.6;
  Render.draw({
    playerDist: Game.player.dist,
    playerLat: Game.player.lat,
    speedKmh: kmh,
    cars: Game.carsForRender(),
    confetti: Game.mode === "countdown" || Game.player.dist < 12,
    fireworks: Game.mode === "finished",
    camBack: 13, camHeight: 4.4, camAhead: 34
  });
  Game.hud();
  Game.drawMinimap();
  requestAnimationFrame(Game.frame);
};

Game.start = function () {
  Game.init();
  var params = new URLSearchParams(window.location.search);
  if (params.get("shot")) return; // shots.js takes over and freezes one frame
  requestAnimationFrame(Game.frame);
};

document.addEventListener("DOMContentLoaded", function () {
  if (typeof Shots === "undefined" || !new URLSearchParams(window.location.search).get("shot")) {
    Game.start();
  }
});
