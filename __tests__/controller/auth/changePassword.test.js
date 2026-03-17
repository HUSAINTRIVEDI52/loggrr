import { changePassword } from "../../../controller/auth.controller";
import { expect, jest, test } from "@jest/globals";
import db from "../../../models/index.js";
import bcrypt from "bcrypt";

describe("changePassword", () => {
  const mockReq = (options = {}) => ({
    body: options.body || {},
  });

  const mockRes = () => {
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
    return res;
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("should return 404 if user is not found", async () => {
    const req = mockReq({ body: { userId: 1 } });
    const res = mockRes();
    db.user.findOne = jest.fn().mockResolvedValue(null);

    await changePassword(req, res);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({ error: "User not found" });
  });

  test("should return 400 if password is incorrect", async () => {
    const req = mockReq({
      body: {
        userId: 1,
        password: "wrongPassword",
        newPassword: "newPassword",
      },
    });
    const res = mockRes();
    const user = { id: 1, password: await bcrypt.hash("correctPassword", 10) };
    db.user.findOne = jest.fn().mockResolvedValue(user);

    await changePassword(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ error: "Invalid password" });
  });

  test("should change password successfully", async () => {
    const req = mockReq({
      body: {
        userId: 1,
        password: "correctPassword",
        newPassword: "newPassword",
      },
    });
    const res = mockRes();
    const user = { id: 1, password: await bcrypt.hash("correctPassword", 10) };
    db.user.findOne = jest.fn().mockResolvedValue(user);
    db.user.update = jest.fn().mockResolvedValue([1]); // Mock update to return 1 for success

    await changePassword(req, res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      message: "Password changed successfully",
    });
  });

  test("should return 500 if database update fails", async () => {
    const req = mockReq({
      body: {
        userId: 1,
        password: "correctPassword",
        newPassword: "newPassword",
      },
    });
    const res = mockRes();
    const user = { id: 1, password: await bcrypt.hash("correctPassword", 10) };
    db.user.findOne = jest.fn().mockResolvedValue(user);
    db.user.update = jest.fn().mockRejectedValue(new Error("Database error"));

    await changePassword(req, res);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ error: "Internal server error" });
  });
});
