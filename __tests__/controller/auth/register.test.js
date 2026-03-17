import {
  registerUser,
  checkDuplicateUser,
} from "../../../controller/auth.controller.js";
import { expect, jest, test } from "@jest/globals";
import db from "../../../models/index.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";

describe("registerUser", () => {
  let mockReq, mockRes, mockNext;

  beforeEach(() => {
    mockReq = { body: {} };
    mockRes = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    mockNext = jest.fn();
  });

  test("should return 400 if password does not meet strength requirements", async () => {
    mockReq.body = {
      username: "testUsername",
      email: "test@example.com",
      password: "weakpassword", // Weak password without required characters
    };

    await registerUser(mockReq, mockRes, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(400);
    expect(mockRes.json).toHaveBeenCalledWith({
      error:
        "Password must include at least 8 characters, 1 lowercase, 1 uppercase, 1 number, and 1 symbol.",
    });
  });

  // Test case for missing username field
  test("should return 400 if username is missing", async () => {
    mockReq.body = { email: "test@example.com", password: "testPassword" };
    await registerUser(mockReq, mockRes, mockNext);
    expect(mockRes.status).toHaveBeenCalledWith(400);
    expect(mockRes.json).toHaveBeenCalledWith({
      error: "Username is required and must be a non-empty string.",
    });
  });

  // Test case for missing email field
  test("should return 400 if email is missing", async () => {
    mockReq.body = { username: "testUsername", password: "testPassword" };
    await registerUser(mockReq, mockRes, mockNext);
    expect(mockRes.status).toHaveBeenCalledWith(400);
    expect(mockRes.json).toHaveBeenCalledWith({
      error: "A valid email is required.",
    });
  });

  // Test case for missing password field
  test("should return 400 if password is missing", async () => {
    mockReq.body = { username: "testUsername", email: "test@example.com" };
    await registerUser(mockReq, mockRes, mockNext);
    expect(mockRes.status).toHaveBeenCalledWith(400);
    expect(mockRes.json).toHaveBeenCalledWith({
      error: "Password is required and must be a non-empty string.",
    });
  });

  // Test case for duplicate email
  test("should return 400 if email already exists", async () => {
    mockReq.body = {
      username: "testUsername",
      email: "test@example.com",
      password: "TestPassword123!",
    };
    db.user.findOne = jest
      .fn()
      .mockResolvedValue({ email: "test@example.com" });
    await registerUser(mockReq, mockRes, mockNext);
    expect(mockRes.status).toHaveBeenCalledWith(400);
    expect(mockRes.json).toHaveBeenCalledWith({
      error: "User with this email already exists.",
    });
  });

  // Test case for successful user registration
  test("should register user successfully", async () => {
    // Setup request body
    mockReq.body = {
      username: "testUsername",
      email: "test@example.com",
      password: "T@12estPassword",
    };

    // Mock external functions
    bcrypt.hash = jest.fn().mockResolvedValue("hashedPassword");
    db.user.create = jest.fn().mockResolvedValue({
      id: 1,
      username: "testUsername",
      email: "test@example.com",
      password: "hashedPassword",
    });
    jwt.sign = jest.fn().mockReturnValue("token");
    db.user.findOne = jest.fn().mockResolvedValue(null); // Ensure no duplicate user is found

    // Execute the function
    await registerUser(mockReq, mockRes, mockNext);

    // Assertions
    expect(bcrypt.hash).toHaveBeenCalledWith("T@12estPassword", 10);
    expect(db.user.create).toHaveBeenCalledWith({
      username: "testUsername",
      email: "test@example.com",
      password: "hashedPassword",
    });
    expect(jwt.sign).toHaveBeenCalledWith(
      { email: "test@example.com" },
      expect.any(String)
    );
    expect(mockRes.status).toHaveBeenCalledWith(201);
    expect(mockRes.json).toHaveBeenCalledWith({
      message: "User created successfully",
      user: {
        id: 1,
        username: "testUsername",
        email: "test@example.com",
      },
      token: "token",
    });
  });

  // Test case for error during user registration
  test("should return 500 if error occurs during user registration", async () => {
    mockReq.body = {
      username: "testUsername",
      email: "test@example.com",
      password: "Test@123Password",
    };

    // Mock db.user.create to simulate error
    db.user.create = jest
      .fn()
      .mockRejectedValue(new Error("Error creating user"));

    await registerUser(mockReq, mockRes, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(500);
    expect(mockRes.json).toHaveBeenCalledWith({
      error: "An error occurred while creating user. ",
    });
  });
});

describe("checkDuplicateUser", () => {
  beforeEach(() => {
    jest.clearAllMocks(); // Clear all mocks before each test
  });

  test("should return true if duplicate user exists", async () => {
    // Mock findOne to return an existing user
    db.user.findOne = jest
      .fn()
      .mockResolvedValue({ email: "test@example.com" });

    const result = await checkDuplicateUser("test@example.com");

    expect(db.user.findOne).toHaveBeenCalledWith({
      where: { email: "test@example.com" },
    });
    expect(result).toBe(true);
  });

  test("should return false if no duplicate user exists", async () => {
    // Mock findOne to return null (no existing user)
    db.user.findOne = jest.fn().mockResolvedValue(null);

    const result = await checkDuplicateUser("test@example.com");

    expect(db.user.findOne).toHaveBeenCalledWith({
      where: { email: "test@example.com" },
    });
    expect(result).toBe(false);
  });

  test("should return error object if database query fails", async () => {
    // Mock findOne to throw an error
    db.user.findOne = jest.fn().mockImplementation(() => {
      throw new Error("Database query failed");
    });

    const result = await checkDuplicateUser("test@example.com");

    expect(db.user.findOne).toHaveBeenCalledWith({
      where: { email: "test@example.com" },
    });
    expect(result).toEqual({
      error: "An error occurred while checking for duplicate user",
    });
  });
});
