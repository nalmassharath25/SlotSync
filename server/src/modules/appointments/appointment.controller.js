import {
  cancelCustomerAppointment,
  createCustomerAppointment,
  listCustomerAppointments,
  listProviderAppointments,
  rescheduleCustomerAppointment,
  updateProviderAppointmentStatus,
} from "./appointment.service.js";

export const bookAppointment = async (req, res, next) => {
  try {
    const appointment = await createCustomerAppointment(req.user.id, req.body);
    return res.status(201).json({
      success: true,
      message: "Appointment booked successfully",
      data: { appointment },
    });
  } catch (error) {
    return next(error);
  }
};

export const getCustomerAppointments = async (req, res, next) => {
  try {
    const result = await listCustomerAppointments(req.user.id, req.query);
    return res.status(200).json({
      success: true,
      data: result.appointments,
      pagination: result.pagination,
    });
  } catch (error) {
    return next(error);
  }
};

export const getProviderAppointments = async (req, res, next) => {
  try {
    const result = await listProviderAppointments(req.user.id, req.query);
    return res.status(200).json({
      success: true,
      data: result.appointments,
      pagination: result.pagination,
    });
  } catch (error) {
    return next(error);
  }
};

export const cancelAppointment = async (req, res, next) => {
  try {
    const appointment = await cancelCustomerAppointment(
      req.user.id,
      req.params.id,
      req.body
    );
    return res.status(200).json({
      success: true,
      message: "Appointment cancelled successfully",
      data: { appointment },
    });
  } catch (error) {
    return next(error);
  }
};

export const rescheduleAppointment = async (req, res, next) => {
  try {
    const appointment = await rescheduleCustomerAppointment(
      req.user.id,
      req.params.id,
      req.body
    );
    return res.status(200).json({
      success: true,
      message: "Appointment rescheduled successfully",
      data: { appointment },
    });
  } catch (error) {
    return next(error);
  }
};

export const updateAppointmentStatus = async (req, res, next) => {
  try {
    const appointment = await updateProviderAppointmentStatus(
      req.user.id,
      req.params.id,
      req.body
    );
    return res.status(200).json({
      success: true,
      message: "Appointment status updated successfully",
      data: { appointment },
    });
  } catch (error) {
    return next(error);
  }
};
