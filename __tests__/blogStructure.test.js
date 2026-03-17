import { jest, test, describe, beforeAll, afterAll } from "@jest/globals";
import { generateBlogStructure } from "../bloggeneration.js";
import { Pinecone } from "@pinecone-database/pinecone";

describe("generateBlogStructure", () => {
  let mockReq, mockRes, mockNext;

  beforeEach(() => {
    mockReq = {
      body: {
        title: "Sample Title",
        uniqueIdentifier: "unique-id",
        language: "English",
        primaryKeywords: "primary keyword",
        secondaryKeywords: ["secondary keyword 1", "secondary keyword 2"],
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

  test("should generate blog structure successfully", async () => {
    await generateBlogStructure(mockReq, mockRes, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(200);
    expect(mockRes.json).toHaveBeenCalledWith(
      expect.objectContaining({
        text: expect.any(String),
      })
    );
  }, 15000);
});
