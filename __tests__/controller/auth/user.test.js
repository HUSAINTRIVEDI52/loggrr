import { expect, jest, test } from "@jest/globals";
import { getUser, updateUser } from "../../../controller/auth.controller";
import db from "../../../models/index.js";

// -----------for getting user
describe("getUser", () => {
  const mockReq = (options = {}) => {
    return {
      query: options.query || {},
      body: options.body || {},
      params: options.params || {},
    };
  };

  const mockRes = () => {
    const res = {
      status: jest.fn(() => res),
      json: jest.fn(() => res),
    };
    return res;
  };
  test("should return 404 if user is not found", async () => {
    const req = mockReq({ query: { userId: 1 } });
    const res = mockRes();
    db.user.findOne = jest.fn(() => null);
    await getUser(req, res);
    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({ error: "User not found" });
  });

  test("should return 200 with user details if user is found", async () => {
    const req = mockReq({ query: { userId: 1 } });
    const res = mockRes();
    const user = {
      id: 1,
      username: "johnDoe",
      email: "johndoe@example.com",
      profilePhoto: "https://example.com/photo.jpg",
    };
    db.user.findOne = jest.fn(() => user);
    await getUser(req, res);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      name: "johnDoe",
      email: "johndoe@example.com",
      photo: "https://example.com/photo.jpg",
    });
  });

  test("should return 500 if there is an internal server error", async () => {
    const req = mockReq({ query: { userId: 1 } });
    const res = mockRes();
    db.user.findOne = jest.fn(() => {
      throw new Error("Internal Server Error");
    });
    await getUser(req, res);
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ error: "Internal Server Error" });
  });
});

// -----------for updating user
describe("updateUser", () => {
  const mockReq = (options = {}) => {
    return {
      body: options.body || {},
      query: options.query || {},
      file: options.file || null,
    };
  };

  const mockRes = () => {
    const res = {
      status: jest.fn(() => res),
      json: jest.fn(() => res),
    };
    return res;
  };

  test("should return 404 if user is not found", async () => {
    const req = mockReq({ query: { userId: 1 } });
    const res = mockRes();
    db.user.findOne = jest.fn(() => null);

    await updateUser(req, res);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({ error: "User not found" });
  });

  test("should update user details and return 200 if user is found", async () => {
    const req = mockReq({
      query: { userId: 1 },
      body: { name: "newUsername" },
      file: { path: "newProfilePhotoPath" },
    });
    const res = mockRes();
    const user = {
      username: "oldUsername",
      profilePhoto: "oldProfilePhotoPath",
      save: jest.fn(),
    };
    db.user.findOne = jest.fn(() => user);

    await updateUser(req, res);

    expect(user.username).toBe("newUsername");
    expect(user.profilePhoto).toBe("newProfilePhotoPath");
    expect(user.save).toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      message: "User updated successfully",
    });
  });

  test("should return 500 if there is an internal server error", async () => {
    const req = mockReq({ query: { userId: 1 } });
    const res = mockRes();
    db.user.findOne = jest.fn(() => {
      throw new Error("Internal Server Error");
    });

    await updateUser(req, res);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ error: "Internal Server Error" });
  });
});
