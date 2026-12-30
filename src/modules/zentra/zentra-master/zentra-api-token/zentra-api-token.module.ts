import { Module, Global } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ZentraApiTokenService } from './zentra-api-token.service';
import { ZentraApiTokenController } from './zentra-api-token.controller';
import { PrismaModule } from '../../../../prisma/prisma.module';

@Global()
@Module({
  imports: [
    PrismaModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.get<string>('JWT_SECRET'),
        signOptions: {
          expiresIn: '7d', // Default expiration para API tokens
        },
      }),
    }),
  ],
  providers: [ZentraApiTokenService],
  controllers: [ZentraApiTokenController],
  exports: [ZentraApiTokenService, JwtModule],
})
export class ZentraApiTokenModule {}
