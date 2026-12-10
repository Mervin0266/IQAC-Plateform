'use strict';

const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const NirfReportOverride = sequelize.define('NirfReportOverride', {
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
  sectionKey: {
    type: DataTypes.STRING(60),
    allowNull: false
  },
  rowKey: {
    type: DataTypes.STRING(120),
    allowNull: false
  },
  fieldKey: {
    type: DataTypes.STRING(120),
    allowNull: false
  },
  cellLabel: {
    type: DataTypes.STRING(255),
    allowNull: true
  },
  originalValue: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  overrideValue: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  reason: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  editedBy: {
    type: DataTypes.UUID,
    allowNull: true,
    references: { model: 'users', key: 'id' }
  },
  editedByName: {
    type: DataTypes.STRING(255),
    allowNull: true
  },
  editedByRole: {
    type: DataTypes.STRING(64),
    allowNull: true
  },
  editedAt: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW
  },
  isActive: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true
  }
}, {
  tableName: 'nirf_report_overrides',
  timestamps: true
});

module.exports = NirfReportOverride;
