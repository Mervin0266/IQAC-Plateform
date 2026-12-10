'use strict';

const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const NirfProgramIntake = sequelize.define('NirfProgramIntake', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  programCategory: {
    type: DataTypes.STRING(30),
    allowNull: false,
    validate: { isIn: [['UG_4', 'PG_2']] }
  },
  academicYear: {
    type: DataTypes.STRING(20),
    allowNull: false
  },
  courseCode: {
    type: DataTypes.STRING(64),
    allowNull: false,
    defaultValue: ''
  },
  department: {
    type: DataTypes.STRING(255),
    allowNull: false,
    defaultValue: ''
  },
  sanctionedIntake: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  sourceNote: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  updatedBy: {
    type: DataTypes.UUID,
    allowNull: true,
    references: { model: 'users', key: 'id' }
  }
}, {
  tableName: 'nirf_program_intakes',
  timestamps: true
});

module.exports = NirfProgramIntake;
