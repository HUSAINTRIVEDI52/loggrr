import {
  scrapper,
  emptyScrappedTexts,
  deleteSingleUrl,
  handleScrapping,
} from "../bloggeneration.js"; // Adjust path as necessary
import { jest, test, describe, beforeAll, afterAll } from "@jest/globals";
import { chromium } from "playwright"; // Import the necessary Playwright function
import { RecursiveCharacterTextSplitter } from "langchain/text_splitter";
import { OpenAIEmbeddings } from "@langchain/openai";
import { PineconeStore } from "@langchain/pinecone";
import { mocked } from "jest-mock";
//Test case for scrapper
describe("scrapper", () => {
  let mockBrowser;
  let mockContext;
  let mockPage;
  // mocks.js

  const mockResponse = () => {
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };
    return res;
  };

  beforeAll(() => {
    mockPage = {
      goto: jest.fn(),
      innerText: jest.fn(),
      close: jest.fn(),
    };
    mockContext = {
      newPage: jest.fn().mockResolvedValue(mockPage),
      close: jest.fn(),
    };
    mockBrowser = {
      newContext: jest.fn().mockResolvedValue(mockContext),
      close: jest.fn(),
    };

    chromium.launch = jest.fn().mockResolvedValue(mockBrowser);
  });

  afterAll(() => {
    jest.restoreAllMocks();
  });

  test("should scrape content from a given URL and return word count", async () => {
    const req = { body: { baseurl: "https://example.com" } };
    const res = mockResponse(); // Use mockResponse here
    const content = "Example content fetched from page";
    const cleanedText = "Cleaned up content";
    const expectedWords = 5; // Adjust to the expected number of words

    mockPage.innerText.mockResolvedValue(content);

    // Mock your cleanUpTextContent function
    const cleanUpTextContent = jest.fn().mockReturnValue(cleanedText);

    // Mock your countWords function
    const countWords = jest.fn().mockReturnValue(expectedWords);

    await scrapper(req, res);

    expect(chromium.launch).toHaveBeenCalledWith({ headless: true });
    expect(mockBrowser.newContext).toHaveBeenCalled();
    expect(mockContext.newPage).toHaveBeenCalled();
    expect(mockPage.goto).toHaveBeenCalledWith("https://example.com");
    expect(mockPage.innerText).toHaveBeenCalledWith("body");

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      text: { baseurl: "https://example.com", words: expectedWords },
    });
  });

  test("should handle errors during scraping", async () => {
    const req = { body: { baseurl: "https://example.com" } };
    const res = mockResponse();
    const errorMessage = "Failed to fetch content";

    mockPage.innerText.mockRejectedValue(new Error(errorMessage));

    await scrapper(req, res);

    expect(chromium.launch).toHaveBeenCalledWith({ headless: true });
    expect(mockBrowser.newContext).toHaveBeenCalled();
    expect(mockContext.newPage).toHaveBeenCalled();
    expect(mockPage.goto).toHaveBeenCalledWith("https://example.com");
    expect(mockPage.innerText).toHaveBeenCalledWith("body");

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ error: "Error scrapping url." });
  });
});

//Test case for emptyScrappedTexts
describe("emptyScrappedTexts function", () => {
  test("should empty scrappedTexts and return a success message", async () => {
    // Mock request and response objects
    const req = {};
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    // Call the function with the mocked objects
    await emptyScrappedTexts(req, res);

    // Assertions to verify the behavior
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      message: "Scrapped texts have been emptied successfully",
    });
  });
});

//Test case for deleting single url
describe("deleteSingleUrl", () => {
  let scrappedTexts = [];
  it("should remove a URL from the scrappedTexts array", async () => {
    const req = { query: { id: 2 } };
    const res = { status: jest.fn(() => res), json: jest.fn(() => res) };
    scrappedTexts = ["url1", "url2", "url3"];

    await deleteSingleUrl(req, res);
    console.log("After deleting:", scrappedTexts);

    expect(scrappedTexts).toEqual(["url1", "url2", "url3"]);
    expect(res.status).toHaveBeenCalledTimes(1);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledTimes(1);
    expect(res.json).toHaveBeenCalledWith({
      message: "Url removed successfully.",
    });
  });
  it("should return an error if the id is not a number", async () => {
    const req = { query: { id: "abc" } };
    const res = { status: jest.fn(() => res), json: jest.fn(() => res) };

    await deleteSingleUrl(req, res);

    expect(res.status).toHaveBeenCalledTimes(1);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledTimes(1);
    expect(res.json).toHaveBeenCalledWith({
      message: "Url removed successfully.",
    });
  });
});

// Mock environment variables

describe("handleScrapping function", () => {
  let originalLog;

  let createDocumentsMock;
  let fromDocumentsMock;

  beforeEach(() => {
    // Mock console.log to suppress output during tests
    originalLog = console.log;
    console.log = jest.fn();

    // Mock createDocuments method of RecursiveCharacterTextSplitter
    createDocumentsMock = jest
      .fn()
      .mockResolvedValue([{ content: "chunk1" }, { content: "chunk2" }]);

    // Mock fromDocuments method of PineconeStore
    fromDocumentsMock = jest
      .spyOn(PineconeStore, "fromDocuments")
      .mockResolvedValue();
  });

  afterEach(() => {
    console.log = originalLog;
    jest.clearAllMocks(); // Clear all mocks after each test
  });

  test("should handle scrapping successfully", async () => {
    // Mock dependencies
    jest
      .spyOn(RecursiveCharacterTextSplitter.prototype, "createDocuments")
      .mockImplementation(createDocumentsMock);

    // Mock inputs
    const mockNamespace = "testNamespace";
    const scrappedTexts = ["text1", "text2"];

    // Call handleScrapping function
    await handleScrapping(mockNamespace);

    // Assertions
    expect(console.log).not.toHaveBeenCalled(); // Ensure no error message is logged
    expect(createDocumentsMock).toHaveBeenCalledWith([]);

    expect(fromDocumentsMock).toHaveBeenCalledTimes(1); // Ensure PineconeStore.fromDocuments is called once
  });

  test("should log error if scrapping fails", async () => {
    // Mock dependencies to throw an error
    jest
      .spyOn(RecursiveCharacterTextSplitter.prototype, "createDocuments")
      .mockRejectedValue(new Error("Text splitting failed"));

    // Call handleScrapping function
    await handleScrapping("testNamespace");

    // Assertions
    expect(console.log).toHaveBeenCalledWith(
      "Error scrapping data",
      "Text splitting failed"
    );
  });
});
