import {
  sendVerificationEmailMessage,
  verifyEmail,
  sendVerificationEmail,
} from "../../../controller/verification.controller.js";
import {
  expect,
  jest,
  test,
  describe,
  beforeAll,
  afterAll,
} from "@jest/globals";
import sendgridMail from "@sendgrid/mail";
import db from "../../../models/index.js";

import jwt from "jsonwebtoken";

//This test case  is for sending verification email message
describe("sendVerificationEmailMessage", () => {
  const email = "test@example.com";
  const verificationLink = "http://example.com/verify?code=123456";
  let originalSend;

  beforeAll(() => {
    originalSend = sendgridMail.send;
    sendgridMail.send = jest.fn();
  });

  afterAll(() => {
    sendgridMail.send = originalSend;
  });

  test("should send verification email successfully", async () => {
    sendgridMail.send.mockResolvedValue({});

    await sendVerificationEmailMessage(email, verificationLink);

    expect(sendgridMail.send).toHaveBeenCalledWith({
      to: email,
      from: process.env.SENDGRID_FROM_EMAIL,
      subject: "Email Verification",
      html: expect.stringContaining(
        "Please click on the following button to verify your email:"
      ),
    });
  });

  test("should throw an error if sending email fails", async () => {
    const errorMessage = "Error sending verification email";
    sendgridMail.send.mockRejectedValue(new Error(errorMessage));

    await expect(
      sendVerificationEmailMessage(email, verificationLink)
    ).rejects.toThrow(errorMessage);
  });
});

//This test case is for verifying email
describe("verifyEmail", () => {
  beforeEach(() => {
    // Reset mocks before each test
    jest.clearAllMocks();

    // Common mock for db.user.update, can be overridden in individual tests if needed
    db.user.update = jest.fn().mockResolvedValue([1]); // Assuming one row updated
  });

  test("should respond with status 200 on successful email verification", async () => {
    const validToken = jwt.sign(
      { userId: 1, newEmail: "newemail@example.com" },
      process.env.JWT_SECRET_KEY
    );

    // Mock jwt.verify specifically for this test
    jwt.verify = jest
      .fn()
      .mockReturnValue({ userId: 1, newEmail: "newemail@example.com" });

    const req = {
      query: { token: validToken },
    };
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };

    await verifyEmail(req, res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      message: "Email verified and updated",
    });
    expect(db.user.update).toHaveBeenCalled();
  });

  test("should respond with status 400 if token is invalid or expired", async () => {
    // Mock jwt.verify to simulate an invalid or expired token for this test
    jwt.verify = jest.fn().mockImplementation(() => {
      throw new Error("Invalid token");
    });

    const req = {
      query: { token: "invalidtoken" },
    };
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };

    await verifyEmail(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      error: "Invalid token or expired",
    });
    expect(db.user.update).not.toHaveBeenCalled();
  });
});

// This test case is for sending verification email
describe("sendVerificationEmail", () => {
  let originalEnv;

  beforeEach(() => {
    // Mocking environment variables
    originalEnv = process.env;
    process.env.JWT_SECRET_KEY = "mocked_secret";
    process.env.FRONTEND_URL = "http://localhost:3000"; // Example frontend URL
  });

  afterEach(() => {
    // Restore original environment variables
    process.env = originalEnv;
  });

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

  test("should send verification email and return 200", async () => {
    const req = mockRequest({ userId: "1", newEmail: "test@example.com" });
    const res = mockResponse();
    const mockUser = { id: "1" };

    // Mocking database interaction
    db.user.findByPk = jest.fn().mockResolvedValue(mockUser);

    // Mocking JWT signing
    jwt.sign = jest.fn().mockReturnValue("mocked_token");

    // Mocking email sending function

    // Mocking email sending function

    await sendVerificationEmail(req, res);

    // Assertions
    expect(db.user.findByPk).toHaveBeenCalledWith("1");
    expect(jwt.sign).toHaveBeenCalledWith(
      { userId: "1", newEmail: "test@example.com" },
      "mocked_secret",
      { expiresIn: "1h" }
    );

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      message: "Verification email sent",
    });
  });

  test("should return 400 if user is not found", async () => {
    const req = mockRequest({ userId: "2", newEmail: "test@example.com" });
    const res = mockResponse();

    // Mocking database interaction
    db.user.findByPk = jest.fn().mockResolvedValue(null);

    await sendVerificationEmail(req, res);

    // Assertions
    expect(db.user.findByPk).toHaveBeenCalledWith("2");
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ error: "User not found" });
  });
});
