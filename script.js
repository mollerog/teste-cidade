// Jogo de rodovias com pontes, túneis (6 níveis) e semáforos
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const cities = [
    { x: 120, y: 120, name: 'Cidade A', color: '#e74c3c' },
    { x: 980, y: 120, name: 'Cidade B', color: '#1abc9c' },
    { x: 120, y: 630, name: 'Cidade C', color: '#3498db' },
    { x: 980, y: 630, name: 'Cidade D', color: '#f39c12' }
];

let nodes = cities.map((c, i) => ({ ...c, id: 'city' + i, isCity: true, radius: 28, hasSignal: false }));
let edges = []; // {from, to, type, elevation}
let cars = [];
let isSimulating = false;
let buildingFrom = null;
let mouseX = 0, mouseY = 0;
let nextNodeId = 100;
let signalPhase = 0; // for simple traffic light cycle

const roadTypes = {
    street:   { capacity: 3,  speed: 1.2, width: 12, color: '#5d6d7e', laneColor: '#f7f9f9' },
    highway1: { capacity: 6,  speed: 2.4, width: 18, color: '#2c3e50', laneColor: '#ecf0f1' },
    highway2: { capacity: 12, speed: 2.8, width: 28, color: '#1a252f', laneColor: '#bdc3c7' }
};

const roadTypeSelect = document.getElementById('roadType');
const elevationSelect = document.getElementById('elevation');
const simulateBtn = document.getElementById('simulateBtn');
const resetBtn = document.getElementById('resetBtn');
const signalBtn = document.getElementById('signalBtn');
const flowSpan = document.getElementById('flow');
const congSpan = document.getElementById('cong');

function drawBackground() {
    ctx.fillStyle = '#7cb342';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = 0.07;
    for (let i = 0; i < 60; i++) {
        ctx.fillStyle = Math.random() > 0.5 ? '#558b2f' : '#9ccc65';
        ctx.beginPath();
        ctx.arc(Math.random() * canvas.width, Math.random() * canvas.height, Math.random() * 5 + 1, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.globalAlpha = 1;
}

function getElevationOffset(elev) {
    // Visual offset for stacking (bridges go up, tunnels go down)
    return elev * 3;
}

function drawRoad(edge) {
    const from = nodes.find(n => n.id === edge.from);
    const to = nodes.find(n => n.id === edge.to);
    if (!from || !to) return;

    const type = roadTypes[edge.type];
    const elev = edge.elevation || 0;
    const offset = getElevationOffset(elev);

    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;

    // Shadow / depth for bridges and tunnels
    if (elev > 0) {
        ctx.strokeStyle = 'rgba(0,0,0,0.25)';
        ctx.lineWidth = type.width + 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(from.x + 4, from.y + 6);
        ctx.lineTo(to.x + 4, to.y + 6);
        ctx.stroke();
    }

    // Main road body
    let roadColor = type.color;
    if (elev < 0) roadColor = '#2c3e50'; // darker for tunnels
    if (elev > 0) roadColor = '#34495e';

    ctx.strokeStyle = roadColor;
    ctx.lineWidth = type.width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(from.x, from.y - offset);
    ctx.lineTo(to.x, to.y - offset);
    ctx.stroke();

    // Lane markings
    if (edge.type !== 'street') {
        ctx.strokeStyle = elev < 0 ? '#7f8c8d' : type.laneColor;
        ctx.lineWidth = edge.type === 'highway2' ? 2 : 1.5;
        ctx.setLineDash(edge.type === 'highway2' ? [14, 12] : [10, 10]);
        ctx.beginPath();
        ctx.moveTo(from.x, from.y - offset);
        ctx.lineTo(to.x, to.y - offset);
        ctx.stroke();
        ctx.setLineDash([]);
    }

    // Borders
    ctx.strokeStyle = elev < 0 ? '#1a252f' : '#2c3e50';
    ctx.lineWidth = 2.5;
    const half = type.width / 2;
    ctx.beginPath();
    ctx.moveTo(from.x + nx * half, from.y - offset + ny * half);
    ctx.lineTo(to.x + nx * half, to.y - offset + ny * half);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(from.x - nx * half, from.y - offset - ny * half);
    ctx.lineTo(to.x - nx * half, to.y - offset - ny * half);
    ctx.stroke();

    // Bridge pillars or tunnel portals
    if (elev > 0) {
        // Simple pillars
        ctx.fillStyle = '#7f8c8d';
        const steps = Math.max(2, Math.floor(len / 80));
        for (let i = 1; i < steps; i++) {
            const t = i / steps;
            const px = from.x + dx * t;
            const py = from.y + dy * t - offset;
            ctx.fillRect(px - 3, py + offset * 0.4, 6, Math.abs(offset) * 0.7);
        }
    }

    if (elev < 0) {
        // Tunnel entrance markers
        ctx.fillStyle = '#1a252f';
        ctx.beginPath();
        ctx.arc(from.x, from.y, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(to.x, to.y, 8, 0, Math.PI * 2);
        ctx.fill();
    }

    // Elevation label
    if (elev !== 0) {
        const midX = (from.x + to.x) / 2;
        const midY = (from.y + to.y) / 2 - offset - 10;
        ctx.fillStyle = elev > 0 ? '#fff' : '#ecf0f1';
        ctx.font = 'bold 11px Segoe UI';
        ctx.textAlign = 'center';
        ctx.fillText(elev > 0 ? `+${elev}` : elev, midX, midY);
    }
}

function drawCity(node) {
    ctx.fillStyle = node.color;
    ctx.beginPath();
    ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.beginPath();
    ctx.arc(node.x - 7, node.y - 7, node.radius * 0.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px Segoe UI';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(node.name, node.x, node.y);
}

function drawSignal(node) {
    if (!node.hasSignal) return;
    const isGreen = Math.floor(Date.now() / 2000) % 2 === 0;
    ctx.fillStyle = isGreen ? '#2ecc71' : '#e74c3c';
    ctx.beginPath();
    ctx.arc(node.x + 22, node.y - 22, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2c3e50';
    ctx.lineWidth = 2;
    ctx.stroke();
}

function drawCar(car) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle || 0);

    ctx.fillStyle = car.color;
    ctx.fillRect(-9, -4.5, 18, 9);
    ctx.fillStyle = '#ecf0f1';
    ctx.fillRect(-3, -3.5, 8, 7);
    ctx.fillStyle = '#f1c40f';
    ctx.fillRect(7, -3, 2, 2);
    ctx.fillRect(7, 1, 2, 2);

    ctx.restore();
}

function draw() {
    drawBackground();

    // Draw roads sorted by elevation (tunnels first, then ground, then bridges)
    const sortedEdges = [...edges].sort((a, b) => (a.elevation || 0) - (b.elevation || 0));
    sortedEdges.forEach(drawRoad);

    // Preview
    if (buildingFrom) {
        const type = roadTypes[roadTypeSelect.value];
        const elev = parseInt(elevationSelect.value) || 0;
        const offset = getElevationOffset(elev);
        ctx.strokeStyle = type.color;
        ctx.lineWidth = type.width;
        ctx.globalAlpha = 0.55;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(buildingFrom.x, buildingFrom.y - offset);
        ctx.lineTo(mouseX, mouseY - offset);
        ctx.stroke();
        ctx.globalAlpha = 1;
    }

    // Nodes
    nodes.forEach(node => {
        if (node.isCity) drawCity(node);
        else {
            ctx.fillStyle = '#34495e';
            ctx.beginPath();
            ctx.arc(node.x, node.y, 7, 0, Math.PI * 2);
            ctx.fill();
        }
        drawSignal(node);
    });

    cars.forEach(drawCar);

    if (buildingFrom) {
        ctx.strokeStyle = '#f1c40f';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(buildingFrom.x, buildingFrom.y, buildingFrom.radius || 14, 0, Math.PI * 2);
        ctx.stroke();
    }
}

function findClosestNode(x, y, threshold = 45) {
    let closest = null;
    let minDist = threshold;
    nodes.forEach(node => {
        const dist = Math.hypot(node.x - x, node.y - y);
        if (dist < minDist) {
            minDist = dist;
            closest = node;
        }
    });
    return closest;
}

canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    mouseX = (e.clientX - rect.left) * scaleX;
    mouseY = (e.clientY - rect.top) * scaleY;
});

canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;

    const closest = findClosestNode(x, y);

    if (!buildingFrom) {
        if (closest) {
            buildingFrom = closest;
        } else {
            const newNode = { id: 'n' + nextNodeId++, x, y, isCity: false, radius: 8, hasSignal: false };
            nodes.push(newNode);
            buildingFrom = newNode;
        }
    } else {
        let endNode = closest;
        if (!endNode || endNode === buildingFrom) {
            endNode = { id: 'n' + nextNodeId++, x, y, isCity: false, radius: 8, hasSignal: false };
            nodes.push(endNode);
        }

        const typeKey = roadTypeSelect.value;
        const elev = parseInt(elevationSelect.value) || 0;

        edges.push({
            from: buildingFrom.id,
            to: endNode.id,
            type: typeKey,
            elevation: elev
        });

        buildingFrom = null;
    }
});

function findPath(startNode, endNode) {
    const queue = [[startNode.id]];
    const visited = new Set([startNode.id]);

    while (queue.length) {
        const path = queue.shift();
        const current = path[path.length - 1];
        if (current === endNode.id) {
            return path.map(id => nodes.find(n => n.id === id));
        }

        for (const edge of edges) {
            let next = null;
            if (edge.from === current) next = edge.to;
            else if (edge.to === current) next = edge.from;
            if (next && !visited.has(next)) {
                visited.add(next);
                queue.push([...path, next]);
            }
        }
    }
    return null;
}

function spawnCars() {
    if (!isSimulating) return;
    if (Math.random() > 0.18) return;

    const origins = nodes.filter(n => n.isCity);
    if (origins.length < 2) return;

    const start = origins[Math.floor(Math.random() * origins.length)];
    let dest = origins[Math.floor(Math.random() * origins.length)];
    let tries = 0;
    while (dest === start && tries++ < 6) dest = origins[Math.floor(Math.random() * origins.length)];

    const path = findPath(start, dest);
    if (!path || path.length < 2) return;

    const colors = ['#e74c3c', '#3498db', '#2ecc71', '#9b59b6', '#f1c40f', '#e67e22', '#1abc9c'];
    cars.push({
        path,
        progress: 0,
        x: start.x,
        y: start.y,
        color: colors[Math.floor(Math.random() * colors.length)],
        angle: 0
    });
}

function updateCars() {
    cars = cars.filter(car => {
        if (car.progress >= car.path.length - 1) return false;

        const i = Math.floor(car.progress);
        const t = car.progress - i;
        const a = car.path[i];
        const b = car.path[Math.min(i + 1, car.path.length - 1)];

        // Find elevation of current segment for visual offset
        const edge = edges.find(e =>
            (e.from === a.id && e.to === b.id) || (e.to === a.id && e.from === b.id)
        );
        const elev = edge ? (edge.elevation || 0) : 0;
        const offset = getElevationOffset(elev);

        car.x = a.x + (b.x - a.x) * t;
        car.y = a.y + (b.y - a.y) * t - offset;
        car.angle = Math.atan2(b.y - a.y, b.x - a.x);

        let speed = 1.4;
        if (edge) speed = roadTypes[edge.type].speed;
        // Slight slowdown at signals if red (very basic)
        if (b.hasSignal && Math.floor(Date.now() / 2000) % 2 !== 0) speed *= 0.3;

        const dist = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        car.progress += (speed * 0.75) / dist;

        return car.progress < car.path.length - 1;
    });

    flowSpan.textContent = cars.length;
    const level = cars.length > 30 ? 'Alto' : cars.length > 15 ? 'Médio' : 'Baixo';
    congSpan.textContent = level;
    congSpan.style.color = level === 'Alto' ? '#e74c3c' : level === 'Médio' ? '#f39c12' : '#27ae60';
}

simulateBtn.addEventListener('click', () => {
    isSimulating = !isSimulating;
    simulateBtn.textContent = isSimulating ? '⏸️ Parar' : '▶️ Simular';
});

resetBtn.addEventListener('click', () => {
    edges = [];
    nodes = nodes.filter(n => n.isCity).map(n => ({ ...n, hasSignal: false }));
    cars = [];
    buildingFrom = null;
    isSimulating = false;
    simulateBtn.textContent = '▶️ Simular';
    draw();
});

signalBtn.addEventListener('click', () => {
    // Toggle signal on the currently selected building node, or closest to mouse
    const target = buildingFrom || findClosestNode(mouseX, mouseY, 50);
    if (target && !target.isCity) {
        target.hasSignal = !target.hasSignal;
    } else if (target && target.isCity) {
        target.hasSignal = !target.hasSignal;
    }
    alert(target ? `Semáforo ${target.hasSignal ? 'ligado' : 'desligado'} no nó.` : 'Clique perto de um nó primeiro.');
});

function gameLoop() {
    if (isSimulating) {
        spawnCars();
        updateCars();
    }
    draw();
    requestAnimationFrame(gameLoop);
}

draw();
gameLoop();
