import test from "node:test";
import assert from "node:assert/strict";
import Transaction from "../src/models/Transaction.js";
import {
  calculateBaselineMetrics,
  computeScenarioSimulation,
  simulateUserTransactions,
  enrichSimulationWithML,
  getHeuristicRisk,
  getHeuristicCluster,
  getHeuristicForecast,
} from "../src/services/simulation.service.js";
import {
  runSimulation,
  saveScenario,
  getSavedScenarios,
  deleteScenario,
} from "../src/controllers/simulationController.js";
import ApiError from "../src/utils/ApiError.js";

// Mock transaction dataset
const sampleTransactions = [
  { type: "income", amount: 60000, category: "Salary", date: "2026-01-05" },
  { type: "income", amount: 10000, category: "Freelance", date: "2026-01-20" },
  { type: "expense", amount: 15000, category: "Rent", date: "2026-01-06" },
  { type: "expense", amount: 12000, category: "Food & Dining", date: "2026-01-12" },
  { type: "expense", amount: 8000, category: "Shopping", date: "2026-01-18" },
  { type: "expense", amount: 5000, category: "Utilities", date: "2026-01-25" },
];

test("calculateBaselineMetrics aggregates income, expenses, and monthly rates", () => {
  const baseline = calculateBaselineMetrics(sampleTransactions);

  assert.equal(baseline.hasData, true);
  assert.equal(baseline.totalIncome, 70000);
  assert.equal(baseline.totalExpenses, 40000);
  assert.equal(baseline.monthlyIncome, 70000);
  assert.equal(baseline.monthlyExpenses, 40000);
  assert.equal(baseline.monthlySavings, 30000);
  assert.equal(baseline.savingsRate, 42.9);
  assert.equal(baseline.health.score !== null, true);
  assert.equal(baseline.categories.length, 4);
});

test("calculateBaselineMetrics safely handles empty transaction sets", () => {
  const baseline = calculateBaselineMetrics([]);
  assert.equal(baseline.hasData, false);
  assert.equal(baseline.totalIncome, 0);
  assert.equal(baseline.totalExpenses, 0);
  assert.equal(baseline.monthlySavings, 0);
  assert.equal(baseline.savingsRate, 0);
  assert.equal(baseline.health.score, null);
  assert.deepEqual(baseline.categories, []);
});

test("computeScenarioSimulation models income raise and category cuts accurately", () => {
  const baseline = calculateBaselineMetrics(sampleTransactions);

  // Scenario: 10% income raise (+₹7,000) and -25% cut in Food & Dining
  const adjustments = {
    monthlyIncomeDelta: 0,
    incomePercentChange: 10,
    categoryAdjustments: {
      "Food & Dining": -25, // 12,000 -> 9,000 (-3,000)
    },
    additionalMonthlyExpense: 0,
  };

  const simulation = computeScenarioSimulation(baseline, adjustments);

  assert.equal(simulation.simulated.monthlyIncome, 77000); // 70000 * 1.10
  assert.equal(simulation.simulated.monthlyExpenses, 37000); // 40000 - 3000
  assert.equal(simulation.simulated.monthlySavings, 40000); // 77000 - 37000
  assert.equal(simulation.deltas.income, 7000);
  assert.equal(simulation.deltas.expenses, -3000);
  assert.equal(simulation.deltas.savings, 10000);
  assert.equal(simulation.deltas.annualSavings, 120000); // 10000 * 12
  assert.ok(simulation.simulated.savingsRate > baseline.savingsRate);
  assert.ok(simulation.insights.length > 0);
});

test("computeScenarioSimulation models new EMI expense and computes goal timeline", () => {
  const baseline = calculateBaselineMetrics(sampleTransactions);

  // Scenario: Add ₹10,000 car EMI, target ₹1,20,000 goal
  const adjustments = {
    monthlyIncomeDelta: 0,
    incomePercentChange: 0,
    categoryAdjustments: {},
    additionalMonthlyExpense: 10000,
    targetGoal: {
      name: "Emergency Reserve",
      targetAmount: 120000,
    },
  };

  const simulation = computeScenarioSimulation(baseline, adjustments);

  assert.equal(simulation.simulated.monthlyExpenses, 50000); // 40000 + 10000
  assert.equal(simulation.simulated.monthlySavings, 20000); // 70000 - 50000
  assert.equal(simulation.deltas.savings, -10000);
  assert.equal(simulation.deltas.annualSavings, -120000);

  // Baseline savings = 30,000/mo -> 120,000 / 30,000 = 4 months
  // Simulated savings = 20,000/mo -> 120,000 / 20,000 = 6 months
  // Months saved = 4 - 6 = -2 (takes 2 months longer)
  assert.equal(simulation.goalFeasibility.monthsToGoalBase, 4);
  assert.equal(simulation.goalFeasibility.monthsToGoalSim, 6);
  assert.equal(simulation.goalFeasibility.monthsSaved, -2);
});

test("computeScenarioSimulation detects deficit and flags warning insights", () => {
  const baseline = calculateBaselineMetrics(sampleTransactions);

  // Excessive new expense creating deficit: +₹40,000 expense -> total expenses 80,000 vs 70,000 income
  const adjustments = {
    monthlyIncomeDelta: 0,
    incomePercentChange: 0,
    categoryAdjustments: {},
    additionalMonthlyExpense: 40000,
  };

  const simulation = computeScenarioSimulation(baseline, adjustments);

  assert.equal(simulation.simulated.monthlySavings, -10000);
  const dangerInsight = simulation.insights.find((i) => i.type === "danger");
  assert.ok(dangerInsight, "Should generate danger insight when expenses exceed income");
});

test("saveScenario controller validates required scenario name", async () => {
  const mockReq = {
    user: { _id: "64e0a1b2c3d4e5f6a7b8c901" },
    body: { name: "   " },
  };
  const mockRes = {};
  let caughtError = null;

  await saveScenario(mockReq, mockRes, (err) => {
    caughtError = err;
  });

  assert.ok(caughtError instanceof ApiError);
  assert.equal(caughtError.statusCode, 400);
  assert.match(caughtError.message, /Scenario name is required/i);
});

test("simulation engine preserves immutability of input transaction records", () => {
  const transactionsCopy = JSON.parse(JSON.stringify(sampleTransactions));
  const baseline = calculateBaselineMetrics(transactionsCopy);
  const adjustments = {
    monthlyIncomeDelta: 5000,
    incomePercentChange: 15,
    categoryAdjustments: { "Food & Dining": -50 },
    additionalMonthlyExpense: 8000,
  };

  computeScenarioSimulation(baseline, adjustments);

  // Original records must remain completely unchanged
  assert.deepEqual(transactionsCopy, sampleTransactions);
  assert.equal(baseline.monthlyIncome, 70000);
  assert.equal(baseline.monthlyExpenses, 40000);
});

test("deleteScenario controller rejects malformed ObjectId format", async () => {
  const mockReq = {
    user: { _id: "64e0a1b2c3d4e5f6a7b8c901" },
    params: { id: "invalid-id-xyz" },
  };
  const mockRes = {};
  let caughtError = null;

  await deleteScenario(mockReq, mockRes, (err) => {
    caughtError = err;
  });

  assert.ok(caughtError instanceof ApiError);
  assert.equal(caughtError.statusCode, 400);
  assert.match(caughtError.message, /Invalid scenario ID format/i);
});

test("enrichSimulationWithML calls ML endpoints with simulated features and produces rich comparisons", async () => {
  const baseline = calculateBaselineMetrics(sampleTransactions);
  const adjustments = {
    monthlyIncomeDelta: 0,
    incomePercentChange: 20, // 70k -> 84k
    categoryAdjustments: { "Food & Dining": -20 },
    additionalMonthlyExpense: 0,
  };
  const simulation = computeScenarioSimulation(baseline, adjustments);

  // Mock ML clients returning successful Python ML responses
  const mockClients = {
    requestRiskClassification: async (features) => ({
      available: true,
      source: "python-ml",
      predicted_class: features.savings_rate >= 0.3 ? "Low" : "Medium",
      risk_score: features.savings_rate >= 0.3 ? 15.0 : 45.0,
      probabilities: { Low: 0.88, Medium: 0.10, High: 0.02 },
    }),
    requestMlSegmentation: async (features) => ({
      available: true,
      source: "python-kmeans",
      cluster_id: features.savings_rate >= 30 ? 1 : 0,
      cluster_name: features.savings_rate >= 30 ? "Disciplined Saver" : "Balanced Spender",
      description: "Cluster description from ML",
      recommendation: "Cluster recommendation from ML",
      pca_coordinates: { x: 1.25, y: -0.45 },
    }),
    requestSpendingForecast: async () => ({
      available: true,
      source: "python-ml",
      model_name: "Holt-Winters (Statsmodels)",
      predictions: [
        { month: "2026-02", predicted_expense: 37600, lower_bound: 34000, upper_bound: 41200 },
        { month: "2026-03", predicted_expense: 38200, lower_bound: 34500, upper_bound: 41900 },
        { month: "2026-04", predicted_expense: 37900, lower_bound: 34100, upper_bound: 41700 },
      ],
    }),
  };

  const enriched = await enrichSimulationWithML(simulation, sampleTransactions, mockClients);

  // Assert risk comparison output
  assert.equal(enriched.riskComparison.baseline.predicted_class, "Low");
  assert.equal(enriched.riskComparison.simulated.predicted_class, "Low");
  assert.equal(enriched.riskComparison.isEstimated, false);
  assert.equal(enriched.riskComparison.source, "python-ml");

  // Assert cluster comparison output
  assert.equal(enriched.clusterComparison.baseline.cluster_name, "Disciplined Saver");
  assert.equal(enriched.clusterComparison.simulated.cluster_name, "Disciplined Saver");
  assert.equal(enriched.clusterComparison.isEstimated, false);
  assert.equal(enriched.clusterComparison.source, "python-kmeans");

  // Assert forecast comparison output
  assert.equal(enriched.forecastComparison.isEstimated, false);
  assert.equal(enriched.forecastComparison.source, "python-ml");
  assert.equal(enriched.forecastComparison.modelName, "Holt-Winters (Statsmodels)");
  assert.equal(enriched.forecastComparison.comparison.length, 3);
  assert.equal(typeof enriched.forecastComparison.comparison[0].Baseline, "number");
  assert.equal(typeof enriched.forecastComparison.comparison[0].Simulated, "number");
  assert.equal(typeof enriched.forecastComparison.comparison[0].deltaExpense, "number");

  // Top level isEstimated flag
  assert.equal(enriched.isEstimated, false);
});

test("enrichSimulationWithML falls back to heuristics and marks isEstimated: true when ML service fails", async () => {
  const baseline = calculateBaselineMetrics(sampleTransactions);
  const adjustments = {
    monthlyIncomeDelta: 0,
    incomePercentChange: 0,
    categoryAdjustments: {},
    additionalMonthlyExpense: 0,
  };
  const simulation = computeScenarioSimulation(baseline, adjustments);

  // Mock ML clients throwing network/connection errors (microservice offline)
  const failingClients = {
    requestRiskClassification: async () => {
      throw new Error("ECONNREFUSED 127.0.0.1:8000");
    },
    requestMlSegmentation: async () => {
      throw new Error("ECONNREFUSED 127.0.0.1:8000");
    },
    requestSpendingForecast: async () => {
      throw new Error("ECONNREFUSED 127.0.0.1:8000");
    },
  };

  const enriched = await enrichSimulationWithML(simulation, sampleTransactions, failingClients);

  // Fallback risk assertions
  assert.ok(enriched.riskComparison);
  assert.equal(enriched.riskComparison.isEstimated, true);
  assert.equal(enriched.riskComparison.source, "heuristic-fallback");
  assert.ok(["Low", "Medium", "High"].includes(enriched.riskComparison.simulated.predicted_class));

  // Fallback cluster assertions
  assert.ok(enriched.clusterComparison);
  assert.equal(enriched.clusterComparison.isEstimated, true);
  assert.equal(enriched.clusterComparison.source, "heuristic-fallback");
  assert.ok(["Disciplined Saver", "Balanced Spender", "High-Outflow Spender"].includes(enriched.clusterComparison.simulated.cluster_name));

  // Fallback forecast assertions
  assert.ok(enriched.forecastComparison);
  assert.equal(enriched.forecastComparison.isEstimated, true);
  assert.equal(enriched.forecastComparison.source, "heuristic-fallback");
  assert.equal(enriched.forecastComparison.comparison.length, 3);
  assert.equal(typeof enriched.forecastComparison.comparison[0].Baseline, "number");
  assert.equal(typeof enriched.forecastComparison.comparison[0].Simulated, "number");

  // Top-level isEstimated flag must be true
  assert.equal(enriched.isEstimated, true);
});

test("simulateUserTransactions executes read-only query and writes ZERO records to MongoDB", async () => {
  // Track all potential mutation methods on Transaction model
  let writeCallCount = 0;
  const originalFind = Transaction.find;
  const originalCreate = Transaction.create;
  const originalSave = Transaction.prototype.save;
  const originalUpdateOne = Transaction.updateOne;
  const originalUpdateMany = Transaction.updateMany;
  const originalFindOneAndUpdate = Transaction.findOneAndUpdate;
  const originalInsertMany = Transaction.insertMany;
  const originalDeleteOne = Transaction.deleteOne;
  const originalDeleteMany = Transaction.deleteMany;

  try {
    // Stub Transaction.find to return a chainable query object with .sort().lean()
    Transaction.find = function (query) {
      assert.equal(query.userId, "user-isolation-test-id");
      return {
        sort: function () {
          return {
            lean: async function () {
              return JSON.parse(JSON.stringify(sampleTransactions));
            },
          };
        },
      };
    };

    // Spy on mutation methods to ensure zero writes
    Transaction.create = async function () {
      writeCallCount++;
      throw new Error("MUTATION_ATTEMPT_DETECTED: Transaction.create");
    };
    Transaction.prototype.save = async function () {
      writeCallCount++;
      throw new Error("MUTATION_ATTEMPT_DETECTED: Transaction.save");
    };
    Transaction.updateOne = async function () {
      writeCallCount++;
      throw new Error("MUTATION_ATTEMPT_DETECTED: Transaction.updateOne");
    };
    Transaction.updateMany = async function () {
      writeCallCount++;
      throw new Error("MUTATION_ATTEMPT_DETECTED: Transaction.updateMany");
    };
    Transaction.findOneAndUpdate = async function () {
      writeCallCount++;
      throw new Error("MUTATION_ATTEMPT_DETECTED: Transaction.findOneAndUpdate");
    };
    Transaction.insertMany = async function () {
      writeCallCount++;
      throw new Error("MUTATION_ATTEMPT_DETECTED: Transaction.insertMany");
    };
    Transaction.deleteOne = async function () {
      writeCallCount++;
      throw new Error("MUTATION_ATTEMPT_DETECTED: Transaction.deleteOne");
    };
    Transaction.deleteMany = async function () {
      writeCallCount++;
      throw new Error("MUTATION_ATTEMPT_DETECTED: Transaction.deleteMany");
    };

    const adjustments = {
      monthlyIncomeDelta: 10000,
      incomePercentChange: 0,
      categoryAdjustments: { Rent: -10 },
      additionalMonthlyExpense: 2000,
    };

    const result = await simulateUserTransactions("user-isolation-test-id", adjustments);

    // Verify output structure
    assert.ok(result);
    assert.ok(result.baseline);
    assert.ok(result.simulated);
    assert.ok(result.deltas);
    assert.ok(result.riskComparison);
    assert.ok(result.clusterComparison);
    assert.ok(result.forecastComparison);

    // Assert strictly ZERO writes were attempted or executed
    assert.equal(writeCallCount, 0, "No database writes should occur during simulation");
  } finally {
    // Restore original Transaction methods
    Transaction.find = originalFind;
    Transaction.create = originalCreate;
    Transaction.prototype.save = originalSave;
    Transaction.updateOne = originalUpdateOne;
    Transaction.updateMany = originalUpdateMany;
    Transaction.findOneAndUpdate = originalFindOneAndUpdate;
    Transaction.insertMany = originalInsertMany;
    Transaction.deleteOne = originalDeleteOne;
    Transaction.deleteMany = originalDeleteMany;
  }
});
