'use strict';

const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const NirfCycleConfig = sequelize.define('NirfCycleConfig', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  reportingYear: {
    type: DataTypes.INTEGER,
    allowNull: false,
    unique: true
  },
  ruleVersion: {
    type: DataTypes.STRING(40),
    allowNull: false,
    defaultValue: 'NIRF-ENG-v1'
  },
  frameworkCategory: {
    type: DataTypes.STRING(50),
    allowNull: false,
    defaultValue: 'Engineering'
  },
  instituteCode: {
    type: DataTypes.STRING(40),
    allowNull: false,
    defaultValue: 'IR-E-U-0217'
  },
  instituteName: {
    type: DataTypes.STRING(255),
    allowNull: false,
    defaultValue: 'CHRIST (Deemed to be University)'
  },
  baseAcademicYear: {
    type: DataTypes.STRING(20),
    allowNull: false
  },
  reportingCutoffDate: {
    type: DataTypes.DATEONLY,
    allowNull: true
  },
  homeState: {
    type: DataTypes.STRING(100),
    allowNull: false,
    defaultValue: 'Karnataka'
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
  isActive: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true
  },
  notes: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  updatedBy: {
    type: DataTypes.UUID,
    allowNull: true,
    references: { model: 'users', key: 'id' }
  }
}, {
  tableName: 'nirf_cycle_configs',
  timestamps: true
});

module.exports = NirfCycleConfig;
