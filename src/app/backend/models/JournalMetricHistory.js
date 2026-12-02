'use strict';

const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const JournalMetricHistory = sequelize.define('JournalMetricHistory', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  journalId: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'journal_id'
  },
  metricName: {
    type: DataTypes.STRING(64),
    allowNull: false,
    field: 'metric_name'
  },
  metricValue: {
    type: DataTypes.DECIMAL(14, 4),
    allowNull: true,
    field: 'metric_value'
  },
  metricUnit: {
    type: DataTypes.STRING(32),
    allowNull: false,
    defaultValue: 'score',
    field: 'metric_unit'
  },
  metricYear: {
    type: DataTypes.INTEGER,
    allowNull: false,
    field: 'metric_year'
  },
  subjectCategory: {
    type: DataTypes.STRING(255),
    allowNull: false,
    defaultValue: 'All Subjects',
    field: 'subject_category'
  },
  subjectCode: {
    type: DataTypes.STRING(32),
    allowNull: true,
    field: 'subject_code'
  },
  quartile: {
    type: DataTypes.STRING(24),
    allowNull: true
  },
  rank: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  rankTotal: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'rank_total'
  },
  percentile: {
    type: DataTypes.DECIMAL(6, 2),
    allowNull: true
  },
  sourceName: {
    type: DataTypes.STRING(100),
    allowNull: false,
    defaultValue: 'Elsevier Scopus Serial Title API',
    field: 'source_name'
  },
  sourceIdentifier: {
    type: DataTypes.STRING(100),
    allowNull: true,
    field: 'source_identifier'
  },
  sourceUrl: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'source_url'
  },
  metricStatus: {
    type: DataTypes.STRING(32),
    allowNull: true,
    defaultValue: 'Complete',
    field: 'metric_status'
  },
  verifiedStatus: {
    type: DataTypes.STRING(32),
    allowNull: false,
    defaultValue: 'verified',
    field: 'verified_status'
  },
  previousValue: {
    type: DataTypes.JSONB,
    allowNull: true,
    field: 'previous_value'
  },
  lastRefreshJobId: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'last_refresh_job_id'
  },
  retrievedAt: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW,
    field: 'retrieved_at'
  }
}, {
  tableName: 'journal_metrics_history',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at'
});

module.exports = JournalMetricHistory;
