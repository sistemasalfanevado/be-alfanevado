import { Module } from '@nestjs/common';
import { VercelProxyController } from './vercel-proxy.controller';
import { VercelProxyService } from './vercel-proxy.service';

@Module({
  controllers: [VercelProxyController],
  providers: [VercelProxyService],
  exports: [VercelProxyService],
})
export class VercelProxyModule {}