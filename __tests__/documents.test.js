import { handleDocx, handlePdf } from "../bloggeneration.js";
import { DocxLoader } from "langchain/document_loaders/fs/docx";
import { PDFLoader } from "langchain/document_loaders/fs/pdf";
import { RecursiveCharacterTextSplitter } from "langchain/text_splitter";
import { PineconeStore } from "@langchain/pinecone";
import { OpenAIEmbeddings } from "@langchain/openai";
import { jest, test, describe, beforeAll, afterAll } from "@jest/globals";
const pineconeIndex = {
  _deleteAll: expect.any(Function),
  _deleteMany: expect.any(Function),
  _deleteOne: expect.any(Function),
  _describeIndexStats: expect.any(Function),
  _fetchCommand: expect.any(Object),
  _listPaginated: expect.any(Function),
  _queryCommand: expect.any(Object),
  _updateCommand: expect.any(Object),
  _upsertCommand: expect.any(Object),
  config: expect.any(Object),
  target: expect.any(Object),
};

//This test case is for handling docx
describe("handleDocx", () => {
  const mockFilePath = "test-file.docx";
  const mockNamespace = "test-namespace";

  let loadMock, splitDocumentsMock, fromDocumentsMock;

  beforeEach(() => {
    jest.clearAllMocks();

    // Mock the methods directly
    loadMock = jest.fn();
    splitDocumentsMock = jest.fn();
    fromDocumentsMock = jest.fn();

    DocxLoader.prototype.load = loadMock;
    RecursiveCharacterTextSplitter.prototype.splitDocuments =
      splitDocumentsMock;
    PineconeStore.fromDocuments = fromDocumentsMock;
  });

  test("should process the docx file and split documents correctly", async () => {
    const mockDocs = [{ content: "test content" }];
    const mockSplitDocs = [{ chunk: "chunk1" }, { chunk: "chunk2" }];

    loadMock.mockResolvedValue(mockDocs);
    splitDocumentsMock.mockResolvedValue(mockSplitDocs);
    fromDocumentsMock.mockResolvedValue();

    await handleDocx(mockFilePath, mockNamespace);

    expect(DocxLoader.prototype.load).toHaveBeenCalled();
    expect(loadMock).toHaveBeenCalled();
    expect(splitDocumentsMock).toHaveBeenCalledWith(mockDocs);
    expect(fromDocumentsMock).toHaveBeenCalledTimes(1);
    // Add a console.log to inspect the arguments passed to fromDocumentsMock

    expect(fromDocumentsMock).toHaveBeenCalledWith(
      mockSplitDocs,
      expect.any(OpenAIEmbeddings),
      {
        pineconeIndex,
        namespace: "test-namespace",
      }
    );
  });

  test("should log an error if an exception occurs", async () => {
    const mockError = new Error("Test error");

    loadMock.mockRejectedValue(mockError);

    console.log = jest.fn();

    await handleDocx(mockFilePath, mockNamespace);

    expect(console.log).toHaveBeenCalledWith(
      "Error loading docx",
      mockError.message
    );
  });
});

//This test case is for handling pdf
describe("handlePdf", () => {
  const mockFilePath = "test-file.pdf";
  const mockNamespace = "test-namespace";

  let loadMock, splitDocumentsMock, fromDocumentsMock;

  beforeEach(() => {
    jest.clearAllMocks();

    // Mock the methods directly
    loadMock = jest.fn();
    splitDocumentsMock = jest.fn();
    fromDocumentsMock = jest.fn();

    PDFLoader.prototype.load = loadMock;
    RecursiveCharacterTextSplitter.prototype.splitDocuments =
      splitDocumentsMock;
    PineconeStore.fromDocuments = fromDocumentsMock;
  });

  test("should process the pdf file and split documents correctly", async () => {
    const mockDocs = [{ content: "test content" }];
    const mockSplitDocs = [{ chunk: "chunk1" }, { chunk: "chunk2" }];

    loadMock.mockResolvedValue(mockDocs);
    splitDocumentsMock.mockResolvedValue(mockSplitDocs);
    fromDocumentsMock.mockResolvedValue();

    await handlePdf(mockFilePath, mockNamespace);

    expect(PDFLoader.prototype.load).toHaveBeenCalled();
    expect(loadMock).toHaveBeenCalled();
    expect(splitDocumentsMock).toHaveBeenCalledWith(mockDocs);
    expect(fromDocumentsMock).toHaveBeenCalledTimes(1);

    expect(fromDocumentsMock).toHaveBeenCalledWith(
      mockSplitDocs,
      expect.any(OpenAIEmbeddings),
      {
        pineconeIndex,
        namespace: "test-namespace",
      }
    );
  });

  test("should log an error if an exception occurs", async () => {
    const mockError = new Error("Test error");

    loadMock.mockRejectedValue(mockError);

    console.log = jest.fn();

    await handlePdf(mockFilePath, mockNamespace);

    expect(console.log).toHaveBeenCalledWith(
      "Error loading pdf",
      mockError.message
    );
  });
});
