import fetch from "node-fetch"; // Assuming node-fetch is used for mocking
import { getImages } from "../bloggeneration.js";
import { jest, test, describe, beforeAll, afterAll } from "@jest/globals";

// Utility function to mock request and response objects
const mockRequest = (body) => ({
  body,
});

const mockResponse = () => {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
};

describe("getImages", () => {
  let originalFetch;

  beforeAll(() => {
    // Store original fetch function
    originalFetch = global.fetch;

    // Mock fetch function
    global.fetch = jest.fn();
  });

  afterAll(() => {
    // Restore original fetch function
    global.fetch = originalFetch;
  });

  test("should return 200 and an array of image URLs", async () => {
    const req = mockRequest({ topic: "nature" });
    const res = mockResponse();
    const mockData = {
      results: [
        { urls: { regular: "https://example.com/image1.jpg" } },
        { urls: { regular: "https://example.com/image2.jpg" } },
      ],
    };

    global.fetch.mockResolvedValue({
      json: jest.fn().mockResolvedValue(mockData),
    });

    await getImages(req, res);

    expect(global.fetch).toHaveBeenCalledWith(
      `https://api.unsplash.com/search/photos?page=1&query=nature&client_id=${process.env.UNSPLASH_CLIENT_ID}`
    );
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      text: [
        "https://example.com/image1.jpg",
        "https://example.com/image2.jpg",
      ],
    });
  });

  test("should return 400 if there is an error generating images", async () => {
    const req = mockRequest({ topic: "error" });
    const res = mockResponse();

    global.fetch.mockRejectedValue(new Error("Fetch error"));

    await getImages(req, res);

    expect(global.fetch).toHaveBeenCalledWith(
      `https://api.unsplash.com/search/photos?page=1&query=error&client_id=${process.env.UNSPLASH_CLIENT_ID}`
    );
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ error: "Error generating image." });
  });
});
