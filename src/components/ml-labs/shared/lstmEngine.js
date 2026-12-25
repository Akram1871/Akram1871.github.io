// Long Short-Term Memory (LSTM) Cell Forward Pass Engine
// Directly aligned with CSE 3203 Lecture Notes (Md. Akram Hossain, Pages 1–4)

export const LECTURE_LSTM_PARAMS = {
  forget: { wh: 1.2, wx: 0.5, b: 0.4 },
  input: { wh: 0.8, wx: 0.6, b: -0.6 },
  candidate: { wh: 1.0, wx: 0.3, b: -0.6 },
  output: { wh: 2.0, wx: -0.25, b: 1.0 }
};

export const LSTM_PRESETS = {
  lectureWorked: {
    id: 'lectureWorked',
    label: 'CSE 3203 Worked Example (t)',
    description:
      'Exact scalar example from Table 1 (Pages 2–3): C_{t−1}=1.50, h_{t−1}=0.50, x_t=2.00 → C_t ≈ 1.660, h_t ≈ 0.761.',
    cPrev: 1.5,
    hPrev: 0.5,
    x: 2.0,
    params: LECTURE_LSTM_PARAMS
  },
  practiceProb1: {
    id: 'practiceProb1',
    label: 'Practice Problem 1 (t+1, x=0)',
    description:
      'Follow-up exercise from Page 4: advances to t+1 with C_t=1.660, h_t=0.761, and x_{t+1}=0.00. Notice o_{t+1} increases because W_{ox} = −0.25!',
    cPrev: 1.66,
    hPrev: 0.761,
    x: 0.0,
    params: LECTURE_LSTM_PARAMS
  },
  forgetOverwrite: {
    id: 'forgetOverwrite',
    label: 'Forget & Overwrite Gate',
    description:
      'Negative forget bias (b_f = −3.0) flushes prior long-term memory while high input bias (b_i = +2.5) writes the new candidate directly into C_t.',
    cPrev: 2.0,
    hPrev: 0.5,
    x: 2.5,
    params: {
      forget: { wh: 0.4, wx: 0.2, b: -3.0 },
      input: { wh: 0.5, wx: 0.5, b: 2.5 },
      candidate: { wh: 0.6, wx: 0.8, b: 0.2 },
      output: { wh: 1.0, wx: 0.4, b: 0.5 }
    }
  },
  memoryHighway: {
    id: 'memoryHighway',
    label: 'Long-Term Memory Highway',
    description:
      'High forget gate (≈ 97% retained) and closed input gate (≈ 2%) show the constant-error-carousel pathway: C_t passes forward almost untouched.',
    cPrev: 1.8,
    hPrev: 0.2,
    x: -1.5,
    params: {
      forget: { wh: 0.5, wx: 0.1, b: 3.5 },
      input: { wh: 0.3, wx: 0.2, b: -3.5 },
      candidate: { wh: 1.0, wx: 1.0, b: 0.0 },
      output: { wh: 0.8, wx: 0.1, b: 0.8 }
    }
  }
};

export function sigmoid(z) {
  const clamped = Math.max(-30, Math.min(30, z));
  return 1 / (1 + Math.exp(-clamped));
}

function fmtParen(v, digits = 2) {
  const n = Number(v) || 0;
  return n < 0 ? `(${n.toFixed(digits)})` : n.toFixed(digits);
}

/**
 * Computes every scalar intermediate and formatted derivation string for one LSTM cell step.
 */
export function computeLSTMCellStep(cPrev, hPrev, x, params) {
  const cp = Number(cPrev) || 0;
  const hp = Number(hPrev) || 0;
  const xt = Number(x) || 0;

  const { forget, input, candidate, output } = params;

  // 1. Forget Gate
  const zfH = forget.wh * hp;
  const zfX = forget.wx * xt;
  const zf = zfH + zfX + forget.b;
  const ft = sigmoid(zf);
  const retainedMemory = cp * ft;

  // 2. Input Gate & Candidate Long-Term Memory
  const ziH = input.wh * hp;
  const ziX = input.wx * xt;
  const zi = ziH + ziX + input.b;
  const it = sigmoid(zi);

  const zcH = candidate.wh * hp;
  const zcX = candidate.wx * xt;
  const zc = zcH + zcX + candidate.b;
  const cTilde = Math.tanh(zc);

  const gatedCandidate = it * cTilde;

  // 3. Cell State Update (Long-Term Memory Highway)
  const ct = retainedMemory + gatedCandidate;

  // 4. Output Gate & Hidden State Update (Short-Term Memory)
  const zoH = output.wh * hp;
  const zoX = output.wx * xt;
  const zo = zoH + zoX + output.b;
  const ot = sigmoid(zo);
  const tanhCt = Math.tanh(ct);
  const ht = ot * tanhCt;

  const forgetPct = ft * 100;
  const inputPct = it * 100;
  const outputPct = ot * 100;

  const summaryRows = [
    {
      quantity: 'Previous Cell State',
      symbol: 'Cₜ₋₁',
      value: cp,
      role: 'Incoming long-term memory'
    },
    {
      quantity: 'Previous Hidden State',
      symbol: 'hₜ₋₁',
      value: hp,
      role: 'Incoming short-term memory'
    },
    {
      quantity: 'Current Input',
      symbol: 'xₜ',
      value: xt,
      role: 'External observation at time t'
    },
    {
      quantity: 'Forget Gate',
      symbol: 'fₜ',
      value: ft,
      role: `Retains ${forgetPct.toFixed(1)}% of prior cell state`
    },
    {
      quantity: 'Input Gate',
      symbol: 'iₜ',
      value: it,
      role: `Writes ${inputPct.toFixed(1)}% of candidate memory`
    },
    {
      quantity: 'Candidate Memory',
      symbol: 'C̃ₜ',
      value: cTilde,
      role: 'Proposed additive cell update'
    },
    {
      quantity: 'Updated Cell State',
      symbol: 'Cₜ',
      value: ct,
      role: 'New long-term memory passed to t + 1',
      highlight: true
    },
    {
      quantity: 'Output Gate',
      symbol: 'oₜ',
      value: ot,
      role: `Exposes ${outputPct.toFixed(1)}% of tanh(Cₜ)`
    },
    {
      quantity: 'Updated Hidden State',
      symbol: 'hₜ',
      value: ht,
      role: 'New short-term memory and cell output',
      highlight: true
    }
  ];

  return {
    cPrev: cp,
    hPrev: hp,
    x: xt,
    zf,
    ft,
    retainedMemory,
    zi,
    it,
    zc,
    cTilde,
    gatedCandidate,
    ct,
    zo,
    ot,
    tanhCt,
    ht,
    forgetPct,
    inputPct,
    outputPct,
    derivations: {
      zfSubst: `(${forget.wh.toFixed(2)})(${hp.toFixed(2)}) + (${forget.wx.toFixed(2)})(${xt.toFixed(2)}) + ${fmtParen(forget.b)} = ${zfH.toFixed(2)} + ${zfX.toFixed(2)} + ${fmtParen(forget.b)} = ${zf.toFixed(2)}`,
      ftSubst: `σ(${zf.toFixed(2)}) = 1 / (1 + e^${fmtParen(-zf)}) = ${ft.toFixed(3)}`,
      retainedSubst: `${cp.toFixed(2)} × ${ft.toFixed(3)} = ${retainedMemory.toFixed(3)}`,
      ziSubst: `(${input.wh.toFixed(2)})(${hp.toFixed(2)}) + (${input.wx.toFixed(2)})(${xt.toFixed(2)}) + ${fmtParen(input.b)} = ${ziH.toFixed(2)} + ${ziX.toFixed(2)} + ${fmtParen(input.b)} = ${zi.toFixed(2)}`,
      itSubst: `σ(${zi.toFixed(2)}) = ${it.toFixed(3)}`,
      zcSubst: `(${candidate.wh.toFixed(2)})(${hp.toFixed(2)}) + (${candidate.wx.toFixed(2)})(${xt.toFixed(2)}) + ${fmtParen(candidate.b)} = ${zcH.toFixed(2)} + ${zcX.toFixed(2)} + ${fmtParen(candidate.b)} = ${zc.toFixed(2)}`,
      cTildeSubst: `tanh(${zc.toFixed(2)}) = ${cTilde.toFixed(3)}`,
      gatedCandSubst: `${it.toFixed(3)} × ${fmtParen(cTilde, 3)} = ${gatedCandidate.toFixed(3)}`,
      ctSubst: `${retainedMemory.toFixed(3)} + ${fmtParen(gatedCandidate, 3)} = ${ct.toFixed(3)}`,
      zoSubst: `(${output.wh.toFixed(2)})(${hp.toFixed(2)}) + (${output.wx.toFixed(2)})(${xt.toFixed(2)}) + ${fmtParen(output.b)} = ${zoH.toFixed(2)} + ${zoX.toFixed(2)} + ${fmtParen(output.b)} = ${zo.toFixed(2)}`,
      otSubst: `σ(${zo.toFixed(2)}) = ${ot.toFixed(3)}`,
      htSubst: `${ot.toFixed(3)} × tanh(${ct.toFixed(3)}) = ${ot.toFixed(3)} × ${tanhCt.toFixed(3)} = ${ht.toFixed(3)}`
    },
    summaryRows
  };
}

/**
 * Unrolls an LSTM cell over a sequence of scalar inputs starting from (initC, initH).
 */
export function runLSTMSequence(initC, initH, sequenceInputs, params) {
  let c = Number(initC) || 0;
  let h = Number(initH) || 0;
  return sequenceInputs.map((x, idx) => {
    const res = computeLSTMCellStep(c, h, x, params);
    c = res.ct;
    h = res.ht;
    return {
      stepIndex: idx + 1,
      ...res
    };
  });
}
