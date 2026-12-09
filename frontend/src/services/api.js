const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://localhost:5001";

const TOKEN_KEY = "finsight_auth_token";
let inMemoryToken = null;
let authFailureHandler = null;
let refreshPromise = null;

export function setAuthFailureHandler(handler) {
  authFailureHandler = handler;
}

export function getStoredToken() {
  if (inMemoryToken) return inMemoryToken;
  try {
    const val = sessionStorage.getItem(TOKEN_KEY);
    if (val) {
      inMemoryToken = val;
      return val;
    }
  } catch {
    // sessionStorage unavailable
  }
  return null;
}

export function setStoredToken(token) {
  inMemoryToken = token || null;
  try {
    if (token) {
      sessionStorage.setItem(TOKEN_KEY, token);
    } else {
      sessionStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // sessionStorage unavailable
  }
}

export function clearStoredToken() {
  inMemoryToken = null;
  refreshPromise = null;
  try {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem("finsight_auth_user");
    localStorage.removeItem("finsight_auth_user");
  } catch {
    // sessionStorage unavailable
  }
}

export function logoutUser() {
  clearStoredToken();
  try {
    fetch(`${API_BASE_URL}/api/auth/logout`, {
      method: "POST",
      credentials: "include",
    }).catch(() => {});
  } catch {
    // ignore network errors on logout
  }
}

async function refreshAccessToken() {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/refresh`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
      });

      if (!response.ok) {
        throw new Error("Refresh token expired or invalid");
      }

      const data = await response.json();
      if (data?.token) {
        setStoredToken(data.token);
        return data.token;
      }
      throw new Error("No token returned by refresh endpoint");
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export async function apiFetch(url, options = {}) {
  const token = getStoredToken();
  const headers = { ...(options.headers || {}) };

  if (token && !headers["Authorization"]) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const mergedOptions = {
    ...options,
    headers,
  };

  let response = await fetch(url, mergedOptions);

  if (response.status === 401 && !url.includes("/api/auth/refresh")) {
    try {
      const newToken = await refreshAccessToken();
      const retryHeaders = { ...(options.headers || {}), Authorization: `Bearer ${newToken}` };
      response = await fetch(url, {
        ...options,
        headers: retryHeaders,
      });
    } catch {
      clearStoredToken();
      if (typeof authFailureHandler === "function") {
        authFailureHandler();
      }
      throw new Error("Session expired. Please log in again.");
    }
  }

  return response;
}

function getAuthHeaders() {
  const token = getStoredToken();
  const headers = {
    "Content-Type": "application/json",
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  return headers;
}

// ----------------- Auth API -----------------

export async function loginUser(credentials) {
  const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(credentials),
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.message || `Login failed with status ${response.status}`);
  }

  setStoredToken(result.token);
  localStorage.setItem("finsight_auth_user", JSON.stringify(result.user));

  return result;
}

export async function registerUser(userData) {
  const response = await fetch(`${API_BASE_URL}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(userData),
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.message || `Registration failed with status ${response.status}`);
  }

  setStoredToken(result.token);
  localStorage.setItem("finsight_auth_user", JSON.stringify(result.user));

  return result;
}

export async function getMe() {
  const response = await fetch(`${API_BASE_URL}/api/auth/me`, {
    headers: getAuthHeaders(),
  });

  if (response.status === 401) {
    clearStoredToken();
    throw new Error("Session expired. Please log in again.");
  }

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.message || "Failed to fetch profile");
  }

  return result.user;
}

// ----------------- Health & Transaction API -----------------

export async function checkBackendHealth() {
  const response = await fetch(`${API_BASE_URL}/api/health`);

  if (!response.ok) {
    throw new Error(`Backend request failed: ${response.status}`);
  }

  return response.json();
}

function buildQueryString(params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && val !== "") {
      query.append(key, val);
    }
  });
  const qs = query.toString();
  return qs ? `?${qs}` : "";
}

export async function getTransactions(params = {}) {
  const qs = buildQueryString(params);
  const response = await fetch(`${API_BASE_URL}/api/transactions${qs}`, {
    headers: getAuthHeaders(),
  });

  if (response.status === 401) {
    clearStoredToken();
    window.location.href = "/login";
    throw new Error("Session expired. Please log in again.");
  }

  if (!response.ok) {
    throw new Error(`Failed to fetch transactions: ${response.status}`);
  }

  const result = await response.json();
  return result.data;
}

export async function getTransactionsPaged(params = {}) {
  const qs = buildQueryString(params);
  const response = await fetch(`${API_BASE_URL}/api/transactions${qs}`, {
    headers: getAuthHeaders(),
  });

  if (response.status === 401) {
    clearStoredToken();
    window.location.href = "/login";
    throw new Error("Session expired. Please log in again.");
  }

  if (!response.ok) {
    throw new Error(`Failed to fetch transactions: ${response.status}`);
  }

  const result = await response.json();
  return {
    data: result.data || [],
    meta: result.meta || { total: 0, page: 1, pages: 1, limit: 20 },
  };
}

export async function createTransaction(transaction) {
  const response = await fetch(`${API_BASE_URL}/api/transactions`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify({
      ...transaction,
      amount: Number(transaction.amount),
      merchant: transaction.merchant ? String(transaction.merchant).trim() : "",
    }),
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(
      result.message || `Failed to create transaction: ${response.status}`
    );
  }

  return result.data;
}

export async function updateTransaction(id, transaction) {
  const response = await fetch(`${API_BASE_URL}/api/transactions/${id}`, {
    method: "PUT",
    headers: getAuthHeaders(),
    body: JSON.stringify({
      ...transaction,
      amount: Number(transaction.amount),
      merchant: transaction.merchant ? String(transaction.merchant).trim() : "",
    }),
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(
      result.message || `Failed to update transaction: ${response.status}`
    );
  }

  return result.data;
}

export async function deleteTransaction(id) {
  const response = await fetch(`${API_BASE_URL}/api/transactions/${id}`, {
    method: "DELETE",
    headers: getAuthHeaders(),
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(
      result.message || `Failed to delete transaction: ${response.status}`
    );
  }

  return result;
}


// ----------------- CSV Upload & Preview API -----------------

export async function previewCsvUpload(file) {
  const token = getStoredToken();
  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch(`${API_BASE_URL}/api/upload/preview`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.message || `CSV preview failed: ${response.status}`);
  }

  return result;
}

export async function commitCsvUpload(transactions) {
  const response = await fetch(`${API_BASE_URL}/api/upload/commit`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify({ transactions }),
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.message || `CSV commit failed: ${response.status}`);
  }

  return result;
}


// ----------------- ML Analytics API -----------------

export async function getUserSegmentation() {
  const response = await fetch(`${API_BASE_URL}/api/analytics/segmentation`, {
    headers: getAuthHeaders(),
  });

  if (response.status === 401) {
    clearStoredToken();
    window.location.href = "/login";
    throw new Error("Session expired. Please log in again.");
  }

  if (!response.ok) {
    throw new Error(`Failed to fetch ML segmentation: ${response.status}`);
  }

  return response.json();
}

export async function getClusterPcaData() {
  const response = await fetch(`${API_BASE_URL}/api/analytics/cluster-pca`, {
    headers: getAuthHeaders(),
  });

  if (response.status === 401) {
    clearStoredToken();
    window.location.href = "/login";
    throw new Error("Session expired. Please log in again.");
  }

  if (!response.ok) {
    throw new Error(`Failed to fetch PCA points: ${response.status}`);
  }

  return response.json();
}


// ----------------- AI Copilot API -----------------

export async function sendCopilotMessage(message) {
  const response = await fetch(`${API_BASE_URL}/api/copilot/chat`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify({ message }),
  });

  if (response.status === 401) {
    clearStoredToken();
    window.location.href = "/login";
    throw new Error("Session expired. Please log in again.");
  }

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.message || `Copilot request failed: ${response.status}`);
  }

  return result;
}

export async function getCopilotHistory() {
  const response = await fetch(`${API_BASE_URL}/api/copilot/history`, {
    headers: getAuthHeaders(),
  });

  if (response.status === 401) {
    clearStoredToken();
    window.location.href = "/login";
    throw new Error("Session expired. Please log in again.");
  }

  const result = await response.json();

  if (!response.ok) {
    throw new Error(`Failed to load chat history: ${response.status}`);
  }

  return result.messages || [];
}

export async function clearCopilotHistory() {
  const response = await fetch(`${API_BASE_URL}/api/copilot/history`, {
    method: "DELETE",
    headers: getAuthHeaders(),
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(`Failed to clear chat history: ${response.status}`);
  }

  return result;
}

// ----------------- What-If Simulation API -----------------

export async function runSimulation(adjustments) {
  const response = await fetch(`${API_BASE_URL}/api/simulate`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify(adjustments || {}),
  });

  if (response.status === 401) {
    clearStoredToken();
    window.location.href = "/login";
    throw new Error("Session expired. Please log in again.");
  }

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.message || `Simulation failed with status ${response.status}`);
  }

  return result;
}

export async function getSavedScenarios() {
  const response = await fetch(`${API_BASE_URL}/api/scenarios`, {
    headers: getAuthHeaders(),
  });

  if (response.status === 401) {
    clearStoredToken();
    window.location.href = "/login";
    throw new Error("Session expired. Please log in again.");
  }

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.message || `Failed to fetch scenarios: ${response.status}`);
  }

  return result.scenarios || [];
}

export async function saveScenario(scenarioData) {
  const response = await fetch(`${API_BASE_URL}/api/scenarios`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify(scenarioData),
  });

  if (response.status === 401) {
    clearStoredToken();
    window.location.href = "/login";
    throw new Error("Session expired. Please log in again.");
  }

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.message || `Failed to save scenario: ${response.status}`);
  }

  return result;
}

export async function deleteSavedScenario(id) {
  const response = await fetch(`${API_BASE_URL}/api/scenarios/${id}`, {
    method: "DELETE",
    headers: getAuthHeaders(),
  });

  if (response.status === 401) {
    clearStoredToken();
    window.location.href = "/login";
    throw new Error("Session expired. Please log in again.");
  }

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.message || `Failed to delete scenario: ${response.status}`);
  }

  return result;
}

// ----------------- Subscriptions & Budget Pacing API -----------------

export async function getUserSubscriptions() {
  const response = await fetch(`${API_BASE_URL}/api/analytics/subscriptions`, {
    headers: getAuthHeaders(),
  });

  if (response.status === 401) {
    clearStoredToken();
    window.location.href = "/login";
    throw new Error("Session expired. Please log in again.");
  }

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.message || `Failed to fetch subscriptions: ${response.status}`);
  }

  return result;
}

export async function getBudgetPacing(month = "", options = {}) {
  const qs = month ? `?month=${encodeURIComponent(month)}` : "";
  const response = await fetch(`${API_BASE_URL}/api/analytics/budget-pacing${qs}`, {
    headers: getAuthHeaders(),
    signal: options?.signal,
  });

  if (response.status === 401) {
    clearStoredToken();
    window.location.href = "/login";
    throw new Error("Session expired. Please log in again.");
  }

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.message || `Failed to fetch budget pacing: ${response.status}`);
  }

  return result;
}

export async function getMonthlyAnalytics() {
  const response = await fetch(`${API_BASE_URL}/api/analytics/monthly`, {
    headers: getAuthHeaders(),
  });

  if (response.status === 401) {
    clearStoredToken();
    window.location.href = "/login";
    throw new Error("Session expired. Please log in again.");
  }

  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.message || `Failed to fetch monthly analytics: ${response.status}`);
  }

  return result.data || [];
}

export async function getCategoriesAnalytics(params = {}) {
  const qs = buildQueryString(params);
  const response = await fetch(`${API_BASE_URL}/api/analytics/categories${qs}`, {
    headers: getAuthHeaders(),
  });

  if (response.status === 401) {
    clearStoredToken();
    window.location.href = "/login";
    throw new Error("Session expired. Please log in again.");
  }

  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.message || `Failed to fetch category analytics: ${response.status}`);
  }

  return result.data || [];
}

export async function getTopMerchants(limit = 10) {
  const response = await fetch(`${API_BASE_URL}/api/analytics/top-merchants?limit=${limit}`, {
    headers: getAuthHeaders(),
  });

  if (response.status === 401) {
    clearStoredToken();
    window.location.href = "/login";
    throw new Error("Session expired. Please log in again.");
  }

  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.message || `Failed to fetch top merchants: ${response.status}`);
  }

  return result.data || [];
}

// ----------------- Health Score API -----------------

export async function getHealthScore(month = "", options = {}) {
  const qs = month ? `?month=${encodeURIComponent(month)}` : "";
  const response = await fetch(`${API_BASE_URL}/api/health-score${qs}`, {
    headers: getAuthHeaders(),
    signal: options?.signal,
  });

  if (response.status === 401) {
    clearStoredToken();
    window.location.href = "/login";
    throw new Error("Session expired. Please log in again.");
  }

  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.message || `Failed to fetch health score: ${response.status}`);
  }

  return result.data;
}

export async function getHealthScoreHistory(options = {}) {
  const response = await fetch(`${API_BASE_URL}/api/health-score/history`, {
    headers: getAuthHeaders(),
    signal: options?.signal,
  });

  if (response.status === 401) {
    clearStoredToken();
    window.location.href = "/login";
    throw new Error("Session expired. Please log in again.");
  }

  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.message || `Failed to fetch health score history: ${response.status}`);
  }

  return result.data || [];
}

export async function getBudgets(options = {}) {
  const response = await fetch(`${API_BASE_URL}/api/budgets`, {
    headers: getAuthHeaders(),
    signal: options?.signal,
  });

  if (response.status === 401) {
    clearStoredToken();
    window.location.href = "/login";
    throw new Error("Session expired. Please log in again.");
  }

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.message || `Failed to fetch budgets: ${response.status}`);
  }

  return result.budgets || [];
}

export async function saveBudget(category, monthlyLimit) {
  const response = await fetch(`${API_BASE_URL}/api/budgets`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify({ category, monthlyLimit }),
  });

  if (response.status === 401) {
    clearStoredToken();
    window.location.href = "/login";
    throw new Error("Session expired. Please log in again.");
  }

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.message || `Failed to save budget: ${response.status}`);
  }

  return result;
}

export async function deleteBudget(id) {
  const response = await fetch(`${API_BASE_URL}/api/budgets/${id}`, {
    method: "DELETE",
    headers: getAuthHeaders(),
  });

  if (response.status === 401) {
    clearStoredToken();
    window.location.href = "/login";
    throw new Error("Session expired. Please log in again.");
  }

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.message || `Failed to delete budget: ${response.status}`);
  }

  return result;
}

// ----------------- ML Risk Classification API -----------------

export async function getRiskAssessment(forceRefresh = false) {
  const endpoint = forceRefresh ? `${API_BASE_URL}/api/ml/risk` : `${API_BASE_URL}/api/ml/risk`;
  const method = forceRefresh ? "POST" : "GET";

  const response = await fetch(endpoint, {
    method,
    headers: getAuthHeaders(),
  });

  if (response.status === 401) {
    clearStoredToken();
    window.location.href = "/login";
    throw new Error("Session expired. Please log in again.");
  }

  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.message || `Failed to fetch risk assessment: ${response.status}`);
  }

  return result;
}

export async function recalculateRiskAssessment() {
  const response = await fetch(`${API_BASE_URL}/api/ml/risk`, {
    method: "POST",
    headers: getAuthHeaders(),
  });

  if (response.status === 401) {
    clearStoredToken();
    window.location.href = "/login";
    throw new Error("Session expired. Please log in again.");
  }

  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.message || `Failed to compute risk assessment: ${response.status}`);
  }

  return result;
}

export async function getRiskModelDiagnostics() {
  const response = await fetch(`${API_BASE_URL}/api/ml/risk/model-info`, {
    headers: getAuthHeaders(),
  });

  if (response.status === 401) {
    clearStoredToken();
    window.location.href = "/login";
    throw new Error("Session expired. Please log in again.");
  }

  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.message || `Failed to fetch risk model info: ${response.status}`);
  }

  return result;
}

// ----------------- Anomaly Detection API -----------------

export async function detectAnomalies() {
  const response = await fetch(`${API_BASE_URL}/api/ml/anomalies`, {
    method: "POST",
    headers: getAuthHeaders(),
  });

  if (response.status === 401) {
    clearStoredToken();
    window.location.href = "/login";
    throw new Error("Session expired. Please log in again.");
  }

  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.message || `Failed to run anomaly detection: ${response.status}`);
  }

  return result;
}

export async function getFlaggedAnomalies() {
  const response = await fetch(`${API_BASE_URL}/api/ml/anomalies`, {
    headers: getAuthHeaders(),
  });

  if (response.status === 401) {
    clearStoredToken();
    window.location.href = "/login";
    throw new Error("Session expired. Please log in again.");
  }

  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.message || `Failed to fetch anomalies: ${response.status}`);
  }

  return result;
}

export async function markAnomalyAsNormal(transactionId, feedback = "marked_normal") {
  const response = await fetch(`${API_BASE_URL}/api/transactions/${transactionId}/anomaly-feedback`, {
    method: "PATCH",
    headers: getAuthHeaders(),
    body: JSON.stringify({ feedback }),
  });

  if (response.status === 401) {
    clearStoredToken();
    window.location.href = "/login";
    throw new Error("Session expired. Please log in again.");
  }

  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.message || `Failed to update anomaly feedback: ${response.status}`);
  }

  return result;
}

// ----------------- Spending & Cash-Flow Forecast API -----------------

export async function getSpendingForecast() {
  const response = await fetch(`${API_BASE_URL}/api/ml/forecast`, {
    headers: getAuthHeaders(),
  });

  if (response.status === 401) {
    clearStoredToken();
    window.location.href = "/login";
    throw new Error("Session expired. Please log in again.");
  }

  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.message || `Failed to fetch forecast: ${response.status}`);
  }

  return result;
}

// ----------------- Savings Goals API -----------------

export async function getGoals() {
  const response = await fetch(`${API_BASE_URL}/api/goals`, {
    headers: getAuthHeaders(),
  });

  if (response.status === 401) {
    clearStoredToken();
    window.location.href = "/login";
    throw new Error("Session expired. Please log in again.");
  }

  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.message || `Failed to fetch goals: ${response.status}`);
  }

  return result;
}

export async function createGoal(goalData) {
  const response = await fetch(`${API_BASE_URL}/api/goals`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify(goalData),
  });

  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.message || `Failed to create goal: ${response.status}`);
  }

  return result;
}

export async function updateGoal(id, goalData) {
  const response = await fetch(`${API_BASE_URL}/api/goals/${id}`, {
    method: "PUT",
    headers: getAuthHeaders(),
    body: JSON.stringify(goalData),
  });

  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.message || `Failed to update goal: ${response.status}`);
  }

  return result;
}

export async function deleteGoal(id) {
  const response = await fetch(`${API_BASE_URL}/api/goals/${id}`, {
    method: "DELETE",
    headers: getAuthHeaders(),
  });

  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.message || `Failed to delete goal: ${response.status}`);
  }

  return result;
}

// ----------------- Demo Data API -----------------

export async function loadDemoData() {
  const response = await fetch(`${API_BASE_URL}/api/demo/load`, {
    method: "POST",
    headers: getAuthHeaders(),
  });

  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.message || `Failed to load demo data: ${response.status}`);
  }

  return result;
}

export async function clearDemoData() {
  const response = await fetch(`${API_BASE_URL}/api/demo`, {
    method: "DELETE",
    headers: getAuthHeaders(),
  });

  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.message || `Failed to clear demo data: ${response.status}`);
  }

  return result;
}

// ----------------- Monthly PDF Report API -----------------

export async function downloadMonthlyReport(month = "all") {
  const period = month && String(month).trim() ? String(month).trim() : "all";
  const qs = `?month=${encodeURIComponent(period)}`;
  const token = getStoredToken();
  const response = await fetch(`${API_BASE_URL}/api/reports/monthly${qs}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (response.status === 401) {
    clearStoredToken();
    window.location.href = "/login";
    throw new Error("Session expired. Please log in again.");
  }

  if (!response.ok) {
    let message = `Failed to download report (${response.status})`;
    try {
      const errBody = await response.json();
      if (errBody?.message) message = errBody.message;
    } catch {
      // ignore parse failure
    }
    throw new Error(message);
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download =
    period.toLowerCase() === "all"
      ? "finsight-report-all-months.pdf"
      : `finsight-report-${period}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  return true;
}



