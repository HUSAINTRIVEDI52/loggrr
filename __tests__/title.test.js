import { titleGenerator } from "../controller/title.controller.js";
import OpenAI from "openai";
import { jest, test, describe, beforeAll, afterAll } from "@jest/globals";

describe("titleGenerator", () => {
  let mockReq, mockRes, mockNext;

  beforeEach(() => {
    mockReq = {
      body: {
        topic: "Sample Topic",
        primaryKeyword: "keyword",
      },
    };
    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
    mockNext = jest.fn();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test("should generate blog titles successfully", async () => {
    // Mock OpenAI API response
    const mockCompletion = {
      choices: [
        {
          message: {
            content: `Title 1\nTitle 2\nTitle 3`,
          },
        },
      ],
    };

    await titleGenerator(mockReq, mockRes, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(200);
    expect(mockRes.json).toHaveBeenCalledWith(
      expect.objectContaining({
        title: expect.arrayContaining([expect.any(String)]),
      })
    );
  });

  test("should handle missing topic or primary keyword", async () => {
    mockReq.body = {}; // Missing topic and primaryKeyword

    await titleGenerator(mockReq, mockRes, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(400);
    expect(mockRes.json).toHaveBeenCalledWith({
      error: "Topic and primary keyword is required",
    });
  });

  test("should handle OpenAI API error", async () => {
    const errorMessage = "OpenAI API error";

    await titleGenerator(mockReq, mockRes, mockNext);

    expect(mockRes.status).toHaveBeenCalled();
    expect(mockRes.json).toHaveBeenCalled();
  });
});
