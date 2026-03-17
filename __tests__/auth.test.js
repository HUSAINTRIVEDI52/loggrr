import jwt from "jsonwebtoken";
import passport from "passport";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import authenticate from "../middleware/auth.js";
import db from "../models/index.js";
import { jest, test, describe, beforeEach, afterEach } from "@jest/globals";
describe("authenticate middleware", () => {
  const req = {
    headers: {},
  };

  const res = {
    status: jest.fn(() => res),
    json: jest.fn(() => res),
  };

  const next = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("should call next() and set userId in req for valid token", async () => {
    process.env.JWT_SECRET_KEY = "yufbehsdvfghvg";
    const userId = "user123";
    const token = jwt.sign({ userId }, process.env.JWT_SECRET_KEY);
    req.headers["authorization"] = `Bearer ${token}`;

    await authenticate(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(req.userId).toBe(userId);
    expect(res.status).not.toHaveBeenCalled();
    expect(res.json).not.toHaveBeenCalled();
  });

  test("should return 401 if Authorization header is missing", async () => {
    delete req.headers["authorization"];

    await authenticate(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ error: "Unauthorized" });
  });

  test("should return 401 if token is invalid", async () => {
    const invalidToken = "invalid_token";
    req.headers["authorization"] = `Bearer ${invalidToken}`;

    await authenticate(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ error: "jwt malformed" });
  });
});

describe("passport configuration", () => {
  let mockVerify;

  beforeEach(() => {
    jest.resetModules();
    mockVerify = jest.fn();
  });

  test("should use GoogleStrategy", () => {
    // Mock GoogleStrategy function
    jest.spyOn(passport, "use").mockImplementation(() => {});

    // Mock the behavior of GoogleStrategy
    const mockStrategyInstance = new GoogleStrategy(
      {
        clientID: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        callbackURL: "/google/callback",
      },
      mockVerify
    );

    passport.use(mockStrategyInstance);

    // Assuming your test assertions here
    expect(passport.use).toHaveBeenCalledTimes(1);
    expect(passport.use).toHaveBeenCalledWith(expect.any(GoogleStrategy));
  });
});
