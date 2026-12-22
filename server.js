const http = require("http");
const fs = require("fs");
const path = require("path");
const WebSocket = require("ws");

const PORT = Number(process.env.PORT || 3000);
const ROOT = path.join(__dirname, "public");
const players = new Map();
const MAPS = new Set(["urban", "desert", "hangar"]);
let arenaMap = "urban";
const SPAWNS = [[-20.5,-20.5],[20.5,-20.5],[-20.5,20.5],[20.5,20.5]];
let spawnCursor = Math.floor(Math.random()*SPAWNS.length);
function nextSpawn(){ const point=SPAWNS[spawnCursor % SPAWNS.length]; spawnCursor++; return {x:point[0],z:point[1]}; }
const WEAPONS = {
  pistol:  { damage: 2, range: 24, cone: 0.085, cooldown: 330 },
  rifle:   { damage: 7, range: 38, cone: 0.060, cooldown: 115 },
  shotgun: { damage: 15, range: 13, cone: 0.32, cooldown: 720 },
  awp:     { damage: 100, range: 70, cone: 0.014, cooldown: 1250 }
};

const server = http.createServer((req, res) => {
  let pathname = decodeURIComponent((req.url || "/").split("?")[0]);
  if (pathname === "/") pathname = "/index.html";
  if (pathname === "/healthz") { res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }); return res.end("ok"); }
  const file = path.normalize(path.join(ROOT, pathname));
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end("Forbidden"); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end("Not found"); }
    const ext = path.extname(file);
    const types = { ".html":"text/html; charset=utf-8", ".js":"text/javascript; charset=utf-8", ".css":"text/css; charset=utf-8" };
    res.writeHead(200, { "Content-Type": types[ext] || "application/octet-stream" });
    res.end(data);
  });
});

const wss = new WebSocket.Server({ server, perMessageDeflate: false });
// Keep WebSocket sessions alive on hosted platforms and remove dead connections.
function heartbeat() { this.isAlive = true; }
wss.on("connection", ws => { ws.isAlive = true; ws.on("pong", heartbeat); });
const heartbeatTimer = setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.isAlive === false) { ws.terminate(); continue; }
    ws.isAlive = false;
    ws.ping();
  }
}, 25000);
wss.on("close", () => clearInterval(heartbeatTimer));
function send(ws, data) { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data)); }
function broadcast(data, except) {
  for (const p of players.values()) if (p.ws !== except) send(p.ws, data);
}
function snapshot() {
  return [...players.values()].map(({id, name, x, z, rot, hp, score}) => ({id, name, x, z, rot, hp, score}));
}

wss.on("connection", ws => {
  const id = Math.random().toString(36).slice(2, 10);
  const spawn = nextSpawn();
  const player = { id, ws, name: "Player", x: spawn.x, z: spawn.z, rot: 0, hp: 100, score: 0, lastShot: 0 };
  players.set(id, player);
  send(ws, { type:"welcome", id, map:arenaMap, x:player.x, z:player.z, players:snapshot() });
  broadcast({ type:"join", player:{id, name:player.name, x:player.x, z:player.z, rot:0, hp:100, score:0} }, ws);

  ws.on("message", raw => {
    let msg; try { msg = JSON.parse(raw.toString()); } catch { return; }
    if (msg.type === "hello") {
      player.name = String(msg.name || "Player").replace(/[<>]/g,"").slice(0,16) || "Player";
      if (MAPS.has(msg.map) && msg.map !== arenaMap) {
        arenaMap = msg.map;
        broadcast({ type:"map", map:arenaMap });
      }
      broadcast({type:"update", player:{id, name:player.name, x:player.x, z:player.z, rot:player.rot, hp:player.hp, score:player.score}});
    }
    if (msg.type === "move") {
      const x = Number(msg.x), z = Number(msg.z), rot = Number(msg.rot);
      if ([x,z,rot].every(Number.isFinite) && Math.abs(x)<22.35 && Math.abs(z)<22.35) {
        player.x=x; player.z=z; player.rot=rot;
        broadcast({type:"update", player:{id, name:player.name, x, z, rot, hp:player.hp, score:player.score}}, ws);
      }
    }
    if (msg.type === "shoot") {
      const weapon = WEAPONS[msg.weapon] || WEAPONS.pistol;
      const now = Date.now();
      if (now-player.lastShot < weapon.cooldown) return;
      player.lastShot = now;
      const dir = Number(msg.rot);
      if (!Number.isFinite(dir)) return;
      broadcast({ type:"shot", shooter:id, x:player.x, z:player.z, rot:dir, weapon:msg.weapon });
      let target = null, best = Infinity;
      for (const other of players.values()) {
        if (other.id === id || other.hp <= 0) continue;
        const dx=other.x-player.x, dz=other.z-player.z, dist=Math.hypot(dx,dz);
        if (dist>weapon.range || dist<0.01 || dist>=best) continue;
        const angle=Math.atan2(dx,dz);
        const delta=Math.atan2(Math.sin(angle-dir),Math.cos(angle-dir));
        if (Math.abs(delta)<weapon.cone) { target=other; best=dist; }
      }
      if (target) {
        target.hp=Math.max(0,target.hp-weapon.damage);
        if (target.hp===0) {
          player.score++;
          target.hp=100; Object.assign(target,nextSpawn());
        }
        broadcast({type:"hit", shooter:id, target:target.id, hp:target.hp, score:player.score, weapon:msg.weapon});
        broadcast({type:"update", player:{id:target.id,name:target.name,x:target.x,z:target.z,rot:target.rot,hp:target.hp,score:target.score}});
        send(ws,{type:"update",player:{id,name:player.name,x:player.x,z:player.z,rot:player.rot,hp:player.hp,score:player.score}});
      }
    }

  });
  ws.on("close", () => { players.delete(id); broadcast({type:"leave",id}); });
});

server.listen(PORT, "0.0.0.0", () => console.log(`Yandex Strike server: http://localhost:${PORT}`));
