import { Module } from '@nestjs/common';
import { PrismaModule } from '../../../prisma/prisma.module';
import { AuthModule } from '../../../auth/landing/auth.module';
import { ZentraGlobalViewController } from './zentra-global-view.controller';
import { ZentraGlobalViewService } from './zentra-global-view.service';

@Module({
    imports: [PrismaModule, AuthModule],
    controllers: [ZentraGlobalViewController],
    providers: [ZentraGlobalViewService],
    exports: [ZentraGlobalViewService],
})
export class ZentraGlobalViewModule { }