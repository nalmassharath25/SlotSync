import mongoose from "mongoose";
import { z } from "zod";
import Provider from "./provider.model.js";

const publicProviderFields =
  "_id businessName description category timezone createdAt updatedAt";

const createProviderSchema = z.object({
  businessName: z.string().trim().min(2).max(150),
  description: z.string().trim().max(1000).optional(),
  category: z.string().trim().min(1).max(100),
  timezone: z.string().trim().min(1).max(100).optional(),
}).strict();

const updateProviderSchema = createProviderSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one profile field is required",
  });

const paginationNumber = (defaultValue, maxValue) =>
  z.preprocess(
    (value) => (value === undefined ? defaultValue : value),
    z.coerce.number().int().min(1).max(maxValue)
  );

const listQuerySchema = z.object({
  page: paginationNumber(1, 1_000_000),
  limit: paginationNumber(20, 50),
  search: z.string().trim().max(100).optional(),
  category: z.string().trim().min(1).max(100).optional(),
}).strict();

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const parseInput = (schema, input) => {
  const result = schema.safeParse(input);

  if (!result.success) {
    throw createError("Invalid provider profile details", 400);
  }

  return result.data;
};

const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const toPublicProvider = (provider) => {
  if (!provider) {
    return provider;
  }

  return {
    id: provider._id.toString(),
    businessName: provider.businessName,
    description: provider.description,
    category: provider.category,
    timezone: provider.timezone,
    createdAt: provider.createdAt,
    updatedAt: provider.updatedAt,
  };
};

export const listActiveProviders = async (query) => {
  const { page, limit, search, category } =
    parseInput(listQuerySchema, query);
  const filter = { isActive: true };

  if (category) {
    filter.category = category;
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
      .select(publicProviderFields)
      .sort({ businessName: 1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Provider.countDocuments(filter),
  ]);

  return {
    providers: providers.map(toPublicProvider),
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    },
  };
};

export const getActiveProviderById = async (id) => {
  if (!mongoose.isObjectIdOrHexString(id)) {
    throw createError("Invalid provider ID", 400);
  }

  const provider = await Provider.findOne({
    _id: id,
    isActive: true,
  })
    .select(publicProviderFields)
    .lean();

  if (!provider) {
    throw createError("Provider not found", 404);
  }

  return toPublicProvider(provider);
};

export const getOwnProviderProfile = async (userId) => {
  const provider = await Provider.findOne({
    userId,
    isActive: true,
  })
    .select(publicProviderFields)
    .lean();

  if (!provider) {
    throw createError("Provider profile not found", 404);
  }

  return toPublicProvider(provider);
};

export const createProviderProfile = async (userId, input) => {
  const profile = parseInput(createProviderSchema, input);
  const provider = new Provider({
    ...profile,
    userId,
  });

  try {
    await provider.save();
  } catch (error) {
    if (error.code === 11000) {
      throw createError("Provider profile already exists", 409);
    }

    throw error;
  }

  return toPublicProvider(provider);
};

export const updateOwnProviderProfile = async (userId, input) => {
  const updates = parseInput(updateProviderSchema, input);
  const provider = await Provider.findOneAndUpdate(
    { userId, isActive: true },
    { $set: updates },
    {
      new: true,
      runValidators: true,
      projection: publicProviderFields,
    }
  ).lean();

  if (!provider) {
    throw createError("Provider profile not found", 404);
  }

  return toPublicProvider(provider);
};
