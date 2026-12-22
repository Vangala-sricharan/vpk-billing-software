import type { Request, Response } from 'express';
import vercelHandler from '../server/vercelHandler.ts';

export default async function handler(req: Request, res: Response): Promise<void> {
  await vercelHandler(req, res);
}
