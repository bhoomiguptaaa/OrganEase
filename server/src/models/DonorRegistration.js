'use strict';

const mongoose = require('mongoose');

const REGISTRATION_STATUSES = ['pending', 'under_review', 'reviewed', 'rejected', 'withdrawn'];

const donorRegistrationSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    status: {
      type: String,
      enum: REGISTRATION_STATUSES,
      default: 'pending',
    },
    declaration: {
      type: Boolean,
      required: true,
      validate: {
        validator: (value) => value === true,
        message: 'The declaration must be accepted',
      },
    },
    acceptedAt: {
      type: Date,
      required: true,
    },
    note: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    reviewNote: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    decidedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    decidedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

module.exports =
  mongoose.models.DonorRegistration ||
  mongoose.model('DonorRegistration', donorRegistrationSchema);
