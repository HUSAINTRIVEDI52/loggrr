import fs from "fs";
import { readToken, writeToken } from "../testToken.js";
import { jest, test, describe, beforeAll, afterAll } from "@jest/globals";

describe("readToken", () => {
  let originalReadFileSync;
  beforeAll(() => {
    originalReadFileSync = fs.readFileSync;
  });

  afterEach(() => {
    fs.readFileSync = originalReadFileSync;
  });

  test("should return the access token if the file exists and is valid JSON", async () => {
    const originalReadFileSync = fs.readFileSync;
    fs.readFileSync = (filePath, encoding) => {
      expect(filePath).toBe("./accessToken.json");
      expect(encoding).toBe("utf8");
      return '{"access_token": "some_token"}';
    };
    expect(await readToken()).toBe("some_token");
  });

  test("should log an error and return undefined if the file does not exist", async () => {
    const originalReadFileSync = fs.readFileSync;
    fs.readFileSync = () => {
      throw new Error("File not found");
    };
    console.error = jest.fn();
    await readToken();
    expect(console.error).toHaveBeenCalledTimes(1);
    expect(console.error).toHaveBeenCalledWith(
      "error reading token",
      "File not found"
    );
  });
});

describe("writeToken", () => {
  let originalWriteFileSync;
  beforeAll(() => {
    originalWriteFileSync = fs.writeFileSync;
  });

  afterEach(() => {
    fs.writeFileSync = originalWriteFileSync;
  });

  test("should write the access token to the file", async () => {
    const originalWriteFileSync = fs.writeFileSync;
    fs.writeFileSync = (filePath, data) => {
      expect(filePath).toBe("./accessToken.json");
      expect(data).toBe('{"access_token":"some_token"}');
    };
    await writeToken("some_token");
  });

  test("should log an error if there is an error writing to the file", async () => {
    const originalWriteFileSync = fs.writeFileSync;
    fs.writeFileSync = () => {
      throw new Error("Error writing to file");
    };
    console.log = jest.fn();
    await writeToken("some_token");
    expect(console.log).toHaveBeenCalledTimes(1);
    expect(console.log).toHaveBeenCalledWith(
      "error writing token",
      "Error writing to file"
    );
  });
});
