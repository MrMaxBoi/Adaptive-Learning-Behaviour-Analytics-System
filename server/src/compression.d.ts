/**
 * `compression` ships no types and adding `@types/compression` was not
 * permitted in this environment. The middleware is one factory returning an
 * Express handler; this declaration is the whole surface the server uses.
 */
declare module 'compression' {
  import type { RequestHandler } from 'express';
  export default function compression(options?: Record<string, unknown>): RequestHandler;
}
