import {
  getDashboard,
  listAppointments,
  listProviders,
  listUsers,
  setProviderActiveStatus,
} from "./admin.service.js";

export const getAdminDashboard = async (req, res, next) => {
  try {
    const dashboard = await getDashboard();

    return res.status(200).json({
      success: true,
      message: "Admin dashboard retrieved successfully",
      data: dashboard,
    });
  } catch (error) {
    return next(error);
  }
};

export const getAdminUsers = async (req, res, next) => {
  try {
    const result = await listUsers(req.query);

    return res.status(200).json({
      success: true,
      message: "Users retrieved successfully",
      data: result.users,
      pagination: result.pagination,
    });
  } catch (error) {
    return next(error);
  }
};

export const getAdminProviders = async (req, res, next) => {
  try {
    const result = await listProviders(req.query);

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

export const updateAdminProviderStatus = async (req, res, next) => {
  try {
    const provider = await setProviderActiveStatus(
      req.params.id,
      req.body
    );

    return res.status(200).json({
      success: true,
      message: provider.isActive
        ? "Provider activated successfully"
        : "Provider deactivated successfully",
      data: { provider },
    });
  } catch (error) {
    return next(error);
  }
};

export const getAdminAppointments = async (req, res, next) => {
  try {
    const result = await listAppointments(req.query);

    return res.status(200).json({
      success: true,
      message: "Appointments retrieved successfully",
      data: result.appointments,
      pagination: result.pagination,
    });
  } catch (error) {
    return next(error);
  }
};
