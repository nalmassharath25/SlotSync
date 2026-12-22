
import mongoose from "mongoose";

const appointmentSchema = new mongoose.Schema(
  {
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    providerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Provider",
      required: true,
    },

    serviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Service",
      required: true,
    },

    startAt: {
      type: Date,
      required: true,
    },

    endAt: {
      type: Date,
      required: true,
    },

    timezone: {
      type: String,
      required: true,
      default: "Asia/Kolkata",
      validate: {
        validator(value) {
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

    status: {
      type: String,
      enum: [
        "pending",
        "confirmed",
        "cancelled",
        "completed",
        "no_show",
      ],
      default: "pending",
      required: true,
    },

    serviceSnapshot: {
      name: {
        type: String,
        required: true,
        trim: true,
        maxlength: 150,
      },

      durationMinutes: {
        type: Number,
        required: true,
        min: 5,
        max: 480,
        validate: Number.isInteger,
      },

      priceMinor: {
        type: Number,
        required: true,
        min: 0,
        validate: Number.isSafeInteger,
      },

      currency: {
        type: String,
        required: true,
        enum: ["INR", "USD", "EUR", "GBP"],
      },
    },

    notes: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },

    cancellationReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },

    cancelledAt: {
      type: Date,
      default: null,
    },

    cancelledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    rescheduledFrom: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Appointment",
      default: null,
    },

    idempotencyKey: {
      type: String,
      trim: true,
      minlength: 1,
      maxlength: 128,
    },
  },
  {
    timestamps: true,
  }
);

appointmentSchema.pre("validate", function () {
  if (this.startAt && this.endAt) {
    if (this.endAt <= this.startAt) {
      this.invalidate(
        "endAt",
        "End time must be after start time"
      );
    }

    const duration =
      (this.endAt.getTime() -
        this.startAt.getTime()) /
      60000;

    if (
      this.serviceSnapshot?.durationMinutes != null &&
      duration !== this.serviceSnapshot.durationMinutes
    ) {
      this.invalidate(
        "endAt",
        "Appointment duration must match service duration"
      );
    }
  }
});

appointmentSchema.index({
  providerId: 1,
  status: 1,
  startAt: 1,
});

appointmentSchema.index({
  customerId: 1,
  startAt: 1,
});

appointmentSchema.index(
  {
    customerId: 1,
    idempotencyKey: 1,
  },
  {
    unique: true,
    partialFilterExpression: {
      idempotencyKey: { $type: "string" },
    },
  }
);

const Appointment = mongoose.model(
  "Appointment",
  appointmentSchema
);

export default Appointment;
