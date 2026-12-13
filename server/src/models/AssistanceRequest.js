'use strict';

const mongoose = require('mongoose');

const TOPICS = ['donation_process', 'documentation', 'official_guidance', 'other'];
const STATUSES = ['submitted', 'in_review', 'awaiting_user', 'resolved', 'closed'];

/** One immutable audit entry. Only ever pushed by admin controllers. */
const historyEntrySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: STATUSES,
      required: true,
    },
    note: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    changedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  { _id: false }
);

const assistanceRequestSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    topic: {
      type: String,
      enum: TOPICS,
      required: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      minlength: 20,
      maxlength: 2000,
    },
    status: {
      type: String,
      enum: STATUSES,
      default: 'submitted',
    },
    adminNote: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    history: {
      type: [historyEntrySchema],
      default: [],
    },
  },
  { timestamps: true }
);

module.exports =
  mongoose.models.AssistanceRequest ||
  mongoose.model('AssistanceRequest', assistanceRequestSchema);
