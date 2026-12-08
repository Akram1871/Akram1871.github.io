// Real Multi-Layer Perceptron Engine with Chain-Rule Backpropagation

export function activate(type, z) {
  switch (type) {
    case 'relu':
      return z > 0 ? z : 0.01 * z; // Leaky ReLU stability on small nets
    case 'tanh':
      return Math.tanh(z);
    case 'sigmoid':
    default: {
      const clamped = Math.max(-20, Math.min(20, z));
      return 1 / (1 + Math.exp(-clamped));
    }
  }
}

export function activateDeriv(type, z, a) {
  switch (type) {
    case 'relu':
      return z > 0 ? 1 : 0.01;
    case 'tanh':
      return 1 - a * a;
    case 'sigmoid':
    default:
      return a * (1 - a);
  }
}

function seededRand(seed) {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Creates an MLP network given layer sizes e.g. [2, 4, 1].
 * weights[l][to][from], biases[l][to]
 */
export function createMLPNetwork(layerSizes, seedOffset = 1) {
  const weights = [];
  const biases = [];
  let counter = seedOffset * 100;

  for (let l = 0; l < layerSizes.length - 1; l++) {
    const inSize = layerSizes[l];
    const outSize = layerSizes[l + 1];
    const scale = Math.sqrt(6 / (inSize + outSize)) * 1.4;
    const layerW = [];
    const layerB = [];

    for (let j = 0; j < outSize; j++) {
      const row = [];
      for (let i = 0; i < inSize; i++) {
        counter += 1;
        row.push((seededRand(counter) * 2 - 1) * scale);
      }
      layerW.push(row);
      counter += 1;
      layerB.push((seededRand(counter) * 2 - 1) * 0.35);
    }
    weights.push(layerW);
    biases.push(layerB);
  }

  return { layerSizes, weights, biases };
}

/**
 * Forward pass returning pre-activations (zs) and activations per layer.
 * Output layer always uses sigmoid so binary [0,1] targets train smoothly across hidden activations.
 */
export function forwardMLP(network, inputs, hiddenActivation = 'sigmoid') {
  const { layerSizes, weights, biases } = network;
  const paddedInput = [];
  for (let i = 0; i < layerSizes[0]; i++) {
    paddedInput.push(i < inputs.length ? Number(inputs[i]) || 0 : 0);
  }

  const activations = [paddedInput];
  const zs = [paddedInput];

  for (let l = 0; l < weights.length; l++) {
    const prevA = activations[l];
    const isOutput = l === weights.length - 1;
    const actType = isOutput ? 'sigmoid' : hiddenActivation;
    const layerZ = [];
    const layerA = [];

    for (let j = 0; j < weights[l].length; j++) {
      let sum = biases[l][j];
      for (let i = 0; i < prevA.length; i++) {
        sum += weights[l][j][i] * prevA[i];
      }
      layerZ.push(sum);
      layerA.push(activate(actType, sum));
    }

    zs.push(layerZ);
    activations.push(layerA);
  }

  return { zs, activations };
}

/**
 * Performs 1 full epoch of SGD backpropagation across the dataset.
 * Returns { mse, lastTrace } where lastTrace captures sample-level deltas for display.
 */
export function trainMLPEpoch(network, dataset, learningRate = 0.5, hiddenActivation = 'sigmoid') {
  if (!dataset || dataset.length === 0) {
    return { mse: 0, lastTrace: null };
  }

  const { weights, biases } = network;
  const numWeightLayers = weights.length;
  let totalSqErr = 0;
  let lastTrace = null;

  for (let sIdx = 0; sIdx < dataset.length; sIdx++) {
    const sample = dataset[sIdx];
    const { zs, activations } = forwardMLP(network, sample.inputs, hiddenActivation);

    const outA = activations[activations.length - 1];
    const outZ = zs[zs.length - 1];
    const outSize = outA.length;

    const targets = [];
    for (let k = 0; k < outSize; k++) {
      if (outSize === 1) {
        targets.push(sample.target);
      } else {
        // Multi-output one-hot: index 0 = class 0, index 1 = class 1
        targets.push(k === Math.round(sample.target) ? 1 : 0);
      }
    }

    // Output deltas: dE/dz = (a - t) * sigmoid'(z)
    const deltas = new Array(numWeightLayers);
    const outDelta = [];
    let sampleSqErr = 0;
    for (let k = 0; k < outSize; k++) {
      const err = outA[k] - targets[k];
      sampleSqErr += 0.5 * err * err;
      outDelta.push(err * activateDeriv('sigmoid', outZ[k], outA[k]));
    }
    totalSqErr += sampleSqErr / outSize;
    deltas[numWeightLayers - 1] = outDelta;

    // Backpropagate through hidden layers
    for (let l = numWeightLayers - 2; l >= 0; l--) {
      const nextW = weights[l + 1];
      const nextDelta = deltas[l + 1];
      const currZ = zs[l + 1];
      const currA = activations[l + 1];
      const layerDelta = [];

      for (let i = 0; i < currA.length; i++) {
        let weightedErr = 0;
        for (let j = 0; j < nextDelta.length; j++) {
          weightedErr += nextW[j][i] * nextDelta[j];
        }
        layerDelta.push(weightedErr * activateDeriv(hiddenActivation, currZ[i], currA[i]));
      }
      deltas[l] = layerDelta;
    }

    // Apply weight & bias updates
    let sampleMaxDelta = 0;
    for (let l = 0; l < numWeightLayers; l++) {
      const prevA = activations[l];
      const d = deltas[l];
      for (let j = 0; j < weights[l].length; j++) {
        const db = learningRate * d[j];
        biases[l][j] -= db;
        for (let i = 0; i < prevA.length; i++) {
          const dw = learningRate * d[j] * prevA[i];
          weights[l][j][i] -= dw;
          if (Math.abs(dw) > sampleMaxDelta) sampleMaxDelta = Math.abs(dw);
        }
      }
    }

    if (sIdx === dataset.length - 1) {
      lastTrace = {
        inputs: sample.inputs,
        target: sample.target,
        output: outA[0],
        sampleError: sampleSqErr,
        maxDelta: sampleMaxDelta,
        activations
      };
    }
  }

  return {
    mse: totalSqErr / dataset.length,
    lastTrace
  };
}

export function countMLPParameters(layerSizes) {
  let weightsCount = 0;
  let biasesCount = 0;
  for (let l = 0; l < layerSizes.length - 1; l++) {
    weightsCount += layerSizes[l] * layerSizes[l + 1];
    biasesCount += layerSizes[l + 1];
  }
  return {
    weightsCount,
    biasesCount,
    totalParams: weightsCount + biasesCount,
    totalNeurons: layerSizes.reduce((a, b) => a + b, 0)
  };
}
