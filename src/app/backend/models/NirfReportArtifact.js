'use strict';

const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const NirfReportArtifact = sequelize.define('NirfReportArtifact', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  snapshotId: {
    type: DataTypes.UUID,
    allowNull: false,
    references: { model: 'nirf_report_snapshots', key: 'id' }
  },
  format: {
    type: DataTypes.STRING(16),
    allowNull: false,
    validate: { isIn: [['pdf', 'xlsx', 'docx']] }
  },
  fileName: {
    type: DataTypes.STRING(255),
    allowNull: false
  },
  mimeType: {
    type: DataTypes.STRING(150),
    allowNull: false
  },
  fileSize: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  sha256: {
    type: DataTypes.STRING(64),
    allowNull: false
  },
  storagePath: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  generatedBy: {
    type: DataTypes.UUID,
    allowNull: true,
    references: { model: 'users', key: 'id' }
  },
  generatedByName: {
    type: DataTypes.STRING(255),
    allowNull: true
  },
  generatedByRole: {
    type: DataTypes.STRING(64),
    allowNull: true
  },
  generatedAt: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW
  },
  batchId: {
    type: DataTypes.STRING(100),
    allowNull: true
  }
}, {
  tableName: 'nirf_report_artifacts',
  timestamps: true
});

module.exports = NirfReportArtifact;
