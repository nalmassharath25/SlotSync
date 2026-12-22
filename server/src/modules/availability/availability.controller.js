import {
  getAvailableSlots,
  getOwnAvailability,
  updateOwnAvailability,
} from "./availability.service.js";

export const getAvailability = async (req, res, next) => {
  try {
    const availability = await getOwnAvailability(req.user.id);
    return res.status(200).json({
      success: true,
      data: { availability },
    });
  } catch (error) {
    return next(error);
  }
};

export const updateAvailability = async (req, res, next) => {
  try {
    const availability = await updateOwnAvailability(req.user.id, req.body);
    return res.status(200).json({
      success: true,
      message: "Availability updated successfully",
      data: { availability },
    });
  } catch (error) {
    return next(error);
  }
};

export const listAvailableSlots = async (req, res, next) => {
  try {
    const slots = await getAvailableSlots(req.query);
    return res.status(200).json({
      success: true,
      data: { slots },
    });
  } catch (error) {
    return next(error);
  }
};
