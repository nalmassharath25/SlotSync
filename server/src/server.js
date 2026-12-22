import app from "./app.js";
import connectDB from "./config/db.js";

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    await connectDB();

    app.listen(PORT, () => {
      console.log("==============================");
      console.log("SlotSync Backend Server Started");
      console.log(`Server: http://localhost:${PORT}`);
      console.log(`Health: http://localhost:${PORT}/api/health`);
      console.log("==============================");
    });
  } catch (error) {
    console.error("Server startup failed:", error.name);
    process.exit(1);
  }
};

startServer();