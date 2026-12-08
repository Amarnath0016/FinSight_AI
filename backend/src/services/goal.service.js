function addMonthsUtc(baseDate, monthsToAdd) {
  const year = baseDate.getUTCFullYear();
  const month = baseDate.getUTCMonth();
  const day = baseDate.getUTCDate();

  const totalMonths = year * 12 + month + monthsToAdd;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = totalMonths % 12;
  const daysInTargetMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day, daysInTargetMonth);

  return `${String(targetYear).padStart(4, "0")}-${String(targetMonth + 1).padStart(2, "0")}-${String(clampedDay).padStart(2, "0")}`;
}

function formatUtcDate(date) {
  return `${String(date.getUTCFullYear()).padStart(4, "0")}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

function evaluateGoalProgress(goal, features, asOfDate = new Date()) {
  const targetAmount = Number(goal.targetAmount) || 0;
  const savedSoFar = Math.max(0, Number(goal.savedSoFar) || 0);
  const remainingAmount = Math.max(0, Number((targetAmount - savedSoFar).toFixed(2)));
  const progressPercent =
    targetAmount > 0 ? Math.min(100, Number(((savedSoFar / targetAmount) * 100).toFixed(1))) : 0;

  let monthsRemaining = 1;
  if (typeof goal.targetDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(goal.targetDate)) {
    const [ty, tm, td] = goal.targetDate.split("-").map(Number);
    const targetUtcMs = Date.UTC(ty, tm - 1, td);
    const nowUtcMs = Date.UTC(
      asOfDate.getUTCFullYear(),
      asOfDate.getUTCMonth(),
      asOfDate.getUTCDate()
    );
    const diffDays = (targetUtcMs - nowUtcMs) / (1000 * 60 * 60 * 24);
    monthsRemaining = Math.max(1, Math.ceil(diffDays / 30.4375));
  }

  const requiredMonthlySaving =
    remainingAmount === 0 ? 0 : Number((remainingAmount / monthsRemaining).toFixed(2));

  const hasIncomeData = Boolean(
    features && features.transactionCount > 0 && Number(features.totalIncome) > 0
  );

  const base = {
    _id: goal._id,
    userId: goal.userId,
    name: goal.name,
    targetAmount,
    targetDate: goal.targetDate,
    savedSoFar,
    createdAt: goal.createdAt,
    updatedAt: goal.updatedAt,
    remainingAmount,
    progressPercent,
    monthsRemaining,
    requiredMonthlySaving,
    hasIncomeData,
  };

  if (!hasIncomeData) {
    return {
      ...base,
      averageMonthlySurplus: null,
      status: null,
      estimatedCompletionDate: null,
      statusNote:
        "No income data recorded yet. Add income transactions or upload a statement to compare this goal against your monthly surplus.",
    };
  }

  const averageMonthlySurplus = Number((features.monthlySavings || 0).toFixed(2));

  if (remainingAmount === 0) {
    return {
      ...base,
      averageMonthlySurplus,
      status: "On track",
      estimatedCompletionDate: formatUtcDate(asOfDate),
      statusNote: "Goal target reached.",
    };
  }

  if (averageMonthlySurplus <= 0) {
    return {
      ...base,
      averageMonthlySurplus,
      status: "Off track",
      estimatedCompletionDate: null,
      statusNote:
        "Your average monthly surplus is not positive; increase income or trim expenses to fund this goal.",
    };
  }

  const monthsNeeded = Math.ceil(remainingAmount / averageMonthlySurplus);
  const estimatedCompletionDate = addMonthsUtc(asOfDate, monthsNeeded);

  let status = "Off track";
  let statusNote = `Required saving exceeds your average monthly surplus of ₹${averageMonthlySurplus.toLocaleString("en-IN")}.`;

  if (averageMonthlySurplus >= requiredMonthlySaving) {
    status = "On track";
    statusNote = `Your average monthly surplus covers the required ₹${requiredMonthlySaving.toLocaleString("en-IN")}/mo.`;
  } else if (averageMonthlySurplus >= requiredMonthlySaving * 0.75) {
    status = "Tight";
    statusNote = `Your average monthly surplus is within 25% of the required ₹${requiredMonthlySaving.toLocaleString("en-IN")}/mo.`;
  }

  return {
    ...base,
    averageMonthlySurplus,
    status,
    estimatedCompletionDate,
    statusNote,
  };
}

module.exports = {
  evaluateGoalProgress,
  addMonthsUtc,
};
