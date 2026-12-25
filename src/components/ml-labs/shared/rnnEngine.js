// Vanilla RNN & Backpropagation Through Time (BPTT) Engine
// Unifies CSE 3203 notation (w1, w2, b1, w3, b2) & UofT Lecture 15 (u, w, v)

export const RNN_PRESETS = {
  stock: {
    id: 'stock',
    label: 'Stock Forecast (CSE 3203)',
    description:
      'Matches Lecture Figure 2: unrolls 3 days (Day Before Yesterday, Yesterday, Today) and projects only the final hidden state y₃ to predict Tomorrow.',
    labels: ['Day -2', 'Yesterday', 'Today'],
    inputs: [1.0, 0.5, 1.5],
    targets: [0.5, 1.5, 2.0],
    hiddenAct: 'relu',
    outputAct: 'linear',
    readoutMode: 'final',
    h0: 0,
    learningRate: 0.05,
    params: { w1: 1.0, w2: 0.5, b1: 0.0, w3: 1.2, b2: 0.1 }
  },
  cumsum: {
    id: 'cumsum',
    label: 'Cumulative Sum (UofT Ex 1)',
    description:
      'Matches Roger Grosse Lecture 15 Example 1: linear RNN with w₁=1, w₂=1, w₃=1 sums its inputs over time to output [2.0, 1.5, 2.5, 3.5].',
    labels: ['T=1', 'T=2', 'T=3', 'T=4'],
    inputs: [2.0, -0.5, 1.0, 1.0],
    targets: [2.0, 1.5, 2.5, 3.5],
    hiddenAct: 'linear',
    outputAct: 'linear',
    readoutMode: 'all',
    h0: 0,
    learningRate: 0.02,
    params: { w1: 1.0, w2: 1.0, b1: 0.0, w3: 1.0, b2: 0.0 }
  },
  vanishing: {
    id: 'vanishing',
    label: 'Vanishing Gradient (|w₂| < 1)',
    description:
      'With |w₂| = 0.35 and tanh activation, gradients decay exponentially as they travel backward in time—showing why early steps stop learning.',
    labels: ['t=1', 't=2', 't=3', 't=4', 't=5'],
    inputs: [1.0, 0.8, 0.4, 0.9, 1.2],
    targets: [0.5, 0.5, 0.5, 0.5, 1.5],
    hiddenAct: 'tanh',
    outputAct: 'linear',
    readoutMode: 'final',
    h0: 0,
    learningRate: 0.08,
    params: { w1: 0.8, w2: 0.35, b1: 0.0, w3: 1.0, b2: 0.0 }
  },
  exploding: {
    id: 'exploding',
    label: 'Exploding Gradient (|w₂| > 1)',
    description:
      'With |w₂| = 1.8 and ReLU activation, each backward step multiplies the gradient by 1.8—causing exponential growth proportional to (w₂)^(T−1).',
    labels: ['t=1', 't=2', 't=3', 't=4', 't=5'],
    inputs: [0.5, 0.5, 0.5, 0.5, 0.5],
    targets: [0.5, 0.5, 0.5, 0.5, 1.0],
    hiddenAct: 'relu',
    outputAct: 'linear',
    readoutMode: 'final',
    h0: 0,
    learningRate: 0.005,
    params: { w1: 0.6, w2: 1.8, b1: 0.0, w3: 1.0, b2: 0.0 }
  }
};

export function evalRNNAct(type, z) {
  switch (type) {
    case 'relu':
      return z > 0 ? z : 0;
    case 'tanh':
      return Math.tanh(z);
    case 'sigmoid': {
      const clamped = Math.max(-25, Math.min(25, z));
      return 1 / (1 + Math.exp(-clamped));
    }
    case 'linear':
    default:
      return z;
  }
}

export function evalRNNActDeriv(type, z, a) {
  switch (type) {
    case 'relu':
      return z > 0 ? 1 : 0;
    case 'tanh':
      return 1 - a * a;
    case 'sigmoid':
      return a * (1 - a);
    case 'linear':
    default:
      return 1;
  }
}

function fmtSignParen(n, digits = 3) {
  const v = Number(n) || 0;
  return v < 0 ? `(${v.toFixed(digits)})` : v.toFixed(digits);
}

/**
 * Runs complete forward pass and Backpropagation Through Time (BPTT)
 * matching CSE 3203 Notes & Roger Grosse Lecture 15 (Equations 3–14).
 */
export function runRNNForwardAndBPTT({
  inputs,
  targets,
  labels = [],
  params,
  h0 = 0,
  hiddenAct = 'relu',
  outputAct = 'linear',
  readoutMode = 'final'
}) {
  const T = inputs.length;
  const { w1, w2, b1, w3, b2 } = params;

  const steps = [];
  let prevH = Number(h0) || 0;

  // 1. Forward Pass (t = 1..T)
  for (let i = 0; i < T; i++) {
    const t = i + 1;
    const x = Number(inputs[i]) || 0;
    const target = Number(targets[i]) || 0;
    const activeReadout = readoutMode === 'all' || t === T;

    const termInput = w1 * x;
    const termRec = w2 * prevH;
    const z = termInput + termRec + b1;
    const h = evalRNNAct(hiddenAct, z);

    const r = w3 * h + b2;
    const yHat = evalRNNAct(outputAct, r);

    const loss = activeReadout ? 0.5 * (yHat - target) ** 2 : 0;

    steps.push({
      t,
      label: labels[i] || `t=${t}`,
      x,
      target,
      hPrev: prevH,
      termInput,
      termRec,
      z,
      h,
      r,
      yHat,
      activeReadout,
      loss,
      zExpr: `(${w1.toFixed(2)})(${x.toFixed(2)}) + (${w2.toFixed(2)})(${prevH.toFixed(2)}) + ${fmtSignParen(b1, 2)} = ${termInput.toFixed(3)} + ${termRec.toFixed(3)} + ${fmtSignParen(b1, 2)} = ${z.toFixed(3)}`,
      rExpr: `(${w3.toFixed(2)})(${h.toFixed(3)}) + ${fmtSignParen(b2, 2)} = ${r.toFixed(3)}`,
      // Populated during BPTT pass
      yBar: 0,
      rBar: 0,
      phiOutDeriv: 1,
      fromReadout: 0,
      fromFuture: 0,
      hBar: 0,
      phiDeriv: 1,
      zBar: 0,
      hBarExpr: ''
    });

    prevH = h;
  }

  const totalLoss = steps.reduce((acc, s) => acc + s.loss, 0);

  // 2. Backward Pass Through Time (t = T down to 1, Grosse Eq. 7–11)
  let nextZBar = 0;
  for (let i = T - 1; i >= 0; i--) {
    const s = steps[i];
    const yBar = s.activeReadout ? s.yHat - s.target : 0;
    const phiOutDeriv = evalRNNActDeriv(outputAct, s.r, s.yHat);
    const rBar = yBar * phiOutDeriv;

    const fromReadout = rBar * w3;
    const fromFuture = i < T - 1 ? nextZBar * w2 : 0;
    const hBar = fromReadout + fromFuture;

    const phiDeriv = evalRNNActDeriv(hiddenAct, s.z, s.h);
    const zBar = hBar * phiDeriv;

    s.yBar = yBar;
    s.phiOutDeriv = phiOutDeriv;
    s.rBar = rBar;
    s.fromReadout = fromReadout;
    s.fromFuture = fromFuture;
    s.hBar = hBar;
    s.phiDeriv = phiDeriv;
    s.zBar = zBar;
    s.hBarExpr =
      i < T - 1
        ? `${fmtSignParen(rBar)}×${fmtSignParen(w3, 2)} + ${fmtSignParen(nextZBar)}×${fmtSignParen(w2, 2)} = ${fromReadout.toFixed(3)} + ${fromFuture.toFixed(3)} = ${hBar.toFixed(4)}`
        : `${fmtSignParen(rBar)}×${fmtSignParen(w3, 2)} = ${hBar.toFixed(4)} (no t+1)`;

    nextZBar = zBar;
  }

  // 3. Shared Parameter Gradients (Grosse Eq. 12–14)
  const w1Terms = steps.map((s) => ({
    t: s.t,
    label: `${fmtSignParen(s.zBar)}×${fmtSignParen(s.x, 2)}`,
    value: s.zBar * s.x
  }));
  const b1Terms = steps.map((s) => ({
    t: s.t,
    label: `${s.zBar.toFixed(3)}`,
    value: s.zBar
  }));
  const w3Terms = steps.map((s) => ({
    t: s.t,
    label: `${fmtSignParen(s.rBar)}×${fmtSignParen(s.h)}`,
    value: s.rBar * s.h
  }));
  const b2Terms = steps.map((s) => ({
    t: s.t,
    label: `${s.rBar.toFixed(3)}`,
    value: s.rBar
  }));
  // Note: when h0 === 0, the z̄_1 · h0 term is 0, reducing to the T-1 terms (Grosse Eq. 14).
  const w2Terms = [];
  if (Math.abs(Number(h0) || 0) > 1e-12) {
    w2Terms.push({
      t: 0,
      label: `z̄_1·h_0 = ${fmtSignParen(steps[0].zBar)}×${fmtSignParen(h0)}`,
      value: steps[0].zBar * (Number(h0) || 0)
    });
  }
  for (let i = 0; i < T - 1; i++) {
    const val = steps[i + 1].zBar * steps[i].h;
    w2Terms.push({
      t: i + 1,
      label: `z̄_${i + 2}·h_${i + 1} = ${fmtSignParen(steps[i + 1].zBar)}×${fmtSignParen(steps[i].h)}`,
      value: val
    });
  }

  const sumArr = (arr) => arr.reduce((acc, item) => acc + item.value, 0);

  const grads = {
    w1: sumArr(w1Terms),
    b1: sumArr(b1Terms),
    w2: sumArr(w2Terms),
    w3: sumArr(w3Terms),
    b2: sumArr(b2Terms)
  };

  // 4. Vanishing / Exploding Gradient Scaling Analysis: |w2|^k
  const absW2 = Math.abs(w2);
  let regime = 'Stable';
  let regimeDesc = 'Gradient magnitude stays balanced across time steps (|w₂| ≈ 1).';
  if (absW2 < 0.85) {
    regime = 'Vanishing';
    regimeDesc = 'Exponential decay toward zero as |w₂| < 1; early inputs lose learning signal.';
  } else if (absW2 > 1.15) {
    regime = 'Exploding';
    regimeDesc = 'Exponential growth as |w₂| > 1; repeated multiplication risks overflow & instability.';
  }

  const gradientScaling = [];
  for (let k = 0; k <= 9; k++) {
    gradientScaling.push({
      stepBack: k,
      factor: absW2 ** k
    });
  }

  return {
    steps,
    totalLoss,
    grads,
    terms: {
      w1: w1Terms,
      b1: b1Terms,
      w2: w2Terms,
      w3: w3Terms,
      b2: b2Terms
    },
    regime,
    regimeDesc,
    gradientScaling
  };
}

function clampParam(v) {
  if (!Number.isFinite(v)) return 0;
  return Number(Math.max(-20, Math.min(20, v)).toFixed(4));
}

export function applyRNNBPTTUpdate(params, grads, learningRate = 0.05) {
  return {
    w1: clampParam(params.w1 - learningRate * grads.w1),
    w2: clampParam(params.w2 - learningRate * grads.w2),
    b1: clampParam(params.b1 - learningRate * grads.b1),
    w3: clampParam(params.w3 - learningRate * grads.w3),
    b2: clampParam(params.b2 - learningRate * grads.b2)
  };
}
