'use strict';

const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const NirfReportAuditLog = sequelize.define('NirfReportAuditLog', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  snapshotId: {
    type: DataTypes.UUID,
    allowNull: true,
    references: { model: 'nirf_report_snapshots', key: 'id' }
  },
  action: {
    type: DataTypes.STRING(80),
    allowNull: false
  },
  fromStatus: {
    type: DataTypes.STRING(40),
    allowNull: true
  },
  toStatus: {
    type: DataTypes.STRING(40),
    allowNull: true
  },
  actorId: {
    type: DataTypes.UUID,
    allowNull: true,
    references: { model: 'users', key: 'id' }
  },
  actorName: {
    type: DataTypes.STRING(255),
    allowNull: true
  },
  actorRole: {
    type: DataTypes.STRING(64),
    allowNull: true
  },
  details: {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: {}
  },
  createdAt: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW
  }
}, {
  tableName: 'nirf_report_audit_logs',
  timestamps: false
});

module.exports = NirfReportAuditLog;
