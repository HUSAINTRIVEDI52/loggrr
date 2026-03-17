import { app } from "../index.js";
import request from "supertest";
import User from "../models/user.model.js";
import { authcontroller } from "../controller/auth.controller.js";
import { jest, test, describe, beforeAll, afterAll } from "@jest/globals";

describe("GET /hello", () => {
  it('should return a JSON response with "hello" text', async () => {
    const response = await request(app).get("/hello");

    expect(response.status).toBe(200);
    expect(response.type).toBe("application/json");
    expect(response.body).toEqual({ text: "hello" });
  });
});
