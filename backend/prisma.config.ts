import dotenv from "dotenv";

import { CAMINHO_ENV } from "./config/caminhos.js";
dotenv.config({ path: CAMINHO_ENV });

import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "../database/prisma/schema.prisma",

  migrations: {
    path: "../database/migrations",
    seed: "tsx ../database/seeds/seed.ts",
  },

  datasource: {
    url: process.env["DATABASE_URL"],
  },
});