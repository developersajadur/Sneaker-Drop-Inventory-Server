import cors from 'cors';
import express, { Application, Request, Response } from 'express';
import config from './app/config';
import router from './app/routes';
import globalErrorHandler from './app/middlewares/globalErrorHandler';
import notFound from './app/middlewares/notFound';

const app: Application = express();

// --- Middleware ---
app.use(
  cors({
    origin: config.corsOrigin,
    credentials: true,
  }),
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// --- Health check ---
app.get('/', (_req: Request, res: Response) => {
  res.json({
    success: true,
    message: 'Sneaker Drop API is running',
  });
});

// --- API routes ---
app.use('/api/v1', router);

// --- Error handling (must be last) ---
app.use(notFound);
app.use(globalErrorHandler);

export default app;
