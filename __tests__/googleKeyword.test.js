import { refreshAccessToken, googleKeywords } from "../googleKeyword.js";
import { jest, test, describe, beforeAll, afterAll } from "@jest/globals";
import { readToken, writeToken } from "../testToken.js";

describe("refreshAccessToken", () => {
  let fetchMock;

  beforeEach(() => {
    fetchMock = jest.spyOn(global, "fetch");
  });

  afterEach(() => {
    fetchMock.mockRestore();
  });

  test("should return a new access token for a valid request", async () => {
    fetchMock.mockImplementation(() => {
      return Promise.resolve({
        json: () => ({ access_token: "new_access_token" }),
      });
    });
    const newAccessToken = await refreshAccessToken();
    expect(typeof newAccessToken).toBe("string");
  });
});

describe("googleKeywords", () => {
  const req = {
    body: {
      keyword: "test keyword",
      country: "United States,Canada",
    },
  };

  const res = {
    status: jest.fn(() => res),
    json: jest.fn(() => res),
  };

  beforeEach(() => {
    global.fetch = jest.fn();
    global.readToken = jest.fn();
    global.refreshAccessToken = jest.fn();
    global.writeToken = jest.fn();
  });

  afterEach(() => {
    global.fetch.mockReset();
    global.readToken.mockReset();
    global.refreshAccessToken.mockReset();
    global.writeToken.mockReset();
  });

  test("should return keyword ideas", async () => {
    const response = {
      status: 200,
      json: () => ({
        results: [
          { keyword: "test keyword 1", metrics: { impressions: 100 } },
          { keyword: "test keyword 2", metrics: { impressions: 200 } },
        ],
      }),
    };
    global.fetch.mockImplementation(() => Promise.resolve(response));

    await googleKeywords(req, res);

    expect(res.status).toHaveBeenCalledTimes(1);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledTimes(1);
    expect(res.json).toHaveBeenCalled();
  });

  test("should handle 401 error and refresh token", async () => {
    const initialErrorResponse = {
      status: 401,
      json: jest.fn().mockResolvedValue({}),
    };
    const successResponse = {
      status: 200,
      json: jest.fn().mockResolvedValue({ results: ["result1", "result2"] }),
    };

    global.fetch
      .mockResolvedValueOnce(initialErrorResponse)
      .mockResolvedValueOnce(successResponse);

    const newAccessToken = "new-access-token";
    global.readToken.mockResolvedValue("initial-access-token");
    global.refreshAccessToken.mockResolvedValue(newAccessToken);
    global.writeToken.mockResolvedValue();

    await googleKeywords(req, res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalled();
  });
  test("should handle other errors", async () => {
    const errorResponse = {
      status: 500,
      statusText: "Internal Server Error",
    };
    global.fetch.mockImplementation(() => Promise.reject(errorResponse));

    await googleKeywords(req, res);

    expect(res.status).toHaveBeenCalledTimes(3);
  });
});
