document.addEventListener('DOMContentLoaded', () => {
            const canvas = document.getElementById('gameCanvas');
            const ctx = canvas.getContext('2d');

            const scoreEl = document.getElementById('score');
            const livesEl = document.getElementById('lives');
            const startModal = document.getElementById('startModal');
            const gameOverModal = document.getElementById('gameOverModal');
            const startButton = document.getElementById('startButton');
            const restartButton = document.getElementById('restartButton');
            const finalScoreEl = document.getElementById('finalScore');
            const highScoreEl = document.getElementById('high-score');
            const startHighScoreEl = document.getElementById('startHighScore');
            
            let gameLoopId;
            let isGameRunning = false;

            // --- Game Configuration ---
            const SHIP_SIZE = 30;
            const SHIP_THRUST = 0.1;
            const SHIP_TURN_SPEED = 0.1;
            const FRICTION = 0.99;
            const BULLET_SPEED = 7;
            const BULLET_MAX = 5;
            const ASTEROID_NUM = 3;
            const ASTEROID_SPEED = 1;
            const ASTEROID_SIZE = 100;
            const ASTEROID_VERTICES = 10;
            const ASTEROID_JAG = 0.4;
            const SHIP_INVINCIBILITY_DUR = 3; // seconds
            const SHIP_BLINK_DUR = 0.2; // seconds
            const UFO_SIZE = 40;
            const UFO_SPEED = 2;
            const UFO_SPAWN_TIME = 10; // seconds
            const UFO_FIRE_RATE = 2; // seconds
            const PARTICLE_LIFESPAN = 1; // seconds
            const PARTICLE_COUNT = 15;
            
            let player;
            let asteroids = [];
            let bullets = [];
            let particles = [];
            let ufo = null;
            let score = 0;
            let lives = 3;
            let highScore = 0;

            function setCanvasSize() {
                canvas.width = window.innerWidth * 0.9;
                canvas.height = window.innerHeight * 0.9;
            }

            // --- Player Ship Class ---
            class Ship {
                constructor() {
                    this.x = canvas.width / 2;
                    this.y = canvas.height / 2;
                    this.radius = SHIP_SIZE / 2;
                    this.angle = 90 / 180 * Math.PI; // Pointing up
                    this.rotation = 0;
                    this.thrusting = false;
                    this.thrust = { x: 0, y: 0 };
                    this.canShoot = true;
                    this.dead = false;
                    this.invincible = false;
                    this.blinkTime = 0;
                    this.blinkOn = true;
                }

                draw() {
                    if (this.dead) return;

                    // Blinking effect when invincible
                    if (this.invincible) {
                        this.blinkTime--;
                        if (this.blinkTime === 0) {
                            this.blinkTime = Math.ceil(SHIP_BLINK_DUR * 60);
                            this.blinkOn = !this.blinkOn;
                        }
                    }

                    if (!this.blinkOn) return;

                    ctx.strokeStyle = '#00ff00';
                    ctx.lineWidth = SHIP_SIZE / 20;
                    ctx.beginPath();
                    // Nose of the ship
                    ctx.moveTo(
                        this.x + this.radius * Math.cos(this.angle),
                        this.y - this.radius * Math.sin(this.angle)
                    );
                    // Rear left
                    ctx.lineTo(
                        this.x - this.radius * (Math.cos(this.angle) + Math.sin(this.angle)),
                        this.y + this.radius * (Math.sin(this.angle) - Math.cos(this.angle))
                    );
                    // Rear right
                    ctx.lineTo(
                        this.x - this.radius * (Math.cos(this.angle) - Math.sin(this.angle)),
                        this.y + this.radius * (Math.sin(this.angle) + Math.cos(this.angle))
                    );
                    ctx.closePath();
                    ctx.stroke();

                    // Draw thruster
                    if (this.thrusting) {
                        ctx.fillStyle = '#ff9900';
                        ctx.strokeStyle = '#ffff00';
                        ctx.lineWidth = SHIP_SIZE / 10;
                        ctx.beginPath();
                        // Rear center
                        ctx.moveTo(
                             this.x - this.radius * (Math.cos(this.angle) - 0.5 * Math.sin(this.angle)),
                             this.y + this.radius * (Math.sin(this.angle) + 0.5 * Math.cos(this.angle))
                        );
                         ctx.lineTo(
                             this.x - this.radius * 1.5 * Math.cos(this.angle),
                             this.y + this.radius * 1.5 * Math.sin(this.angle)
                        );
                        ctx.lineTo(
                           this.x - this.radius * (Math.cos(this.angle) + 0.5 * Math.sin(this.angle)),
                           this.y + this.radius * (Math.sin(this.angle) - 0.5 * Math.cos(this.angle))
                        );
                        ctx.closePath();
                        ctx.fill();
                        ctx.stroke();
                    }
                }

                update() {
                    // Rotate
                    this.angle += this.rotation;
                    
                    // Thrust
                    if (this.thrusting) {
                        this.thrust.x += SHIP_THRUST * Math.cos(this.angle);
                        this.thrust.y -= SHIP_THRUST * Math.sin(this.angle);
                    } else {
                        // Friction
                        this.thrust.x *= FRICTION;
                        this.thrust.y *= FRICTION;
                    }

                    // Move
                    this.x += this.thrust.x;
                    this.y += this.thrust.y;

                    // Handle screen wrapping
                    if (this.x < 0 - this.radius) this.x = canvas.width + this.radius;
                    if (this.x > canvas.width + this.radius) this.x = 0 - this.radius;
                    if (this.y < 0 - this.radius) this.y = canvas.height + this.radius;
                    if (this.y > canvas.height + this.radius) this.y = 0 - this.radius;
                }

                shoot() {
                    if (this.canShoot && bullets.length < BULLET_MAX) {
                        const bullet = new Bullet(
                            this.x + this.radius * Math.cos(this.angle),
                            this.y - this.radius * Math.sin(this.angle),
                            this.angle
                        );
                        bullets.push(bullet);
                        this.canShoot = false;
                        setTimeout(() => this.canShoot = true, 250); // Cooldown
                    }
                }

                explode() {
                    this.dead = true;
                    createExplosion(this.x, this.y, '#00ff00', PARTICLE_COUNT * 2);
                    lives--;
                    updateLives();
                    if (lives <= 0) {
                        gameOver();
                    } else {
                        setTimeout(resetShip, 2000);
                    }
                }
            }

            // --- Bullet Class ---
            class Bullet {
                constructor(x, y, angle) {
                    this.x = x;
                    this.y = y;
                    this.velX = BULLET_SPEED * Math.cos(angle);
                    this.velY = -BULLET_SPEED * Math.sin(angle);
                    this.radius = 2;
                    this.life = 100; // Frames
                }

                draw() {
                    ctx.fillStyle = '#00ff00';
                    ctx.beginPath();
                    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
                    ctx.fill();
                }

                update() {
                    this.x += this.velX;
                    this.y += this.velY;
                    this.life--;
                }
            }
            
            // --- Asteroid Class ---
            class Asteroid {
                constructor(x, y, radius) {
                    this.x = x || Math.random() * canvas.width;
                    this.y = y || Math.random() * canvas.height;
                    this.radius = radius || ASTEROID_SIZE / 2;
                    this.speed = ASTEROID_SPEED * (ASTEROID_SIZE / this.radius);
                    this.angle = Math.random() * Math.PI * 2;
                    this.velX = Math.random() * this.speed - this.speed / 2;
                    this.velY = Math.random() * this.speed - this.speed / 2;
                    this.vertices = [];
                    for (let i = 0; i < ASTEROID_VERTICES; i++) {
                        this.vertices.push(Math.random() * ASTEROID_JAG * 2 + 1 - ASTEROID_JAG);
                    }
                }

                draw() {
                    ctx.strokeStyle = '#00ff00';
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.moveTo(
                        this.x + this.radius * this.vertices[0] * Math.cos(this.angle),
                        this.y + this.radius * this.vertices[0] * Math.sin(this.angle)
                    );
                    for (let i = 1; i < ASTEROID_VERTICES; i++) {
                        ctx.lineTo(
                            this.x + this.radius * this.vertices[i] * Math.cos(this.angle + i * Math.PI * 2 / ASTEROID_VERTICES),
                            this.y + this.radius * this.vertices[i] * Math.sin(this.angle + i * Math.PI * 2 / ASTEROID_VERTICES)
                        );
                    }
                    ctx.closePath();
                    ctx.stroke();
                }

                update() {
                    this.x += this.velX;
                    this.y += this.velY;

                     // Handle screen wrapping
                    if (this.x < 0 - this.radius) this.x = canvas.width + this.radius;
                    if (this.x > canvas.width + this.radius) this.x = 0 - this.radius;
                    if (this.y < 0 - this.radius) this.y = canvas.height + this.radius;
                    if (this.y > canvas.height + this.radius) this.y = 0 - this.radius;
                }
            }

            // --- UFO Class ---
            class UFO {
                constructor() {
                    this.radius = UFO_SIZE / 2;
                    this.x = Math.random() < 0.5 ? 0 - this.radius : canvas.width + this.radius;
                    this.y = Math.random() * canvas.height;
                    this.velX = Math.random() < 0.5 ? UFO_SPEED : -UFO_SPEED;
                    this.velY = 0; // Moves horizontally
                    this.lastShotTime = Date.now();
                }

                draw() {
                    ctx.strokeStyle = '#ff00ff'; // Magenta color for UFO
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    // Top dome
                    ctx.arc(this.x, this.y - this.radius / 4, this.radius / 2, Math.PI, 2 * Math.PI);
                    // Main body
                    ctx.moveTo(this.x - this.radius, this.y);
                    ctx.lineTo(this.x + this.radius, this.y);
                    // Bottom part
                    ctx.moveTo(this.x - this.radius * 0.7, this.y);
                    ctx.lineTo(this.x, this.y + this.radius / 2);
                    ctx.lineTo(this.x + this.radius * 0.7, this.y);
                    ctx.closePath();
                    ctx.stroke();
                }

                update() {
                    this.x += this.velX;
                    
                    // Fire at player
                    if (Date.now() - this.lastShotTime > 1000 / (UFO_FIRE_RATE * (1 + score/5000)) && !player.dead) {
                        const angle = Math.atan2(player.y - this.y, player.x - this.x);
                        bullets.push(new Bullet(this.x, this.y, -angle)); // Note the angle inversion for bullets
                        this.lastShotTime = Date.now();
                    }
                }

                explode() {
                    updateScore(100);
                    createExplosion(this.x, this.y, '#ff00ff', PARTICLE_COUNT);
                    ufo = null;
                }
            }

            // --- Particle Class for Explosions ---
            class Particle {
                constructor(x, y, color) {
                    this.x = x;
                    this.y = y;
                    this.radius = Math.random() * 2 + 1;
                    this.color = color;
                    this.life = Math.ceil(PARTICLE_LIFESPAN * 60); // Lifespan in frames
                    const angle = Math.random() * Math.PI * 2;
                    const speed = Math.random() * 5 + 1;
                    this.velX = speed * Math.cos(angle);
                    this.velY = speed * Math.sin(angle);
                }

                draw() {
                    ctx.fillStyle = this.color;
                    ctx.globalAlpha = this.life / (PARTICLE_LIFESPAN * 60);
                    ctx.beginPath();
                    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.globalAlpha = 1.0;
                }

                update() {
                    this.x += this.velX;
                    this.y += this.velY;
                    this.life--;
                }
            }

            function createExplosion(x, y, color, count) {
                for(let i=0; i < count; i++) {
                    particles.push(new Particle(x, y, color));
                }
            }

            function initGame() {
                score = 0;
                lives = 3;
                highScore = localStorage.getItem('asteroidHighScore') || 0;
                highScoreEl.textContent = `HIGH SCORE: ${highScore}`;
                startHighScoreEl.textContent = `HIGH SCORE: ${highScore}`;
                updateScore(0);
                updateLives();
                player = new Ship();
                createAsteroids();
                bullets = [];
                particles = [];
                ufo = null; // Reset UFO
                isGameRunning = true;
                gameLoopId = requestAnimationFrame(gameLoop);
            }

            function resetShip() {
                player = new Ship();
                player.invincible = true;
                setTimeout(() => {
                    player.invincible = false;
                    player.blinkOn = true;
                }, SHIP_INVINCIBILITY_DUR * 1000);
            }
            
            function createAsteroids() {
                asteroids = [];
                for(let i = 0; i < ASTEROID_NUM + (score/1000); i++) {
                    let x, y;
                    do {
                       x = Math.random() * canvas.width;
                       y = Math.random() * canvas.height;
                    } while (distBetweenPoints(player.x, player.y, x, y) < ASTEROID_SIZE * 2 + player.radius)
                    asteroids.push(new Asteroid(x,y, ASTEROID_SIZE / 2));
                }
            }

            function updateScore(points) {
                score += points;
                scoreEl.textContent = `SCORE: ${score}`;
            }

            function updateLives() {
                livesEl.innerHTML = '';
                for (let i = 0; i < lives; i++) {
                    const lifeIcon = document.createElement('span');
                    lifeIcon.innerHTML = '▲'; // Using a simple triangle for ship icon
                    lifeIcon.style.marginRight = '8px';
                    lifeIcon.style.color = '#00ff00';
                    livesEl.appendChild(lifeIcon);
                }
            }

            function distBetweenPoints(x1, y1, x2, y2) {
                return Math.sqrt(Math.pow(x2 - x1, 2) + Math.pow(y2 - y1, 2));
            }
            
            function checkCollisions() {
                // Asteroid collisions
                for (let i = asteroids.length - 1; i >= 0; i--) {
                    const ast = asteroids[i];

                    // Ship vs asteroid
                    if (!player.invincible && !player.dead && distBetweenPoints(player.x, player.y, ast.x, ast.y) < player.radius + ast.radius) {
                        player.explode();
                        break; // Stop checking for this frame
                    }

                    // Bullet vs asteroid
                    for (let j = bullets.length - 1; j >= 0; j--) {
                        const bul = bullets[j];
                        if (distBetweenPoints(bul.x, bul.y, ast.x, ast.y) < ast.radius) {
                            // Create explosion
                            createExplosion(ast.x, ast.y, '#00ff00', PARTICLE_COUNT);

                            // Destroy asteroid
                            if (ast.radius > ASTEROID_SIZE / 4) {
                                asteroids.push(new Asteroid(ast.x, ast.y, ast.radius / 2));
                                asteroids.push(new Asteroid(ast.x, ast.y, ast.radius / 2));
                                updateScore(20);
                            } else {
                                updateScore(50);
                            }
                            asteroids.splice(i, 1);
                            bullets.splice(j, 1);
                            break; 
                        }
                    }
                }

                // UFO collisions
                if (ufo) {
                    // Player vs UFO
                    if (!player.invincible && !player.dead && distBetweenPoints(player.x, player.y, ufo.x, ufo.y) < player.radius + ufo.radius) {
                        player.explode();
                        ufo.explode();
                    }

                    // Bullet vs UFO
                    for (let j = bullets.length - 1; j >= 0; j--) {
                        const bul = bullets[j];
                        if (distBetweenPoints(bul.x, bul.y, ufo.x, ufo.y) < ufo.radius) {
                            ufo.explode();
                            bullets.splice(j, 1);
                            break;
                        }
                    }
                }
            }

            function gameLoop() {
                if (!isGameRunning) return;
                
                // --- Update ---
                player.update();

                if (ufo) {
                    ufo.update();
                    // Remove UFO if it goes off screen
                    if (ufo.x < 0 - ufo.radius || ufo.x > canvas.width + ufo.radius) {
                        ufo = null;
                    }
                } else {
                    // Spawn UFO
                    if (Math.random() < 0.0002 * (1 + score/5000)) {
                         ufo = new UFO();
                    }
                }

                bullets.forEach(b => b.update());
                bullets = bullets.filter(b => b.life > 0);
                
                asteroids.forEach(a => a.update());

                particles.forEach(p => p.update());
                particles = particles.filter(p => p.life > 0);

                // Check for collisions
                checkCollisions();

                // Respawn asteroids if all are destroyed
                if (asteroids.length === 0 && lives > 0) {
                    createAsteroids();
                }

                // --- Draw ---
                ctx.clearRect(0, 0, canvas.width, canvas.height);
                
                player.draw();
                if (ufo) ufo.draw();
                bullets.forEach(b => b.draw());
                asteroids.forEach(a => a.draw());
                particles.forEach(p => p.draw());

                gameLoopId = requestAnimationFrame(gameLoop);
            }
            
            function gameOver() {
                isGameRunning = false;
                cancelAnimationFrame(gameLoopId);
                player.dead = true;
                if (score > highScore) {
                    highScore = score;
                    localStorage.setItem('asteroidHighScore', highScore);
                    highScoreEl.textContent = `HIGH SCORE: ${highScore}`;
                }
                finalScoreEl.textContent = `FINAL SCORE: ${score}`;
                gameOverModal.style.display = 'block';
            }


            // --- Event Listeners ---
            const keys = {};
            document.addEventListener('keydown', (e) => {
                if (!isGameRunning) return;
                keys[e.code] = true;

                if (keys['ArrowUp'] || keys['KeyW']) player.thrusting = true;
                if (keys['ArrowLeft'] || keys['KeyA']) player.rotation = SHIP_TURN_SPEED;
                if (keys['ArrowRight'] || keys['KeyD']) player.rotation = -SHIP_TURN_SPEED;
                if (keys['Space']) player.shoot();
            });

            document.addEventListener('keyup', (e) => {
                if (!isGameRunning) return;
                keys[e.code] = false;

                if (!keys['ArrowUp'] && !keys['KeyW']) player.thrusting = false;
                if ((!keys['ArrowLeft'] && !keys['KeyA']) || (!keys['ArrowRight'] && !keys['KeyD'])) player.rotation = 0;
            });
            
            startButton.addEventListener('click', () => {
                startModal.style.display = 'none';
                initGame();
            });

            restartButton.addEventListener('click', () => {
                gameOverModal.style.display = 'none';
                initGame();
            });

            window.addEventListener('resize', () => {
                setCanvasSize();
                // We might need to reposition objects if we were to handle this more gracefully
                if (isGameRunning) {
                     gameOver(); // Simple restart on resize
                     startModal.style.display = 'block';
                     gameOverModal.style.display = 'none';
                } else {
                    highScore = localStorage.getItem('asteroidHighScore') || 0;
                    highScoreEl.textContent = `HIGH SCORE: ${highScore}`;
                    startHighScoreEl.textContent = `HIGH SCORE: ${highScore}`;
                }
            });
            
            // --- Initial Setup ---
            highScore = localStorage.getItem('asteroidHighScore') || 0;
            highScoreEl.textContent = `HIGH SCORE: ${highScore}`;
            startHighScoreEl.textContent = `HIGH SCORE: ${highScore}`;
            setCanvasSize();
        });