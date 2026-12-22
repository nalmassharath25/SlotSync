
import mongoose from "mongoose";

const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

function validLocalDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

const timeWindowSchema = new mongoose.Schema(
  {
    startTime: {
      type: String,
      required: true,
      match: timePattern,
    },

    endTime: {
      type: String,
      required: true,
      match: timePattern,
    },
  },
  { _id: false }
);

function validWindows(windows) {
  const sorted = [...windows].sort((a, b) =>
    a.startTime.localeCompare(b.startTime)
  );

  return sorted.every((window, index) => {
    if (window.startTime >= window.endTime) {
      return false;
    }

    return (
      index === 0 ||
      sorted[index - 1].endTime <= window.startTime
    );
  });
}

const weeklyScheduleSchema = new mongoose.Schema(
  {
    dayOfWeek: {
      type: Number,
      required: true,
      min: 0,
      max: 6,
      validate: Number.isInteger,
    },

    windows: {
      type: [timeWindowSchema],
      default: [],
      validate: {
        validator: validWindows,
        message: "Invalid or overlapping time windows",
      },
    },
  },
  { _id: false }
);

const exceptionSchema = new mongoose.Schema(
  {
    date: {
      type: String,
      required: true,
      validate: validLocalDate,
    },

    isClosed: {
      type: Boolean,
      default: true,
    },

    reason: {
      type: String,
      trim: true,
      maxlength: 250,
      default: "",
    },

    windows: {
      type: [timeWindowSchema],
      default: [],
      validate: {
        validator: validWindows,
        message: "Invalid exception time windows",
      },
    },
  },
  { _id: false }
);

const availabilitySchema = new mongoose.Schema(
  {
    providerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Provider",
      required: true,
      unique: true,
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

    weeklySchedule: {
      type: [weeklyScheduleSchema],
      default: [],
      validate: {
        validator(schedule) {
          const days = schedule.map(
            (item) => item.dayOfWeek
          );

          return new Set(days).size === days.length;
        },
        message: "Duplicate weekdays are not allowed",
      },
    },

    exceptions: {
      type: [exceptionSchema],
      default: [],
      validate: {
        validator(exceptions) {
          const dates = exceptions.map(
            (item) => item.date
          );

          return (
            new Set(dates).size === dates.length &&
            exceptions.every((item) =>
              item.isClosed
                ? item.windows.length === 0
                : item.windows.length > 0
            )
          );
        },
        message: "Invalid or duplicate exceptions",
      },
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

const Availability = mongoose.model(
  "Availability",
  availabilitySchema
);

export default Availability;
