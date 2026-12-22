
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import authRoutes from "./modules/auth/auth.routes.js";
import providerRoutes from "./modules/providers/provider.routes.js";
import serviceRoutes from "./modules/services/service.routes.js";
import availabilityRoutes from "./modules/availability/availability.routes.js";
import appointmentRoutes from "./modules/appointments/appointment.routes.js";
import adminRoutes from "./modules/admin/admin.routes.js";

const app = express();

// Security middleware
app.use(helmet());

// Allow requests from React frontend
app.use(cors({
  origin: process.env.CLIENT_URL || "http://localhost:5173"
}));

// Parse incoming JSON requests
app.use(express.json({ limit: "100kb" }));

// Request logging
app.use(morgan("dev"));

// Root endpoint
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to SlotSync API"
  });
});

// Health check endpoint
app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "SlotSync API is running",
    timestamp: new Date().toISOString()
  });
});
app.use("/api/auth", authRoutes);
app.use("/api/providers", providerRoutes);
app.use("/api/services", serviceRoutes);
app.use("/api/availability", availabilityRoutes);
app.use("/api/appointments", appointmentRoutes);
app.use("/api/admin", adminRoutes);

// Handle unknown routes
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found"
  });
});

// Centralized error handling
app.use((err, req, res, next) => {
  console.error(err.message);

  const errorStatus = err.statusCode ?? err.status;

const status =
  Number.isInteger(errorStatus) &&
  errorStatus >= 400 &&
  errorStatus <= 599
    ? errorStatus
    : 500;

  res.status(status).json({
    success: false,
    message: status === 500
      ? "Internal server error"
      : "Invalid request"
  });
});

export default app;
