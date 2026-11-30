import { Injectable, HttpException, Logger } from '@nestjs/common';

export interface ForwardRequestOptions {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  query?: Record<string, any>;
  body?: unknown;
}

@Injectable()
export class VercelProxyService {
  private readonly logger = new Logger(VercelProxyService.name);

  private readonly baseUrl = (
    process.env.VERCEL_INTEGRATION_URL ||
    'https://alfa-nevado-presupuesto-hokx.vercel.app/api/integracion/v1'
  ).replace(/\/+$/, '');

  private readonly apiKey =
    process.env.VERCEL_INTEGRATION_API_KEY ||
    'f4c9ea896a25fb698d657395dec0f7fda6a92ae627d23f7ec18ee46a5c0f0a36';

  async forward<T = unknown>({ method, path, query, body }: ForwardRequestOptions): Promise<T> {
    const cleanPath = path.replace(/^\/+/, '');
    const url = new URL(`${this.baseUrl}/${cleanPath}`);

    if (query) {
      Object.entries(query).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          url.searchParams.set(key, String(value));
        }
      });
    }

    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.apiKey}`,
      Accept: 'application/json',
    };

    const init: RequestInit = {
      method,
      headers,
    };

    if (body !== undefined && method !== 'GET') {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }

    try {
      const response = await fetch(url.toString(), init);
      const rawText = await response.text();

      let parsedBody: any;
      try {
        parsedBody = rawText ? JSON.parse(rawText) : null;
      } catch {
        parsedBody = rawText;
      }

      // Si Vercel responde con error (400, 401, 404, 409, 422, 500...),
      // propagamos exactamente el mismo status y cuerpo de error.
      if (!response.ok) {
        throw new HttpException(
          parsedBody ?? {
            ok: false,
            error: {
              codigo: 'ERROR_PROXY_VERCEL',
              mensaje: `Error al comunicar con el servicio externo (${response.status})`,
            },
          },
          response.status,
        );
      }

      return parsedBody as T;
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }

      this.logger.error(`Fallo de red hacia Vercel [${method} ${url.toString()}]`, error);
      throw new HttpException(
        {
          ok: false,
          error: {
            codigo: 'ERROR_CONEXION_VERCEL',
            mensaje: 'No se pudo conectar con el servicio de integración de Presupuesto.',
          },
        },
        502,
      );
    }
  }
}