'use strict';

const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const CurrencyRateOverride = sequelize.define('CurrencyRateOverride', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  baseCurrency: {
    type: DataTypes.STRING(10),
    allowNull: false,
    defaultValue: 'USD',
    field: 'base_currency'
  },
  targetCurrency: {
    type: DataTypes.STRING(10),
    allowNull: false,
    defaultValue: 'INR',
    field: 'target_currency'
  },
  overrideRate: {
    type: DataTypes.DECIMAL(18, 6),
    allowNull: false,
    field: 'override_rate',
    validate: {
      min: 0.000001
    }
  },
  reason: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  expiresAt: {
    type: DataTypes.DATE,
    allowNull: false,
    field: 'expires_at'
  },
  isActive: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true,
    field: 'is_active'
  },
  createdBy: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'created_by'
  },
  deactivatedBy: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'deactivated_by'
  },
  deactivatedAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'deactivated_at'
  },
  deactivationReason: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'deactivation_reason'
  }
}, {
  tableName: 'currency_rate_overrides',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at',
  indexes: [
    { fields: ['base_currency', 'target_currency', 'is_active', 'expires_at'] }
  ]
});

module.exports = CurrencyRateOverride;
