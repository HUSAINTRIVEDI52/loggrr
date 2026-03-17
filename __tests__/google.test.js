import {
  googleLoginCallback,
  googleCallback,
} from "../controller/auth.controller.js";
import passport from "passport";
import jwt from "jsonwebtoken";
import { jest, test } from "@jest/globals";

describe("googleLoginCallback", () => {
  let mockReq, mockRes;

  beforeEach(() => {
    mockReq = { user: null, authInfo: null };
    mockRes = {
      redirect: jest.fn(),
    };
  });

  test("should redirect to login page with error if req.user is null", async () => {
    await googleLoginCallback(mockReq, mockRes);

    expect(mockRes.redirect).toHaveBeenCalledWith(
      `${process.env.FRONTEND_URL}/login?error=authentication_failed`
    );
  });

  test("should redirect to onboarding page for new user", async () => {
    mockReq.user = { id: 1, email: "test@example.com" };
    mockReq.authInfo = { isNewUser: true };

    const token = jwt.sign(
      { userId: mockReq.user.id, email: mockReq.user.email },
      process.env.JWT_SECRET_KEY
    );

    await googleLoginCallback(mockReq, mockRes);

    expect(mockRes.redirect).toHaveBeenCalledWith(
      `${process.env.FRONTEND_URL}/onboarding?token=${token}&userId=${mockReq.user.id}`
    );
  });

  test("should redirect to auth-callback page for existing user", async () => {
    mockReq.user = { id: 1, email: "test@example.com" };
    mockReq.authInfo = { isNewUser: false };

    const token = jwt.sign(
      { userId: mockReq.user.id, email: mockReq.user.email },
      process.env.JWT_SECRET_KEY
    );

    await googleLoginCallback(mockReq, mockRes);

    expect(mockRes.redirect).toHaveBeenCalledWith(
      `${process.env.FRONTEND_URL}/auth-callback?token=${token}&userId=${mockReq.user.id}`
    );
  });
});
