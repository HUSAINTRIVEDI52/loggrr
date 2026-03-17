import { config } from "dotenv";
config();
export const configuration = {
  HOST: "localhost",
  USER: "postgres",
  PASSWORD: process.env.POSTGRES_PASSWORD,
  DB: process.env.POSTGRES_DB,
  dialect: "postgres",
};
