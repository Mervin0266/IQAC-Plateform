'use strict';

const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const CurrencyRateHistory = sequelize.define('CurrencyRateHistory', {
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
  exchangeRate: {
    type: DataTypes.DECIMAL(18, 6),
    allowNull: false,
    field: 'exchange_rate',
    validate: {
      min: 0.000001
    }
  },
  provider: {
    type: DataTypes.STRING(64),
    allowNull: false
  },
  sourceType: {
    type: DataTypes.STRING(32),
    allowNull: false,
    field: 'source_type',
    validate: {
      isIn: [['provider', 'manual_override', 'override_cleared', 'override_expired']]
    }
  },
  providerUpdatedAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'provider_updated_at'
  },
  providerNextUpdateAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'provider_next_update_at'
  },
  fetchedAt: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW,
    field: 'fetched_at'
  },
  actorUserId: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'actor_user_id'
  },
  reason: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  metadata: {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: {}
  }
}, {
  tableName: 'currency_rate_history',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: false,
  indexes: [
    { fields: ['base_currency', 'target_currency', 'created_at'] },
    { fields: ['source_type', 'fetched_at'] }
  ]
});

module.exports = CurrencyRateHistory;
