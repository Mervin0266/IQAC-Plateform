'use strict';

const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const JournalMaster = sequelize.define('JournalMaster', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  scopusSourceId: {
    type: DataTypes.STRING(50),
    allowNull: true,
    field: 'scopus_source_id'
  },
  journalTitle: {
    type: DataTypes.TEXT,
    allowNull: false,
    field: 'journal_title'
  },
  normalizedTitle: {
    type: DataTypes.TEXT,
    allowNull: false,
    field: 'normalized_title'
  },
  printIssn: {
    type: DataTypes.STRING(20),
    allowNull: true,
    field: 'print_issn'
  },
  eIssn: {
    type: DataTypes.STRING(20),
    allowNull: true,
    field: 'e_issn'
  },
  normalizedIssn: {
    type: DataTypes.STRING(20),
    allowNull: true,
    field: 'normalized_issn'
  },
  alternateIssns: {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: [],
    field: 'alternate_issns'
  },
  publisher: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  sourceType: {
    type: DataTypes.STRING(50),
    allowNull: true,
    defaultValue: 'Journal',
    field: 'source_type'
  },
  scopusUrl: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'scopus_url'
  },
  verificationStatus: {
    type: DataTypes.STRING(32),
    allowNull: false,
    defaultValue: 'verified',
    field: 'verification_status'
  },
  ambiguityCandidates: {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: [],
    field: 'ambiguity_candidates'
  },
  scopusSourceRowId: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'scopus_source_row_id'
  },
  lastVerifiedAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'last_verified_at'
  }
}, {
  tableName: 'journal_masters',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at'
});

module.exports = JournalMaster;
