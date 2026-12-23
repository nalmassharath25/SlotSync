import {
  createProviderProfile,
  getActiveProviderById,
  getOwnProviderProfile,
  listActiveProviders,
  updateOwnProviderProfile,
} from "./provider.service.js";

export const listProviders = async (req, res, next) => {
  try {
    const result = await listActiveProviders(req.query);

    return res.status(200).json({
      success: true,
      message: "Providers retrieved successfully",
      data: result.providers,
      pagination: result.pagination,
    });
  } catch (error) {
    return next(error);
  }
};

export const getMyProviderProfile = async (req, res, next) => {
  try {
    const provider = await getOwnProviderProfile(req.user.id);

    return res.status(200).json({
      success: true,
      data: { provider },
    });
  } catch (error) {
    if (error.statusCode === 404) {
      return res.status(404).json({
        success: false,
        message: "Provider profile not found. Create your business profile to continue.",
        code: "PROVIDER_PROFILE_NOT_FOUND",
      });
    }
    return next(error);
  }
};

export const getProviderById = async (req, res, next) => {
  try {
    const provider = await getActiveProviderById(req.params.id);

    return res.status(200).json({
      success: true,
      data: { provider },
    });
  } catch (error) {
    return next(error);
  }
};

export const createMyProviderProfile = async (req, res, next) => {
  try {
    const provider = await createProviderProfile(req.user.id, req.body);

    return res.status(201).json({
      success: true,
      message: "Provider profile created successfully",
      data: { provider },
    });
  } catch (error) {
    return next(error);
  }
};

export const updateMyProviderProfile = async (req, res, next) => {
  try {
    const provider = await updateOwnProviderProfile(
      req.user.id,
      req.body
    );

    return res.status(200).json({
      success: true,
      message: "Provider profile updated successfully",
      data: { provider },
    });
  } catch (error) {
    return next(error);
  }
};
