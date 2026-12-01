const dns = require('dns');
const mongoose = require('mongoose');
const { mongoUri } = require('./env');

// Node's built-in resolver fails the Atlas SRV lookup (querySrv ECONNREFUSED)
// on some Windows setups, so use public DNS servers explicitly.
dns.setServers(['8.8.8.8', '1.1.1.1']);

const connectDB = () => mongoose.connect(mongoUri);
const isConnected = () => mongoose.connection.readyState === 1;

module.exports = { connectDB, isConnected };
