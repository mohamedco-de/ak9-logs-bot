'use strict';

const { logCommand, logsCommand, prefixCommand, settingsCommand } = require('./setup');
const { filterCommand } = require('./filters');
const { followCommand, hiringCommand, adminRolesCommand, adminsCommand, resetCommand, attendanceCommand, checkoutCommand } = require('./staff');
const { lineCommand, protectionCommand } = require('./features');
const { reactionCommand } = require('./reactions');
const { entryCommand } = require('./entry');
const { voiceCommand } = require('./voice');
const { makeHelpCommand } = require('./help');

const base = [
  logCommand,
  logsCommand,
  filterCommand,
  followCommand,
  hiringCommand,
  adminRolesCommand,
  adminsCommand,
  resetCommand,
  attendanceCommand,
  checkoutCommand,
  lineCommand,
  reactionCommand,
  entryCommand,
  voiceCommand,
  protectionCommand,
  settingsCommand,
  prefixCommand
];

function allCommands() {
  return [...base, makeHelpCommand(base)];
}

module.exports = { allCommands, baseCommands: base };
