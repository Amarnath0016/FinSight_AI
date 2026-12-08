export function computeHealthScoreTrend(history = []) {
  if (!Array.isArray(history) || history.length < 2) {
    return { chartData: [], summarySentence: null };
  }

  const sorted = [...history].sort((a, b) => {
    const tA = new Date(a.createdAt || 0).getTime();
    const tB = new Date(b.createdAt || 0).getTime();
    return tA - tB;
  });

  const chartData = sorted.map((snap, idx) => {
    const d = snap.createdAt ? new Date(snap.createdAt) : null;
    const dateLabel =
      d && !Number.isNaN(d.getTime())
        ? d.toLocaleDateString("en-IN", { month: "short", day: "numeric" })
        : `#${idx + 1}`;
    return {
      dateLabel,
      score: Number(snap.totalScore ?? snap.score ?? 0),
    };
  });

  const prev = sorted[sorted.length - 2];
  const curr = sorted[sorted.length - 1];
  const prevScore = Number(prev.totalScore ?? prev.score ?? 0);
  const currScore = Number(curr.totalScore ?? curr.score ?? 0);

  const prevComps = Array.isArray(prev.components) ? prev.components : [];
  const currComps = Array.isArray(curr.components) ? curr.components : [];

  const prevMap = new Map();
  for (const c of prevComps) {
    const id = c.key || c.name;
    if (id) prevMap.set(id, c);
  }

  let biggestPillar = null;
  let biggestDelta = 0;

  for (const c of currComps) {
    const id = c.key || c.name;
    const prevComp = id ? prevMap.get(id) : null;
    const prevVal = Number(prevComp?.score ?? prevComp?.points ?? 0);
    const currVal = Number(c.score ?? c.points ?? 0);
    const delta = currVal - prevVal;

    if (biggestPillar === null || Math.abs(delta) > Math.abs(biggestDelta)) {
      biggestPillar = c.name || c.label || id;
      biggestDelta = delta;
    }
  }

  let summarySentence;
  if (biggestPillar) {
    const deltaSuffix =
      biggestDelta > 0
        ? ` (+${biggestDelta} pts)`
        : biggestDelta < 0
        ? ` (${biggestDelta} pts)`
        : " (no change)";
    summarySentence = `Score changed from ${prevScore} to ${currScore}: biggest change was ${biggestPillar}${deltaSuffix}.`;
  } else {
    summarySentence = `Score changed from ${prevScore} to ${currScore}: biggest change was Overall Score.`;
  }

  return { chartData, summarySentence };
}
