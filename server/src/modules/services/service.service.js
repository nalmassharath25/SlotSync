import mongoose from "mongoose";
import { z } from "zod";
import Provider from "../providers/provider.model.js";
import Service from "./service.model.js";

const serviceFields =
  "_id providerId name description durationMinutes priceMinor currency isActive createdAt updatedAt";

const serviceInputSchema = z.object({
  name: z.string().trim().min(2).max(150),
  description: z.string().trim().max(1000).optional(),
  durationMinutes: z.number().int().min(5).max(480),
  priceMinor: z.number().int().min(0).refine(Number.isSafeInteger),
  currency: z.enum(["INR", "USD", "EUR", "GBP"]).optional(),
}).strict();

const serviceUpdateSchema = serviceInputSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one service field is required",
  });

const paginationNumber = (defaultValue, maxValue) =>
  z.preprocess(
    (value) => (value === undefined ? defaultValue : value),
    z.coerce.number().int().min(1).max(maxValue)
  );

const ownListQuerySchema = z.object({
  page: paginationNumber(1, 1_000_000),
  limit: paginationNumber(20, 50),
  search: z.string().trim().max(100).optional(),
}).strict();

const publicListQuerySchema = ownListQuerySchema.extend({
  providerId: z.string().optional(),
});

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const parseInput = (schema, input) => {
  const result = schema.safeParse(input);

  if (!result.success) {
    throw createError("Invalid service details", 400);
  }

  return result.data;
};

const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const toServiceResponse = (service) => ({
  id: service._id.toString(),
  providerId: service.providerId.toString(),
  name: service.name,
  description: service.description,
  durationMinutes: service.durationMinutes,
  priceMinor: service.priceMinor,
  currency: service.currency,
  isActive: service.isActive,
  createdAt: service.createdAt,
  updatedAt: service.updatedAt,
});

const getProviderIdForUser = async (userId) => {
  const provider = await Provider.findOne({
    userId,
    isActive: true,
  })
    .select("_id")
    .lean();

  if (!provider) {
    throw createError("Provider profile not found", 404);
  }

  return provider._id;
};

const addSearch = (filter, search) => {
  if (search) {
    const safeSearch = new RegExp(escapeRegex(search), "i");
    filter.$or = [
      { name: safeSearch },
      { description: safeSearch },
    ];
  }
};

const paginate = (page, limit, total) => ({
  page,
  limit,
  total,
  pages: Math.ceil(total / limit),
});

export const listActiveServices = async (query) => {
  const { page, limit, search, providerId } =
    parseInput(publicListQuerySchema, query);
  const filter = { isActive: true };

  if (providerId) {
    if (!mongoose.isObjectIdOrHexString(providerId)) {
      throw createError("Invalid provider ID", 400);
    }

    filter.providerId = providerId;
  }

  addSearch(filter, search);

  const [services, total] = await Promise.all([
    Service.find(filter)
      .select(serviceFields)
      .sort({ name: 1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Service.countDocuments(filter),
  ]);

  return {
    services: services.map(toServiceResponse),
    pagination: paginate(page, limit, total),
  };
};

export const getActiveServiceById = async (id) => {
  if (!mongoose.isObjectIdOrHexString(id)) {
    throw createError("Invalid service ID", 400);
  }

  const service = await Service.findOne({
    _id: id,
    isActive: true,
  })
    .select(serviceFields)
    .lean();

  if (!service) {
    throw createError("Service not found", 404);
  }

  return toServiceResponse(service);
};

export const listOwnServices = async (userId, query) => {
  const { page, limit, search } =
    parseInput(ownListQuerySchema, query);
  const providerId = await getProviderIdForUser(userId);
  const filter = { providerId };

  addSearch(filter, search);

  const [services, total] = await Promise.all([
    Service.find(filter)
      .select(serviceFields)
      .sort({ name: 1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Service.countDocuments(filter),
  ]);

  return {
    services: services.map(toServiceResponse),
    pagination: paginate(page, limit, total),
  };
};

export const createOwnService = async (userId, input) => {
  const values = parseInput(serviceInputSchema, input);
  const providerId = await getProviderIdForUser(userId);
  const service = new Service({
    ...values,
    providerId,
  });

  await service.save();

  return toServiceResponse(service);
};

export const updateOwnService = async (userId, id, input) => {
  if (!mongoose.isObjectIdOrHexString(id)) {
    throw createError("Invalid service ID", 400);
  }

  const updates = parseInput(serviceUpdateSchema, input);
  const providerId = await getProviderIdForUser(userId);
  const service = await Service.findOneAndUpdate(
    {
      _id: id,
      providerId,
      isActive: true,
    },
    { $set: updates },
    {
      new: true,
      runValidators: true,
    }
  )
    .select(serviceFields)
    .lean();

  if (!service) {
    throw createError("Service not found", 404);
  }

  return toServiceResponse(service);
};

export const deactivateOwnService = async (userId, id) => {
  if (!mongoose.isObjectIdOrHexString(id)) {
    throw createError("Invalid service ID", 400);
  }

  const providerId = await getProviderIdForUser(userId);
  const service = await Service.findOneAndUpdate(
    {
      _id: id,
      providerId,
      isActive: true,
    },
    { $set: { isActive: false } },
    {
      new: true,
      runValidators: true,
    }
  )
    .select(serviceFields)
    .lean();

  if (!service) {
    throw createError("Service not found", 404);
  }

  return toServiceResponse(service);
};
