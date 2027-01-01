// Versão melhorada do jogo de gerenciamento de rodovias
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const cities = [
    { x: 120, y: 120, name: 'Cidade A', color: '#e74c3c' },
    { x: 980, y: 120, name: 'Cidade B', color: '#1abc9c' },
    { x: 120, y: 630, name: 'Cidade C', color: '#3498db' },
    { x: 980, y: 630, name: 'Cidade D', color: '#f39c12' }
];

let nodes = cities.map((c, i) => ({ ...c, id: 'city' + i, isCity: true, radius: 28 }));
let edges = [];
let cars = [];
let isSimulating = false;
let buildingFrom = null;
let mouseX = 0, mouseY = 0;
let nextNodeId = 100;

const roadTypes = {
    street:   { name: 'Rua',          capacity: 3,  speed: 1.2, width: 12, color: '#5d6d7e', laneColor: '#f7f9f9' },
    highway1: { name: 'Rodovia Simples', capacity: 6,  speed: 2.4, width: 18, color: '#2c3e50', laneColor: '#ecf0f1' },
    highway2: { name: 'Rodovia Dupla',   capacity: 12, speed: 2.8, width: 28, color: '#1a252f', laneColor: '#bdc3c7' }
};

const roadTypeSelect = document.getElementById('roadType');
const simulateBtn = document.getElementById('simulateBtn');
const resetBtn = document.getElementById('resetBtn');
const flowSpan = document.getElementById('flow');
const congSpan = document.getElementById('cong');

// Background pattern
function drawBackground() {
    ctx.fillStyle = '#7cb342';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // Subtle grass texture
    ctx.globalAlpha = 0.08;
    for (let i = 0; i < 80; i++) {
        ctx.fillStyle = Math.random() > 0.5 ? '#558b2f' : '#9ccc65';
        ctx.beginPath();
        ctx.arc(Math.random() * canvas.width, Math.random() * canvas.height, Math.random() * 4 + 1, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.globalAlpha = 1;
}

function drawRoad(edge) {
    const from = nodes.find(n => n.id === edge.from);
    const to = nodes.find(n => n.id === edge.to);
    if (!from || !to) return;

    const type = roadTypes[edge.type];
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const len = Math.hypot(dx, dy);
    const nx = -dy / len;
    const ny = dx / len;

    // Road body
    ctx.strokeStyle = type.color;
    ctx.lineWidth = type.width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();

    // Center / lane markings
    if (edge.type !== 'street') {
        ctx.strokeStyle = type.laneColor;
        ctx.lineWidth = edge.type === 'highway2' ? 2 : 1.5;
        ctx.setLineDash(edge.type === 'highway2' ? [12, 10] : [8, 8]);
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(to.x, to.y);
        ctx.stroke();
        ctx.setLineDash([]);
    }

    // Side borders
    ctx.strokeStyle = '#34495e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(from.x + nx * type.width / 2, from.y + ny * type.width / 2);
    ctx.lineTo(to.x + nx * type.width / 2, to.y + ny * type.width / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(from.x - nx * type.width / 2, from.y - ny * type.width / 2);
    ctx.lineTo(to.x - nx * type.width / 2, to.y - ny * type.width / 2);
    ctx.stroke();
}

function drawCity(node) {
    // Building base
    ctx.fillStyle = node.color;
    ctx.beginPath();
    ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
    ctx.fill();

    // Inner highlight
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.arc(node.x - 6, node.y - 6, node.radius * 0.55, 0, Math.PI * 2);
    ctx.fill();

    // Label
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px Segoe UI';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(node.name, node.x, node.y);
}

function drawCar(car) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle || 0);

    // Car body
    ctx.fillStyle = car.color;
    ctx.fillRect(-8, -4, 16, 8);
    // Windows
    ctx.fillStyle = '#ecf0f1';
    ctx.fillRect(-3, -3, 7, 6);
    // Lights
    ctx.fillStyle = '#f1c40f';
    ctx.fillRect(6, -3, 2, 2);
    ctx.fillRect(6, 1, 2, 2);

    ctx.restore();
}

function draw() {
    drawBackground();

    // Roads first
    edges.forEach(drawRoad);

    // Preview line while building
    if (buildingFrom) {
        const type = roadTypes[roadTypeSelect.value];
        ctx.strokeStyle = type.color;
        ctx.lineWidth = type.width;
        ctx.globalAlpha = 0.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(buildingFrom.x, buildingFrom.y);
        ctx.lineTo(mouseX, mouseY);
        ctx.stroke();
        ctx.globalAlpha = 1;
    }

    // Nodes / cities
    nodes.forEach(node => {
        if (node.isCity) {
            drawCity(node);
        } else {
            ctx.fillStyle = '#34495e';
            ctx.beginPath();
            ctx.arc(node.x, node.y, 7, 0, Math.PI * 2);
            ctx.fill();
        }
    });

    // Cars on top
    cars.forEach(drawCar);

    // Highlight building start
    if (buildingFrom) {
        ctx.strokeStyle = '#f1c40f';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(buildingFrom.x, buildingFrom.y, buildingFrom.radius || 12, 0, Math.PI * 2);
        ctx.stroke();
    }
}

function findClosestNode(x, y, threshold = 40) {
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
        // Start building from closest node or create new
        if (closest) {
            buildingFrom = closest;
        } else {
            const newNode = { id: 'n' + nextNodeId++, x, y, isCity: false, radius: 8 };
            nodes.push(newNode);
            buildingFrom = newNode;
        }
    } else {
        // Finish the road
        let endNode = closest;
        if (!endNode || endNode === buildingFrom) {
            // Create intermediate or new end
            endNode = { id: 'n' + nextNodeId++, x, y, isCity: false, radius: 8 };
            nodes.push(endNode);
        }

        const typeKey = roadTypeSelect.value;
        edges.push({
            from: buildingFrom.id,
            to: endNode.id,
            type: typeKey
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
    if (Math.random() > 0.15) return;

    const origins = nodes.filter(n => n.isCity);
    if (origins.length < 2) return;

    const start = origins[Math.floor(Math.random() * origins.length)];
    let dest = origins[Math.floor(Math.random() * origins.length)];
    let tries = 0;
    while (dest === start && tries++ < 5) dest = origins[Math.floor(Math.random() * origins.length)];

    const path = findPath(start, dest);
    if (!path || path.length < 2) return;

    const colors = ['#e74c3c', '#3498db', '#2ecc71', '#9b59b6', '#f1c40f', '#e67e22'];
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

        car.x = a.x + (b.x - a.x) * t;
        car.y = a.y + (b.y - a.y) * t;
        car.angle = Math.atan2(b.y - a.y, b.x - a.x);

        // Speed based on road type of current segment
        let speed = 1.5;
        const edge = edges.find(e =>
            (e.from === a.id && e.to === b.id) || (e.to === a.id && e.from === b.id)
        );
        if (edge) speed = roadTypes[edge.type].speed;

        const dist = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        car.progress += (speed * 0.8) / dist;

        return car.progress < car.path.length - 1;
    });

    flowSpan.textContent = cars.length;
    const level = cars.length > 25 ? 'Alto' : cars.length > 12 ? 'Médio' : 'Baixo';
    congSpan.textContent = level;
    congSpan.style.color = level === 'Alto' ? '#e74c3c' : level === 'Médio' ? '#f39c12' : '#27ae60';
}

simulateBtn.addEventListener('click', () => {
    isSimulating = !isSimulating;
    simulateBtn.textContent = isSimulating ? '⏸️ Parar Simulação' : '▶️ Simular Tráfego';
});

resetBtn.addEventListener('click', () => {
    edges = [];
    nodes = nodes.filter(n => n.isCity);
    cars = [];
    buildingFrom = null;
    isSimulating = false;
    simulateBtn.textContent = '▶️ Simular Tráfego';
    draw();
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
