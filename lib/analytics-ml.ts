export type ZScoreAnalysis = {
  mean: number;
  stdDev: number;
  zScore: number;
  pctChange14d: number;
  severity: "normal" | "elevated" | "anomaly";
};

export type LinearForecast = {
  slopePerDay: number;
  intercept: number;
  predicted7d: number[];
  rSquared: number;
};

export type DescriptiveStats = {
  count: number;
  mean: number;
  median: number;
  min: number;
  max: number;
  p95: number;
  stdDev: number;
};

/**
 * Computes statistical Z-score anomaly metrics on a commodity price time series
 * against its preceding historical window (excluding or comparing current observation).
 */
export function computeZScoreAnomaly(history: number[], currentPrice: number): ZScoreAnalysis {
  if (history.length === 0) {
    return { mean: currentPrice, stdDev: 0, zScore: 0, pctChange14d: 0, severity: "normal" };
  }
  const baseline = history.length > 2 ? history.slice(0, -1) : history;
  const n = baseline.length;
  const mean = baseline.reduce((sum, v) => sum + v, 0) / n;
  const variance = baseline.reduce((sum, v) => sum + (v - mean) ** 2, 0) / n;
  const stdDev = Math.sqrt(variance);
  const zScore = stdDev > 0.0001 ? (currentPrice - mean) / stdDev : 0;
  const first = history[0] || currentPrice;
  const pctChange14d = first > 0 ? ((currentPrice - first) / first) * 100 : 0;

  let severity: ZScoreAnalysis["severity"] = "normal";
  if (zScore >= 1.8) severity = "anomaly";
  else if (zScore >= 1.0) severity = "elevated";

  return {
    mean: Number(mean.toFixed(2)),
    stdDev: Number(stdDev.toFixed(2)),
    zScore: Number(zScore.toFixed(2)),
    pctChange14d: Number(pctChange14d.toFixed(1)),
    severity,
  };
}

/**
 * Ordinary Least Squares (OLS) linear regression forecasting `daysAhead` steps forward.
 */
export function forecastLinearTrend(history: number[], daysAhead = 7): LinearForecast {
  const n = history.length;
  if (n < 2) {
    const val = history[0] ?? 0;
    return {
      slopePerDay: 0,
      intercept: val,
      predicted7d: Array.from({ length: daysAhead }, () => val),
      rSquared: 0,
    };
  }

  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += history[i];
    sumXY += i * history[i];
    sumXX += i * i;
  }

  const denom = n * sumXX - sumX * sumX;
  const slope = denom !== 0 ? (n * sumXY - sumX * sumY) / denom : 0;
  const intercept = (sumY - slope * sumX) / n;

  const meanY = sumY / n;
  let ssTot = 0;
  let ssRes = 0;
  for (let i = 0; i < n; i++) {
    const predicted = slope * i + intercept;
    ssTot += (history[i] - meanY) ** 2;
    ssRes += (history[i] - predicted) ** 2;
  }
  const rSquared = ssTot > 0 ? Math.max(0, 1 - ssRes / ssTot) : 1;

  const predicted7d: number[] = [];
  for (let d = 0; d < daysAhead; d++) {
    const x = n + d;
    predicted7d.push(Number(Math.max(1, slope * x + intercept).toFixed(1)));
  }

  return {
    slopePerDay: Number(slope.toFixed(3)),
    intercept: Number(intercept.toFixed(2)),
    predicted7d,
    rSquared: Number(rSquared.toFixed(2)),
  };
}

export function computeDescriptiveStats(values: number[]): DescriptiveStats {
  if (values.length === 0) {
    return { count: 0, mean: 0, median: 0, min: 0, max: 0, p95: 0, stdDev: 0 };
  }
  const sorted = [...values].sort((a, b) => a - b);
  const count = sorted.length;
  const mean = sorted.reduce((acc, v) => acc + v, 0) / count;
  const mid = Math.floor(count / 2);
  const median = count % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  const p95Idx = Math.min(count - 1, Math.floor(0.95 * (count - 1)));
  const variance = sorted.reduce((acc, v) => acc + (v - mean) ** 2, 0) / count;

  return {
    count,
    mean: Number(mean.toFixed(2)),
    median: Number(median.toFixed(2)),
    min: sorted[0],
    max: sorted[count - 1],
    p95: sorted[p95Idx],
    stdDev: Number(Math.sqrt(variance).toFixed(2)),
  };
}

export type GeoReportPoint = {
  id: string;
  lat: number;
  lng: number;
  severityScore: number;
  categoryEn: string;
  categoryBn: string;
  locationEn: string;
  locationBn: string;
};

export type HotspotCluster = {
  clusterId: number;
  centroidLat: number;
  centroidLng: number;
  count: number;
  avgSeverity: number;
  dominantCategoryEn: string;
  dominantCategoryBn: string;
  labelEn: string;
  labelBn: string;
};

/**
 * Deterministic K-Means spatial clustering for civic hazard coordinates.
 */
export function clusterCivicHotspots(points: GeoReportPoint[], k = 3): HotspotCluster[] {
  if (points.length === 0) return [];
  const effectiveK = Math.min(k, points.length);

  // Deterministic initialization spread across input points
  let centroids = points
    .filter((_, idx) => idx % Math.max(1, Math.floor(points.length / effectiveK)) === 0)
    .slice(0, effectiveK)
    .map((p) => ({ lat: p.lat, lng: p.lng }));

  while (centroids.length < effectiveK) {
    const p = points[centroids.length];
    centroids.push({ lat: p.lat, lng: p.lng });
  }

  const assignments = new Array<number>(points.length).fill(0);

  for (let iter = 0; iter < 12; iter++) {
    let changed = false;
    for (let i = 0; i < points.length; i++) {
      let bestCluster = 0;
      let bestDist = Infinity;
      for (let c = 0; c < centroids.length; c++) {
        const dLat = points[i].lat - centroids[c].lat;
        const dLng = points[i].lng - centroids[c].lng;
        const dist = dLat * dLat + dLng * dLng;
        if (dist < bestDist) {
          bestDist = dist;
          bestCluster = c;
        }
      }
      if (assignments[i] !== bestCluster) {
        assignments[i] = bestCluster;
        changed = true;
      }
    }
    if (!changed && iter > 0) break;

    centroids = centroids.map((old, c) => {
      const members = points.filter((_, idx) => assignments[idx] === c);
      if (members.length === 0) return old;
      return {
        lat: members.reduce((s, m) => s + m.lat, 0) / members.length,
        lng: members.reduce((s, m) => s + m.lng, 0) / members.length,
      };
    });
  }

  return centroids
    .map((centroid, c): HotspotCluster | null => {
      const members = points.filter((_, idx) => assignments[idx] === c);
      if (members.length === 0) return null;
      const avgSeverity = Number(
        (members.reduce((s, m) => s + m.severityScore, 0) / members.length).toFixed(1)
      );
      const counts = new Map<string, { count: number; bn: string }>();
      for (const m of members) {
        const entry = counts.get(m.categoryEn) ?? { count: 0, bn: m.categoryBn };
        entry.count += 1;
        counts.set(m.categoryEn, entry);
      }
      let dominantCategoryEn = members[0].categoryEn;
      let dominantCategoryBn = members[0].categoryBn;
      let maxCount = 0;
      for (const [cat, info] of counts) {
        if (info.count > maxCount) {
          maxCount = info.count;
          dominantCategoryEn = cat;
          dominantCategoryBn = info.bn;
        }
      }
      return {
        clusterId: c + 1,
        centroidLat: Number(centroid.lat.toFixed(4)),
        centroidLng: Number(centroid.lng.toFixed(4)),
        count: members.length,
        avgSeverity,
        dominantCategoryEn,
        dominantCategoryBn,
        labelEn: members[0].locationEn,
        labelBn: members[0].locationBn,
      };
    })
    .filter((item): item is HotspotCluster => item !== null)
    .sort((a, b) => b.avgSeverity - a.avgSeverity);
}
