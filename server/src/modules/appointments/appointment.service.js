import mongoose from "mongoose";
import { z } from "zod";
import Appointment from "./appointment.model.js";
import Availability from "../availability/availability.model.js";
import Provider from "../providers/provider.model.js";
import Service from "../services/service.model.js";
import { generateAvailableSlots } from "../availability/availability.service.js";

const activeStatuses = ["pending", "confirmed"];
const statuses = ["pending", "confirmed", "cancelled", "completed", "no_show"];
const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const objectId = z.string().refine(mongoose.isObjectIdOrHexString);
const utcDateTime = z.string().datetime({ offset: true });
const bookingSchema = z.object({
  providerId: objectId,
  serviceId: objectId,
  startAt: utcDateTime,
  notes: z.string().trim().max(500).optional().default(""),
}).strict();
const rescheduleSchema = z.object({
  startAt: utcDateTime,
}).strict();
const statusSchema = z.object({
  status: z.enum(["confirmed", "cancelled", "completed", "no_show"]),
}).strict();

const parse = (schema, input, message) => {
  const result = schema.safeParse(input);
  if (!result.success) throw createError(message, 400);
  return result.data;
};

export const parseBookingInput = (input) =>
  parse(bookingSchema, input, "Invalid appointment details");
export const parseRescheduleInput = (input) =>
  parse(rescheduleSchema, input, "Invalid reschedule details");

export const canTransitionStatus = (current, next) => {
  const allowed = {
    pending: ["confirmed", "cancelled"],
    confirmed: ["cancelled", "completed", "no_show"],
    cancelled: [],
    completed: [],
    no_show: [],
  };
  return statuses.includes(current) && allowed[current].includes(next);
};

const getProviderLocalDate = (instant, timezone) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(instant);
  const values = Object.fromEntries(
    parts.filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value])
  );
  return `${values.year}-${values.month}-${values.day}`;
};

const ensureFuture = (startAt) => {
  if (!Number.isFinite(startAt.getTime()) || startAt <= new Date()) {
    throw createError("Appointments must be scheduled in the future", 400);
  }
  if (startAt.getUTCSeconds() !== 0 || startAt.getUTCMilliseconds() !== 0) {
    throw createError("Appointment start must be on a whole minute", 400);
  }
};

const loadBookingContext = async (providerId, serviceId, session) => {
  const [provider, service, availability] = await Promise.all([
    Provider.findOne({ _id: providerId, isActive: true })
      .select("_id timezone").session(session).lean(),
    Service.findOne({
      _id: serviceId,
      providerId,
      isActive: true,
    }).select("_id providerId name durationMinutes priceMinor currency")
      .session(session).lean(),
    Availability.findOne({ providerId, isActive: true })
      .session(session).lean(),
  ]);
  if (!provider) throw createError("Provider not found", 404);
  if (!service) throw createError("Service not found", 404);
  if (!availability) throw createError("Provider is not accepting appointments", 409);
  return { provider, service, availability };
};

const assertWithinAvailability = (startAt, endAt, context) => {
  ensureFuture(startAt);
  const { availability, service } = context;
  const localDate = getProviderLocalDate(startAt, availability.timezone);
  const slots = generateAvailableSlots({
    date: localDate,
    timezone: availability.timezone,
    weeklySchedule: availability.weeklySchedule,
    exceptions: availability.exceptions,
    durationMinutes: service.durationMinutes,
    appointments: [],
    now: new Date(0),
  });
  if (!slots.some((slot) =>
    new Date(slot.startAt).getTime() === startAt.getTime() &&
    new Date(slot.endAt).getTime() === endAt.getTime()
  )) {
    throw createError("Requested time is outside provider availability", 409);
  }
};

const withSession = async (callback) => {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await callback(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
};

const acquireProviderBookingFence = async (providerId, session) => {
  const result = await Provider.updateOne(
    { _id: providerId, isActive: true },
    { $inc: { bookingVersion: 1 } },
    { session }
  );
  if (result.matchedCount !== 1) {
    throw createError("Provider not found", 404);
  }
};

const assertNoOverlap = async (providerId, startAt, endAt, session, excludeId) => {
  const filter = {
    providerId,
    status: { $in: activeStatuses },
    startAt: { $lt: endAt },
    endAt: { $gt: startAt },
  };
  if (excludeId) filter._id = { $ne: excludeId };
  const conflict = await Appointment.findOne(filter).session(session).lean();
  if (conflict) throw createError("Appointment time is no longer available", 409);
};

const toAppointment = (appointment) => ({
  id: appointment._id.toString(),
  customerId: appointment.customerId.toString(),
  providerId: appointment.providerId.toString(),
  serviceId: appointment.serviceId.toString(),
  startAt: appointment.startAt,
  endAt: appointment.endAt,
  timezone: appointment.timezone,
  status: appointment.status,
  serviceSnapshot: appointment.serviceSnapshot,
  notes: appointment.notes,
  cancellationReason: appointment.cancellationReason,
  cancelledAt: appointment.cancelledAt,
  rescheduledFrom: appointment.rescheduledFrom?.toString() ?? null,
  createdAt: appointment.createdAt,
  updatedAt: appointment.updatedAt,
});

export const createCustomerAppointment = async (customerId, input) => {
  const values = parseBookingInput(input);
  const startAt = new Date(values.startAt);
  const context = await loadBookingContext(values.providerId, values.serviceId);

  const appointment = await withSession(async (session) => {
    await acquireProviderBookingFence(context.provider._id, session);
    const lockedContext = await loadBookingContext(
      values.providerId,
      values.serviceId,
      session
    );
    const endAt = new Date(
      startAt.getTime() + lockedContext.service.durationMinutes * 60_000
    );
    assertWithinAvailability(startAt, endAt, lockedContext);
    await assertNoOverlap(context.provider._id, startAt, endAt, session);
    const [created] = await Appointment.create([{
      customerId,
      providerId: lockedContext.provider._id,
      serviceId: lockedContext.service._id,
      startAt,
      endAt,
      timezone: lockedContext.availability.timezone,
      status: "pending",
      serviceSnapshot: {
        name: lockedContext.service.name,
        durationMinutes: lockedContext.service.durationMinutes,
        priceMinor: lockedContext.service.priceMinor,
        currency: lockedContext.service.currency,
      },
      notes: values.notes,
    }], { session });
    return created;
  });
  return toAppointment(appointment);
};

export const listCustomerAppointments = async (customerId, query = {}) => {
  const parsed = z.object({
    status: z.enum(statuses).optional(),
    page: z.coerce.number().int().min(1).max(1_000_000).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  }).strict().safeParse(query);
  if (!parsed.success) throw createError("Invalid appointment query", 400);
  const { status, page, limit } = parsed.data;
  const filter = { customerId };
  if (status) filter.status = status;
  const [items, total] = await Promise.all([
    Appointment.find(filter).sort({ startAt: -1, _id: -1 })
      .skip((page - 1) * limit).limit(limit).lean(),
    Appointment.countDocuments(filter),
  ]);
  return {
    appointments: items.map(toAppointment),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  };
};

const providerIdForUser = async (userId) => {
  const provider = await Provider.findOne({ userId, isActive: true })
    .select("_id").lean();
  if (!provider) throw createError("Provider profile not found", 404);
  return provider._id;
};

export const listProviderAppointments = async (userId, query = {}) => {
  const providerId = await providerIdForUser(userId);
  const parsed = z.object({
    status: z.enum(statuses).optional(),
    page: z.coerce.number().int().min(1).max(1_000_000).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  }).strict().safeParse(query);
  if (!parsed.success) throw createError("Invalid appointment query", 400);
  const { status, page, limit } = parsed.data;
  const filter = { providerId };
  if (status) filter.status = status;
  const [items, total] = await Promise.all([
    Appointment.find(filter).sort({ startAt: 1, _id: 1 })
      .skip((page - 1) * limit).limit(limit).lean(),
    Appointment.countDocuments(filter),
  ]);
  return {
    appointments: items.map(toAppointment),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  };
};

const cancellationFields = (appointment, userId, reason = "") => {
  appointment.status = "cancelled";
  appointment.cancelledAt = new Date();
  appointment.cancelledBy = userId;
  appointment.cancellationReason = reason;
};

export const cancelCustomerAppointment = async (customerId, id, input) => {
  if (!mongoose.isObjectIdOrHexString(id)) throw createError("Invalid appointment ID", 400);
  const parsed = z.object({ reason: z.string().trim().max(500).optional().default("") })
    .strict().safeParse(input ?? {});
  if (!parsed.success) throw createError("Invalid cancellation details", 400);

  const appointment = await Appointment.findOne({
    _id: id,
    customerId,
    status: { $in: activeStatuses },
  });
  if (!appointment) throw createError("Appointment not found", 404);
  if (!canTransitionStatus(appointment.status, "cancelled")) {
    throw createError("Invalid appointment status transition", 409);
  }
  cancellationFields(appointment, customerId, parsed.data.reason);
  await appointment.save();
  return toAppointment(appointment);
};

export const rescheduleCustomerAppointment = async (customerId, id, input) => {
  if (!mongoose.isObjectIdOrHexString(id)) throw createError("Invalid appointment ID", 400);
  const { startAt: startValue } = parseRescheduleInput(input);
  const original = await Appointment.findOne({
    _id: id,
    customerId,
    status: { $in: activeStatuses },
  }).lean();
  if (!original) throw createError("Appointment not found", 404);
  const startAt = new Date(startValue);

  const replacement = await withSession(async (session) => {
    await acquireProviderBookingFence(original.providerId, session);
    const lockedContext = await loadBookingContext(
      original.providerId,
      original.serviceId,
      session
    );
    const current = await Appointment.findOne({
      _id: id,
      customerId,
      status: { $in: activeStatuses },
    }).session(session);
    if (!current) throw createError("Appointment not found", 404);
    const endAt = new Date(
      startAt.getTime() + lockedContext.service.durationMinutes * 60_000
    );
    assertWithinAvailability(startAt, endAt, lockedContext);
    await assertNoOverlap(original.providerId, startAt, endAt, session, id);

    const [created] = await Appointment.create([{
      customerId,
      providerId: original.providerId,
      serviceId: lockedContext.service._id,
      startAt,
      endAt,
      timezone: lockedContext.availability.timezone,
      status: "pending",
      serviceSnapshot: {
        name: lockedContext.service.name,
        durationMinutes: lockedContext.service.durationMinutes,
        priceMinor: lockedContext.service.priceMinor,
        currency: lockedContext.service.currency,
      },
      notes: current.notes,
      rescheduledFrom: current._id,
    }], { session });
    cancellationFields(current, customerId, "Rescheduled");
    await current.save({ session });
    return created;
  });
  return toAppointment(replacement);
};

export const updateProviderAppointmentStatus = async (userId, id, input) => {
  if (!mongoose.isObjectIdOrHexString(id)) throw createError("Invalid appointment ID", 400);
  const { status } = parse(statusSchema, input, "Invalid appointment status");
  const providerId = await providerIdForUser(userId);
  const appointment = await Appointment.findOne({
    _id: id,
    providerId,
  });
  if (!appointment) throw createError("Appointment not found", 404);
  if (!canTransitionStatus(appointment.status, status)) {
    throw createError("Invalid appointment status transition", 409);
  }
  appointment.status = status;
  if (status === "cancelled") {
    appointment.cancelledAt = new Date();
    appointment.cancelledBy = userId;
  }
  await appointment.save();
  return toAppointment(appointment);
};
