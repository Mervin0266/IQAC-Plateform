'use strict';

const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const PublicationMetricsRefreshDetail = sequelize.define('PublicationMetricsRefreshDetail', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  refreshJobId: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'refresh_job_id'
  },
  journalId: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'journal_id'
  },
  journalTitle: {
    type: DataTypes.TEXT,
    allowNull: false,
    field: 'journal_title'
  },
  issn: {
    type: DataTypes.STRING(32),
    allowNull: true
  },
  eIssn: {
    type: DataTypes.STRING(32),
    allowNull: true,
    field: 'e_issn'
  },
  scopusSourceId: {
    type: DataTypes.STRING(50),
    allowNull: true,
    field: 'scopus_source_id'
  },
  publicationsCount: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    field: 'publications_count'
  },
  matchedBy: {
    type: DataTypes.STRING(32),
    allowNull: false,
    defaultValue: 'title',
    field: 'matched_by'
  },
  status: {
    type: DataTypes.STRING(32),
    allowNull: false
  },
  metricsProcessed: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    field: 'metrics_processed'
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
  failedMetrics: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    field: 'failed_metrics'
  },
  previousValues: {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: {},
    field: 'previous_values'
  },
  newValues: {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: {},
    field: 'new_values'
  },
  verificationIssues: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'verification_issues'
  },
  errorDetails: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'error_details'
  },
  processedAt: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW,
    field: 'processed_at'
  }
}, {
  tableName: 'publication_metrics_refresh_details',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: false
});

module.exports = PublicationMetricsRefreshDetail;
