import { Module } from '@nestjs/common';
import { ZentraApiTokenService } from './zentra-api-token.service';
import { ZentraApiTokenController } from './zentra-api-token.controller';
import { PrismaModule } from '../../../../prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  providers: [ZentraApiTokenService],
  controllers: [ZentraApiTokenController],
  exports: [ZentraApiTokenService], // Para que otros módulos puedan validar tokens
})
export class ZentraApiTokenModule {}
