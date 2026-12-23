import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './common/auth/auth.module';
import { PrismaModule } from './common/prisma/prisma.module';
import { HealthController } from './health.controller';
import { AccountsModule } from './modules/accounts/accounts.module';
import { ActivityModule } from './modules/activity/activity.module';
import { IncidentsModule } from './modules/incidents/incidents.module';
import { ListingsModule } from './modules/listings/listings.module';
import { ReservationsModule } from './modules/reservations/reservations.module';
import { StorageModule } from './modules/storage/storage.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AuthModule,
    AccountsModule,
    StorageModule,
    ListingsModule,
    ReservationsModule,
    IncidentsModule,
    ActivityModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
