'use strict';

const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const PublicationMetricsRefreshJob = sequelize.define('PublicationMetricsRefreshJob', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  initiatedBy: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'initiated_by'
  },
  initiatedByName: {
    type: DataTypes.STRING(200),
    allowNull: true,
    field: 'initiated_by_name'
  },
  initiatedByEmail: {
    type: DataTypes.STRING(255),
    allowNull: true,
    field: 'initiated_by_email'
  },
  triggerType: {
    type: DataTypes.STRING(32),
    allowNull: false,
    defaultValue: 'manual',
    field: 'trigger_type'
  },
  status: {
    type: DataTypes.STRING(32),
    allowNull: false,
    defaultValue: 'pending'
  },
  currentStage: {
    type: DataTypes.STRING(100),
    allowNull: false,
    defaultValue: 'Initializing',
    field: 'current_stage'
  },
  totalPublicationsExamined: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    field: 'total_publications_examined'
  },
  eligiblePublicationsCount: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    field: 'eligible_publications_count'
  },
  nonEligibleSkippedCount: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    field: 'non_eligible_skipped_count'
  },
  uniqueJournalsIdentified: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    field: 'unique_journals_identified'
  },
  journalsProcessed: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    field: 'journals_processed'
  },
  publicationsUpdated: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    field: 'publications_updated'
  },
  publicationsUnchanged: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    field: 'publications_unchanged'
  },
  metricsInserted: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    field: 'metrics_inserted'
  },
  metricsUpdated: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    field: 'metrics_updated'
  },
  metricsUnchanged: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    field: 'metrics_unchanged'
  },
  historicalRecordsPreserved: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    field: 'historical_records_preserved'
  },
  verificationRequiredCount: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    field: 'verification_required_count'
  },
  failedCount: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    field: 'failed_count'
  },
  errorSummary: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'error_summary'
  },
  cancelRequested: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
    field: 'cancel_requested'
  },
  startedAt: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW,
    field: 'started_at'
  },
  completedAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'completed_at'
  }
}, {
  tableName: 'publication_metrics_refresh_jobs',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at'
});

module.exports = PublicationMetricsRefreshJob;
