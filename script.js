document.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('fluid-canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    let width = canvas.width = window.innerWidth;
    let height = canvas.height = window.innerHeight;

    const PARTICLE_COUNT = 6500;
    const particles = [];
    const dustParticles = [];
    let shapes = {};

    const SPRING_STRENGTH = 0.038;
    const DAMPING = 0.88;

    const GRID_SPACING = 20;
    let cols = Math.ceil(width / GRID_SPACING);
    let rows = Math.ceil(height / GRID_SPACING);
    let fluidGrid = [];

    const mouse = {
        x: null,
        y: null,
        px: null,
        py: null,
        down: false,
        active: false,
        radius: 120,
        force: 0.85
    };

    let currentTargetShape = 'I';

    const colors = {
        'I': { h: 340, s: 95, l: 60 },
        'HEART': { h: 355, s: 100, l: 50 },
        'YOU': { h: 260, s: 90, l: 65 }
    };

    initCanvas();
    setupFluidGrid();

    generateTextCoordinates().then(() => {
        initParticles();
        initDust();
        animate();
    });

    window.addEventListener('resize', () => {
        const oldW = width;
        const oldH = height;
        width = canvas.width = window.innerWidth;
        height = canvas.height = window.innerHeight;
        
        cols = Math.ceil(width / GRID_SPACING);
        rows = Math.ceil(height / GRID_SPACING);
        setupFluidGrid();

        generateTextCoordinates().then(() => {
            remapParticles();
            initDust();
        });
    });

    window.addEventListener('mousemove', (e) => {
        mouse.active = true;
        mouse.px = mouse.x;
        mouse.py = mouse.y;
        mouse.x = e.clientX;
        mouse.y = e.clientY;
        
        if (mouse.px !== null && mouse.py !== null) {
            applyFluidForce(mouse.x, mouse.y, mouse.x - mouse.px, mouse.y - mouse.py);
        }
    });

    window.addEventListener('mousedown', () => { mouse.down = true; });
    window.addEventListener('mouseup', () => { mouse.down = false; });
    window.addEventListener('mouseleave', () => {
        mouse.active = false;
        mouse.x = null;
        mouse.y = null;
        mouse.px = null;
        mouse.py = null;
    });

    window.addEventListener('touchmove', (e) => {
        mouse.active = true;
        const touch = e.touches[0];
        mouse.px = mouse.x;
        mouse.py = mouse.y;
        mouse.x = touch.clientX;
        mouse.y = touch.clientY;
        
        if (mouse.px !== null && mouse.py !== null) {
            applyFluidForce(mouse.x, mouse.y, mouse.x - mouse.px, mouse.y - mouse.py);
        }
    }, { passive: true });

    window.addEventListener('touchstart', (e) => {
        mouse.down = true;
        const touch = e.touches[0];
        mouse.x = touch.clientX;
        mouse.y = touch.clientY;
        mouse.px = null;
        mouse.py = null;
    });

    window.addEventListener('touchend', () => {
        mouse.down = false;
        mouse.active = false;
        mouse.x = null;
        mouse.y = null;
    });

    document.querySelectorAll('.morph-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            document.querySelectorAll('.morph-btn').forEach(b => b.classList.remove('active'));
            e.target.classList.add('active');
            
            const target = e.target.dataset.target;
            morphTo(target);
        });
    });

    function initDust() {
        dustParticles.length = 0;
        const count = 120;
        for (let i = 0; i < count; i++) {
            dustParticles.push({
                x: Math.random() * width,
                y: Math.random() * height,
                vx: (Math.random() - 0.5) * 0.2,
                vy: (Math.random() - 0.5) * 0.2,
                size: 0.5 + Math.random() * 1.5,
                alpha: 0.15 + Math.random() * 0.3
            });
        }
    }

    function initCanvas() {
        ctx.fillStyle = '#02000a';
        ctx.fillRect(0, 0, width, height);
    }

    function setupFluidGrid() {
        fluidGrid = [];
        const cellCount = cols * rows;
        for (let i = 0; i < cellCount; i++) {
            fluidGrid.push({
                vx: 0,
                vy: 0
            });
        }
    }

    function generateTextCoordinates() {
        const offscreen = document.createElement('canvas');
        const octx = offscreen.getContext('2d');
        offscreen.width = width;
        offscreen.height = height;

        shapes = {
            'I': getPointsFromText(octx, 'I', '800 28vw Outfit', width, height),
            'HEART': getPointsFromText(octx, '❤️', '400 28vw Outfit', width, height),
            'YOU': getPointsFromText(octx, 'YOU', '800 18vw Outfit', width, height)
        };
    }

    function getPointsFromText(octx, text, fontString, w, h) {
        octx.clearRect(0, 0, w, h);
        
        octx.fillStyle = '#ffffff';
        octx.textAlign = 'center';
        octx.textBaseline = 'middle';
        octx.font = fontString;
        
        octx.fillText(text, w / 2, h / 2);

        const imgData = octx.getImageData(0, 0, w, h);
        const pixels = imgData.data;
        const rawPoints = [];

        const step = Math.max(1, Math.floor(Math.sqrt((w * h) / (PARTICLE_COUNT * 1.5))));
        
        for (let y = 0; y < h; y += step) {
            for (let x = 0; x < w; x += step) {
                const idx = (y * w + x) * 4;
                const alpha = pixels[idx + 3];
                
                if (alpha > 120) {
                    rawPoints.push({ x, y });
                }
            }
        }

        const points = [];
        if (rawPoints.length === 0) {
            for (let i = 0; i < PARTICLE_COUNT; i++) {
                points.push({ x: w / 2 + Math.cos(i) * 100, y: h / 2 + Math.sin(i) * 100 });
            }
            return points;
        }

        for (let i = rawPoints.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [rawPoints[i], rawPoints[j]] = [rawPoints[j], rawPoints[i]];
        }

        for (let i = 0; i < PARTICLE_COUNT; i++) {
            const pt = rawPoints[i % rawPoints.length];
            points.push({
                x: pt.x + (Math.random() - 0.5) * 4,
                y: pt.y + (Math.random() - 0.5) * 4
            });
        }

        return points;
    }

    function initParticles() {
        const startTargets = shapes[currentTargetShape];
        
        for (let i = 0; i < PARTICLE_COUNT; i++) {
            const target = startTargets[i];
            
            particles.push({
                x: target.x + (Math.random() - 0.5) * width * 0.8,
                y: target.y + (Math.random() - 0.5) * height * 0.8,
                vx: 0,
                vy: 0,
                hx: target.x,
                hy: target.y,
                size: 1.2 + Math.random() * 1.5,
                colorShift: Math.random() * 20 - 10
            });
        }
    }

    function remapParticles() {
        const targets = shapes[currentTargetShape];
        for (let i = 0; i < PARTICLE_COUNT; i++) {
            const p = particles[i];
            const t = targets[i];
            p.hx = t.x;
            p.hy = t.y;
        }
    }

    function applyFluidForce(mx, my, dx, dy) {
        const speed = Math.hypot(dx, dy);
        if (speed > 80) {
            dx = (dx / speed) * 80;
            dy = (dy / speed) * 80;
        }

        for (let y = 0; y < rows; y++) {
            for (let x = 0; x < cols; x++) {
                const cx = x * GRID_SPACING + GRID_SPACING / 2;
                const cy = y * GRID_SPACING + GRID_SPACING / 2;
                
                const dist = Math.hypot(mx - cx, my - cy);
                
                if (dist < mouse.radius) {
                    const influence = (1 - dist / mouse.radius) * mouse.force;
                    const idx = y * cols + x;
                    
                    fluidGrid[idx].vx += dx * influence;
                    fluidGrid[idx].vy += dy * influence;
                }
            }
        }
    }

    // Trigger morph transition to a new shape
    function morphTo(shapeKey) {
        currentTargetShape = shapeKey;
        const targets = shapes[shapeKey];
        
        const centerX = width / 2;
        const centerY = height / 2;
        
        for (let i = 0; i < PARTICLE_COUNT; i++) {
            const p = particles[i];
            const t = targets[i];
            
            p.hx = t.x;
            p.hy = t.y;
            
            const angle = Math.atan2(p.y - centerY, p.x - centerX);
            const force = 5 + Math.random() * 10;
            p.vx += Math.cos(angle + Math.PI / 2) * force;
            p.vy += Math.sin(angle + Math.PI / 2) * force;
        }
    }

    function updatePhysics() {
        const cellCount = cols * rows;
        for (let i = 0; i < cellCount; i++) {
            fluidGrid[i].vx *= 0.95;
            fluidGrid[i].vy *= 0.95;
        }

        const themeColor = colors[currentTargetShape];
        const heartbeat = 1 + Math.sin(Date.now() * 0.005) * 0.03;

        for (let i = 0; i < PARTICLE_COUNT; i++) {
            const p = particles[i];

            const homeX = (p.hx - width / 2) * heartbeat + width / 2;
            const homeY = (p.hy - height / 2) * heartbeat + height / 2;

            const gx = Math.min(cols - 1, Math.max(0, Math.floor(p.x / GRID_SPACING)));
            const gy = Math.min(rows - 1, Math.max(0, Math.floor(p.y / GRID_SPACING)));
            const fIdx = gy * cols + gx;
            const fluid = fluidGrid[fIdx] || { vx: 0, vy: 0 };

            const shx = homeX - p.x;
            const shy = homeY - p.y;
            
            p.vx += shx * SPRING_STRENGTH;
            p.vy += shy * SPRING_STRENGTH;

            p.vx += fluid.vx * 0.12;
            p.vy += fluid.vy * 0.12;

            if (mouse.x !== null) {
                const dx = p.x - mouse.x;
                const dy = p.y - mouse.y;
                const mDist = Math.hypot(dx, dy);
                if (mDist < 70) {
                    const push = (1 - mDist / 70) * 0.45;
                    p.vx += dx * push;
                    p.vy += dy * push;
                }
            }

            p.vx *= DAMPING;
            p.vy *= DAMPING;
            p.x += p.vx;
            p.y += p.vy;
        }

        for (let i = 0; i < dustParticles.length; i++) {
            const d = dustParticles[i];
            
            const gx = Math.min(cols - 1, Math.max(0, Math.floor(d.x / GRID_SPACING)));
            const gy = Math.min(rows - 1, Math.max(0, Math.floor(d.y / GRID_SPACING)));
            const fIdx = gy * cols + gx;
            const fluid = fluidGrid[fIdx] || { vx: 0, vy: 0 };
            
            d.vx += fluid.vx * 0.015;
            d.vy += fluid.vy * 0.015;
            
            d.vx *= 0.98;
            d.vy *= 0.98;
            
            d.x += d.vx + (Math.random() - 0.5) * 0.05;
            d.y += d.vy + (Math.random() - 0.5) * 0.05;
            
            if (d.x < 0) d.x = width;
            if (d.x > width) d.x = 0;
            if (d.y < 0) d.y = height;
            if (d.y > height) d.y = 0;
        }
    }

    function animate() {
        updatePhysics();

        ctx.fillStyle = 'rgba(2, 0, 10, 0.15)';
        ctx.fillRect(0, 0, width, height);

        for (let i = 0; i < dustParticles.length; i++) {
            const d = dustParticles[i];
            ctx.fillStyle = `rgba(255, 255, 255, ${d.alpha})`;
            ctx.beginPath();
            ctx.arc(d.x, d.y, d.size, 0, Math.PI * 2);
            ctx.fill();
        }

        const themeColor = colors[currentTargetShape];
        ctx.shadowBlur = 0;
        
        for (let i = 0; i < PARTICLE_COUNT; i++) {
            const p = particles[i];
            
            const h = themeColor.h + p.colorShift;
            ctx.fillStyle = `hsla(${h}, ${themeColor.s}%, ${themeColor.l}%, 0.85)`;
            
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
        }

        requestAnimationFrame(animate);
    }
});
