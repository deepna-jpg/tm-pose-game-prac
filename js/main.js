/**
 * main.js
 * Pose Driver: Fuel Rush
 * Multi-lane racing game controlled by head pose.
 */

let poseEngine, gameEngine, stabilizer;
let ctx, canvas;
let lastFrameTime = 0;
let animationId;

// Label Mapping (Korean -> Game Commands)
const LABEL_MAP = {
  "왼쪽": "Left",
  "오른쪽": "Right",
  "정면": "Center",
  "위": "Center", // Fallback
  "아래": "Center" // Fallback
};

async function init() {
  const startBtn = document.getElementById("startBtn");
  startBtn.disabled = true;
  startBtn.innerText = "Loading...";

  try {
    // 1. Initialize Engines
    canvas = document.getElementById("canvas");
    ctx = canvas.getContext("2d");

    // Canvas Size
    canvas.width = 600; // Larger Screen
    canvas.height = 450;

    if (!poseEngine) {
      poseEngine = new PoseEngine("./my_model/");
      await poseEngine.init({ size: 200, flip: true });

      // Append Webcam Canvas to Left Panel
      const webcamContainer = document.getElementById('webcam-container');
      if (webcamContainer && poseEngine.webcam && poseEngine.webcam.canvas) {
        webcamContainer.appendChild(poseEngine.webcam.canvas);
      }

      stabilizer = new PredictionStabilizer({ threshold: 0.75, smoothingFrames: 3 });

      poseEngine.setPredictionCallback(handlePrediction);
      poseEngine.setDrawCallback(drawPose); // Set draw callback
      poseEngine.start();
    }

    if (!gameEngine) {
      gameEngine = new GameEngine();
      setupGameCallbacks();
    }

    // 2. Start Game Logic
    document.getElementById("game-hud").style.display = "block";
    document.getElementById("overlay").style.display = "none";

    gameEngine.init(); // Starts 'READY' phase

    // Start Render Loop
    if (!animationId) {
      lastFrameTime = performance.now();
      requestAnimationFrame(gameLoop);
    }

  } catch (error) {
    console.error(error);
    alert("Error loading model: " + error);
    startBtn.disabled = false;
    startBtn.innerText = "Start Game";
  }
}

function stop() {
  if (gameEngine) gameEngine.stop();
  cancelAnimationFrame(animationId);
  animationId = null;
}

function setupGameCallbacks() {
  gameEngine.onGameStateChange = (state, meta) => {
    const overlay = document.getElementById("overlay");
    const title = document.getElementById("overlay-title");
    const msg = document.getElementById("overlay-msg");
    const btn = document.getElementById("startBtn");

    if (state === 'READY') {
      overlay.style.display = "flex";
      title.innerText = "Get Ready!";
      title.style.color = "#fff";
      msg.innerText = meta + ""; // Countdown number
      btn.style.display = "none";
    } else if (state === 'PLAYING') {
      overlay.style.display = "none";
    } else if (state === 'GAMEOVER') {
      overlay.style.display = "flex";
      title.innerText = "GAME OVER";
      title.style.color = "#ff4d4d";
      msg.innerHTML = `Distance: ${meta.score}m<br>Fuel Empty!`;
      btn.style.display = "block";
      btn.innerText = "Try Again";
      btn.disabled = false;
    }
  };

  gameEngine.onFuelChange = (fuel) => {
    const bar = document.getElementById("fuel-fill");
    bar.style.width = Math.max(0, Math.min(100, fuel)) + "%";
    // Color change based on fuel
    if (fuel < 20) bar.style.backgroundColor = "#ff0000";
    else bar.style.backgroundColor = ""; // Reset to gradient
  };

  gameEngine.onDistanceChange = (dist) => {
    document.getElementById("distance-display").innerText = dist + "m";
  };

  gameEngine.onBoostChange = (isBoosting) => {
    const container = document.querySelector('.canvas-container');
    if (isBoosting) container.classList.add('boosting');
    else container.classList.remove('boosting');
  };
}

function handlePrediction(predictions) {
  // 1. Stabilize
  // Lower threshold (0.85 -> 0.75) to make it easier to trigger
  const stabilized = stabilizer.stabilize(predictions);

  // Logic: If stabilizer returns nothing (low confidence), 
  // it means the user is likely in transition or "undefined" state.
  // In many cases, this is "Center/Neutral". So we default to Center.
  let className = stabilized.className;
  if (!className) {
    className = "정면"; // Default to Center if unsure
  }

  // 2. Map Label
  const command = LABEL_MAP[className] || "Center";

  // 3. Send to Game Engine
  if (gameEngine) {
    gameEngine.setTargetLane(command);
  }
}

function gameLoop(timestamp) {
  let deltaTime = (timestamp - lastFrameTime) / 1000;
  lastFrameTime = timestamp;

  // Clamp deltaTime to max 0.1s to prevent huge jumps during lag
  if (deltaTime > 0.1) deltaTime = 0.1;

  if (gameEngine) {
    gameEngine.update(deltaTime);
    render(ctx);
  }

  animationId = requestAnimationFrame(gameLoop);
}

// Visual Assets (Emojis)
const ASSETS = {
  PLAYER: "🚘",
  FUEL: "⛽",
  SUPER: "⚡",
  OBSTACLE: "🚧",
  EXPLOSION: "💥"
};

const THEMES = {
  1: { // Desert
    bg: "#edc9af", // Desert Sand
    road: "#333",
    decor: ["🌵", "🪨", "🦂", "🦴"],
    laneColor: "rgba(255, 255, 255, 0.2)"
  },
  2: { // Neon City
    bg: "#1a1a2e", // Midnight Blue
    road: "#16213e",
    decor: ["🏢", "💡", "✨", "🏪"],
    laneColor: "rgba(0, 234, 255, 0.3)"
  },
  3: { // Flower Road
    bg: "#fffaa0", // Pastel Yellow
    road: "#52b788",
    decor: ["🌻", "🌷", "🦋", "🌸"],
    laneColor: "rgba(255, 255, 255, 0.4)"
  }
};

/**
 * Draw Pose Skeleton on the Webcam Canvas
 */
function drawPose(pose) {
  if (poseEngine.webcam && poseEngine.webcam.canvas) {
    const ctx = poseEngine.webcam.canvas.getContext('2d');
    if (pose) {
      const minPartConfidence = 0.5;
      tmPose.drawKeypoints(pose.keypoints, minPartConfidence, ctx);
      tmPose.drawSkeleton(pose.keypoints, minPartConfidence, ctx);
    }
  }
}

function render(ctx) {
  const W = canvas.width;
  const H = canvas.height;

  // Determine Theme
  const currentLevel = gameEngine ? gameEngine.level : 1;
  const themeIndex = ((currentLevel - 1) % 3) + 1;
  const theme = THEMES[themeIndex];

  // 1. Draw Scenery (Background)
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, 150, H); // Left
  ctx.fillRect(450, 0, 150, H); // Right

  // 1.1 Draw Scrolling Decor
  const scrollY = (gameEngine ? gameEngine.distance * 10 : 0) % 100;
  ctx.font = "24px Arial";
  ctx.textAlign = "center";

  for (let i = -1; i < 6; i++) {
    const y = (i * 80) + scrollY;
    const decorL = theme.decor[0];
    const decorR = theme.decor[1] || theme.decor[0];
    ctx.fillText(decorL, 75, y);
    ctx.fillText(decorR, 525, y);
  }

  // 2. Draw Road
  ctx.fillStyle = theme.road;
  ctx.fillRect(150, 0, 300, H); // Road Center (Width 300)

  // Draw Lanes
  ctx.strokeStyle = theme.laneColor;
  ctx.setLineDash([20, 20]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(250, 0);
  ctx.lineTo(250, H);
  ctx.moveTo(350, 0);
  ctx.lineTo(350, H);
  ctx.stroke();
  ctx.setLineDash([]);

  if (!gameEngine) return;

  // Draw Objects
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "30px Arial";

  gameEngine.objects.forEach(obj => {
    let icon = ASSETS.OBSTACLE;
    if (obj.type === 'FUEL') icon = ASSETS.FUEL;
    else if (obj.type === 'SUPER') icon = ASSETS.SUPER;
    else if (obj.type === 'EXPLOSION') icon = ASSETS.EXPLOSION;

    // Determine Visual X based on Lane
    // Logic: 150 (Offset) + Lane Center
    // Lanes: 0->50, 1->150, 2->250 relative to road
    // gameEngine.LANE_WIDTH = 100
    const laneX = (obj.lane * gameEngine.LANE_WIDTH) + (gameEngine.LANE_WIDTH / 2) + 150; // +150 Offset
    ctx.fillText(icon, laneX, obj.y);
  });

  // Draw Player
  ctx.font = "40px Arial";
  // PlayerX is already in global coords (updated in gameEngine)
  ctx.fillText(ASSETS.PLAYER, gameEngine.playerX, 250);
}
