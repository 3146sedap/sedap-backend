import dotenv from "dotenv";

dotenv.config();

export const env = {
  port: Number(process.env.PORT) || 4000,
  nodeEnv: process.env.NODE_ENV || "development",
  corsOrigin: process.env.CORS_ORIGIN || "http://localhost:5173",
  databaseUrl: process.env.DATABASE_URL || "file:./dev.db",
  jwtSecret: process.env.JWT_SECRET || "dev-secret-change-in-env",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",
  deliveryFee: Number(process.env.DELIVERY_FEE) || 15000,
};
