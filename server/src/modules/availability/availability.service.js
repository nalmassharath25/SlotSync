import mongoose from "mongoose";
import { z } from "zod";
import Appointment from "../appointments/appointment.model.js";
import Provider from "../providers/provider.model.js";
import Service from "../services/service.model.js";
import Availability from "./availability.model.js";

const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const activeAppointmentStatuses = ["pending", "confirmed"];

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const isValidDate = (value) => {
  if (!datePattern.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
};

const isValidTimezone = (value) => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
};

const timeWindowSchema = z.object({
  startTime: z.string().regex(timePattern),
  endTime: z.string().regex(timePattern),
}).strict().refine(
  ({ startTime, endTime }) => startTime < endTime,
  { message: "Window end time must be after start time" }
);

const nonOverlappingWindows = (windows) => {
  const sorted = [...windows].sort((a, b) =>
    a.startTime.localeCompare(b.startTime)
  );
  return sorted.every((window, index) =>
    index === 0 || sorted[index - 1].endTime <= window.startTime
  );
};

const weekdaySchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  windows: z.array(timeWindowSchema).refine(nonOverlappingWindows, {
    message: "Working intervals must not overlap",
  }),
}).strict();

const exceptionSchema = z.object({
  date: z.string().refine(isValidDate),
  isClosed: z.boolean().default(true),
  reason: z.string().trim().max(250).default(""),
  windows: z.array(timeWindowSchema).default([]),
}).strict().refine(
  ({ isClosed, windows }) =>
    isClosed ? windows.length === 0 : windows.length > 0,
  { message: "Closed exceptions cannot have windows; open exceptions require windows" }
).refine(
  ({ windows }) => nonOverlappingWindows(windows),
  { message: "Exception intervals must not overlap" }
);

const availabilityUpdateSchema = z.object({
  timezone: z.string().refine(isValidTimezone),
  weeklySchedule: z.array(weekdaySchema).refine(
    (schedule) => new Set(schedule.map((day) => day.dayOfWeek)).size === schedule.length,
    { message: "Weekdays must not be duplicated" }
  ),
  exceptions: z.array(exceptionSchema).refine(
    (exceptions) => new Set(exceptions.map((exception) => exception.date)).size === exceptions.length,
    { message: "Exception dates must not be duplicated" }
  ),
}).partial().strict().refine(
  (value) => Object.keys(value).length > 0,
  { message: "At least one availability field is required" }
);

const slotQuerySchema = z.object({
  providerId: z.string().refine(mongoose.isObjectIdOrHexString),
  serviceId: z.string().refine(mongoose.isObjectIdOrHexString),
  date: z.string().refine(isValidDate),
}).strict();

const parse = (schema, input, message) => {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw createError(message, 400);
  }
  return result.data;
};

const providerForUser = async (userId) => {
  const provider = await Provider.findOne({
    userId,
    isActive: true,
  }).select("_id timezone").lean();

  if (!provider) {
    throw createError("Provider profile not found", 404);
  }
  return provider;
};

const toAvailabilityResponse = (availability, provider) => ({
  providerId: provider._id.toString(),
  timezone: availability?.timezone ?? provider.timezone,
  weeklySchedule: availability?.weeklySchedule ?? [],
  exceptions: availability?.exceptions ?? [],
  isActive: availability?.isActive ?? true,
  updatedAt: availability?.updatedAt ?? null,
});

export const validateAvailabilityUpdate = (input) =>
  parse(availabilityUpdateSchema, input, "Invalid availability details");

export const getOwnAvailability = async (userId) => {
  const provider = await providerForUser(userId);
  const availability = await Availability.findOne({
    providerId: provider._id,
    isActive: true,
  }).lean();
  return toAvailabilityResponse(availability, provider);
};

export const updateOwnAvailability = async (userId, input) => {
  const updates = validateAvailabilityUpdate(input);
  const provider = await providerForUser(userId);
  let availability = await Availability.findOne({
    providerId: provider._id,
    isActive: true,
  });

  if (!availability) {
    availability = new Availability({
      providerId: provider._id,
      timezone: provider.timezone,
      weeklySchedule: [],
      exceptions: [],
    });
  }

  for (const [field, value] of Object.entries(updates)) {
    availability[field] = value;
  }

  await availability.save();
  return toAvailabilityResponse(availability, provider);
};

const makeFormatter = (timezone) => new Intl.DateTimeFormat("en-CA", {
  timeZone: timezone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

const zonedParts = (instant, timezone, formatter = makeFormatter(timezone)) => {
  const values = Object.fromEntries(
    formatter.formatToParts(instant)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, Number(part.value)])
  );
  return {
    year: values.year,
    month: values.month,
    day: values.day,
    hour: values.hour,
    minute: values.minute,
    second: values.second,
  };
};

const localDateTimeCandidates = (date, minuteOfDay, timezone) => {
  const [year, month, day] = date.split("-").map(Number);
  const hour = Math.floor(minuteOfDay / 60);
  const minute = minuteOfDay % 60;
  const nominal = Date.UTC(year, month - 1, day, hour, minute);
  const formatter = makeFormatter(timezone);
  const offsets = new Set();

  for (let delta = -36; delta <= 36; delta += 6) {
    const sample = new Date(nominal + delta * 60 * 60 * 1000);
    const parts = zonedParts(sample, timezone, formatter);
    const representedAsUtc = Date.UTC(
      parts.year, parts.month - 1, parts.day,
      parts.hour, parts.minute, parts.second
    );
    offsets.add(representedAsUtc - sample.getTime());
  }

  const candidates = [...offsets]
    .map((offset) => new Date(nominal - offset))
    .filter((instant) => {
      const parts = zonedParts(instant, timezone, formatter);
      return parts.year === year &&
        parts.month === month &&
        parts.day === day &&
        parts.hour === hour &&
        parts.minute === minute &&
        parts.second === 0;
    })
    .sort((a, b) => a - b);

  return [...new Map(candidates.map((candidate) =>
    [candidate.getTime(), candidate]
  )).values()];
};

const minutesOfDay = (time) => {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
};

const localTimeString = (parts) =>
  `${String(parts.hour).padStart(2, "0")}:${String(parts.minute).padStart(2, "0")}`;

const overlapsAppointment = (startAt, endAt, appointments) =>
  appointments.some((appointment) =>
    appointment.startAt < endAt && appointment.endAt > startAt
  );

export const generateAvailableSlots = ({
  date,
  timezone,
  weeklySchedule,
  exceptions = [],
  durationMinutes,
  appointments = [],
  now = new Date(),
}) => {
  if (!isValidDate(date) || !isValidTimezone(timezone)) {
    throw createError("Invalid date or timezone", 400);
  }

  const exception = exceptions.find((item) => item.date === date);
  if (exception?.isClosed) {
    return [];
  }

  const weekday = new Date(`${date}T00:00:00.000Z`).getUTCDay();
  const windows = exception
    ? exception.windows
    : weeklySchedule.find((item) => item.dayOfWeek === weekday)?.windows ?? [];
  const formatter = makeFormatter(timezone);
  const slots = [];

  for (const window of windows) {
    const windowStart = minutesOfDay(window.startTime);
    const windowEnd = minutesOfDay(window.endTime);

    for (let startMinute = windowStart;
      startMinute + durationMinutes <= windowEnd;
      startMinute += durationMinutes) {
      const localStarts = localDateTimeCandidates(date, startMinute, timezone);
      for (const startAt of localStarts) {
        const endAt = new Date(startAt.getTime() + durationMinutes * 60_000);
        const endParts = zonedParts(endAt, timezone, formatter);
        const endDate = `${endParts.year}-${String(endParts.month).padStart(2, "0")}-${String(endParts.day).padStart(2, "0")}`;
        if (endDate !== date || localTimeString(endParts) > window.endTime) {
          continue;
        }
        if (startAt <= now || overlapsAppointment(startAt, endAt, appointments)) {
          continue;
        }
        slots.push({
          startAt: startAt.toISOString(),
          endAt: endAt.toISOString(),
          timezone,
        });
      }
    }
  }

  return slots.sort((a, b) => a.startAt.localeCompare(b.startAt));
};

export const getAvailableSlots = async (query) => {
  const { providerId, serviceId, date } =
    parse(slotQuerySchema, query, "Invalid slot query");
  const [provider, service, availability] = await Promise.all([
    Provider.findOne({ _id: providerId, isActive: true })
      .select("_id timezone").lean(),
    Service.findOne({
      _id: serviceId,
      providerId,
      isActive: true,
    }).select("_id durationMinutes").lean(),
    Availability.findOne({ providerId, isActive: true }).lean(),
  ]);

  if (!provider) {
    throw createError("Provider not found", 404);
  }
  if (!service) {
    throw createError("Service not found", 404);
  }
  if (!availability) {
    return [];
  }

  const timezone = availability.timezone;
  const nominalDate = new Date(`${date}T00:00:00.000Z`);
  const appointments = await Appointment.find({
    providerId,
    status: { $in: activeAppointmentStatuses },
    startAt: { $lt: new Date(nominalDate.getTime() + 36 * 60 * 60_000) },
    endAt: { $gt: new Date(nominalDate.getTime() - 36 * 60 * 60_000) },
  }).select("startAt endAt").lean();

  return generateAvailableSlots({
    date,
    timezone,
    weeklySchedule: availability.weeklySchedule,
    exceptions: availability.exceptions,
    durationMinutes: service.durationMinutes,
    appointments,
  });
};
