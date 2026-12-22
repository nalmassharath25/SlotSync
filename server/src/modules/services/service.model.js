
import mongoose from "mongoose";

const serviceSchema = new mongoose.Schema(
  {
    providerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Provider",
      required: true,
    },

    name: {
      type: String,
      required: [true, "Service name is required"],
      trim: true,
      minlength: 2,
      maxlength: 150,
    },

    description: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },

    durationMinutes: {
      type: Number,
      required: true,
      min: 5,
      max: 480,
      validate: {
        validator: Number.isInteger,
        message: "Duration must be a whole number",
      },
    },

    priceMinor: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isSafeInteger,
        message: "Price must be a valid integer",
      },
    },

    currency: {
      type: String,
      uppercase: true,
      trim: true,
      default: "INR",
      enum: ["INR", "USD", "EUR", "GBP"],
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

serviceSchema.index({
  providerId: 1,
  isActive: 1,
});

const Service = mongoose.model(
  "Service",
  serviceSchema
);

export default Service;
