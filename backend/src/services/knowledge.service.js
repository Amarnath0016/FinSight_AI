const KnowledgeChunk = require("../models/KnowledgeChunk");

const STOP_WORDS = new Set([
  "a", "about", "above", "after", "again", "against", "all", "am", "an", "and", "any", "are", "aren't",
  "as", "at", "be", "because", "been", "before", "being", "below", "between", "both", "but", "by", "can",
  "cannot", "could", "did", "do", "does", "doing", "don't", "down", "during", "each", "few", "for", "from",
  "further", "had", "has", "have", "having", "he", "her", "here", "hers", "herself", "him", "himself",
  "his", "how", "i", "if", "in", "into", "is", "isn't", "it", "its", "itself", "let's", "me", "more",
  "most", "my", "myself", "no", "nor", "not", "of", "off", "on", "once", "only", "or", "other", "ought",
  "our", "ours", "ourselves", "out", "over", "own", "same", "she", "should", "so", "some", "such", "than",
  "that", "the", "their", "theirs", "them", "themselves", "then", "there", "these", "they", "this", "those",
  "through", "to", "too", "under", "until", "up", "very", "was", "we", "were", "what", "when", "where",
  "which", "while", "who", "whom", "why", "with", "would", "you", "your", "yours", "yourself", "yourselves"
]);

/**
 * 32 Comprehensive Personal Finance Educational Chunks
 */
const KNOWLEDGE_CHUNKS = [
  {
    topic: "50/30/20 Rule",
    category: "Budgeting",
    keywords: ["50/30/20", "budget rule", "how to budget", "split income", "wants needs", "needs wants"],
    sourceLabel: "FinSight Academy · Budgeting Frameworks",
    summary:
      "The 50/30/20 rule allocates 50% of net income to Needs (housing, groceries, utilities, debt minimums), 30% to Wants (dining, hobbies, subscriptions), and 20% to Savings, investments, or debt acceleration.",
    content:
      "The 50/30/20 budgeting rule was popularized by Senator Elizabeth Warren. It provides an intuitive baseline to balance immediate survival, lifestyle enjoyment, and long-term security. If your fixed Needs consume more than 50%, the framework advises downsizing fixed obligations or seeking income growth before expanding discretionary spending.",
    action:
      "Compare your current expense-to-income ratio against this benchmark to see where you might be over-allocating on discretionary items.",
  },
  {
    topic: "Emergency Fund Sizing",
    category: "Savings",
    keywords: ["emergency fund", "contingency fund", "liquid savings", "rainy day", "buffer", "living expenses"],
    sourceLabel: "FinSight Academy · Cash Flow & Liquidity",
    summary:
      "An emergency fund should cover 3 to 6 months of essential living expenses (housing, utilities, food, debt service) in liquid, principal-protected instruments.",
    content:
      "An emergency fund prevents you from relying on high-interest credit cards or liquidating long-term equity during unforeseen setbacks like job loss, medical emergencies, or car repairs. Freelancers and single-income households should target 6 to 9 months, while dual-income salaried individuals may maintain 3 to 6 months.",
    action:
      "Start with a micro-goal of 1 month of living expenses in an easily accessible high-yield savings account or liquid deposit.",
  },
  {
    topic: "Liquid Savings vs Lock-in Deposits",
    category: "Savings",
    keywords: ["liquid savings", "fixed deposit", "fd", "lock in", "liquidity", "withdrawal penalty"],
    sourceLabel: "FinSight Academy · Cash Flow & Liquidity",
    summary:
      "Liquid savings provide instant penalty-free access, whereas lock-in term deposits yield slightly higher interest at the expense of early withdrawal penalties.",
    content:
      "Emergency cash and near-term savings (under 12 months) belong in high-yield savings accounts or liquid mutual funds with T+0/T+1 redemption. For capital not needed for at least 1 to 3 years, fixed deposits or short-duration debt instruments lock in predictable returns without equity volatility.",
    action:
      "Keep at least one to two months of essential expenses in a sweep-in or high-yield account with zero lock-in.",
  },
  {
    topic: "Debt Avalanche Method",
    category: "Debt",
    keywords: ["debt avalanche", "avalanche method", "highest interest first", "pay off debt", "minimize interest"],
    sourceLabel: "FinSight Academy · Debt Acceleration",
    summary:
      "The Debt Avalanche method pays minimum payments on all debts and directs all surplus funds toward the debt with the highest interest rate, mathematically minimizing total interest paid.",
    content:
      "By eliminating high-cost debt first (such as 36-42% APR credit cards and 14-18% personal loans), the Avalanche approach saves the most money over time and shortens the debt-free journey compared to unstrategic repayments.",
    action:
      "List all debts by interest rate descending, commit minimums to all, and throw all surplus cash at the top rate balance.",
  },
  {
    topic: "Debt Snowball Method",
    category: "Debt",
    keywords: ["debt snowball", "snowball method", "smallest balance first", "behavioral finance", "quick wins"],
    sourceLabel: "FinSight Academy · Debt Acceleration",
    summary:
      "The Debt Snowball method focuses on paying off the smallest balance first regardless of interest rate, creating immediate behavioral wins and psychological momentum.",
    content:
      "While mathematically paying slightly more interest than Avalanche, behavioral studies demonstrate that Snowball generates fast psychological dopamine hits by rapidly eliminating individual accounts, keeping motivated individuals on track long enough to become debt-free.",
    action:
      "If you feel overwhelmed by multiple debt accounts, tackle your smallest single balance first to build confidence.",
  },
  {
    topic: "Debt-to-Income (DTI) Benchmark Ratios",
    category: "Debt",
    keywords: ["dti", "debt to income", "emi ratio", "borrowing capacity", "debt burden", "loan eligibility"],
    sourceLabel: "FinSight Academy · Lending & Solvency",
    summary:
      "Your monthly debt payments (including mortgage, car loan, credit card minimums) divided by gross monthly income is your DTI. Healthy non-mortgage DTI is below 15-20%, and total DTI should not exceed 36-40%.",
    content:
      "Lenders examine DTI to evaluate default probability. A DTI above 40% leaves very little buffer for unexpected emergencies and severely restricts future credit qualification. Bringing DTI under 20% dramatically reduces financial stress.",
    action:
      "Calculate your monthly EMI total divided by your gross monthly income to evaluate your current debt vulnerability.",
  },
  {
    topic: "High-Yield Savings Accounts (HYSA)",
    category: "Savings",
    keywords: ["hysa", "high yield savings", "savings interest", "cash yield", "inflation beat cash"],
    sourceLabel: "FinSight Academy · Banking & Cash",
    summary:
      "High-Yield Savings Accounts offer interest rates significantly higher than traditional brick-and-mortar checking accounts while maintaining deposit insurance and full liquidity.",
    content:
      "Parking idle operational cash in zero-interest accounts guarantees loss of purchasing power to inflation. High-yield savings accounts and sweep-in fixed deposits allow emergency funds to earn modest yields while remaining 100% accessible.",
    action:
      "Ensure your core savings account yields a competitive rate or activate auto-sweep facility to maximize idle cash returns.",
  },
  {
    topic: "Sinking Funds for Irregular Annual Expenses",
    category: "Budgeting",
    keywords: ["sinking fund", "irregular expenses", "annual insurance", "car service", "holiday budget"],
    sourceLabel: "FinSight Academy · Cash Flow Planning",
    summary:
      "A sinking fund breaks down known, predictable non-monthly expenses (annual insurance premiums, festival gifts, vehicle maintenance) into equal monthly savings installments.",
    content:
      "Many budgets fail not because of monthly overspending, but because irregular lump-sum bills (like an annual ₹25,000 health insurance premium) are treated as unexpected shocks. Saving 1/12th of each annual expense monthly eliminates budget volatility.",
    action:
      "Identify your three largest annual recurring bills and divide each by 12 to fund them monthly in advance.",
  },
  {
    topic: "The Power of Compound Interest & Rule of 72",
    category: "Investing",
    keywords: ["compound interest", "compounding", "rule of 72", "time horizon", "long term wealth", "exponential growth"],
    sourceLabel: "FinSight Academy · Wealth Principles",
    summary:
      "Compound interest earns returns on both initial principal and accumulated gains. The Rule of 72 estimates how many years it takes for an investment to double: 72 divided by the annual rate of return.",
    content:
      "Time is the most critical multiplier in compounding. At a 10% annual return, your money doubles approximately every 7.2 years (72 / 10). Starting an investment strategy 10 years earlier often yields a far larger final corpus than investing double the amount later in life.",
    action:
      "Begin investing regular amounts early, even if modest, to let compounding work over decades.",
  },
  {
    topic: "Lifestyle Inflation & Lifestyle Creep",
    category: "Behavioral",
    keywords: ["lifestyle inflation", "lifestyle creep", "raise", "bonus", "spending more", "hedonic treadmill"],
    sourceLabel: "FinSight Academy · Behavioral Finance",
    summary:
      "Lifestyle inflation occurs when your spending expands in direct lockstep with salary raises, preventing meaningful increases in your savings rate.",
    content:
      "When income increases by 20%, upgrading apartments, vehicles, and dining habits simultaneously keeps net savings stagnant. The 'Save Half the Raise' rule suggests committing 50% of every raise or bonus to long-term wealth building while enjoying the remaining 50%.",
    action:
      "Whenever you receive an increment or bonus, divert at least 50% into automated investments before adjusting your lifestyle.",
  },
  {
    topic: "Zero-Based Budgeting",
    category: "Budgeting",
    keywords: ["zero based budgeting", "every rupee a job", "envelope method", "budget method", "ynab"],
    sourceLabel: "FinSight Academy · Budgeting Frameworks",
    summary:
      "Zero-based budgeting assigns every single rupee of income to a specific category (expenses, savings, debt) until income minus outgo equals exactly zero.",
    content:
      "Unlike reactive tracking where you see where money went after the month ends, zero-based budgeting proactively dictates where every rupee will go before the month starts. Unassigned money is easily frittered away on impulse purchases.",
    action:
      "At the start of the month, allocate your net salary across all expense buckets and savings transfers until unassigned cash is zero.",
  },
  {
    topic: "Low-Cost Broad Market Index Funds",
    category: "Investing",
    keywords: ["index funds", "etf", "nifty 50", "s&p 500", "passive investing", "expense ratio", "mutual funds"],
    sourceLabel: "FinSight Academy · Core Investing",
    summary:
      "Index funds passively track market benchmarks (like Nifty 50 or S&P 500) with ultra-low expense ratios, consistently beating the majority of actively managed funds over long horizons.",
    content:
      "Extensive empirical research demonstrates that 80-90% of active fund managers underperform broad market indexes over 10-15 year horizons after accounting for fees and management drag. Low-cost index funds offer instant diversification and low operational cost.",
    action:
      "Anchor long-term equity portfolios around broad market low-cost index funds with expense ratios below 0.20%.",
  },
  {
    topic: "Dollar-Cost Averaging & Systematic Investment Plans (SIP)",
    category: "Investing",
    keywords: ["dca", "sip", "dollar cost averaging", "market timing", "systematic investment plan", "volatility"],
    sourceLabel: "FinSight Academy · Core Investing",
    summary:
      "SIP or DCA involves investing a fixed sum at regular intervals (e.g. monthly) regardless of market swings, neutralizing the psychological risk of poor market timing.",
    content:
      "Attempting to time market highs and lows reliably is nearly impossible for retail investors. By investing systematically, you buy more units when market prices drop and fewer units when prices rise, averaging your cost per unit downward over market cycles.",
    action:
      "Automate a fixed monthly SIP transfer on the day following your salary credit to take willpower out of investing.",
  },
  {
    topic: "Asset Allocation by Age & Risk Horizon",
    category: "Investing",
    keywords: ["asset allocation", "portfolio mix", "equity debt ratio", "risk tolerance", "time horizon"],
    sourceLabel: "FinSight Academy · Portfolio Construction",
    summary:
      "Asset allocation—dividing capital across equity, debt, and cash—drives over 90% of long-term portfolio return variation and volatility risk.",
    content:
      "A common historical rule of thumb is '110 minus age' in equities, with the remainder in fixed income. Capital required within 3 years should never be exposed to equity market fluctuations, while goals 7+ years away require equity exposure to beat inflation.",
    action:
      "Match your investment vehicles to your time horizon: short-term in debt/liquid funds, long-term in equities.",
  },
  {
    topic: "The 4% Safe Withdrawal Rule & Rule of 25 (FIRE)",
    category: "Investing",
    keywords: ["4% rule", "rule of 25", "fire", "retirement corpus", "safe withdrawal rate", "trinity study"],
    sourceLabel: "FinSight Academy · Retirement & Solvency",
    summary:
      "The Rule of 25 states that achieving financial independence requires a diversified corpus equal to 25 times your annual living expenses, allowing a safe withdrawal rate of 4% annually adjusted for inflation.",
    content:
      "Originating from the Trinity Study, a 50/50 to 75/25 equity/bond portfolio supported a 4% initial withdrawal rate over 30-year retirement horizons in over 95% of historical market scenarios. For longer horizons (40+ years in early retirement), a more conservative 3.25% - 3.5% rate is recommended.",
    action:
      "Multiply your annual essential living expenses by 25 to establish your baseline financial independence target corpus.",
  },
  {
    topic: "Credit Utilization Ratio (< 30% Benchmark)",
    category: "Credit",
    keywords: ["credit utilization", "credit score", "cibil", "credit limit", "card balance"],
    sourceLabel: "FinSight Academy · Credit Health",
    summary:
      "Credit utilization is the percentage of your total revolving credit limit currently in use. Keeping credit utilization below 30% (ideally under 10%) protects your credit score.",
    content:
      "Credit scoring algorithms view high utilization (e.g. spending ₹80,000 on a ₹100,000 credit limit) as a distress signal, depressing your credit score even if paid in full on time. Requesting limit increases or paying before statement generation keeps reported utilization low.",
    action:
      "Aim to keep card balances under 30% of your total limit, or make mid-cycle payments before the billing cycle closes.",
  },
  {
    topic: "Pure Term Life Insurance vs ULIPs",
    category: "Insurance",
    keywords: ["term insurance", "life insurance", "ulip", "endowment policy", "insurance vs investment", "coverage"],
    sourceLabel: "FinSight Academy · Risk Management",
    summary:
      "Buy pure term insurance for risk protection and invest separately in index or mutual funds. Avoid mixing insurance with investment products like ULIPs or endowment plans.",
    content:
      "ULIPs and traditional endowment plans typically offer inadequate sum assured coverage paired with sub-par returns (often 4-6% IRR) and high front-loaded surrender penalties. A pure term policy gives 10-20x annual income coverage at a fraction of the cost, leaving the difference to invest freely.",
    action:
      "Secure life cover equal to 10 to 15 times your annual income via a pure term policy if you have financial dependents.",
  },
  {
    topic: "Health Insurance Deductibles & Super Top-Ups",
    category: "Insurance",
    keywords: ["health insurance", "super top up", "medical emergency", "deductible", "hospitalization cover"],
    sourceLabel: "FinSight Academy · Risk Management",
    summary:
      "Do not rely solely on employer group health cover. Maintain an independent retail health policy supplemented by an affordable super top-up policy.",
    content:
      "Corporate insurance terminates immediately upon job transitions, layoffs, or retirement. A personal base cover of ₹5-10 lakhs combined with a ₹25-50 lakh Super Top-Up policy (with a deductible matching base cover) provides comprehensive catastrophe protection at minimal premium.",
    action:
      "Review your health insurance portfolio to ensure personal family floater coverage independent of your workplace.",
  },
  {
    topic: "Old vs New Tax Regimes in India",
    category: "Taxes",
    keywords: ["new tax regime", "old tax regime", "income tax", "section 87a", "tax slab", "deductions"],
    sourceLabel: "FinSight Academy · Tax Optimization",
    summary:
      "The New Tax Regime provides lower progressive tax slab rates and higher rebate limits without requiring investment declarations (80C, 80D, HRA). The Old Regime benefits those with heavy deductions.",
    content:
      "Individuals with substantial qualifying deductions (HRA rent, home loan interest under Section 24, 80C, 80D) often save more under the Old Regime. However, for those with fewer deductions or lower compliance appetite, the New Regime often yields lower total tax liability.",
    action:
      "Calculate your tax liability under both regimes at the start of the financial year to choose the optimal path.",
  },
  {
    topic: "Section 80C Tax Deductions (ELSS, PPF, EPF)",
    category: "Taxes",
    keywords: ["section 80c", "80c deductions", "elss", "ppf", "epf", "tax saving investments"],
    sourceLabel: "FinSight Academy · Tax Optimization",
    summary:
      "Under the Old Tax Regime, Section 80C permits up to ₹1.5 lakh deduction from taxable income through EPF, PPF, ELSS tax-saving mutual funds, and principal loan repayment.",
    content:
      "ELSS (Equity Linked Savings Scheme) features the shortest lock-in period (3 years) among 80C options and equity return potential, while PPF offers sovereign security and EEE (Exempt-Exempt-Exempt) tax treatment with a 15-year horizon.",
    action:
      "If utilizing the Old Tax Regime, plan 80C investments systematically across the year rather than lump-sum in March.",
  },
  {
    topic: "Equity vs Debt Funds Risk-Return Profile",
    category: "Investing",
    keywords: ["equity vs debt", "debt mutual funds", "fixed income", "capital protection", "volatility"],
    sourceLabel: "FinSight Academy · Asset Classes",
    summary:
      "Equity funds deliver higher long-term real growth at the cost of short-term volatility, while debt funds prioritize capital preservation and liquidity with modest returns.",
    content:
      "Equities participate in business growth and inflation protection, but experience drawdowns of 20-40% during bear markets. Debt funds invest in treasury bills, government bonds, and corporate debentures, acting as a portfolio shock absorber during market turmoil.",
    action:
      "Never put money you need in the next 3 years into equity funds; preserve near-term capital in debt or liquid instruments.",
  },
  {
    topic: "Annual Portfolio Rebalancing",
    category: "Investing",
    keywords: ["portfolio rebalancing", "asset rebalance", "risk management", "lock in gains", "drift"],
    sourceLabel: "FinSight Academy · Portfolio Construction",
    summary:
      "Annual rebalancing restores your portfolio to its target equity/debt allocation after market movements cause one asset class to drift significantly.",
    content:
      "During a bull market, a 60/40 equity/debt portfolio might drift to 75/25, exposing you to excessive downside risk. Rebalancing forces you to sell high and buy low in a disciplined, unemotional manner once a year or when drift exceeds 5%.",
    action:
      "Set an annual calendar review date to rebalance your holdings back to your target asset allocation.",
  },
  {
    topic: "Financial Independence & FIRE Stages",
    category: "Investing",
    keywords: ["fire stages", "financial freedom", "coast fire", "barista fire", "lean fire", "passive income"],
    sourceLabel: "FinSight Academy · Wealth Principles",
    summary:
      "Financial independence progresses through stages: Debt Freedom, Financial Security (emergency cash), Coast FIRE (compounding handles retirement), and Full FIRE (investments cover all expenses).",
    content:
      "You don't have to wait for complete retirement to feel the benefits of saving. Reaching 'Coast FIRE'—where your existing portfolio will grow to fund traditional retirement without adding another rupee—allows you to take career risks, reduce working hours, or pursue passions.",
    action:
      "Focus first on building the foundation: zero high-interest debt and 6 months emergency liquidity.",
  },
  {
    topic: "Inflation Drag and Real Rate of Return",
    category: "Investing",
    keywords: ["inflation", "real return", "purchasing power", "cpi", "nominal vs real", "erosion"],
    sourceLabel: "FinSight Academy · Wealth Principles",
    summary:
      "The real rate of return is your nominal investment return minus inflation and taxes. Cash held in low-yield accounts steadily loses real purchasing power.",
    content:
      "If inflation is 6% and your savings account yields 3.5%, your real return is negative 2.5% annually. Over 10 years, negative real returns erode your real wealth significantly. Beating inflation requires exposure to productive assets like equities.",
    action:
      "Ensure the growth component of your long-term wealth is invested in assets whose long-term CAGR exceeds inflation.",
  },
  {
    topic: "Sovereign Gold Bonds (SGB) vs Physical Gold",
    category: "Investing",
    keywords: ["sgb", "gold", "physical gold", "sovereign gold bond", "making charges", "hedge"],
    sourceLabel: "FinSight Academy · Alternative Assets",
    summary:
      "For financial hedging rather than jewelry, Sovereign Gold Bonds eliminate storage risk, making charges, and purity loss while paying 2.5% annual interest with tax-free redemption at maturity.",
    content:
      "Physical gold involves 10-20% making charges and purity discounts upon resale. Paper or sovereign gold instruments match the domestic price of 24K gold, provide sovereign guarantee, and are exempt from capital gains tax if held to the 8-year maturity.",
    action:
      "Limit speculative gold holdings to 5% - 10% of total portfolio value as an economic hedge.",
  },
  {
    topic: "Managing Windfalls, Bonuses, and Tax Refunds",
    category: "Behavioral",
    keywords: ["windfall", "bonus", "tax refund", "inheritance", "sudden wealth", "lump sum"],
    sourceLabel: "FinSight Academy · Behavioral Finance",
    summary:
      "Implement a mandatory 30-day cooling-off period before deploying windfalls, bonuses, or inheritances to avoid emotional or impulsive purchases.",
    content:
      "Sudden liquidity frequently triggers lifestyle overspending. The recommended allocation rule for windfalls: 1) Clear high-interest debt, 2) Top up emergency funds, 3) Invest 50-70% toward long-term goals, and 4) Reserve 10-20% for guilt-free celebration.",
    action:
      "Park unexpected lump sums in a liquid account for 30 days before making major purchase commitments.",
  },
  {
    topic: "The 20/4/10 Rule for Car Purchases",
    category: "Budgeting",
    keywords: ["car purchase", "20/4/10 rule", "vehicle emi", "car loan", "depreciation"],
    sourceLabel: "FinSight Academy · Major Purchases",
    summary:
      "When purchasing a vehicle: put at least 20% down, finance for no longer than 4 years (48 months), and ensure total vehicle costs (EMI, insurance, fuel) do not exceed 10% of monthly income.",
    content:
      "Vehicles are rapidly depreciating assets. Extended 7-year loans lead to negative equity (owing more than the car is worth) and starve long-term savings of necessary monthly cash flow. Following the 20/4/10 guideline prevents car payments from derailing wealth building.",
    action:
      "Before finalizing a vehicle loan, check that down payment is ≥20% and monthly EMI is ≤10% of gross pay.",
  },
  {
    topic: "Behavioral Biases: Loss Aversion & FOMO",
    category: "Behavioral",
    keywords: ["loss aversion", "fomo", "panic selling", "behavioral bias", "market correction", "psychology"],
    sourceLabel: "FinSight Academy · Investor Psychology",
    summary:
      "Loss aversion causes investors to feel the psychological pain of losses twice as intensely as equivalent gains, often leading to panic selling at market bottoms.",
    content:
      "Successful long-term investing is less about IQ and more about emotional self-control. Selling equity funds during market corrections locks in paper losses. Having an adequate emergency fund protects you from being forced to sell during downturns.",
    action:
      "Maintain a written investment policy statement to resist emotional panic during inevitable market cycles.",
  },
  {
    topic: "Volatility vs Permanent Capital Loss",
    category: "Investing",
    keywords: ["volatility", "risk", "market drop", "capital loss", "drawdown", "holding period"],
    sourceLabel: "FinSight Academy · Investor Psychology",
    summary:
      "Volatility is the regular, normal fluctuation in asset prices. Permanent loss of capital occurs when you panic-sell or invest in unviable businesses with flawed fundamentals.",
    content:
      "Stock markets drop 10% every year on average and 20% every 3 to 5 years. For long-term investors with horizons over 7-10 years, short-term market drops represent volatility, not permanent loss, as long as investments are broadly diversified.",
    action:
      "View market downturns as buying opportunities through your SIP rather than existential threats.",
  },
  {
    topic: "Credit Card Rewards vs Overspending Pitfalls",
    category: "Credit",
    keywords: ["credit card", "rewards", "cashback", "points", "overspending", "interest trap"],
    sourceLabel: "FinSight Academy · Credit Health",
    summary:
      "Credit card reward points (1-5% value) are entirely erased if you carry a revolving balance for even a single month at 36-42% APR.",
    content:
      "Studies show that frictionless swiping increases average consumer spending by 15-20% compared to cash or debit. To benefit from rewards, set up full automatic statement balance auto-pay and never spend what you cannot cover with current checking balances.",
    action:
      "Activate auto-debit for your total credit card statement balance every month to guarantee zero interest charges.",
  },
  {
    topic: "Building Multiple Income Streams",
    category: "Wealth",
    keywords: ["multiple income streams", "side hustle", "freelance", "dividend income", "human capital"],
    sourceLabel: "FinSight Academy · Income Expansion",
    summary:
      "Diversifying income across primary employment, freelance consulting, dividend income, and intellectual property reduces career risk and accelerates savings velocity.",
    content:
      "While budgeting has a mathematical floor (you can only cut spending to zero), income has no ceiling. Investing in specialized skills and building secondary income streams provides safety against single-employer vulnerabilities.",
    action:
      "Dedicate a few hours weekly to developing high-value skills that can translate into secondary income.",
  },
  {
    topic: "The 30-Day Delay Rule for Impulse Purchases",
    category: "Behavioral",
    keywords: ["30 day rule", "impulse buying", "delay gratification", "shopping addiction", "spending freeze"],
    sourceLabel: "FinSight Academy · Behavioral Finance",
    summary:
      "For any non-essential purchase over a set threshold (e.g. ₹3,000), wait 30 days before buying. If the desire persists, buy intentionally; often, the urge dissipates.",
    content:
      "E-commerce platforms are engineered for dopamine-driven impulse purchasing. Introducing artificial friction breaks the emotional impulse loop and saves thousands of rupees annually on items that would otherwise end up unused.",
    action:
      "Create a '30-Day Wishlist' note on your phone and date-stamp items before making discretionary purchases.",
  },
];

/**
 * Deterministic Text Vectorizer
 * Produces a normalized vector of fixed dimensions (default 128) using word unigrams & character bigram hashing.
 * Guarantees consistent cosine similarity offline and in tests without external API dependencies.
 */
function computeDeterministicEmbedding(text = "", dimensions = 128) {
  const vector = new Array(dimensions).fill(0);
  const normalized = String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .trim();

  if (!normalized) return vector;

  const words = normalized.split(/\s+/).filter((w) => w.length > 1 && !STOP_WORDS.has(w));

  // Word token hashing with TF weighting
  for (const word of words) {
    let hash = 5381;
    for (let i = 0; i < word.length; i++) {
      hash = (hash * 33) ^ word.charCodeAt(i);
    }
    const index = Math.abs(hash) % dimensions;
    vector[index] += 1.5;

    // Character bigrams for subword robustness
    for (let j = 0; j < word.length - 1; j++) {
      const bigramHash = (word.charCodeAt(j) * 31 + word.charCodeAt(j + 1)) % dimensions;
      vector[bigramHash] += 0.5;
    }
  }

  // L2 Normalization
  let sumSq = 0;
  for (let i = 0; i < dimensions; i++) {
    sumSq += vector[i] * vector[i];
  }

  const magnitude = Math.sqrt(sumSq);
  if (magnitude > 0) {
    for (let i = 0; i < dimensions; i++) {
      vector[i] = Number((vector[i] / magnitude).toFixed(6));
    }
  }

  return vector;
}

/**
 * Cosine Similarity between two numeric vectors
 */
function cosineSimilarity(vecA = [], vecB = []) {
  if (!vecA.length || !vecB.length) return 0;
  const len = Math.min(vecA.length, vecB.length);

  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < len; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }

  if (normA === 0 || normB === 0) return 0;
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

// In-memory precomputed cache with embeddings
const IN_MEMORY_CHUNKS = KNOWLEDGE_CHUNKS.map((item) => ({
  ...item,
  embedding: computeDeterministicEmbedding(`${item.topic} ${item.keywords.join(" ")} ${item.summary}`),
}));

/**
 * Populate or update MongoDB KnowledgeChunk collection
 */
async function seedKnowledgeBase() {
  try {
    const count = await KnowledgeChunk.countDocuments();
    if (count < KNOWLEDGE_CHUNKS.length) {
      for (const chunk of IN_MEMORY_CHUNKS) {
        await KnowledgeChunk.findOneAndUpdate(
          { topic: chunk.topic },
          { $set: chunk },
          { upsert: true, returnDocument: "after" }
        );
      }
    }
  } catch (err) {
    // If Mongo is not connected or in test mock mode, in-memory cache handles it
  }
}

/**
 * Retrieve top-K relevant finance education chunks using embeddings / cosine similarity with keyword boosting
 */
function retrieveRelevantKnowledge(query = "", topK = 3) {
  const normalizedQuery = String(query || "").toLowerCase();
  const queryEmbedding = computeDeterministicEmbedding(query);

  const scored = IN_MEMORY_CHUNKS.map((chunk) => {
    // 1. Vector Cosine Similarity
    const vectorScore = cosineSimilarity(queryEmbedding, chunk.embedding);

    // 2. Keyword exact match boost
    let keywordMatches = 0;
    for (const kw of chunk.keywords) {
      if (normalizedQuery.includes(kw.toLowerCase())) {
        keywordMatches += 1;
      }
    }

    const keywordBoost = keywordMatches > 0 ? 0.35 + (keywordMatches * 0.15) : 0;
    const totalScore = vectorScore + keywordBoost;

    return {
      topic: chunk.topic,
      category: chunk.category,
      summary: chunk.summary,
      content: chunk.content,
      action: chunk.action,
      sourceLabel: chunk.sourceLabel,
      score: Number(totalScore.toFixed(4)),
    };
  });

  // Sort by score descending and return top-K
  scored.sort((a, b) => b.score - a.score);

  // Return top matches
  return scored.slice(0, topK);
}

module.exports = {
  KNOWLEDGE_CHUNKS,
  KNOWLEDGE_BASE: IN_MEMORY_CHUNKS,
  computeDeterministicEmbedding,
  cosineSimilarity,
  seedKnowledgeBase,
  retrieveRelevantKnowledge,
};
