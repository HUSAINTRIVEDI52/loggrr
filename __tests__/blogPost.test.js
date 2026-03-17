import { jest, test, describe, beforeAll, afterAll } from "@jest/globals";
import { generateBlogStructure, generateBlogPost } from "../bloggeneration.js";
import db from "../models/index.js";

describe("generateBlogPost", () => {
  let mockReq, mockRes;

  beforeEach(() => {
    // Mock request and response objects
    mockReq = {
      body: {
        title: "Sample Title",
        allStructures: "Sample blog structure",
        uniqueIdentifier: "unique-id",
        language: "English",
        primaryKeywords: "primary keyword",
        secondaryKeywords: ["secondary keyword 1", "secondary keyword 2"],
        links: [
          { link: "https://example.com/link1", keyword: "anchor1" },
          { link: "https://example.com/link2", keyword: "anchor2" },
        ],
        imageUrl: "https://example.com/image.jpg",
        userId: "user123",
        referenceLinkCount: 2,
        internalLinksCount: 1,
        writingStyle: "formal",
      },
    };
    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
      send: jest.fn(),
    };

    // Mock database create function
    db.blog.create = jest.fn().mockResolvedValue({ id: "blog123" });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test("should generate blog post successfully", async () => {
    await generateBlogPost(mockReq, mockRes);

    expect(mockRes.status).toHaveBeenCalledWith(200);
    expect(mockRes.json).toHaveBeenCalledWith(
      expect.objectContaining({
        text: expect.any(String),
        blogId: "blog123",
      })
    );

    // Ensure db.blog.create was called with correct parameters
    expect(db.blog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user123",
        title: "Sample Title",
        referenceLink: 2,
        secondaryKeywords: "secondary keyword 1 secondary keyword 2",
        internalLinks: 1,
        writingStyle: "formal",
        words: expect.any(Number),
        content: expect.any(String), // Mock the content that would be stored
      })
    );
  }, 50000);
  test("should handle database insertion failure", async () => {
    // Mock database insertion failure
    const errorMessage = "Database error";
    db.blog.create.mockRejectedValueOnce(new Error(errorMessage));

    await generateBlogPost(mockReq, mockRes);

    expect(mockRes.status).toHaveBeenCalledWith(400);
    expect(mockRes.json).toHaveBeenCalledWith({
      error: "Error storing blog.",
    });
  }, 50000);
});
