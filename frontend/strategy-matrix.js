(() => {
  "use strict";

  // Exact maximin mix of the row player for strictly positive payoffs: the
  // column player's LP (max sum z, A z <= 1) is solved from the slack basis and
  // the row strategy is read from the dual values. Bland's rule and explicit
  // loops keep every pivot identical to the Python reference.
  const simplex = (rows) => {
    const m = rows.length;
    const n = rows[0].length;
    const width = n + m + 1;
    const table = rows.map((row, i) => {
      const line = [...row, ...Array(m).fill(0), 1];
      line[n + i] = 1;
      return line;
    });
    const objective = [...Array(n).fill(-1), ...Array(m + 1).fill(0)];
    const basis = rows.map((_, i) => n + i);
    for (let step = 0; step < 400; step += 1) {
      let enter = -1;
      for (let j = 0; j < n + m; j += 1) {
        if (objective[j] < -1e-9) { enter = j; break; }
      }
      if (enter < 0) break;
      let leave = -1;
      let best = 0;
      for (let i = 0; i < m; i += 1) {
        const pivot = table[i][enter];
        if (pivot <= 1e-9) continue;
        const ratio = table[i][width - 1] / pivot;
        if (leave < 0 || ratio < best - 1e-12 || (ratio <= best + 1e-12 && basis[i] < basis[leave])) {
          leave = i;
          best = ratio;
        }
      }
      if (leave < 0) break;
      const pivotRow = table[leave];
      const pivot = pivotRow[enter];
      for (let j = 0; j < width; j += 1) pivotRow[j] /= pivot;
      for (let i = 0; i < m; i += 1) {
        const factor = table[i][enter];
        if (i === leave || factor === 0) continue;
        const line = table[i];
        for (let j = 0; j < width; j += 1) line[j] -= factor * pivotRow[j];
      }
      const factor = objective[enter];
      for (let j = 0; j < width; j += 1) objective[j] -= factor * pivotRow[j];
      basis[leave] = enter;
    }
    const weights = rows.map((_, i) => Math.max(0, objective[n + i]));
    let total = 0;
    for (const value of weights) total += value;
    return total <= 0 ? weights.map(() => 1 / m) : weights.map((value) => value / total);
  };

  // Exact mixed strategy of a simultaneous zero-sum matrix game. Identical
  // actions share their probability evenly; pruning drops weakly dominated ones.
  const solveMatrix = (matrix, prune = true) => {
    const scaled = matrix.map((row) => row.map((value) => Math.floor(value * 1e8 + 0.5)));
    const groups = new Map();
    scaled.forEach((row, i) => {
      const key = row.join(",");
      if (!groups.has(key)) groups.set(key, { row, members: [] });
      groups.get(key).members.push(i);
    });
    let rows = [...groups.values()];
    if (prune) {
      rows = rows.filter((entry) => !rows.some((other) =>
        other !== entry && other.row.every((value, k) => value >= entry.row[k])));
    }
    const columns = [];
    const seen = new Set();
    for (let j = 0; j < scaled[0].length; j += 1) {
      const column = rows.map((entry) => entry.row[j]);
      const key = column.join(",");
      if (!seen.has(key)) {
        seen.add(key);
        columns.push(column);
      }
    }
    let solution = [1];
    if (rows.length > 1) {
      let low = Infinity;
      for (const column of columns) for (const value of column) if (value < low) low = value;
      solution = simplex(rows.map((_, i) => columns.map((column) => (column[i] - low) / 1e8 + 1)));
    }
    const probabilities = Array(matrix.length).fill(0);
    rows.forEach((entry, index) => entry.members.forEach((i) => {
      probabilities[i] = solution[index] / entry.members.length;
    }));
    return probabilities;
  };

  window.StrategyMatrix = { solveMatrix };
})();
