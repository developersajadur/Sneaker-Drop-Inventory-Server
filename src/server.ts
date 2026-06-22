import http from 'http';
import app from './app';
import config from './app/config';
import { initSocket } from './app/socket/io';
import { runStartupRecovery } from './app/expiration/startupRecovery';
import { startExpirationSweep } from './app/expiration/sweep';
import prisma from './shared/prisma';

const server = http.createServer(app);

initSocket(server);

server.listen(config.port, async () => {
  console.log(`🚀 Server is running on port ${config.port}`);

  await runStartupRecovery();
  startExpirationSweep();
});

// --- Graceful shutdown ---
const gracefulShutdown = async (signal: string) => {
  console.log(`\n${signal} received — shutting down gracefully...`);
  server.close(() => {
    console.log('HTTP server closed.');
  });
  await prisma.$disconnect();
  console.log('Prisma disconnected.');
  process.exit(0);
};

// --- Process handlers ---
process.on('unhandledRejection', (error) => {
  console.error('❌ Unhandled Rejection:', error);
  setTimeout(() => process.exit(1), 1000);
});

process.on('uncaughtException', (error) => {
  console.error('❌ Uncaught Exception:', error);
  setTimeout(() => process.exit(1), 1000);
});

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
