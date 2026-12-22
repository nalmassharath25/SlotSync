
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";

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

  const status = err.status || 500;

  res.status(status).json({
    success: false,
    message: status === 500
      ? "Internal server error"
      : "Invalid request"
  });
});

export default app;
