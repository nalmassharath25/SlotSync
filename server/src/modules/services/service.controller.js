import {
  createOwnService,
  deactivateOwnService,
  getActiveServiceById,
  listActiveServices,
  listOwnServices,
  updateOwnService,
} from "./service.service.js";

export const listServices = async (req, res, next) => {
  try {
    const result = await listActiveServices(req.query);

    return res.status(200).json({
      success: true,
      message: "Services retrieved successfully",
      data: result.services,
      pagination: result.pagination,
    });
  } catch (error) {
    return next(error);
  }
};

export const getServiceById = async (req, res, next) => {
  try {
    const service = await getActiveServiceById(req.params.id);

    return res.status(200).json({
      success: true,
      data: { service },
    });
  } catch (error) {
    return next(error);
  }
};

export const listMyServices = async (req, res, next) => {
  try {
    const result = await listOwnServices(req.user.id, req.query);

    return res.status(200).json({
      success: true,
      message: "Your services were retrieved successfully",
      data: result.services,
      pagination: result.pagination,
    });
  } catch (error) {
    return next(error);
  }
};

export const createService = async (req, res, next) => {
  try {
    const service = await createOwnService(req.user.id, req.body);

    return res.status(201).json({
      success: true,
      message: "Service created successfully",
      data: { service },
    });
  } catch (error) {
    return next(error);
  }
};

export const updateService = async (req, res, next) => {
  try {
    const service = await updateOwnService(
      req.user.id,
      req.params.id,
      req.body
    );

    return res.status(200).json({
      success: true,
      message: "Service updated successfully",
      data: { service },
    });
  } catch (error) {
    return next(error);
  }
};

export const deactivateService = async (req, res, next) => {
  try {
    const service = await deactivateOwnService(
      req.user.id,
      req.params.id
    );

    return res.status(200).json({
      success: true,
      message: "Service deactivated successfully",
      data: { service },
    });
  } catch (error) {
    return next(error);
  }
};
