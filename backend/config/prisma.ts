import dotenv from "dotenv";

import { CAMINHO_ENV } from "./caminhos.js";
dotenv.config({ path: CAMINHO_ENV });

import { PrismaClient } from '../generated/client.js';
import { PrismaPg } from '@prisma/adapter-pg';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });

export const prisma = new PrismaClient({ adapter });