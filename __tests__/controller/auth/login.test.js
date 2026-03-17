import { loginUser } from "../../../controller/auth.controller.js";
import { expect, jest, test } from "@jest/globals";
import db from "../../../models/index.js";
import bcrypt from "bcrypt";

describe("loginUser", () => {
  // Test case for missing email and password
  test("should respond with status 400 if email or password is missing", async () => {
    // Mock req, res, and next objects
    const req = {
      body: {}, // Empty body to simulate missing email and password
    };
    const res = {
      status: jest.fn().mockReturnThis(), // Chainable
      json: jest.fn(),
    };
    const next = jest.fn();

    // Call loginUser with the mocked objects
    await loginUser(req, res, next);

    // Verify response status is set to 400
    expect(res.status).toHaveBeenCalledWith(400);
    // Verify response body contains the expected error message
    expect(res.json).toHaveBeenCalledWith({
      error: "Please provide both email and password",
    });
  });

  // Test case for user not found
  test("should respond with status 404 if user is not found", async () => {
    const req = {
      body: { email: "nonexisting@example.com", password: "password123" },
    };
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
    const next = jest.fn();

    await loginUser(req, res, next);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({ error: "User not found" });
  });

  // Test case for invalid password
  test("should respond with status 401 if password is invalid", async () => {
    /// Mock db.user.findOne
    db.user.findOne = jest.fn().mockResolvedValue({
      id: 1,
      email: "existinguser@example.com",
      password: "hashedpassword",
    });

    // Mock bcrypt.compare
    bcrypt.compare = jest.fn().mockResolvedValue(false);

    const req = {
      body: { email: "existinguser@example.com", password: "wrongpassword" },
    };
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
    const next = jest.fn();

    await loginUser(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ error: "Invalid password" });
  });

  // Test case for successful login
  test("should respond with status 200 and a JWT token on successful login", async () => {
    // Mock db.user.findOne to return a valid user object
    db.user.findOne = jest.fn().mockResolvedValue({
      id: 1,
      email: "validuser@example.com",
      password: "hashedpassword", // This should match the bcrypt mock
      dataValues: { id: 1 },
    });

    // Mock bcrypt.compare to return true for the correct password
    bcrypt.compare = jest.fn().mockResolvedValue(true);

    // Ensure process.env.JWT_SECRET_KEY is set for the test environment
    process.env.JWT_SECRET_KEY = "your_jwt_secret_key";
    const req = {
      body: { email: "validuser@example.com", password: "correctpassword" },
    };
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
    const next = jest.fn();

    await loginUser(req, res, next);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        message: "logged in successfully",
        token: expect.any(String),
        userId: expect.any(Number),
      })
    );
  });

  test("should respond with status 500 if an error occurs during login", async () => {
    // Mock db.user.findOne to throw an error
    db.user.findOne = jest.fn().mockRejectedValue(new Error("Database error"));

    const req = {
      body: { email: "validuser@example.com", password: "correctpassword" },
    };
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
    const next = jest.fn();

    await loginUser(req, res, next);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({
      error: "An error occurred while logging in user",
    });
  });
});
