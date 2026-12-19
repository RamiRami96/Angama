import type { Request } from 'express';

export type AppRequest = Request & { id?: string; userId?: string };
