
import mongoose from "mongoose";

const providerSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },

    businessName: {
      type: String,
      required: [true, "Business name is required"],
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

    category: {
      type: String,
      required: [true, "Category is required"],
      trim: true,
      maxlength: 100,
    },

    timezone: {
      type: String,
      required: true,
      default: "Asia/Kolkata",
      validate: {
        validator: function (value) {
          try {
            new Intl.DateTimeFormat("en-US", {
              timeZone: value,
            });
            return true;
          } catch {
            return false;
          }
        },
        message: "Invalid timezone",
      },
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    bookingVersion: {
      type: Number,
      default: 0,
      select: false,
    },
  },
  {
    timestamps: true,
  }
);

providerSchema.index({ category: 1, isActive: 1 });

const Provider = mongoose.model(
  "Provider",
  providerSchema
);

export default Provider;
