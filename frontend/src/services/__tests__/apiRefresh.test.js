import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  apiFetch,
  setStoredToken,
  getStoredToken,
  clearStoredToken,
  setAuthFailureHandler,
} from "../api";

describe("Frontend Refresh Flow & Token Lifecycle", () => {
  beforeEach(() => {
    clearStoredToken();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    clearStoredToken();
    vi.unstubAllGlobals();
  });

  it("keeps access token in memory backed by sessionStorage", () => {
    setStoredToken("test-jwt-access-token");
    expect(getStoredToken()).toBe("test-jwt-access-token");
    expect(sessionStorage.getItem("finsight_auth_token")).toBe("test-jwt-access-token");

    clearStoredToken();
    expect(getStoredToken()).toBeNull();
    expect(sessionStorage.getItem("finsight_auth_token")).toBeNull();
  });

  it("expired access token triggers refresh and retries the original request with new token", async () => {
    setStoredToken("expired-access-token");

    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    // Call 1: Original request returns 401 Unauthorized
    fetchMock.mockResolvedValueOnce({
      status: 401,
      ok: false,
    });

    // Call 2: POST /api/auth/refresh returns 200 with new access token
    fetchMock.mockResolvedValueOnce({
      status: 200,
      ok: true,
      json: async () => ({
        success: true,
        token: "fresh-access-token-456",
      }),
    });

    // Call 3: Retried original request with new token succeeds with 200
    fetchMock.mockResolvedValueOnce({
      status: 200,
      ok: true,
      json: async () => ({
        success: true,
        data: [{ id: "tx-1", title: "Grocery" }],
      }),
    });

    const response = await apiFetch("http://localhost:5001/api/transactions");
    expect(response.status).toBe(200);

    // Verify 3 fetch calls were made
    expect(fetchMock).toHaveBeenCalledTimes(3);

    // Verify refresh call used credentials: "include"
    const refreshCall = fetchMock.mock.calls[1];
    expect(refreshCall[0]).toContain("/api/auth/refresh");
    expect(refreshCall[1].method).toBe("POST");
    expect(refreshCall[1].credentials).toBe("include");

    // Verify retried call used the new access token
    const retriedCall = fetchMock.mock.calls[2];
    expect(retriedCall[1].headers.Authorization).toBe("Bearer fresh-access-token-456");

    // Verify new token persisted
    expect(getStoredToken()).toBe("fresh-access-token-456");
  });

  it("refresh failure triggers auth logout handler and clears stored token", async () => {
    setStoredToken("expired-access-token");

    const logoutHandler = vi.fn();
    setAuthFailureHandler(logoutHandler);

    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    // Call 1: Original request returns 401
    fetchMock.mockResolvedValueOnce({
      status: 401,
      ok: false,
    });

    // Call 2: Refresh request also fails with 401 (e.g. refresh cookie expired)
    fetchMock.mockResolvedValueOnce({
      status: 401,
      ok: false,
      json: async () => ({
        success: false,
        message: "Refresh token has expired",
      }),
    });

    await expect(apiFetch("http://localhost:5001/api/transactions")).rejects.toThrow(
      /Session expired. Please log in again/i
    );

    // Verify logout handler was triggered
    expect(logoutHandler).toHaveBeenCalledTimes(1);

    // Verify token was purged
    expect(getStoredToken()).toBeNull();
  });

  it("concurrent 401 requests deduplicate refresh call", async () => {
    setStoredToken("expired-access-token");

    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    // Call 1 & 2: Both original requests return 401
    fetchMock.mockResolvedValueOnce({ status: 401, ok: false });
    fetchMock.mockResolvedValueOnce({ status: 401, ok: false });

    // Call 3: The single deduplicated refresh call
    fetchMock.mockResolvedValueOnce({
      status: 200,
      ok: true,
      json: async () => ({
        success: true,
        token: "deduplicated-fresh-token",
      }),
    });

    // Call 4 & 5: Both retries succeed
    fetchMock.mockResolvedValueOnce({
      status: 200,
      ok: true,
      json: async () => ({ data: "res-1" }),
    });
    fetchMock.mockResolvedValueOnce({
      status: 200,
      ok: true,
      json: async () => ({ data: "res-2" }),
    });

    const [res1, res2] = await Promise.all([
      apiFetch("http://localhost:5001/api/analytics/monthly"),
      apiFetch("http://localhost:5001/api/transactions"),
    ]);

    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);

    // Verify only 1 refresh call was made to /api/auth/refresh
    const refreshCalls = fetchMock.mock.calls.filter((c) => c[0].includes("/api/auth/refresh"));
    expect(refreshCalls).toHaveLength(1);
  });
});
