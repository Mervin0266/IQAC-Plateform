'use strict';

const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const NirfReportSnapshot = sequelize.define('NirfReportSnapshot', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  snapshotCode: {
    type: DataTypes.STRING(100),
    allowNull: false,
    unique: true
  },
  reportingYear: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  versionNumber: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 1
  },
  ruleVersion: {
    type: DataTypes.STRING(40),
    allowNull: false,
    defaultValue: 'NIRF-ENG-v1'
  },
  title: {
    type: DataTypes.STRING(255),
    allowNull: false
  },
  status: {
    type: DataTypes.STRING(40),
    allowNull: false,
    defaultValue: 'Draft',
    validate: {
      isIn: [['Draft', 'Under Review', 'Changes Required', 'Approved', 'Finalised', 'Archived']]
    }
  },
  periodMapping: {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: {}
  },
  eligibilityRules: {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: {}
  },
  rawSections: {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: {}
  },
  resolvedSections: {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: {}
  },
  validationSummary: {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: {}
  },
  dataProvenance: {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: {}
  },
  checksum: {
    type: DataTypes.STRING(64),
    allowNull: false
  },
  hasBlockingErrors: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  warningCount: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  parentSnapshotId: {
    type: DataTypes.UUID,
    allowNull: true,
    references: { model: 'nirf_report_snapshots', key: 'id' }
  },
  isLocked: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  createdBy: {
    type: DataTypes.UUID,
    allowNull: true,
    references: { model: 'users', key: 'id' }
  },
  createdByName: {
    type: DataTypes.STRING(255),
    allowNull: true
  },
  createdByRole: {
    type: DataTypes.STRING(64),
    allowNull: true
  },
  submittedAt: { type: DataTypes.DATE, allowNull: true },
  submittedBy: { type: DataTypes.UUID, allowNull: true },
  submittedByName: { type: DataTypes.STRING(255), allowNull: true },
  reviewedAt: { type: DataTypes.DATE, allowNull: true },
  reviewedBy: { type: DataTypes.UUID, allowNull: true },
  reviewedByName: { type: DataTypes.STRING(255), allowNull: true },
  reviewComments: { type: DataTypes.TEXT, allowNull: true },
  approvedAt: { type: DataTypes.DATE, allowNull: true },
  approvedBy: { type: DataTypes.UUID, allowNull: true },
  approvedByName: { type: DataTypes.STRING(255), allowNull: true },
  finalisedAt: { type: DataTypes.DATE, allowNull: true },
  finalisedBy: { type: DataTypes.UUID, allowNull: true },
  finalisedByName: { type: DataTypes.STRING(255), allowNull: true },
  archivedAt: { type: DataTypes.DATE, allowNull: true },
  archivedBy: { type: DataTypes.UUID, allowNull: true },
  archivedByName: { type: DataTypes.STRING(255), allowNull: true }
}, {
  tableName: 'nirf_report_snapshots',
  timestamps: true
});

module.exports = NirfReportSnapshot;
