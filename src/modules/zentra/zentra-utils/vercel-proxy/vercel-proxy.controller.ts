import { Controller, All, Req, Res, Query, Body } from '@nestjs/common';
import { Request, Response } from 'express';
import { VercelProxyService } from './vercel-proxy.service';

@Controller('vercel-proxy')
export class VercelProxyController {
  constructor(private readonly vercelProxyService: VercelProxyService) {}

  @All('*path')
  async proxyAll(
    @Req() req: Request,
    @Res() res: Response,
    @Query() query: Record<string, any>,
    @Body() body: unknown,
  ) {
    const subPath = req.url
      .replace(/^.*\/vercel-proxy\/?/, '')
      .split('?')[0];

    const method = req.method.toUpperCase() as 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

    try {
      const data = await this.vercelProxyService.forward({
        method,
        path: subPath,
        query,
        body: method === 'GET' ? undefined : body,
      });

      return res.status(200).json(data);
    } catch (err: any) {
      const status = typeof err?.getStatus === 'function' ? err.getStatus() : 500;
      const responseBody =
        typeof err?.getResponse === 'function'
          ? err.getResponse()
          : { ok: false, error: { codigo: 'ERROR_INTERNO', mensaje: 'Error interno del proxy' } };

      return res.status(status).json(responseBody);
    }
  }
}