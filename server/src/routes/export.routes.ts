import { Router, type Response } from 'express';
import { requireRole } from '../middleware/auth.js';
import { users as usersRepo } from '../repositories/index.js';
import { exportClassAttempts, exportMyAttempts } from '../services/export.service.js';

/** CSV export (FR-56). Learners get their own data; educators get their class, anonymised. */
export function exportRouter(): Router {
  const r = Router();

  const sendCsv = (res: Response, filename: string, csv: string) => {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(csv);
  };
  const today = () => new Date().toISOString().slice(0, 10);

  // GET /export/attempts.csv
  r.get('/attempts.csv', async (req, res, next) => {
    try {
      sendCsv(res, `my-attempts-${today()}.csv`, await exportMyAttempts(req.authContext!.userId));
    } catch (err) {
      next(err);
    }
  });

  // GET /export/classes/:code/attempts.csv
  r.get('/classes/:code/attempts.csv', requireRole('educator'), async (req, res, next) => {
    try {
      const me = await usersRepo.findById(req.authContext!.userId);
      const { code, csv } = await exportClassAttempts(String(req.params.code ?? ''), me?.classCode ?? null);
      // The code is already checked against the educator's own; keep the filename safe anyway.
      sendCsv(res, `class-${code.replace(/[^A-Z0-9-]/g, '')}-attempts-${today()}.csv`, csv);
    } catch (err) {
      next(err);
    }
  });

  return r;
}
