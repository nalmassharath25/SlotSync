
import { test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import User from "../src/modules/users/user.model.js";
import Provider from "../src/modules/providers/provider.model.js";
import Service from "../src/modules/services/service.model.js";
import Availability from "../src/modules/availability/availability.model.js";
import Appointment from "../src/modules/appointments/appointment.model.js";

test("User model is registered", () => {
  assert.equal(User.modelName, "User");
});

test("Provider model is registered", () => {
  assert.equal(Provider.modelName, "Provider");
});

test("Service model is registered", () => {
  assert.equal(Service.modelName, "Service");
});

test("Availability model is registered", () => {
  assert.equal(Availability.modelName, "Availability");
});

test("Appointment model is registered", () => {
  assert.equal(Appointment.modelName, "Appointment");
});

test("User without required fields is rejected", async () => {
  const user = new User({});

  await assert.rejects(
    user.validate(),
    mongoose.Error.ValidationError
  );
});

test("Provider without required fields is rejected", async () => {
  const provider = new Provider({});

  await assert.rejects(
    provider.validate(),
    mongoose.Error.ValidationError
  );
});

test("Service without required fields is rejected", async () => {
  const service = new Service({});

  await assert.rejects(
    service.validate(),
    mongoose.Error.ValidationError
  );
});

test("Availability without required fields is rejected", async () => {
  const availability = new Availability({});

  await assert.rejects(
    availability.validate(),
    mongoose.Error.ValidationError
  );
});

function validAppointment() {
  return {
    customerId: new mongoose.Types.ObjectId(),
    providerId: new mongoose.Types.ObjectId(),
    serviceId: new mongoose.Types.ObjectId(),

    startAt: new Date("2030-01-10T10:00:00Z"),
    endAt: new Date("2030-01-10T10:30:00Z"),

    timezone: "Asia/Kolkata",
    status: "pending",

    serviceSnapshot: {
      name: "Consultation",
      durationMinutes: 30,
      priceMinor: 50000,
      currency: "INR",
    },
  };
}

test("Valid appointment passes validation", async () => {
  const appointment = new Appointment(
    validAppointment()
  );

  await appointment.validate();
});

test("Appointment without required fields is rejected", async () => {
  const appointment = new Appointment({});

  await assert.rejects(
    appointment.validate(),
    mongoose.Error.ValidationError
  );
});

test("Invalid appointment status is rejected", async () => {
  const appointment = new Appointment({
    ...validAppointment(),
    status: "invalid_status",
  });

  await assert.rejects(
    appointment.validate(),
    { name: "ValidationError" }
  );
});

test("Appointment end time before start time is rejected", async () => {
  const appointment = new Appointment({
    ...validAppointment(),
    endAt: new Date("2030-01-10T09:00:00Z"),
  });

  await assert.rejects(
    appointment.validate(),
    (error) => Boolean(error.errors?.endAt)
  );
});

test("Appointment duration mismatch is rejected", async () => {
  const appointment = new Appointment({
    ...validAppointment(),
    endAt: new Date("2030-01-10T11:00:00Z"),
  });

  await assert.rejects(
    appointment.validate(),
    (error) => Boolean(error.errors?.endAt)
  );
});

test("Invalid timezone is rejected", async () => {
  const appointment = new Appointment({
    ...validAppointment(),
    timezone: "Invalid/Timezone",
  });

  await assert.rejects(
    appointment.validate(),
    (error) => Boolean(error.errors?.timezone)
  );
});

test("Negative service price is rejected", async () => {
  const data = validAppointment();

  data.serviceSnapshot.priceMinor = -500;

  const appointment = new Appointment(data);

  await assert.rejects(
    appointment.validate(),
    mongoose.Error.ValidationError
  );
});
