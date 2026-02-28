// GOBLIN Multiplayer Server
// Handles: player sync, chat, room management
const WebSocket = require('ws');
const http = require('http');

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('GOBLIN Server 👺 Online');
});

const wss = new WebSocket.Server({ server });

const PLAYER_COLORS = [
  '#ff6b6b','#ffd93d','#6bcb77','#4d96ff',
  '#ff9a3c','#c77dff','#48cae4','#f72585'
];

let nextId = 1;
const players = new Map(); // id → { id, name, color, ws, x, y, z }

function send(ws, data) {
  if (ws.readyState === WebSocket.OPEN)
    ws.send(JSON.stringify(data));
}

function broadcast(data, excludeId = null) {
  players.forEach((p, id) => {
    if (id !== excludeId) send(p.ws, data);
  });
}

wss.on('connection', (ws, req) => {
  const id = nextId++;
  const color = PLAYER_COLORS[(id - 1) % PLAYER_COLORS.length];
  const player = { id, color, name: `Player${id}`, ws, x: 0, y: 0.5, z: 0 };
  players.set(id, player);

  console.log(`[+] Player ${id} connected (${players.size} online)`);

  // Welcome: your ID + all current players
  send(ws, {
    type: 'welcome',
    id,
    color,
    name: player.name,
    players: [...players.values()]
      .filter(p => p.id !== id)
      .map(({ id, name, color, x, y, z }) => ({ id, name, color, x, y, z }))
  });

  // Announce join to everyone else
  broadcast({ type: 'join', id, name: player.name, color }, id);

  // System chat
  broadcast({ type: 'chat', system: true, text: `${player.name} joined the server.`, color: '#888' });

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString());

      switch (msg.type) {
        case 'chat': {
          const text = String(msg.text || '').slice(0, 250).trim();
          if (!text) break;
          broadcast({ type: 'chat', id, name: player.name, color, text });
          break;
        }
        case 'pos': {
          player.x = +msg.x || 0;
          player.y = +msg.y || 0;
          player.z = +msg.z || 0;
          broadcast({ type: 'pos', id, x: player.x, y: player.y, z: player.z }, id);
          break;
        }
        case 'name': {
          const name = String(msg.name || '').replace(/[^a-zA-Z0-9_ ]/g, '').slice(0, 20).trim() || `Player${id}`;
          player.name = name;
          broadcast({ type: 'rename', id, name });
          break;
        }
      }
    } catch (e) {
      // ignore malformed messages
    }
  });

  ws.on('close', () => {
    players.delete(id);
    broadcast({ type: 'leave', id, name: player.name });
    broadcast({ type: 'chat', system: true, text: `${player.name} left.`, color: '#888' });
    console.log(`[-] Player ${id} disconnected (${players.size} online)`);
  });

  ws.on('error', () => ws.terminate());
});

// Keep connections alive
setInterval(() => {
  players.forEach(p => {
    if (p.ws.readyState === WebSocket.OPEN) p.ws.ping();
    else { players.delete(p.id); }
  });
}, 30000);

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`GOBLIN Server 👺 running on port ${PORT}`);
});
