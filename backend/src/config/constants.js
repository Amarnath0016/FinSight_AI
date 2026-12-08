// Financial Health Score Formula Configuration & Thresholds

const HEALTH_SCORE_CONSTANTS = {
  FORMULA_VERSION: "2.0.0",

  // Weights sum to 100
  WEIGHTS: {
    SAVINGS: 30,
    DEBT: 25,
    EMERGENCY_FUND: 20,
    VOLATILITY: 15,
    SPENDING_BALANCE: 10,
  },

  // Savings Rate Thresholds (decimal ratio of net savings / total income)
  SAVINGS_RATE_THRESHOLDS: [
    { min: 0.30, score: 30, label: "Exceptional (>30%)" },
    { min: 0.20, score: 25, label: "Strong (20% - 30%)" },
    { min: 0.15, score: 20, label: "Good (15% - 20%)" },
    { min: 0.10, score: 15, label: "Fair (10% - 15%)" },
    { min: 0.05, score: 10, label: "Modest (5% - 10%)" },
    { min: 0.001, score: 5, label: "Minimal (0% - 5%)" },
  ],

  // Debt-To-Income (DTI) Thresholds (debt payments / income)
  DTI_THRESHOLDS: [
    { max: 0.00, score: 25, label: "Debt-free (0%)" },
    { max: 0.15, score: 22, label: "Very Low (<15%)" },
    { max: 0.28, score: 18, label: "Healthy (<28%)" },
    { max: 0.36, score: 14, label: "Manageable (<36%)" },
    { max: 0.45, score: 8, label: "High (<45%)" },
  ],

  // Emergency Fund Ratio (months of essential living expenses covered)
  EMERGENCY_FUND_THRESHOLDS: [
    { min: 6.0, score: 20, label: "Optimal (6+ months)" },
    { min: 4.5, score: 17, label: "Substantial (4.5 - 6 months)" },
    { min: 3.0, score: 14, label: "Standard baseline (3 - 4.5 months)" },
    { min: 2.0, score: 10, label: "Building buffer (2 - 3 months)" },
    { min: 1.0, score: 6, label: "Basic starter (1 - 2 months)" },
    { min: 0.1, score: 3, label: "Cushion under 1 month" },
  ],

  // Expense Volatility (Coefficient of variation of monthly expenses: std dev / mean)
  VOLATILITY_THRESHOLDS: [
    { max: 0.10, score: 15, label: "Highly Predictable (CV <= 0.10)" },
    { max: 0.20, score: 12, label: "Stable Spending (CV <= 0.20)" },
    { max: 0.35, score: 9, label: "Moderate Fluctuations (CV <= 0.35)" },
    { max: 0.50, score: 5, label: "Elevated Volatility (CV <= 0.50)" },
  ],

  // Spending Balance (Expense-to-Income ratio: expenses / income)
  SPENDING_BALANCE_THRESHOLDS: [
    { max: 0.50, score: 10, label: "Ideal (<= 50% needs envelope)" },
    { max: 0.70, score: 8, label: "Balanced (<= 70%)" },
    { max: 0.85, score: 5, label: "Tight (<= 85%)" },
    { max: 1.00, score: 2, label: "Break-even (<= 100%)" },
  ],

  // Essential Expense Keywords
  ESSENTIAL_CATEGORIES: [
    "housing",
    "rent",
    "mortgage",
    "food",
    "groceries",
    "utilities",
    "electricity",
    "water",
    "healthcare",
    "medical",
    "medicine",
    "transportation",
    "fuel",
    "commute",
    "insurance",
    "loans",
    "debt",
    "education",
  ],
};

const TRANSACTION_CATEGORIES = [
  "Food",
  "Groceries",
  "Transportation",
  "Entertainment",
  "Utilities",
  "Housing",
  "Shopping",
  "Healthcare",
  "Loans",
  "Travel",
  "Education",
  "Insurance",
  "Cash",
  "Investments",
  "Salary",
  "Freelance",
  "Interest",
  "Other",
  "Uncategorized",
];

module.exports = {
  HEALTH_SCORE_CONSTANTS,
  TRANSACTION_CATEGORIES,
};
