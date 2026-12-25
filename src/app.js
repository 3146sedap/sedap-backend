import express from "express";
import cors from "cors";
import { env } from "./config/env.js";
import authRouter from "./modules/auth/auth.routes.js";
import reviewsRouter from "./modules/reviews/reviews.routes.js";
import eventsRouter from "./modules/events/events.routes.js";
import chatRouter from "./modules/chat/chat.routes.js";
import favoritesRouter from "./modules/favorites/favorites.routes.js";
import {
  errorHandler,
  notFoundHandler,
} from "./middleware/errorHandler.js";

const app = express();

app.use(
  cors({
    origin: env.corsOrigin,
    credentials: true,
  })
);
app.use(express.json());

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    service: "sedap-backend",
    timestamp: new Date().toISOString(),
  });
});

app.get("/api/config", (_req, res) => {
  res.json({
    deliveryFee: env.deliveryFee,
  });
});

// Active module routes
app.use("/api/auth", authRouter);
app.use("/api/reviews", reviewsRouter);
app.use("/api/events", eventsRouter);
app.use("/api/chat", chatRouter);
app.use("/api/favorites", favoritesRouter);

// Teammate module slots (uncomment as each PR is merged):
// app.use("/api/roles", rolesRouter);
// app.use("/api/staff", staffRouter);
// app.use("/api/categories", categoriesRouter);
// app.use("/api/foods", foodsRouter);
// app.use("/api/orders", ordersRouter);
// app.use("/api/customers", customersRouter);
// app.use("/api/analytics", analyticsRouter);
// app.use("/api/wallet", walletRouter);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
