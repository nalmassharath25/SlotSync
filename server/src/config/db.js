import mongoose from "mongoose";

const connectDB = async () => {
  if (!process.env.MONGO_URI) {
    throw new Error("MONGO_URI is not configured");
  }

  const connection = await mongoose.connect(
    process.env.MONGO_URI,
    {
      serverSelectionTimeoutMS: 10000,
    }
  );

  console.log("MongoDB Atlas connected successfully");
  console.log(`Database: ${connection.connection.name}`);

  return connection;
};

export default connectDB;