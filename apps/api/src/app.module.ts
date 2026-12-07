import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { HealthModule } from './modules/health/health.module';
import { AuthModule } from './modules/auth/auth.module';
import { ApplicationsModule } from './modules/applications/applications.module';

@Module({
  imports: [PrismaModule, HealthModule, AuthModule, ApplicationsModule],
  controllers: [],
  providers: [],
})
export class AppModule {}
