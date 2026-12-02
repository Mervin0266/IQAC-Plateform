'use strict';

const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const JournalMetricAuditLog = sequelize.define('JournalMetricAuditLog', {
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
  publicationId: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'publication_id'
  },
  refreshJobId: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'refresh_job_id'
  },
  metricName: {
    type: DataTypes.STRING(64),
    allowNull: false,
    field: 'metric_name'
  },
  metricYear: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'metric_year'
  },
  subjectCategory: {
    type: DataTypes.STRING(255),
    allowNull: true,
    field: 'subject_category'
  },
  previousValue: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'previous_value'
  },
  newValue: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'new_value'
  },
  previousSource: {
    type: DataTypes.STRING(100),
    allowNull: true,
    field: 'previous_source'
  },
  newSource: {
    type: DataTypes.STRING(100),
    allowNull: true,
    field: 'new_source'
  },
  updatedBy: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'updated_by'
  },
  verificationStatus: {
    type: DataTypes.STRING(32),
    allowNull: false,
    defaultValue: 'verified',
    field: 'verification_status'
  },
  updatedAt: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW,
    field: 'updated_at'
  }
}, {
  tableName: 'journal_metric_audit_logs',
  timestamps: false
});

module.exports = JournalMetricAuditLog;
