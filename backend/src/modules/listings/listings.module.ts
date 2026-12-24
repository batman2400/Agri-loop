import { Module } from '@nestjs/common';
import { CatalogController } from './catalog.controller';
import { CatalogService } from './catalog.service';
import { ListingsController } from './listings.controller';
import { ListingsService } from './listings.service';

@Module({
  controllers: [ListingsController, CatalogController],
  providers: [ListingsService, CatalogService],
  exports: [ListingsService, CatalogService],
})
export class ListingsModule {}
