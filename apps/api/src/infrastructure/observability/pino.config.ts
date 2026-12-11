import { randomUUID } from 'node:crypto';
import type { DestinationStream } from 'pino';
import type { Options } from 'pino-http';

export function createPinoHttpOptions(stream?: DestinationStream): Options {
  return {
    level: process.env.LOG_LEVEL ?? 'info',
    genReqId: (req) => {
      const header = req.headers['x-request-id'];
      if (typeof header === 'string' && header.length > 0) return header;
      if (Array.isArray(header) && header[0]) return header[0];
      return randomUUID();
    },
    redact: {
      paths: [
        'req.headers.authorization',
        'req.body.password',
        '*.password',
        '*.passwordHash',
      ],
      censor: '[REDACTED]',
    },
    ...(stream ? { stream } : {}),
  };
}
