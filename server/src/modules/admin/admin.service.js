import mongoose from "mongoose";
import { z } from "zod";
import Appointment from "../appointments/appointment.model.js";
import Provider from "../providers/provider.model.js";
import Service from "../services/service.model.js";
import User from "../users/user.model.js";

const appointmentStatuses = [
  "pending",
  "confirmed",
  "cancelled",
  "completed",
  "no_show",
];

const userFields =
  "_id name email role isActive emailVerifiedAt createdAt updatedAt";
const providerFields =
  "_id businessName description category timezone isActive createdAt updatedAt";
const appointmentFields =
  "_id customerId providerId serviceId startAt endAt status serviceSnapshot notes createdAt updatedAt";

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const pageNumber = z.coerce.number().int().min(1).max(1_000_000).default(1);
const pageLimit = z.coerce.number().int().min(1).max(50).default(20);

const userQuerySchema = z.object({
  page: pageNumber,
  limit: pageLimit,
  search: z.string().trim().max(100).optional(),
  role: z.enum(["customer", "provider", "admin"]).optional(),
}).strict();

const providerQuerySchema = z.object({
  page: pageNumber,
  limit: pageLimit,
  search: z.string().trim().max(100).optional(),
  isActive: z.enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
}).strict();

const dateOnly = z.string().refine((value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
}, "Date must be a valid YYYY-MM-DD value");

const appointmentQuerySchema = z.object({
  page: pageNumber,
  limit: pageLimit,
  status: z.enum(appointmentStatuses).optional(),
  providerId: z.string()
    .refine(mongoose.isObjectIdOrHexString, "Invalid provider ID")
    .optional(),
  dateFrom: dateOnly.optional(),
  dateTo: dateOnly.optional(),
}).strict().refine(
  ({ dateFrom, dateTo }) =>
    !dateFrom || !dateTo || dateFrom <= dateTo,
  { message: "dateFrom must be on or before dateTo" }
);

const providerStatusSchema = z.object({
  isActive: z.boolean(),
}).strict();

const parse = (schema, input, message) => {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw createError(message, 400);
  }
  return result.data;
};

const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const pagination = (page, limit, total) => ({
  page,
  limit,
  total,
  pages: Math.ceil(total / limit),
});

const toUserSummary = (user) => ({
  id: user._id.toString(),
  name: user.name,
  email: user.email,
  role: user.role,
  isActive: user.isActive,
  emailVerifiedAt: user.emailVerifiedAt,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

const toProviderSummary = (provider) => ({
  id: provider._id.toString(),
  businessName: provider.businessName,
  description: provider.description,
  category: provider.category,
  timezone: provider.timezone,
  isActive: provider.isActive,
  createdAt: provider.createdAt,
  updatedAt: provider.updatedAt,
});

const toAppointmentSummary = (appointment) => ({
  id: appointment._id.toString(),
  customerId: appointment.customerId.toString(),
  providerId: appointment.providerId.toString(),
  serviceId: appointment.serviceId.toString(),
  startAt: appointment.startAt,
  endAt: appointment.endAt,
  status: appointment.status,
  serviceSnapshot: appointment.serviceSnapshot,
  notes: appointment.notes,
  createdAt: appointment.createdAt,
  updatedAt: appointment.updatedAt,
});

export const getDashboard = async () => {
  const [
    totalCustomers,
    totalProviders,
    activeProviders,
    inactiveProviders,
    totalServices,
    totalAppointments,
    groupedStatuses,
    recentAppointments,
  ] = await Promise.all([
    User.countDocuments({ role: "customer" }),
    Provider.countDocuments({}),
    Provider.countDocuments({ isActive: true }),
    Provider.countDocuments({ isActive: false }),
    Service.countDocuments({}),
    Appointment.countDocuments({}),
    Appointment.aggregate([
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    Appointment.find({})
      .select(appointmentFields)
      .sort({ createdAt: -1, _id: -1 })
      .limit(10)
      .lean(),
  ]);

  const appointmentsByStatus = Object.fromEntries(
    appointmentStatuses.map((status) => [status, 0])
  );
  for (const item of groupedStatuses) {
    if (Object.hasOwn(appointmentsByStatus, item._id)) {
      appointmentsByStatus[item._id] = item.count;
    }
  }

  return {
    totalCustomers,
    totalProviders,
    activeProviders,
    inactiveProviders,
    totalServices,
    totalAppointments,
    appointmentsByStatus,
    recentAppointments: recentAppointments.map(toAppointmentSummary),
  };
};

export const listUsers = async (query) => {
  const { page, limit, search, role } =
    parse(userQuerySchema, query, "Invalid user query");
  const filter = {};

  if (role) {
    filter.role = role;
  }
  if (search) {
    const safeSearch = new RegExp(escapeRegex(search), "i");
    filter.$or = [{ name: safeSearch }, { email: safeSearch }];
  }

  const [projectedUsers, total] = await Promise.all([
    User.find(filter)
      .select(userFields)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  return {
    users: projectedUsers.map(toUserSummary),
    pagination: pagination(page, limit, total),
  };
};

export const listProviders = async (query) => {
  const { page, limit, search, isActive } =
    parse(providerQuerySchema, query, "Invalid provider query");
  const filter = {};

  if (isActive !== undefined) {
    filter.isActive = isActive;
  }
  if (search) {
    const safeSearch = new RegExp(escapeRegex(search), "i");
    filter.$or = [
      { businessName: safeSearch },
      { description: safeSearch },
      { category: safeSearch },
    ];
  }

  const [providers, total] = await Promise.all([
    Provider.find(filter)
      .select(providerFields)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Provider.countDocuments(filter),
  ]);

  return {
    providers: providers.map(toProviderSummary),
    pagination: pagination(page, limit, total),
  };
};

export const setProviderActiveStatus = async (id, input) => {
  if (!mongoose.isObjectIdOrHexString(id)) {
    throw createError("Invalid provider ID", 400);
  }
  const { isActive } = parse(
    providerStatusSchema,
    input,
    "Invalid provider status"
  );

  const provider = await Provider.findOneAndUpdate(
    { _id: id },
    { $set: { isActive } },
    { new: true, runValidators: true }
  )
    .select(providerFields)
    .lean();

  if (!provider) {
    throw createError("Provider not found", 404);
  }

  return toProviderSummary(provider);
};

const nextUtcDay = (date) => {
  const next = new Date(`${date}T00:00:00.000Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next;
};

export const listAppointments = async (query) => {
  const {
    page,
    limit,
    status,
    providerId,
    dateFrom,
    dateTo,
  } = parse(
    appointmentQuerySchema,
    query,
    "Invalid appointment query"
  );
  const filter = {};

  if (status) {
    filter.status = status;
  }
  if (providerId) {
    filter.providerId = providerId;
  }
  if (dateFrom || dateTo) {
    filter.startAt = {};
    if (dateFrom) {
      filter.startAt.$gte = new Date(`${dateFrom}T00:00:00.000Z`);
    }
    if (dateTo) {
      filter.startAt.$lt = nextUtcDay(dateTo);
    }
  }

  const [appointments, total] = await Promise.all([
    Appointment.find(filter)
      .select(appointmentFields)
      .sort({ startAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Appointment.countDocuments(filter),
  ]);

  return {
    appointments: appointments.map(toAppointmentSummary),
    pagination: pagination(page, limit, total),
  };
};
