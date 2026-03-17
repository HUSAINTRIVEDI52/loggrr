import { vectorization } from "../bloggeneration.js"; // replace './yourFile' with the actual path
import { jest, test, describe, beforeAll, afterAll } from "@jest/globals";

describe("vectorization function", () => {
  const req = {
    params: { uniqueId: "testNamespace" },
    body: {},
    files: {
      docxFiles: [{ path: "path/to/docx1.docx", originalname: "docx1.docx" }],
      pdfFiles: [{ path: "path/to/pdf1.pdf", originalname: "pdf1.pdf" }],
    },
  };

  const res = {
    status: jest.fn(() => res),
    json: jest.fn(() => res),
  };

  let pineconeIndex;

  beforeEach(() => {
    jest.clearAllMocks();

    pineconeIndex = {
      describeIndexStats: jest.fn(),
      namespace: jest.fn(() => ({
        deleteAll: jest.fn(),
      })),
    };

    global.pineconeIndex = pineconeIndex;
    global.handleDocx = jest.fn();
    global.handlePdf = jest.fn();
    global.handleScrapping = jest.fn();
    global.deleteUploadedFiles = jest.fn();
  });

  test("should handle vectorization successfully", async () => {
    const stats = {
      namespaces: {
        testNamespace: 5,
      },
    };

    pineconeIndex.describeIndexStats.mockResolvedValue(stats);
    pineconeIndex.namespace().deleteAll.mockResolvedValue();

    await vectorization(req, res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({ text: "yes" });
  });

  test("should handle errors during vectorization", async () => {
    const errorMessage = "Test error";
    pineconeIndex.describeIndexStats.mockRejectedValue(new Error(errorMessage));

    const handleDocx = jest.fn();
    const handlePdf = jest.fn();
    const handleScrapping = jest.fn();
    const deleteUploadedFiles = jest.fn();

    global.handleDocx = handleDocx;
    global.handlePdf = handlePdf;
    global.handleScrapping = handleScrapping;
    global.deleteUploadedFiles = deleteUploadedFiles;

    await vectorization(req, res);

    expect(res.status).toHaveBeenCalled();
    expect(res.json).toHaveBeenCalled();
  });
});
