import { leadStore } from "../../../controller/auth.controller.js";
import { expect, jest, test } from "@jest/globals";
import db from "../../../models/index.js";

// Group tests related to the leadStore function
describe("leadStore", () => {
  // Declare variables for mock request, response, and next function
  let mockReq, mockRes, mockNext;

  // Setup mocks before each test
  beforeEach(() => {
    // Initialize mock request with an empty body
    mockReq = { body: {} };
    // Mock response object with status and json functions
    mockRes = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    // Mock next function for middleware
    mockNext = jest.fn();
  });

  // Test case for missing identity field
  test("should return 400 if identity is missing", async () => {
    // Setup request body without the identity field
    mockReq.body = {
      role: "testRole",
      search: "testSearch",
      userId: "testUserId",
    };
    // Call the leadStore function with the mocks
    await leadStore(mockReq, mockRes, mockNext);
    // Assert that the response status is 400
    expect(mockRes.status).toHaveBeenCalledWith(400);
    // Assert that the correct error message is returned
    expect(mockRes.json).toHaveBeenCalledWith({
      error: "Identity is required",
    });
  });

  // Test case for missing role field
  test("should return 400 if role is missing", async () => {
    // Setup request body without the role field
    mockReq.body = {
      identity: "testIdentity",
      search: "testSearch",
      userId: "testUserId",
    };
    // Call the leadStore function with the mocks
    await leadStore(mockReq, mockRes, mockNext);
    // Assert that the response status is 400
    expect(mockRes.status).toHaveBeenCalledWith(400);
    // Assert that the correct error message is returned
    expect(mockRes.json).toHaveBeenCalledWith({
      error: "Role is required",
    });
  });

  // Test case for missing search field
  test("should return 400 if search is missing", async () => {
    // Setup request body without the search field
    mockReq.body = {
      identity: "testIdentity",
      role: "testRole",
      userId: "testUserId",
    };
    // Call the leadStore function with the mocks
    await leadStore(mockReq, mockRes, mockNext);
    // Assert that the response status is 400
    expect(mockRes.status).toHaveBeenCalledWith(400);
    // Assert that the correct error message is returned
    expect(mockRes.json).toHaveBeenCalledWith({
      error: "Search is required",
    });
  });

  // Test case for missing userId field
  test("should return 400 if userId is missing", async () => {
    // Setup request body without the userId field
    mockReq.body = {
      identity: "testIdentity",
      role: "testRole",
      search: "testSearch",
    };
    // Call the leadStore function with the mocks
    await leadStore(mockReq, mockRes, mockNext);
    // Assert that the response status is 400
    expect(mockRes.status).toHaveBeenCalledWith(400);
    // Assert that the correct error message is returned
    expect(mockRes.json).toHaveBeenCalledWith({
      error: "User Id is required",
    });
  });

  // Test case for successful lead storage
  test("should store lead successfully", async () => {
    // Setup request body with all required fields
    mockReq.body = {
      identity: "testIdentity",
      role: "testRole",
      search: "testSearch",
      userId: "testUserId",
    };

    // Mock the db.lead.create method to resolve with a lead object
    db.lead.create = jest.fn().mockResolvedValue({
      id: 1,
      identity: "testIdentity",
      role: "testRole",
      search: "testSearch",
      userId: "testUserId",
    });

    // Call the leadStore function with the mocks
    await leadStore(mockReq, mockRes, mockNext);

    // Assert that the response status is 201 (Created)
    expect(mockRes.status).toHaveBeenCalledWith(201);
    // Assert that the success message is returned
    expect(mockRes.json).toHaveBeenCalledWith({
      message: "Lead stored successfully",
    });
  });

  // Note: This test case is a duplicate of the first one and should be removed to avoid redundancy
  test("should return 400 if identity is missing", async () => {
    mockReq.body = {
      role: "testRole",
      search: "testSearch",
      userId: "testUserId",
    };
    await leadStore(mockReq, mockRes, mockNext);
    expect(mockRes.status).toHaveBeenCalledWith(400);
    expect(mockRes.json).toHaveBeenCalledWith({
      error: "Identity is required",
    });
  });

  test("should handle database error", async () => {
    mockReq.body = {
      identity: "testIdentity",
      role: "testRole",
      search: "testSearch",
      userId: "testUserId",
    };

    // Mock db.lead.create to throw an error
    db.lead.create = jest.fn().mockImplementation(() => {
      throw new Error("Database error");
    });

    // Call the leadStore function with the mocks
    await leadStore(mockReq, mockRes, mockNext);

    // Assert that the response status is 500 (Internal Server Error)
    expect(mockRes.status).toHaveBeenCalledWith(500);
    // Assert that the error message is returned
    expect(mockRes.json).toHaveBeenCalledWith({ error: "Error storing lead" });
  });
});
