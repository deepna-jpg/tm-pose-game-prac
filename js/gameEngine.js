/**
 * gameEngine.js
 * Pose Driver: Fuel Rush
 *
 * Core game logic for the lane-based survival racing game.
 * Manages state: Fuel, Distance, Speed, Objects, and Player Lane.
 */

class GameEngine {
  constructor() {
    this.reset();

    // Config
    // Config
    // Canvas Width: 600px. Road: 150px ~ 450px (Width 300).
    // Lanes centered at: 200, 300, 400
    this.LANES = [200, 300, 400];
    this.LANE_WIDTH = 100;

    // Callbacks
    this.onFuelChange = null;
    this.onDistanceChange = null;
    this.onGameStateChange = null; // (state, metadata)
    this.onBoostChange = null; // (isBoosting)
  }

  reset() {
    this.state = 'IDLE'; // IDLE, READY, PLAYING, GAMEOVER

    // Player State
    this.playerLane = 1; // 0, 1, 2
    this.playerX = 300; // Center of 600px canvas
    this.targetX = 300;

    // Game Stats
    this.fuel = 100;
    this.distance = 0;
    this.level = 1;
    this.baseSpeed = 200; // pixels per second
    this.currentSpeed = 200;

    // Boost State
    this.isBoosting = false;
    this.boostTimer = 0;
    this.superSpeedMultiplier = 2.0;

    // Objects
    this.objects = []; // { type: 'OBSTACLE'|'FUEL'|'SUPER', lane: 0-2, y: number, id: number }
    this.spawnTimer = 0;
    this.nextSpawnInterval = 1.0;
  }

  /**
   * Start the game properly with a countdown phase
   */
  init() {
    this.reset();
    this.setState('READY');

    // 3 seconds countdown
    let countdown = 3;
    const interval = setInterval(() => {
      if (this.onGameStateChange) this.onGameStateChange('READY', countdown);
      countdown--;
      if (countdown < 0) {
        clearInterval(interval);
        this.start();
      }
    }, 1000);
  }

  start() {
    this.setState('PLAYING');
    this.lastTime = performance.now();
    this.gameLoop();
  }

  stop() {
    this.setState('GAMEOVER');
  }

  setState(newState) {
    this.state = newState;
    if (this.onGameStateChange) {
      this.onGameStateChange(newState, {
        score: Math.floor(this.distance),
        fuel: this.fuel
      });
    }
  }

  /**
   * Called every animation frame
   * @param {number} timestamp 
   */
  update(deltaTime) {
    if (this.state !== 'PLAYING') return;

    // 1. Update Distance
    const moveDist = this.currentSpeed * deltaTime;
    this.distance += moveDist * 0.1; // Scale down for meters

    // Update Level based on distance (every 500m)
    const newLevel = Math.floor(this.distance / 500) + 1;
    if (newLevel !== this.level) {
      this.level = newLevel;
      // Optional: Trigger level up event if needed
    }

    if (this.onDistanceChange) this.onDistanceChange(Math.floor(this.distance));

    // 2. Update Fuel
    if (this.isBoosting) {
      this.boostTimer -= deltaTime;
      if (this.boostTimer <= 0) {
        this.endBoost();
      }
    } else {
      // Fuel consumption increases with distance/speed
      const consumptionRate = 3.0 + (this.distance * 0.001);
      this.fuel -= consumptionRate * deltaTime;
      if (this.fuel <= 0) {
        this.fuel = 0;
        this.stop();
      }
    }
    if (this.onFuelChange) this.onFuelChange(this.fuel);

    // 3. Update Player Position (Lerp)
    // Use properties from config (LANES) instead of manual calc
    this.targetX = this.LANES[this.playerLane];
    // Smooth factor 10.0 means fast response, but smooth
    this.playerX += (this.targetX - this.playerX) * 10.0 * deltaTime;

    // 4. Object Spawning
    this.spawnTimer -= deltaTime;
    if (this.spawnTimer <= 0) {
      this.spawnObject();
      this.spawnTimer = this.nextSpawnInterval / (1 + this.distance * 0.0005); // Spawn faster over time
    }

    // 5. Update Objects & Collision
    this.updateObjects(deltaTime);
  }

  spawnObject() {
    const lane = Math.floor(Math.random() * 3);
    const typeRoll = Math.random();
    let type = 'OBSTACLE';

    // Adjusted Balance: 
    // 8% Super Charger
    // 50% Fuel (Increased from 30%)
    // 42% Obstacle
    if (typeRoll < 0.08) type = 'SUPER';
    else if (typeRoll < 0.58) type = 'FUEL';

    // Prevent spawning on top of each other (simple check)
    // For now just push
    this.objects.push({
      type: type,
      lane: lane,
      y: -50, // Start above screen
      width: 40,
      height: 40
    });
  }

  updateObjects(deltaTime) {
    for (let i = this.objects.length - 1; i >= 0; i--) {
      const obj = this.objects[i];
      obj.y += this.currentSpeed * deltaTime;

      // Collision Check (Simple AABB)
      const playerY = 350; // Updated for 600x450 screen

      // Hitbox check
      if (
        obj.type !== 'EXPLOSION' &&
        obj.lane === this.playerLane &&
        obj.y > playerY - 40 &&
        obj.y < playerY + 40
      ) {
        this.handleCollision(obj, i);
        continue;
      }

      // Out of bounds (Screen Height 450)
      if (obj.y > 500) {
        this.objects.splice(i, 1);
      }
    }
  }

  handleCollision(obj, index) {
    if (obj.type === 'FUEL') {
      this.objects.splice(index, 1);
      this.fuel = Math.min(100, this.fuel + 20);
    } else if (obj.type === 'SUPER') {
      this.objects.splice(index, 1);
      this.startBoost();
    } else if (obj.type === 'OBSTACLE') {
      if (this.isBoosting) {
        // Destroy Obstacle! Visual Effect
        obj.type = 'EXPLOSION';
        // It will move down and disappear naturally
      } else {
        this.objects.splice(index, 1);
        this.fuel -= 15;
        this.currentSpeed *= 0.5; // Temporarily slow down
        setTimeout(() => { if (!this.isBoosting) this.currentSpeed = this.baseSpeed; }, 500);
      }
    }
  }

  startBoost() {
    this.isBoosting = true;
    this.boostTimer = 5.0; // 5 seconds
    this.currentSpeed = this.baseSpeed * this.superSpeedMultiplier;
    if (this.onBoostChange) this.onBoostChange(true);
  }

  endBoost() {
    this.isBoosting = false;
    this.currentSpeed = this.baseSpeed;
    if (this.onBoostChange) this.onBoostChange(false);
  }

  // Input Handler
  setTargetLane(poseName) {
    if (poseName === 'Left') this.playerLane = 0;
    else if (poseName === 'Center') this.playerLane = 1;
    else if (poseName === 'Right') this.playerLane = 2;
  }
}

window.GameEngine = GameEngine;
