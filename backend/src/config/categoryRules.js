/**
 * Maintainable keyword/pattern rules for Indian bank transaction auto-categorization.
 * Rules are evaluated in order; more specific categories precede broader ones.
 */

const CATEGORY_RULES = [
  {
    category: "Loans",
    keywords: [
      "emi",
      "home loan",
      "personal loan",
      "car loan",
      "auto loan",
      "education loan",
      "loan repayment",
      "bajaj finserv",
      "credit card payment",
      "credit card bill",
      "mortgage",
    ],
    patterns: [
      /\b(?:emi|home\s*loan|personal\s*loan|car\s*loan|auto\s*loan|education\s*loan|loan\s*repayment|bajaj\s*finserv|credit\s*card\s*(?:payment|bill|repayment)|mortgage)\b/i,
    ],
  },
  {
    category: "Investments",
    keywords: [
      "sip",
      "mutual fund",
      "zerodha",
      "coin",
      "groww",
      "upstox",
      "kuvera",
      "angel one",
      "smallcase",
      "ppf",
      "nps",
      "elss",
      "etf",
      "demat",
    ],
    patterns: [
      /\b(?:sip|mutual\s*funds?|zerodha|groww|upstox|kuvera|angel\s*one|smallcase|ppf|nps|elss|etf|demat)\b/i,
    ],
  },
  {
    category: "Cash",
    keywords: ["atm wdl", "atm withdrawal", "cash withdrawal", "atm cash", "self wdl"],
    patterns: [
      /\b(?:atm\s*wdl|atm\s*withdrawal|cash\s*withdrawal|atm\s*cash|self\s*wdl)\b/i,
    ],
  },
  {
    category: "Interest",
    types: ["income"],
    keywords: ["int.pd", "interest credited", "interest paid", "savings interest", "fd interest"],
    patterns: [
      /\b(?:int\.?\s*pd|interest\s*(?:credited|paid|earned|received)|savings\s*interest|fd\s*interest)\b/i,
    ],
  },
  {
    category: "Salary",
    types: ["income"],
    keywords: ["salary", "payroll", "stipend", "salary credit"],
    patterns: [/\b(?:salary|payroll|stipend)\b/i],
  },
  {
    category: "Freelance",
    types: ["income"],
    keywords: ["freelance", "consulting", "consultant", "honorarium"],
    patterns: [/\b(?:freelance|consulting|consultant|honorarium)\b/i],
  },
  {
    category: "Entertainment",
    keywords: [
      "netflix",
      "spotify",
      "hotstar",
      "disney",
      "prime video",
      "youtube premium",
      "pvr",
      "inox",
      "bookmyshow",
      "cinema",
      "movie",
      "concert",
      "sonyliv",
      "zee5",
      "jiocinema",
    ],
    patterns: [
      /\b(?:netflix|spotify|hotstar|disney|prime\s*video|youtube\s*premium|pvr|inox|book\s*my\s*show|bookmyshow|cinema|movies?|concert|sonyliv|zee5|jiocinema)\b/i,
    ],
  },
  {
    category: "Groceries",
    keywords: [
      "bigbasket",
      "blinkit",
      "zepto",
      "d-mart",
      "dmart",
      "instamart",
      "jiomart",
      "grocery",
      "groceries",
      "supermarket",
      "hypermarket",
      "reliance fresh",
      "more supermarket",
      "kirana",
    ],
    patterns: [
      /\b(?:big\s*basket|bigbasket|blinkit|zepto|d[\s-]*mart|dmart|instamart|jiomart|grocer(?:y|ies)|supermarket|hypermarket|reliance\s*fresh|more\s*supermarket|kirana|spencers)\b/i,
    ],
  },
  {
    category: "Food",
    keywords: [
      "swiggy",
      "zomato",
      "cafe",
      "coffee",
      "cafe coffee day",
      "ccd",
      "starbucks",
      "restaurant",
      "dining",
      "pizza",
      "dominos",
      "kfc",
      "mcdonalds",
      "burger king",
      "biryani",
      "bakery",
      "dhaba",
      "chaayos",
      "haldiram",
    ],
    patterns: [
      /\b(?:swiggy|zomato|cafe|coffee|ccd|starbucks|restaurant|dining|pizza|dominos|kfc|mcdonald.?s?|burger\s*king|biriyani|biryani|bakery|dhaba|chaayos|haldiram)\b/i,
    ],
  },
  {
    category: "Transportation",
    keywords: [
      "uber",
      "ola",
      "rapido",
      "irctc",
      "metro",
      "dmrc",
      "hpcl",
      "bpcl",
      "iocl",
      "indian oil",
      "bharat petroleum",
      "hindustan petroleum",
      "petrol",
      "diesel",
      "fuel",
      "fastag",
      "toll",
      "parking",
      "cab",
      "redbus",
      "indigo",
      "air india",
      "vistara",
      "train ticket",
      "railway",
    ],
    patterns: [
      /\b(?:uber|ola|rapido|irctc|metro|dmrc|hpcl|bpcl|iocl|indian\s*oil|bharat\s*petroleum|hindustan\s*petroleum|petrol|diesel|fuel|fastag|toll|parking|cabs?|redbus|indigo|air\s*india|vistara|train\s*ticket|railway|flight)\b/i,
    ],
  },
  {
    category: "Utilities",
    keywords: [
      "jio",
      "airtel",
      "vodafone",
      "bsnl",
      "bses",
      "tata power",
      "adani electricity",
      "bescom",
      "msedcl",
      "electricity",
      "broadband",
      "wifi",
      "fiber",
      "act fibernet",
      "gas bill",
      "water bill",
      "recharge",
      "dth",
      "tata play",
    ],
    patterns: [
      /\b(?:jio|airtel|vi|vodafone|bsnl|bses|tata\s*power|adani\s*electricity|bescom|msedcl|electricity|broadband|wifi|wi-fi|fiber|act\s*fibernet|gas\s*bill|igl|mahanagar\s*gas|indane|hp\s*gas|bharat\s*gas|water\s*bill|recharge|dth|tata\s*play)\b/i,
    ],
  },
  {
    category: "Housing",
    keywords: [
      "rent",
      "landlord",
      "house rent",
      "flat rent",
      "society maintenance",
      "maintenance",
      "nobroker",
      "mygate",
      "apnacomplex",
      "pg rent",
    ],
    patterns: [
      /\b(?:rent|landlord|house\s*rent|flat\s*rent|society\s*maintenance|maintenance|nobroker|mygate|apnacomplex|pg\s*rent)\b/i,
    ],
  },
  {
    category: "Shopping",
    keywords: [
      "amazon",
      "flipkart",
      "myntra",
      "ajio",
      "nykaa",
      "meesho",
      "tatacliq",
      "croma",
      "reliance digital",
      "ikea",
      "decathlon",
      "shopping",
    ],
    patterns: [
      /\b(?:amazon|flipkart|myntra|ajio|nykaa|meesho|tatacliq|croma|reliance\s*digital|ikea|decathlon|apparel|clothing|footwear|electronics|shopping)\b/i,
    ],
  },
  {
    category: "Healthcare",
    keywords: [
      "apollo",
      "1mg",
      "pharmeasy",
      "netmeds",
      "medplus",
      "pharmacy",
      "chemist",
      "hospital",
      "clinic",
      "doctor",
      "diagnostic",
      "cult.fit",
      "cult fit",
      "cultfit",
      "gym",
      "fitness",
      "medical",
      "medicine",
      "medicines",
    ],
    patterns: [
      /\b(?:apollo|1mg|pharmeasy|netmeds|medplus|pharmacy|chemist|hospital|clinic|doctor|diagnostic|lal\s*path|thyrocare|cult[\s.]*fit|cultfit|gym|fitness|dental|medical|medicines?)\b/i,
    ],
  },
  {
    category: "Travel",
    keywords: ["makemytrip", "goibibo", "cleartrip", "yatra", "airbnb", "oyo", "hotel", "resort"],
    patterns: [
      /\b(?:makemytrip|goibibo|cleartrip|yatra|airbnb|oyo|hotels?|resorts?|vacation)\b/i,
    ],
  },
  {
    category: "Education",
    keywords: [
      "tuition",
      "school fee",
      "college fee",
      "university",
      "coursera",
      "udemy",
      "byjus",
      "unacademy",
      "upgrad",
      "books",
    ],
    patterns: [
      /\b(?:tuition|school\s*fee|college\s*fee|university|coursera|udemy|byjus|unacademy|upgrad|exam\s*fee|books)\b/i,
    ],
  },
  {
    category: "Insurance",
    keywords: [
      "lic",
      "hdfc life",
      "icici prudential",
      "sbi life",
      "policybazaar",
      "acko",
      "star health",
      "insurance",
    ],
    patterns: [
      /\b(?:lic|hdfc\s*life|icici\s*prudential|sbi\s*life|max\s*life|policybazaar|acko|star\s*health|insurance)\b/i,
    ],
  },
];

function matchCategoryRule({ title = "", merchant = "", rawDescription = "", type = "expense" } = {}) {
  const normalizedType = String(type || "expense").toLowerCase().trim();
  const searchText = [merchant, title, rawDescription]
    .filter(Boolean)
    .join(" ")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

  if (!searchText && normalizedType !== "debt") {
    return null;
  }

  for (const rule of CATEGORY_RULES) {
    if (rule.types && !rule.types.includes(normalizedType)) {
      continue;
    }
    // Avoid applying expense-only categories to income inflows unless matched by income rules above
    if (normalizedType === "income" && !rule.types) {
      continue;
    }

    if (rule.patterns && rule.patterns.some((re) => re.test(searchText))) {
      return {
        category: rule.category,
        confidence: 0.95,
      };
    }
  }

  if (normalizedType === "debt") {
    return {
      category: "Loans",
      confidence: 0.9,
    };
  }

  return null;
}

module.exports = {
  CATEGORY_RULES,
  matchCategoryRule,
};
