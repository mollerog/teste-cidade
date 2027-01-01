// Protótipo simples de jogo de gerenciamento de rodovias
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const cities = [
    { x: 100, y: 100, name: 'Cidade A', color: '#ff6b6b', demand: 5 },
    { x: 900, y: 100, name: 'Cidade B', color: '#4ecdc4', demand: 5 },
    { x: 100, y: 600, name: 'Cidade C', color: '#45b7d1', demand: 4 },
    { x: 900, y: 600, name: 'Cidade D', color: '#f9ca24', demand: 4 }
];

let nodes = [...cities.map((c, i) => ({ ...c, id: 'city' + i, isCity: true }))];
let edges = []; // {from, to, type, capacity, speed}
let cars = [];
let isSimulating = false;
let selectedNode = null;
let nextNodeId = 10;

const roadTypes = {
    street: { capacity: 2, speed: 1.5, color: '#555', width: 4 },
    highway1: { capacity: 5, speed: 3, color: '#333', width: 6 },
    highway2: { capacity: 10, speed: 3.5, color: '#111', width: 10 }
};

const roadTypeSelect = document.getElementById('roadType');
const simulateBtn = document.getElementById('simulateBtn');
const resetBtn = document.getElementById('resetBtn');
const flowSpan = document.getElementById('flow');
const congSpan = document.getElementById('cong');

function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Draw edges
    edges.forEach(edge => {
        const from = nodes.find(n => n.id === edge.from);
        const to = nodes.find(n => n.id === edge.to);
        if (!from || !to) return;
        ctx.strokeStyle = edge.color;
        ctx.lineWidth = edge.width;
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(to.x, to.y);
        ctx.stroke();
    });

    // Draw nodes / cities
    nodes.forEach(node => {
        ctx.fillStyle = node.color || '#888';
        ctx.beginPath();
        ctx.arc(node.x, node.y, node.isCity ? 20 : 8, 0, Math.PI * 2);
        ctx.fill();
        if (node.isCity) {
            ctx.fillStyle = '#000';
            ctx.font = '12px Arial';
            ctx.textAlign = 'center';
            ctx.fillText(node.name, node.x, node.y - 25);
        }
    });

    // Draw cars
    cars.forEach(car => {
        ctx.fillStyle = car.color || '#fff';
        ctx.beginPath();
        ctx.arc(car.x, car.y, 5, 0, Math.PI * 2);
        ctx.fill();
    });

    // Highlight selected
    if (selectedNode) {
        ctx.strokeStyle = '#ff0';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(selectedNode.x, selectedNode.y, 25, 0, Math.PI * 2);
        ctx.stroke();
    }
}

function findClosestNode(x, y, threshold = 30) {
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

canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const closest = findClosestNode(x, y);

    if (closest) {
        if (selectedNode && selectedNode !== closest) {
            // Create edge
            const typeKey = roadTypeSelect.value;
            const type = roadTypes[typeKey];
            edges.push({
                from: selectedNode.id,
                to: closest.id,
                type: typeKey,
                capacity: type.capacity,
                speed: type.speed,
                color: type.color,
                width: type.width
            });
            selectedNode = null;
        } else {
            selectedNode = closest;
        }
    } else {
        // Create new node
        const newNode = {
            id: 'node' + nextNodeId++,
            x: x,
            y: y,
            color: '#666',
            isCity: false
        };
        nodes.push(newNode);
        if (selectedNode) {
            const typeKey = roadTypeSelect.value;
            const type = roadTypes[typeKey];
            edges.push({
                from: selectedNode.id,
                to: newNode.id,
                type: typeKey,
                capacity: type.capacity,
                speed: type.speed,
                color: type.color,
                width: type.width
            });
        }
        selectedNode = newNode;
    }
    draw();
});

// Simple traffic simulation
function spawnCars() {
    if (!isSimulating) return;
    // Spawn cars from cities to random other cities
    cities.forEach((city, i) => {
        if (Math.random() < 0.1) { // low rate
            const destIndex = (i + 1 + Math.floor(Math.random() * 3)) % 4;
            const dest = cities[destIndex];
            // Simple path: find path via edges (very basic BFS)
            const path = findPath(city, dest);
            if (path && path.length > 1) {
                cars.push({
                    path: path,
                    progress: 0,
                    x: city.x,
                    y: city.y,
                    color: city.color,
                    speed: 2
                });
            }
        }
    });
}

function findPath(startCity, endCity) {
    // Very basic: assume direct or via nodes; for prototype, just return if connected somehow
    // For simplicity in this proto, cars move towards destination if there's any edge network
    // We'll do a simple graph search
    const startId = nodes.find(n => n.x === startCity.x && n.y === startCity.y).id;
    const endId = nodes.find(n => n.x === endCity.x && n.y === endCity.y).id;
    
    const queue = [[startId]];
    const visited = new Set([startId]);
    
    while (queue.length > 0) {
        const path = queue.shift();
        const current = path[path.length - 1];
        if (current === endId) return path.map(id => nodes.find(n => n.id === id));
        
        edges.forEach(edge => {
            let next = null;
            if (edge.from === current) next = edge.to;
            if (edge.to === current) next = edge.from; // bidirectional
            if (next && !visited.has(next)) {
                visited.add(next);
                queue.push([...path, next]);
            }
        });
    }
    return null;
}

function updateCars() {
    cars = cars.filter(car => {
        if (car.path.length < 2) return false;
        const targetIndex = Math.min(Math.floor(car.progress) + 1, car.path.length - 1);
        const target = car.path[targetIndex];
        const prev = car.path[targetIndex - 1] || car.path[0];
        
        const dx = target.x - prev.x;
        const dy = target.y - prev.y;
        const dist = Math.hypot(dx, dy) || 1;
        const step = (car.speed / dist) * 0.02;
        
        car.progress += step;
        if (car.progress >= car.path.length - 1) {
            // arrived
            return false;
        }
        
        const t = car.progress - Math.floor(car.progress);
        const currSegStart = car.path[Math.floor(car.progress)];
        const currSegEnd = car.path[Math.min(Math.floor(car.progress) + 1, car.path.length - 1)];
        car.x = currSegStart.x + (currSegEnd.x - currSegStart.x) * (car.progress - Math.floor(car.progress));
        car.y = currSegStart.y + (currSegEnd.y - currSegStart.y) * (car.progress - Math.floor(car.progress));
        return true;
    });
    
    // Update stats
    flowSpan.textContent = cars.length;
    congSpan.textContent = cars.length > 20 ? 'Alto' : cars.length > 10 ? 'Médio' : 'Baixo';
}

simulateBtn.addEventListener('click', () => {
    isSimulating = !isSimulating;
    simulateBtn.textContent = isSimulating ? 'Parar Simulação' : 'Simular Tráfego';
});

resetBtn.addEventListener('click', () => {
    edges = [];
    nodes = nodes.filter(n => n.isCity);
    cars = [];
    selectedNode = null;
    isSimulating = false;
    simulateBtn.textContent = 'Simular Tráfego';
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
console.log('Jogo de rodovias carregado. Conecte as cidades!');
