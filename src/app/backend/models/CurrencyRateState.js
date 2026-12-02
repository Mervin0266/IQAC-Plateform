'use strict';

const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const CurrencyRateState = sequelize.define('CurrencyRateState', {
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
    allowNull: false,
    defaultValue: 'exchangerate-api'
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
  refreshStatus: {
    type: DataTypes.STRING(32),
    allowNull: false,
    defaultValue: 'ok',
    field: 'refresh_status'
  },
  lastError: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'last_error'
  },
  lastAttemptAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'last_attempt_at'
  },
  rawPayloadMetadata: {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: {},
    field: 'raw_payload_metadata'
  }
}, {
  tableName: 'currency_rate_state',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at',
  indexes: [
    { fields: ['base_currency', 'target_currency'], unique: true },
    { fields: ['provider_next_update_at'] }
  ]
});

module.exports = CurrencyRateState;
