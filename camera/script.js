const video    = document.getElementById('video');
const canvas   = document.getElementById('canvas');
const ctx      = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const wrapEl   = document.getElementById('canvas-wrap');
const legendEl = document.getElementById('legend');
const hintEl   = document.getElementById('hint');
const startBtn = document.getElementById('start-btn');

const PINCH_THRESHOLD = 0.06;

const hand_state = {
  left:  { pinching: false, point: null },
  right: { pinching: false, point: null },
};

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function isPinching(landmarks) {
  return dist(landmarks[4], landmarks[8]) < PINCH_THRESHOLD;
}

function pinchPoint(landmarks) {
  const t = landmarks[4], i = landmarks[8];
  return { x: (t.x + i.x) / 2, y: (t.y + i.y) / 2 };
}

const CONNECTIONS = [
  [0,1],[1,2],[2,3],[3,4],
  [0,5],[5,6],[6,7],[7,8],
  [0,9],[9,10],[10,11],[11,12],
  [0,13],[13,14],[14,15],[15,16],
  [0,17],[17,18],[18,19],[19,20],
  [5,9],[9,13],[13,17],
];

function onResults(results) {                          // ← opens onResults
  const W = canvas.width;
  const H = canvas.height;

  ctx.save();
  ctx.clearRect(0, 0, W, H);
  ctx.scale(-1, 1);
  ctx.translate(-W, 0);
  ctx.drawImage(results.image, 0, 0, W, H);
  ctx.restore();

  hand_state.left.pinching  = false;
  hand_state.right.pinching = false;

  if (results.multiHandLandmarks && results.multiHandedness) {
    for (let i = 0; i < results.multiHandLandmarks.length; i++) { // ← opens for
      const landmarks  = results.multiHandLandmarks[i];
      const handedness = results.multiHandedness[i].label.toLowerCase();
      const pinch      = isPinching(landmarks);

      hand_state[handedness].pinching = pinch;

      if (pinch) {
        const pt = pinchPoint(landmarks);
        hand_state[handedness].point = { x: 1 - pt.x, y: pt.y };
      }

      // FIX 3: compare to 'right' not 'Right' — handedness is now lowercase
      const color       = handedness === 'right' ? '#4ade80' : '#60a5fa';
      const activeColor = '#f97316';

      // FIX 2: drawing loops are INSIDE the for loop so landmarks/color are in scope
      for (const [a, b] of CONNECTIONS) {
        const la = landmarks[a], lb = landmarks[b];
        ctx.beginPath();
        ctx.moveTo((1 - la.x) * W, la.y * H);
        ctx.lineTo((1 - lb.x) * W, lb.y * H);
        ctx.strokeStyle = color + '66';
        ctx.lineWidth   = 1.5;
        ctx.stroke();
      }

      for (const lm of landmarks) {
        ctx.beginPath();
        ctx.arc((1 - lm.x) * W, lm.y * H, 4, 0, Math.PI * 2);
        ctx.fillStyle = color + '99';
        ctx.fill();
      }

      for (const idx of [4, 8]) {
        const lm = landmarks[idx];
        ctx.beginPath();
        ctx.arc((1 - lm.x) * W, lm.y * H, 9, 0, Math.PI * 2);
        ctx.fillStyle = pinch ? activeColor : color;
        ctx.fill();
      }

      const thumb = landmarks[4], index = landmarks[8];
      ctx.beginPath();
      ctx.moveTo((1 - thumb.x) * W, thumb.y * H);
      ctx.lineTo((1 - index.x) * W, index.y * H);
      ctx.strokeStyle = pinch ? activeColor : color;
      ctx.lineWidth   = 2;
      ctx.stroke();

    }  // ← closes for
  }

  // FIX 1 & 4: box drawing is inside onResults, and lpt → lPt
  const rPt = hand_state.right.point;
  const lPt = hand_state.left.point;

  if (rPt && lPt && hand_state.right.pinching && hand_state.left.pinching) {
    const x1 = rPt.x * W, y1 = rPt.y * H;
    const x2 = lPt.x * W, y2 = lPt.y * H;
    const bx = Math.min(x1, x2);
    const by = Math.min(y1, y2);
    const bw = Math.abs(x2 - x1);
    const bh = Math.abs(y2 - y1);

    ctx.fillStyle = 'rgba(250, 204, 21, 0.07)';
    ctx.fillRect(bx, by, bw, bh);

    ctx.strokeStyle = '#facc15';
    ctx.lineWidth   = 2.5;
    ctx.setLineDash([8, 5]);
    ctx.strokeRect(bx, by, bw, bh);
    ctx.setLineDash([]);

    const label  = `${Math.round(bw)} × ${Math.round(bh)} px`;
    ctx.font      = '500 13px sans-serif';
    const labelY  = by > 20 ? by - 8 : by + bh + 18;
    ctx.fillStyle = '#facc15';
    ctx.fillText(label, bx + 4, labelY);

  } else {
    const pairs = [
      { state: hand_state.right, color: '#4ade80', label: 'Corner 1' },
      { state: hand_state.left,  color: '#60a5fa', label: 'Corner 2' },
    ];
    for (const { state, color, label } of pairs) {
      if (state.point && state.pinching) {
        const px = state.point.x * W;
        const py = state.point.y * H;
        ctx.beginPath();
        ctx.arc(px, py, 12, 0, Math.PI * 2);
        ctx.fillStyle = color + '44';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(px, py, 5, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.font      = '12px sans-serif';
        ctx.fillStyle = color;
        ctx.fillText(label, px + 14, py + 4);
      }
    }
  }

}  // ← closes onResults

async function startCam() {
  startBtn.style.display = 'none';
  statusEl.textContent   = 'Loading hand tracking model…';

  const hands = new Hands({
    locateFile: (file) =>
      `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`,
  });

  hands.setOptions({
    maxNumHands: 2,
    modelComplexity: 1,
    minDetectionConfidence: 0.7,
    minTrackingConfidence: 0.5,
  });

  hands.onResults(onResults);

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: 640, height: 480 },
    });

    video.srcObject = stream;
    await new Promise((resolve) => (video.onloadedmetadata = resolve));

    canvas.width  = video.videoWidth;
    canvas.height = video.videoHeight;

    wrapEl.style.display   = 'block';
    legendEl.style.display = 'flex';
    hintEl.style.display   = 'block';
    statusEl.textContent   = 'Hand tracking active';

    const camera = new Camera(video, {
      onFrame: async () => {
        await hands.send({ image: video });
      },
      width: 640,
      height: 480,
    });

    camera.start();
    setTimeout(() => { statusEl.textContent = ''; }, 2000);

  } catch (err) {
    statusEl.textContent   = 'Camera access denied or unavailable.';
    startBtn.style.display = 'block';
    startBtn.textContent   = 'Try again';
    console.error(err);
  }
}